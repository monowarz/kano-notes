-- Operator-only read-only verification. Run in Supabase SQL Editor.
-- No tokens, e-mail addresses, object paths or user content in output.
begin read only;
select not public as private_bucket, file_size_limit, allowed_mime_types from storage.buckets where id='kano-media';
select policyname,permissive,cmd,roles from pg_policies where schemaname='storage' and tablename='objects' and policyname like 'kano_%' order by policyname;
select relname,relrowsecurity, has_table_privilege('anon',oid,'SELECT,INSERT,UPDATE,DELETE') as anon_direct_access,
 has_table_privilege('authenticated',oid,'SELECT,INSERT,UPDATE,DELETE') as signed_in_direct_access
 from pg_class where relnamespace='public'::regnamespace and relname in ('kano_sync_heads','kano_sync_records','kano_sync_ops','kano_share_links','kano_collab_memberships');
select has_function_privilege('anon','public.kano_beta_storage_usage()','EXECUTE') as anon_usage_should_be_false,
 has_function_privilege('authenticated','public.kano_beta_storage_usage()','EXECUTE') as owner_usage_should_be_true,
 has_function_privilege('anon','public.kano_sync_pull(bigint)','EXECUTE') as anon_sync_should_be_false;
select count(*) as objects,coalesce(sum(public.kano_beta_media_bytes(metadata)),0) as kano_estimated_storage_bytes,
 734003200 as admission_budget_bytes from storage.objects where bucket_id='kano-media';
select pg_database_size(current_database()) as actual_database_bytes, 350000000 as pause_new_signup_review_threshold_bytes;
select count(*) as registered_users,count(*) filter (where email_confirmed_at is not null) as confirmed_users from auth.users;
select count(*) as rows,coalesce(sum(octet_length(payload::text)+octet_length(key)+64),0) as logical_note_bytes from public.kano_sync_records;
commit;
