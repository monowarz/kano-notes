-- verify.sql
-- Read-only configuration inspection. Final behavioral checks require two test accounts.
select n.nspname as schema, c.relname as table_name, c.relrowsecurity as rls_enabled
from pg_class c join pg_namespace n on n.oid=c.relnamespace
where n.nspname='public' and c.relname in ('kano_sync_heads','kano_sync_records','kano_sync_ops');
select table_name,grantee,privilege_type from information_schema.role_table_grants
where table_schema='public' and table_name in ('kano_sync_heads','kano_sync_records','kano_sync_ops')
and grantee in ('anon','authenticated','PUBLIC');
select routine_name,grantee,privilege_type from information_schema.routine_privileges
where routine_schema='public' and routine_name in ('kano_sync_pull','kano_sync_push')
and grantee in ('anon','authenticated','PUBLIC');
select id,public,file_size_limit,allowed_mime_types from storage.buckets where id='kano-media';
select policyname,cmd,roles,qual,with_check from pg_policies
where schemaname='storage' and tablename='objects' and policyname in ('kano_media_insert','kano_media_read');

-- verify-share.sql
-- Read-only inspection after applying share.sql. Do not use as a substitute for live test.
select relrowsecurity from pg_class c join pg_namespace n on c.relnamespace=n.oid where n.nspname='public' and c.relname='kano_share_links';
select grantee,privilege_type from information_schema.role_table_grants where table_schema='public' and table_name='kano_share_links' and grantee in ('PUBLIC','anon','authenticated');
select routine_name,grantee,privilege_type from information_schema.routine_privileges where routine_schema='public' and routine_name like 'kano_share_%' and grantee in ('PUBLIC','anon','authenticated') order by routine_name,grantee;
select trigger_name,event_manipulation,action_timing from information_schema.triggers where event_object_schema='public' and event_object_table='kano_sync_records' and trigger_name='kano_share_invalidate';

-- verify-collaboration.sql
-- Read-only Phase 6B privilege/trigger inspection. Expected: all booleans true.
select
 to_regclass('public.kano_collab_memberships') is not null as membership_exists,
 (select relrowsecurity from pg_class where oid=to_regclass('public.kano_collab_memberships')) as rls_enabled,
 not has_table_privilege('anon','public.kano_collab_memberships','SELECT,INSERT,UPDATE,DELETE') as anon_denied,
 not has_table_privilege('authenticated','public.kano_collab_memberships','SELECT,INSERT,UPDATE,DELETE') as direct_authenticated_denied,
 exists(select 1 from pg_trigger where tgrelid='public.kano_sync_records'::regclass and tgname='kano_collab_invalidate' and tgenabled<>'D') as invalidation_enabled;
select p.proname, pg_get_function_identity_arguments(p.oid) as args, p.prosecdef as security_definer,
 not has_function_privilege('anon',p.oid,'EXECUTE') as anon_denied,
 case when p.proname in ('kano_collab_email','kano_collab_permission','kano_collab_invalidate') then not has_function_privilege('authenticated',p.oid,'EXECUTE')
 else has_function_privilege('authenticated',p.oid,'EXECUTE') end as correct_authenticated_grant
 from pg_proc p join pg_namespace n on n.oid=p.pronamespace
 where n.nspname='public' and p.proname like 'kano_collab_%' order by p.proname;
-- 11 functions expected: 3 private helpers, 8 authenticated RPCs.

-- verify-release.sql
-- Read-only inspection after all four migrations. Each expected boolean is true.
select c.relname as table_name,c.relrowsecurity as rls_enabled,
 not has_table_privilege('anon',c.oid,'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER') as anon_denied,
 not has_table_privilege('authenticated',c.oid,'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER') as direct_authenticated_denied
from pg_class c join pg_namespace n on c.relnamespace=n.oid
where n.nspname='public' and c.relname in ('kano_sync_heads','kano_sync_records','kano_sync_ops','kano_share_links','kano_collab_memberships');
select p.proname,p.prosecdef as security_definer,pg_get_function_identity_arguments(p.oid) as args,
 case when p.proname in ('kano_share_read','kano_share_write') then has_function_privilege('anon',p.oid,'EXECUTE') else not has_function_privilege('anon',p.oid,'EXECUTE') end as expected_anon_permission,
 case when p.proname in ('kano_share_node_ok','kano_share_eligible','kano_share_invalidate','kano_collab_email','kano_collab_permission','kano_collab_invalidate') then not has_function_privilege('authenticated',p.oid,'EXECUTE') else has_function_privilege('authenticated',p.oid,'EXECUTE') end as expected_authenticated_permission
from pg_proc p join pg_namespace n on p.pronamespace=n.oid where n.nspname='public' and p.proname like 'kano_%' order by p.proname;
select id,not public as private_bucket,file_size_limit,allowed_mime_types from storage.buckets where id='kano-media';
select policyname,permissive,cmd,roles,qual,with_check from pg_policies where schemaname='storage' and tablename='objects' and policyname like 'kano_%' order by policyname;
-- Expect all 4 kano_release_* guards to be RESTRICTIVE and both original owner policies to be PERMISSIVE.

