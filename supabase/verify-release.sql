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
