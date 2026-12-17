-- Kano 1.0; apply after setup.sql, share.sql and collaboration.sql.
-- Non-destructive privilege narrowing. Run in a DEDICATED Kano project.
begin;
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
