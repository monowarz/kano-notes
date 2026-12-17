-- Kano Phase 4A. Run once in a dedicated Supabase Free project SQL Editor.
-- No service_role key in clients. No public notes or media. Idempotent setup.
begin;
create table if not exists public.kano_sync_heads (
  user_id uuid primary key references auth.users(id) on delete cascade,
  head bigint not null default 0 check (head >= 0)
);
create table if not exists public.kano_sync_records (
  user_id uuid not null references auth.users(id) on delete cascade,
  key text not null,
  kind text not null check (kind in ('note','space','tag','asset')),
  payload jsonb not null,
  version bigint not null check (version > 0),
  primary key(user_id,key)
);
create index if not exists kano_sync_records_version on public.kano_sync_records(user_id,version);
create table if not exists public.kano_sync_ops (
  user_id uuid not null references auth.users(id) on delete cascade,
  op_id uuid not null,
  version bigint not null,
  expected bigint not null,
  payload_hash text not null,
  primary key(user_id,op_id)
);
alter table public.kano_sync_heads enable row level security;
alter table public.kano_sync_records enable row level security;
alter table public.kano_sync_ops enable row level security;
-- Clients have no direct table privileges. Defense in depth: policies constrain
-- rows even if read privileges are deliberately added later. Writes use the RPC.
revoke all on public.kano_sync_heads,public.kano_sync_records,public.kano_sync_ops from anon,authenticated,public;
drop policy if exists kano_heads_own on public.kano_sync_heads;
create policy kano_heads_own on public.kano_sync_heads for select to authenticated using (user_id=(select auth.uid()));
drop policy if exists kano_records_own on public.kano_sync_records;
create policy kano_records_own on public.kano_sync_records for select to authenticated using (user_id=(select auth.uid()));
drop policy if exists kano_ops_own on public.kano_sync_ops;
create policy kano_ops_own on public.kano_sync_ops for select to authenticated using (user_id=(select auth.uid()));

insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values ('kano-media','kano-media',false,5242880,array['image/png','image/jpeg','image/webp','image/gif'])
on conflict(id) do update set public=false,file_size_limit=excluded.file_size_limit,allowed_mime_types=excluded.allowed_mime_types;
drop policy if exists kano_media_insert on storage.objects;
create policy kano_media_insert on storage.objects for insert to authenticated with check (
  bucket_id='kano-media' and (storage.foldername(name))[1]=(select auth.uid()::text)
  and name ~ '^[0-9a-f-]{36}/[0-9a-f]{64}$'
);
drop policy if exists kano_media_read on storage.objects;
create policy kano_media_read on storage.objects for select to authenticated using (
  bucket_id='kano-media' and (storage.foldername(name))[1]=(select auth.uid()::text)
  and name ~ '^[0-9a-f-]{36}/[0-9a-f]{64}$'
);
-- Deliberately no update/delete policy: immutable content-addressed blobs.
-- Administrator cleanup must first account for all referencing records and backups.

create or replace function public.kano_sync_pull(p_since bigint)
returns jsonb language plpgsql security definer set search_path = pg_catalog, public
as $$
declare uid uuid := auth.uid(); current_head bigint; delta jsonb;
begin
  if uid is null then raise exception 'Authentication required' using errcode='42501'; end if;
  if p_since is null or p_since<0 then raise exception 'Invalid cursor' using errcode='22023'; end if;
  insert into public.kano_sync_heads(user_id) values(uid) on conflict do nothing;
  select head into current_head from public.kano_sync_heads where user_id=uid for share;
  if p_since>current_head then raise exception 'Cloud history changed; reconnect explicitly' using errcode='22023'; end if;
  select coalesce(jsonb_agg(jsonb_build_object('kind',kind,'key',key,'payload',payload) order by key),'[]'::jsonb)
    into delta from public.kano_sync_records where user_id=uid and version>p_since;
  return jsonb_build_object('head',current_head,'changes',delta);
