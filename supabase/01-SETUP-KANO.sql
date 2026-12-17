-- Kano 1.0 one-time setup/upgrade in a dedicated project. One atomic transaction; no destructive data reset.
begin;

-- BEGIN COMPONENT: setup.sql
-- Kano Phase 4A. Run once in a dedicated Supabase Free project SQL Editor.
-- No service_role key in clients. No public notes or media. Idempotent setup.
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

-- BEGIN COMPONENT: share.sql
-- Kano Phase 4B. Apply AFTER setup.sql, in a dedicated Kano project.
-- Capability links grant one note only. No direct table grants, media sharing,
-- or public workspace access. Run live-share-smoke.cjs before production use.
create table if not exists public.kano_share_links (
 owner_id uuid not null references auth.users(id) on delete cascade,
 note_key text not null,
 token_hash text not null unique check(token_hash ~ '^[a-f0-9]{64}$'),
 permission text not null check(permission in ('read','edit')),
 expires_at timestamptz not null,
 created_at timestamptz not null default now(),
 primary key(owner_id,note_key),
 foreign key(owner_id,note_key) references public.kano_sync_records(user_id,key) on delete cascade
);
alter table public.kano_share_links enable row level security;
revoke all on public.kano_share_links from public,anon,authenticated;

-- Recursive bounded whitelist of the text-only Kano ProseMirror schema.
-- Never accept a guest-supplied asset reference, URL, arbitrary HTML node, or note metadata.
create or replace function public.kano_share_node_ok(n jsonb, parent_type text, depth integer)
returns boolean language plpgsql immutable set search_path=pg_catalog
as $$
declare t text; child jsonb; a jsonb; m jsonb; marks_seen text[]:=array[]::text[];
 ct text; mt text; count_children integer:=0;
begin
 if depth>32 or jsonb_typeof(n) is distinct from 'object' or
    exists(select 1 from jsonb_object_keys(n) k where k not in ('type','attrs','content','marks','text')) then return false; end if;
 t:=n->>'type';
 if t is null or t not in ('doc','paragraph','heading','blockquote','codeBlock','bulletList','orderedList','listItem','taskList','taskItem','horizontalRule','hardBreak','text') then return false; end if;
 if parent_type is null then if t<>'doc' then return false; end if;
 elsif parent_type in ('doc','blockquote','listItem','taskItem') then
   if t not in ('paragraph','heading','blockquote','codeBlock','bulletList','orderedList','taskList','horizontalRule') then return false; end if;
 elsif parent_type in ('paragraph','heading') then if t not in ('text','hardBreak') then return false; end if;
 elsif parent_type='codeBlock' then if t<>'text' or n ? 'marks' and n->'marks'<>'[]'::jsonb then return false; end if;
 elsif parent_type in ('bulletList','orderedList') then if t<>'listItem' then return false; end if;
 elsif parent_type='taskList' then if t<>'taskItem' then return false; end if;
 else return false;
 end if;
 if t='text' then
  if jsonb_typeof(n->'text') is distinct from 'string' or length(n->>'text')=0 or n ? 'content' or n ? 'attrs' then return false; end if;
 elsif n ? 'text' then return false;
 end if;
 if n ? 'marks' then
  if t not in ('text','hardBreak') or jsonb_typeof(n->'marks') is distinct from 'array' or jsonb_array_length(n->'marks')>5 then return false; end if;
  for m in select value from jsonb_array_elements(n->'marks') loop
   if jsonb_typeof(m) is distinct from 'object' or exists(select 1 from jsonb_object_keys(m) k where k<>'type') then return false; end if;
   mt:=m->>'type';
   if mt is null or mt not in ('bold','italic','strike','underline','code') or mt=any(marks_seen) then return false; end if;
   marks_seen:=array_append(marks_seen,mt);
  end loop;
  if 'code'=any(marks_seen) and cardinality(marks_seen)>1 then return false; end if;
 end if;
 if n ? 'attrs' then
  a:=n->'attrs'; if jsonb_typeof(a) is distinct from 'object' then return false; end if;
  if t='heading' then
   if exists(select 1 from jsonb_object_keys(a) k where k<>'level') or coalesce(a->>'level','') not in ('2','3') or jsonb_typeof(a->'level') is distinct from 'number' then return false; end if;
  elsif t='orderedList' then
   if exists(select 1 from jsonb_object_keys(a) k where k not in ('start','type')) or coalesce(a->>'start','1') !~ '^[0-9]{1,7}$' or (a ? 'start' and jsonb_typeof(a->'start') is distinct from 'number') or (a ? 'type' and jsonb_typeof(a->'type') not in ('string','null')) then return false; end if;
  elsif t='codeBlock' then
   if exists(select 1 from jsonb_object_keys(a) k where k<>'language') or (a ? 'language' and (jsonb_typeof(a->'language') not in ('string','null') or length(coalesce(a->>'language',''))>80)) then return false; end if;
  elsif t='taskItem' then
   if exists(select 1 from jsonb_object_keys(a) k where k<>'checked') or (a ? 'checked' and jsonb_typeof(a->'checked') is distinct from 'boolean') then return false; end if;
  elsif a<>'{}'::jsonb then return false;
  end if;
 end if;
 if t='heading' and not(n ? 'attrs') then return false; end if;
 if n ? 'content' then
  if jsonb_typeof(n->'content') is distinct from 'array' or t in ('text','hardBreak','horizontalRule') then return false; end if;
  for child in select value from jsonb_array_elements(n->'content') loop
   count_children:=count_children+1;
   if count_children=1 and t in ('listItem','taskItem') and child->>'type' is distinct from 'paragraph' then return false; end if;
   if not public.kano_share_node_ok(child,t,depth+1) then return false; end if;
  end loop;
 end if;
 if t in ('doc','blockquote','bulletList','orderedList','taskList','listItem','taskItem') and count_children=0 then return false; end if;
 return true;
