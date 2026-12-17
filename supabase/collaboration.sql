-- Phase 6B: authenticated note-level collaboration. Apply after setup.sql and share.sql.
begin;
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
commit;
