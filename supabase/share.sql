-- Kano Phase 4B. Apply AFTER setup.sql, in a dedicated Kano project.
-- Capability links grant one note only. No direct table grants, media sharing,
-- or public workspace access. Run live-share-smoke.cjs before production use.
begin;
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
commit;