exception when others then return false;
end;
$$;

create or replace function public.kano_share_eligible(p jsonb)
returns boolean language plpgsql immutable set search_path=pg_catalog
as $$
begin
 if p is null or p->'archived' is distinct from 'false'::jsonb or p->'trashed' is distinct from 'false'::jsonb
 or jsonb_typeof(p->'title') is distinct from 'string' or length(p->>'title')>4096
 or p->'document' is null or octet_length((p->'document')::text)>524288 then return false; end if;
 return public.kano_share_node_ok(p->'document',null,0);
end;
$$;

-- A synced archive/trash/media insertion revokes the capability, even after restore.
create or replace function public.kano_share_invalidate()
returns trigger language plpgsql security definer set search_path=pg_catalog
as $$
begin
 if new.kind='note' and exists(select 1 from public.kano_share_links where owner_id=new.user_id and note_key=new.key)
 and not public.kano_share_eligible(new.payload) then
  delete from public.kano_share_links where owner_id=new.user_id and note_key=new.key;
 end if;
 return new;
end;
$$;
drop trigger if exists kano_share_invalidate on public.kano_sync_records;
create trigger kano_share_invalidate after update of payload on public.kano_sync_records
for each row execute function public.kano_share_invalidate();

create or replace function public.kano_share_status(p_note_id text)
returns jsonb language plpgsql security definer set search_path=pg_catalog
as $$
declare uid uuid:=auth.uid(); r public.kano_sync_records%rowtype; l public.kano_share_links%rowtype;
begin
 if uid is null then raise exception 'Authentication required' using errcode='42501'; end if;
 if coalesce(p_note_id,'') !~ '^[a-zA-Z0-9_-]{1,128}$' then raise exception 'Invalid note'; end if;
 select * into r from public.kano_sync_records where user_id=uid and key='note:'||p_note_id and kind='note';
 if not found then return jsonb_build_object('exists',false,'eligible',false,'link',null); end if;
 select * into l from public.kano_share_links where owner_id=uid and note_key=r.key and expires_at>now();
 return jsonb_build_object('exists',true,'eligible',public.kano_share_eligible(r.payload),
 'version',r.version,'title',r.payload->'title','document',r.payload->'document',
 'link',case when l.token_hash is null then null else jsonb_build_object('permission',l.permission,'expiresAt',l.expires_at) end);
