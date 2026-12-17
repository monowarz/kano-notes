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
