-- Read-only inspection after applying share.sql. Do not use as a substitute for live test.
select relrowsecurity from pg_class c join pg_namespace n on c.relnamespace=n.oid where n.nspname='public' and c.relname='kano_share_links';
select grantee,privilege_type from information_schema.role_table_grants where table_schema='public' and table_name='kano_share_links' and grantee in ('PUBLIC','anon','authenticated');
select routine_name,grantee,privilege_type from information_schema.routine_privileges where routine_schema='public' and routine_name like 'kano_share_%' and grantee in ('PUBLIC','anon','authenticated') order by routine_name,grantee;
select trigger_name,event_manipulation,action_timing from information_schema.triggers where event_object_schema='public' and event_object_table='kano_sync_records' and trigger_name='kano_share_invalidate';