end;
$$;

create or replace function public.kano_share_list()
returns jsonb language plpgsql security definer set search_path=pg_catalog
as $$
declare uid uuid:=auth.uid(); result jsonb;
begin
 if uid is null then raise exception 'Authentication required' using errcode='42501'; end if;
 select coalesce(jsonb_agg(jsonb_build_object('noteId',substring(l.note_key from 6),'title',r.payload->'title',
 'permission',l.permission,'expiresAt',l.expires_at) order by l.created_at desc),'[]'::jsonb) into result
 from public.kano_share_links l join public.kano_sync_records r on r.user_id=l.owner_id and r.key=l.note_key
 where l.owner_id=uid and l.expires_at>now();
 return result;
end;
$$;

create or replace function public.kano_share_create(p_note_id text,p_expected bigint,p_hash text,p_permission text,p_days integer)
returns jsonb language plpgsql security definer set search_path=pg_catalog
as $$
declare uid uuid:=auth.uid(); r public.kano_sync_records%rowtype; expiry timestamptz;
begin
 if uid is null then raise exception 'Authentication required' using errcode='42501'; end if;
 if coalesce(p_note_id,'') !~ '^[a-zA-Z0-9_-]{1,128}$' or coalesce(p_hash,'') !~ '^[a-f0-9]{64}$' or
 coalesce(p_permission,'') not in ('read','edit') or p_days is null or p_days not in (1,7,30) or p_expected is null or p_expected<1 then raise exception 'Invalid sharing request'; end if;
 perform 1 from public.kano_sync_heads where user_id=uid for update;
 select * into r from public.kano_sync_records where user_id=uid and key='note:'||p_note_id and kind='note';
 if not found or r.version<>p_expected or not public.kano_share_eligible(r.payload) then
  return jsonb_build_object('ok',false,'reason','changed');
 end if;
 delete from public.kano_share_links where owner_id=uid and expires_at<=now();
 if not exists(select 1 from public.kano_share_links where owner_id=uid and note_key=r.key)
 and (select count(*) from public.kano_share_links where owner_id=uid)>=100 then raise exception 'Share limit reached'; end if;
 expiry:=now()+make_interval(days=>p_days);
 insert into public.kano_share_links(owner_id,note_key,token_hash,permission,expires_at)
 values(uid,r.key,p_hash,p_permission,expiry)
 on conflict(owner_id,note_key) do update set token_hash=excluded.token_hash,permission=excluded.permission,
 expires_at=excluded.expires_at,created_at=now();
 return jsonb_build_object('ok',true,'permission',p_permission,'expiresAt',expiry);
end;
$$;

create or replace function public.kano_share_revoke(p_note_id text)
returns jsonb language plpgsql security definer set search_path=pg_catalog
as $$
declare uid uuid:=auth.uid();
begin
 if uid is null then raise exception 'Authentication required' using errcode='42501'; end if;
 if coalesce(p_note_id,'') !~ '^[a-zA-Z0-9_-]{1,128}$' then raise exception 'Invalid note'; end if;
 perform 1 from public.kano_sync_heads where user_id=uid for update;
 delete from public.kano_share_links where owner_id=uid and note_key='note:'||p_note_id;
 return jsonb_build_object('ok',true);
end;
$$;