end;
$$;
create or replace function public.kano_sync_push(p_expected bigint,p_op_id uuid,p_changes jsonb)
returns jsonb language plpgsql security definer set search_path = pg_catalog, public
as $$
declare uid uuid := auth.uid(); current_head bigint; next_head bigint; receipt public.kano_sync_ops%rowtype;
  item jsonb; k text; typ text; p jsonb; media record; total_bytes bigint; total_count bigint; payload_hash text;
begin
  if uid is null then raise exception 'Authentication required' using errcode='42501'; end if;
  if p_expected is null or p_expected<0 or p_op_id is null or jsonb_typeof(p_changes) is distinct from 'array'
    then raise exception 'Invalid batch' using errcode='22023'; end if;
  if jsonb_array_length(p_changes)<1 or jsonb_array_length(p_changes)>200 or octet_length(p_changes::text)>8388608
    then raise exception 'Cloud batch limit reached' using errcode='22023'; end if;
  payload_hash := md5(p_changes::text);
  insert into public.kano_sync_heads(user_id) values(uid) on conflict do nothing;
  select head into current_head from public.kano_sync_heads where user_id=uid for update;
  select * into receipt from public.kano_sync_ops where user_id=uid and op_id=p_op_id;
  if found then
    if receipt.expected<>p_expected or receipt.payload_hash<>payload_hash then raise exception 'Operation ID reused with different changes' using errcode='22023'; end if;
    return jsonb_build_object('ok',true,'head',receipt.version);
  end if;
  if current_head<>p_expected then return jsonb_build_object('ok',false,'head',current_head); end if;
  if (select count(distinct x->>'key') from jsonb_array_elements(p_changes) x)<>jsonb_array_length(p_changes) then raise exception 'Duplicate record keys' using errcode='22023'; end if;
  next_head := current_head+1;
  for item in select value from jsonb_array_elements(p_changes) loop
    k := item->>'key'; typ := item->>'kind'; p := item->'payload';
    if k is null or length(k)>200 or k ~ '[[:cntrl:]]' or typ is null or typ not in ('note','space','tag','asset')
      or jsonb_typeof(p) is distinct from 'object' or octet_length(item::text)>4194304 then raise exception 'Invalid record' using errcode='22023'; end if;
    if typ='tag' then
      if p->>'key' is null or k<>'tag:'||(p->>'key') or length(p->>'key')>100 or coalesce(p->>'color','') !~ '^#[a-fA-F0-9]{6}$'
        or length(coalesce(p->>'name','')) not between 1 and 40 then raise exception 'Invalid tag' using errcode='22023'; end if;
    else
      if coalesce(p->>'id','') !~ '^[a-zA-Z0-9_-]{1,128}$' or k<>typ||':'||(p->>'id') then raise exception 'Invalid record ID' using errcode='22023'; end if;
    end if;
    if typ='note' then
      if jsonb_typeof(p->'document') is distinct from 'object' or p->'document'->>'type' is distinct from 'doc'
        or jsonb_typeof(p->'tags') is distinct from 'array' or jsonb_typeof(p->'title') is distinct from 'string'
        or jsonb_typeof(p->'body') is distinct from 'string' or coalesce(p->>'space','') !~ '^[a-zA-Z0-9_-]{1,128}$'
        then raise exception 'Invalid note' using errcode='22023'; end if;
    elsif typ='space' then
      if p->>'id'='inbox' or length(coalesce(p->>'name','')) not between 1 and 100 or coalesce(p->>'color','') !~ '^#[a-fA-F0-9]{6}$'
        then raise exception 'Invalid space' using errcode='22023'; end if;
    elsif typ='asset' then
      if coalesce(p->>'hash','') !~ '^[0-9a-f]{64}$' or coalesce(p->>'size','') !~ '^[0-9]{1,7}$'
        or (p->>'size')::bigint not between 1 and 5242880
        or coalesce(p->>'mime','') not in ('image/png','image/jpeg','image/webp','image/gif')
        then raise exception 'Invalid image' using errcode='22023'; end if;
      if exists(select 1 from public.kano_sync_records r where r.user_id=uid and r.key=k and r.payload is distinct from p)
        then raise exception 'Asset identity is immutable' using errcode='22023'; end if;
      if not exists(select 1 from storage.objects o where o.bucket_id='kano-media' and o.name=uid::text||'/'||(p->>'hash')
          and o.owner_id=uid::text and (o.metadata->>'size')::bigint=(p->>'size')::bigint)
        then raise exception 'Referenced image is missing' using errcode='22023'; end if;
      if p->>'mime'='image/gif' then
        if coalesce(p->>'posterHash','') !~ '^[0-9a-f]{64}$' or coalesce(p->>'posterSize','') !~ '^[0-9]{1,7}$'
          or (p->>'posterSize')::bigint not between 1 and 2097152 or coalesce(p->>'posterMime','') not in ('image/png','image/jpeg','image/webp')
          or not exists(select 1 from storage.objects o where o.bucket_id='kano-media' and o.name=uid::text||'/'||(p->>'posterHash')
            and o.owner_id=uid::text and (o.metadata->>'size')::bigint=(p->>'posterSize')::bigint)
          then raise exception 'GIF poster is missing or invalid' using errcode='22023'; end if;
      elsif p ? 'posterHash' or p ? 'posterSize' or p ? 'posterMime' then
        raise exception 'Unexpected image poster' using errcode='22023';
      end if;
    end if;
    insert into public.kano_sync_records(user_id,key,kind,payload,version) values(uid,k,typ,p,next_head)
      on conflict(user_id,key) do update set kind=excluded.kind,payload=excluded.payload,version=excluded.version;
  end loop;
  -- Check account caps and note dependencies after applying the whole atomic batch.
  select count(*),coalesce(sum(octet_length(payload::text)+octet_length(key)+64),0)
    into total_count,total_bytes from public.kano_sync_records where user_id=uid;
  if total_count>30000 or total_bytes>16777216 then raise exception 'Cloud text limit reached' using errcode='22023'; end if;
  select coalesce(sum(bytes),0) into total_bytes from (
    select hash,max(bytes) bytes from (
      select payload->>'hash' hash,(payload->>'size')::bigint bytes from public.kano_sync_records where user_id=uid and kind='asset'
      union all
      select payload->>'posterHash', (payload->>'posterSize')::bigint from public.kano_sync_records where user_id=uid and kind='asset' and payload ? 'posterHash'
    ) media_objects group by hash
  ) unique_media;
  if total_bytes>104857600 then raise exception 'Cloud image limit reached' using errcode='22023'; end if;
  if exists(select 1 from public.kano_sync_records n where n.user_id=uid and n.kind='note' and n.payload->>'space'<>'inbox'
    and not exists(select 1 from public.kano_sync_records s where s.user_id=uid and s.kind='space' and s.key='space:'||(n.payload->>'space')))
    then raise exception 'Note references a missing space' using errcode='22023'; end if;
  if exists(select 1 from public.kano_sync_records n cross join lateral jsonb_path_query(n.payload->'document','$.** ? (@.type == "kanoImage")') as img(value)
    where n.user_id=uid and n.kind='note' and not exists(select 1 from public.kano_sync_records a where a.user_id=uid and a.kind='asset'
      and a.key='asset:'||(img.value->'attrs'->>'assetId')))
    then raise exception 'Note references a missing image' using errcode='22023'; end if;
  update public.kano_sync_heads set head=next_head where user_id=uid;
  insert into public.kano_sync_ops(user_id,op_id,version,expected,payload_hash)
    values(uid,p_op_id,next_head,p_expected,payload_hash);
  delete from public.kano_sync_ops where user_id=uid and version<next_head-256;
  return jsonb_build_object('ok',true,'head',next_head);
end;
$$;
revoke all on function public.kano_sync_pull(bigint),public.kano_sync_push(bigint,uuid,jsonb) from public,anon,authenticated;
grant execute on function public.kano_sync_pull(bigint),public.kano_sync_push(bigint,uuid,jsonb) to authenticated;
commit;