-- Return precisely the capability-scoped text. Never return owner ID, space,
-- tags, asset data, record key, email or workspace head.
create or replace function public.kano_share_read(p_token text)
returns jsonb language plpgsql security definer set search_path=pg_catalog
as $$
declare h text; l public.kano_share_links%rowtype; r public.kano_sync_records%rowtype; uid uuid;
begin
 if coalesce(p_token,'') !~ '^[a-f0-9]{64}$' then return jsonb_build_object('available',false); end if;
 h:=encode(sha256(convert_to(p_token,'UTF8')),'hex');
 select owner_id into uid from public.kano_share_links where token_hash=h and expires_at>clock_timestamp();
 if not found then return jsonb_build_object('available',false); end if;
 perform 1 from public.kano_sync_heads where user_id=uid for share;
 select * into l from public.kano_share_links where owner_id=uid and token_hash=h and expires_at>clock_timestamp();
 if not found then return jsonb_build_object('available',false); end if;
 select * into r from public.kano_sync_records where user_id=uid and key=l.note_key and kind='note';
 if not found or not public.kano_share_eligible(r.payload) then return jsonb_build_object('available',false); end if;
 return jsonb_build_object('available',true,'title',r.payload->'title','document',r.payload->'document',
 'version',r.version,'permission',l.permission,'expiresAt',l.expires_at);
end;
$$;

create or replace function public.kano_share_write(p_token text,p_expected bigint,p_title text,p_document jsonb,p_body text,p_plain text)
returns jsonb language plpgsql security definer set search_path=pg_catalog
as $$
declare h text; l public.kano_share_links%rowtype; r public.kano_sync_records%rowtype; uid uuid;
 current_head bigint; next_head bigint; updated_payload jsonb; updated_time text; response jsonb; total_bytes bigint;
begin
 if coalesce(p_token,'') !~ '^[a-f0-9]{64}$' then return jsonb_build_object('ok',false,'reason','unavailable'); end if;
 h:=encode(sha256(convert_to(p_token,'UTF8')),'hex');
 select owner_id into uid from public.kano_share_links where token_hash=h and expires_at>clock_timestamp();
 if not found then return jsonb_build_object('ok',false,'reason','unavailable'); end if;
 -- Same lock order as owner sync, link rotation and revocation.
 select head into current_head from public.kano_sync_heads where user_id=uid for update;
 select * into l from public.kano_share_links where owner_id=uid and token_hash=h and expires_at>clock_timestamp();
 if not found then return jsonb_build_object('ok',false,'reason','unavailable'); end if;
 if l.permission<>'edit' then return jsonb_build_object('ok',false,'reason','readonly'); end if;
 select * into r from public.kano_sync_records where user_id=uid and key=l.note_key and kind='note';
 if not found or not public.kano_share_eligible(r.payload) then return jsonb_build_object('ok',false,'reason','unavailable'); end if;
 if p_expected is null or p_expected<1 or p_title is null or length(p_title)>4096 or p_document is null or octet_length(p_document::text)>524288
 or not public.kano_share_node_ok(p_document,null,0) or p_body is null or octet_length(p_body)>2097152 or p_plain is null or octet_length(p_plain)>2097152
 then raise exception 'Invalid shared document or limit reached' using errcode='22023'; end if;
 -- Idempotent acknowledgment when the identical edit already exists.
 if r.payload->>'title'=p_title and r.payload->'document'=p_document then
  next_head:=r.version;
 else
  if r.version<>p_expected then return jsonb_build_object('ok',false,'reason','conflict'); end if;
  next_head:=current_head+1;
  updated_time:=to_char(clock_timestamp() at time zone 'UTC','YYYY-MM-DD"T"HH24:MI:SS.MS"Z"');
  updated_payload:=r.payload||jsonb_build_object('title',p_title,'document',p_document,'body',p_body,'plain',p_plain,'updated',updated_time);
  if octet_length(updated_payload::text)>4194000 then raise exception 'Cloud record limit reached'; end if;
  select coalesce(sum(octet_length(payload::text)+octet_length(key)+64),0) into total_bytes from public.kano_sync_records where user_id=uid;
  if total_bytes-octet_length(r.payload::text)+octet_length(updated_payload::text)>16777216 then raise exception 'Cloud text limit reached'; end if;
  update public.kano_sync_records set payload=updated_payload,version=next_head where user_id=uid and key=l.note_key;
  update public.kano_sync_heads set head=next_head where user_id=uid;
 end if;
 response:=jsonb_build_object('available',true,'title',p_title,'document',p_document,'version',next_head,'permission',l.permission,'expiresAt',l.expires_at);
 return jsonb_build_object('ok',true,'note',response);
end;
$$;
revoke all on function public.kano_share_node_ok(jsonb,text,integer),public.kano_share_eligible(jsonb),
public.kano_share_invalidate(),public.kano_share_status(text),public.kano_share_list(),
public.kano_share_create(text,bigint,text,text,integer),public.kano_share_revoke(text),
public.kano_share_read(text),public.kano_share_write(text,bigint,text,jsonb,text,text) from public,anon,authenticated;
grant execute on function public.kano_share_status(text),public.kano_share_list(),
public.kano_share_create(text,bigint,text,text,integer),public.kano_share_revoke(text) to authenticated;
grant execute on function public.kano_share_read(text),public.kano_share_write(text,bigint,text,jsonb,text,text) to anon,authenticated;

-- BEGIN COMPONENT: collaboration.sql
-- Phase 6B: authenticated note-level collaboration. Apply after setup.sql and share.sql.
create table if not exists public.kano_collab_memberships (
 id uuid primary key default gen_random_uuid(),
 owner_id uuid not null references auth.users(id) on delete cascade,
 note_key text not null,
 invite_email text not null check(length(invite_email) between 3 and 254),
 member_id uuid references auth.users(id) on delete cascade,
 permission text not null check(permission in ('read','edit')),
 created_at timestamptz not null default now(),
 unique(owner_id,note_key,invite_email),
 unique(owner_id,note_key,member_id),
 foreign key(owner_id,note_key) references public.kano_sync_records(user_id,key) on delete cascade,
 check(member_id is null or member_id<>owner_id)
);
create index if not exists kano_collab_member_idx on public.kano_collab_memberships(member_id);
create index if not exists kano_collab_email_idx on public.kano_collab_memberships(invite_email) where member_id is null;
alter table public.kano_collab_memberships enable row level security;
revoke all on public.kano_collab_memberships from public,anon,authenticated;
create or replace function public.kano_collab_email()
returns text language sql volatile security definer set search_path=pg_catalog as $$
 select lower(trim(email)) from auth.users where id=auth.uid() and email_confirmed_at is not null
$$;
create or replace function public.kano_collab_permission(p_owner uuid,p_key text)
returns text language sql volatile security definer set search_path=pg_catalog as $$
 select case when public.kano_collab_email() is null then null when auth.uid()=p_owner then 'owner'
 else (select permission from public.kano_collab_memberships where owner_id=p_owner and note_key=p_key and member_id=auth.uid()) end
$$;
create or replace function public.kano_collab_invalidate()
returns trigger language plpgsql security definer set search_path=pg_catalog as $$
begin
 if new.kind='note' and not public.kano_share_eligible(new.payload) then
 delete from public.kano_collab_memberships where owner_id=new.user_id and note_key=new.key;
 end if;
 return new;
end;
$$;
drop trigger if exists kano_collab_invalidate on public.kano_sync_records;
create trigger kano_collab_invalidate after update of payload on public.kano_sync_records for each row execute function public.kano_collab_invalidate();
create or replace function public.kano_collab_inbox()
returns jsonb language plpgsql security definer set search_path=pg_catalog as $$
declare email text:=public.kano_collab_email(); uid uuid:=auth.uid(); result jsonb;
begin
 if email is null then raise exception 'Verified account required' using errcode='42501'; end if;
 select coalesce(jsonb_agg(jsonb_build_object('id',m.id,'ownerId',m.owner_id,'ownerEmail',u.email,'noteId',substring(m.note_key from 6),'title',r.payload->'title','permission',m.permission,'accepted',m.member_id is not null) order by m.created_at desc),'[]'::jsonb) into result
 from public.kano_collab_memberships m join public.kano_sync_records r on r.user_id=m.owner_id and r.key=m.note_key join auth.users u on u.id=m.owner_id
 where (m.member_id=uid or (m.member_id is null and m.invite_email=email)) and public.kano_share_eligible(r.payload);
 return result;
end;
$$;
create or replace function public.kano_collab_members(p_note_id text)
returns jsonb language plpgsql security definer set search_path=pg_catalog as $$
declare uid uuid:=auth.uid(); r public.kano_sync_records%rowtype; result jsonb;
begin
 if public.kano_collab_email() is null then raise exception 'Verified account required' using errcode='42501'; end if;
 select * into r from public.kano_sync_records where user_id=uid and key='note:'||p_note_id and kind='note';
 if not found then return jsonb_build_object('available',false); end if;
 select coalesce(jsonb_agg(jsonb_build_object('id',id,'email',invite_email,'permission',permission,'accepted',member_id is not null) order by created_at),'[]'::jsonb) into result from public.kano_collab_memberships where owner_id=uid and note_key=r.key;
 return jsonb_build_object('available',public.kano_share_eligible(r.payload),'version',r.version,'title',r.payload->'title','document',r.payload->'document','members',result);
end;
$$;
create or replace function public.kano_collab_invite(p_note_id text,p_expected bigint,p_email text,p_permission text)
returns jsonb language plpgsql security definer set search_path=pg_catalog as $$
declare uid uuid:=auth.uid(); email text:=public.kano_collab_email(); target text:=lower(trim(p_email)); r public.kano_sync_records%rowtype;
begin
 if email is null then raise exception 'Verified account required' using errcode='42501'; end if;
 if target is null or length(target)>254 or target !~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$' or target=email or coalesce(p_permission,'') not in ('read','edit') or p_expected is null then raise exception 'Invalid invitation'; end if;
 perform 1 from public.kano_sync_heads where user_id=uid for update;
 select * into r from public.kano_sync_records where user_id=uid and key='note:'||p_note_id and kind='note';
 if not found or r.version<>p_expected or not public.kano_share_eligible(r.payload) then return jsonb_build_object('ok',false,'reason','changed'); end if;
 if (select count(*) from public.kano_collab_memberships where owner_id=uid and note_key=r.key)>=20 or (select count(*) from public.kano_collab_memberships where owner_id=uid)>=200 then raise exception 'Collaboration limit reached'; end if;
 insert into public.kano_collab_memberships(owner_id,note_key,invite_email,permission) values(uid,r.key,target,p_permission) on conflict(owner_id,note_key,invite_email) do nothing;
 return jsonb_build_object('ok',true);
end;
$$;
create or replace function public.kano_collab_accept(p_id uuid)
returns jsonb language plpgsql security definer set search_path=pg_catalog as $$
declare uid uuid:=auth.uid(); email text:=public.kano_collab_email(); own uuid; m public.kano_collab_memberships%rowtype;
begin
 if email is null then raise exception 'Verified account required' using errcode='42501'; end if;
 select owner_id into own from public.kano_collab_memberships where id=p_id and invite_email=email and member_id is null and owner_id<>uid;
 if not found then return jsonb_build_object('ok',false); end if;
 perform 1 from public.kano_sync_heads where user_id=own for update;
 select * into m from public.kano_collab_memberships where id=p_id and owner_id=own and invite_email=email and member_id is null;
 if not found or not exists(select 1 from public.kano_sync_records where user_id=own and key=m.note_key and public.kano_share_eligible(payload)) then return jsonb_build_object('ok',false); end if;
 if exists(select 1 from public.kano_collab_memberships where owner_id=own and note_key=m.note_key and member_id=uid) then delete from public.kano_collab_memberships where id=p_id; return jsonb_build_object('ok',true); end if;
 update public.kano_collab_memberships set member_id=uid where id=p_id;
 return jsonb_build_object('ok',true);
end;
$$;
create or replace function public.kano_collab_role(p_id uuid,p_permission text)
returns jsonb language plpgsql security definer set search_path=pg_catalog as $$
declare uid uuid:=auth.uid();
begin
 if public.kano_collab_email() is null or coalesce(p_permission,'') not in ('read','edit') then raise exception 'Invalid permission' using errcode='42501'; end if;
 perform 1 from public.kano_sync_heads where user_id=uid for update;
 update public.kano_collab_memberships set permission=p_permission where id=p_id and owner_id=uid;
 return jsonb_build_object('ok',found);
end;
$$;
create or replace function public.kano_collab_remove(p_id uuid)
returns jsonb language plpgsql security definer set search_path=pg_catalog as $$
declare uid uuid:=auth.uid(); email text:=public.kano_collab_email(); own uuid;
begin
 if email is null then raise exception 'Verified account required' using errcode='42501'; end if;
 select owner_id into own from public.kano_collab_memberships where id=p_id and (owner_id=uid or member_id=uid or (member_id is null and invite_email=email));
 if not found then return jsonb_build_object('ok',false); end if;
 perform 1 from public.kano_sync_heads where user_id=own for update;
 delete from public.kano_collab_memberships where id=p_id and owner_id=own and (owner_id=uid or member_id=uid or (member_id is null and invite_email=email));
 return jsonb_build_object('ok',found);
end;
$$;
create or replace function public.kano_collab_read(p_owner uuid,p_note_id text,p_known bigint default null)
returns jsonb language plpgsql security definer set search_path=pg_catalog as $$
declare k text:='note:'||p_note_id; r public.kano_sync_records%rowtype; access_role text;
begin
 -- Check membership before taking another account's head lock, then recheck under it.
 if public.kano_collab_permission(p_owner,k) is null then return jsonb_build_object('available',false); end if;
 perform 1 from public.kano_sync_heads where user_id=p_owner for share;
 access_role:=public.kano_collab_permission(p_owner,k);
 select * into r from public.kano_sync_records where user_id=p_owner and key=k and kind='note';
 if access_role is null or not found or not public.kano_share_eligible(r.payload) then return jsonb_build_object('available',false); end if;
 if p_known=r.version then return jsonb_build_object('available',true,'unchanged',true,'version',r.version,'permission',access_role); end if;
 return jsonb_build_object('available',true,'title',r.payload->'title','document',r.payload->'document','version',r.version,'permission',access_role);
end;
$$;
create or replace function public.kano_collab_write(p_owner uuid,p_note_id text,p_expected bigint,p_title text,p_document jsonb,p_body text,p_plain text)
returns jsonb language plpgsql security definer set search_path=pg_catalog as $$
declare k text:='note:'||p_note_id; r public.kano_sync_records%rowtype; access_role text; current_head bigint; next_head bigint; updated_payload jsonb; total_bytes bigint;
begin
 if public.kano_collab_permission(p_owner,k) is null then return jsonb_build_object('ok',false,'reason','unavailable'); end if;
 select head into current_head from public.kano_sync_heads where user_id=p_owner for update;
 access_role:=public.kano_collab_permission(p_owner,k);
 if access_role is null then return jsonb_build_object('ok',false,'reason','unavailable'); end if;
 if access_role='read' then return jsonb_build_object('ok',false,'reason','readonly'); end if;
 select * into r from public.kano_sync_records where user_id=p_owner and key=k and kind='note';
 if not found or not public.kano_share_eligible(r.payload) then return jsonb_build_object('ok',false,'reason','unavailable'); end if;
 if p_expected is null or p_expected<1 or p_title is null or length(p_title)>4096 or p_document is null or octet_length(p_document::text)>524288 or not public.kano_share_node_ok(p_document,null,0) or p_body is null or octet_length(p_body)>2097152 or p_plain is null or octet_length(p_plain)>2097152 then raise exception 'Invalid shared document or limit reached' using errcode='22023'; end if;
 if r.payload->>'title'=p_title and r.payload->'document'=p_document then next_head:=r.version;
 else
 if r.version<>p_expected then return jsonb_build_object('ok',false,'reason','conflict'); end if;
 next_head:=current_head+1;
 updated_payload:=r.payload||jsonb_build_object('title',p_title,'document',p_document,'body',p_body,'plain',p_plain,'updated',to_char(clock_timestamp() at time zone 'UTC','YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'));
 if octet_length(updated_payload::text)>4194000 then raise exception 'Cloud record limit reached'; end if;
 select coalesce(sum(octet_length(payload::text)+octet_length(key)+64),0) into total_bytes from public.kano_sync_records where user_id=p_owner;
 if total_bytes-octet_length(r.payload::text)+octet_length(updated_payload::text)>16777216 then raise exception 'Cloud text limit reached'; end if;
 update public.kano_sync_records set payload=updated_payload,version=next_head where user_id=p_owner and key=k;
 update public.kano_sync_heads set head=next_head where user_id=p_owner;
 end if;
 return jsonb_build_object('ok',true,'note',jsonb_build_object('available',true,'title',p_title,'document',p_document,'version',next_head,'permission',access_role));
end;
$$;
revoke all on function public.kano_collab_email(),public.kano_collab_permission(uuid,text),public.kano_collab_invalidate(),public.kano_collab_inbox(),public.kano_collab_members(text),public.kano_collab_invite(text,bigint,text,text),public.kano_collab_accept(uuid),public.kano_collab_role(uuid,text),public.kano_collab_remove(uuid),public.kano_collab_read(uuid,text,bigint),public.kano_collab_write(uuid,text,bigint,text,jsonb,text,text) from public,anon,authenticated;
grant execute on function public.kano_collab_inbox(),public.kano_collab_members(text),public.kano_collab_invite(text,bigint,text,text),public.kano_collab_accept(uuid),public.kano_collab_role(uuid,text),public.kano_collab_remove(uuid),public.kano_collab_read(uuid,text,bigint),public.kano_collab_write(uuid,text,bigint,text,jsonb,text,text) to authenticated;

-- BEGIN COMPONENT: release-hardening.sql
-- Kano 1.0; apply after setup.sql, share.sql and collaboration.sql.
-- Non-destructive privilege narrowing. Run in a DEDICATED Kano project.
alter function public.kano_sync_pull(bigint) set search_path=pg_catalog;
alter function public.kano_sync_push(bigint,uuid,jsonb) set search_path=pg_catalog;
revoke all on public.kano_sync_heads,public.kano_sync_records,public.kano_sync_ops,public.kano_share_links,public.kano_collab_memberships from public,anon,authenticated;
-- Restrictive policies AND with permissive policies. Other buckets are unaffected.
-- Existing Kano owner allow policies remain necessary.
drop policy if exists kano_release_read_guard on storage.objects;
create policy kano_release_read_guard on storage.objects as restrictive for select to anon,authenticated using (
 bucket_id<>'kano-media' or ((select auth.uid()) is not null and (storage.foldername(name))[1]=(select auth.uid()::text) and name ~ '^[0-9a-f-]{36}/[0-9a-f]{64}$')
);
drop policy if exists kano_release_insert_guard on storage.objects;
create policy kano_release_insert_guard on storage.objects as restrictive for insert to anon,authenticated with check (
 bucket_id<>'kano-media' or ((select auth.uid()) is not null and (storage.foldername(name))[1]=(select auth.uid()::text) and name ~ '^[0-9a-f-]{36}/[0-9a-f]{64}$')
);
drop policy if exists kano_release_update_guard on storage.objects;
create policy kano_release_update_guard on storage.objects as restrictive for update to anon,authenticated using (bucket_id<>'kano-media') with check (bucket_id<>'kano-media');
drop policy if exists kano_release_delete_guard on storage.objects;
create policy kano_release_delete_guard on storage.objects as restrictive for delete to anon,authenticated using (bucket_id<>'kano-media');
update storage.buckets set public=false where id='kano-media';

commit;
