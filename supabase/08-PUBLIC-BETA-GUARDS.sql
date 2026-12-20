-- Kano 1.8.0: small-public-beta admission guards. Apply AFTER 01,03..07.
-- ADDITIVE: no records deleted/rewritten, no bucket opened, no new table privileges.
-- Requires current Supabase Storage operation-aware RLS helpers. If absent, STOP.
-- Regular direct image uploads only. The guard counts actual stored objects, including
-- profile photos, unreferenced uploads and old files. Treat capacity as an admission
-- estimate (provider may have in-flight uploads, storage overhead or other buckets).
begin;
do $$
begin
 if to_regprocedure('storage.allow_only_operation(text)') is null then
  raise exception 'Current Supabase Storage operation helper is required; do not open public signup';
 end if;
 if not exists(select 1 from storage.buckets where id='kano-media' and not public and file_size_limit<=5242880
  and allowed_mime_types is not null and allowed_mime_types <@ array['image/png','image/jpeg','image/webp','image/gif']::text[]
  and array['image/png','image/jpeg','image/webp','image/gif']::text[] <@ allowed_mime_types) then
  raise exception 'Kano private media bucket configuration is missing or unsafe';
 end if;
 if not exists(select 1 from pg_policies where schemaname='storage' and tablename='objects' and policyname='kano_release_insert_guard' and permissive='RESTRICTIVE') then
  raise exception 'Apply 01-SETUP-KANO.sql release guards before this migration';
 end if;
end $$;
-- Actual size on committed Storage rows; conservatively reserve 5 MiB for missing
-- or unexpected size metadata. For admission probes prefer size/contentLength.
create or replace function public.kano_beta_media_bytes(p_metadata jsonb)
returns bigint language sql immutable set search_path=pg_catalog as $$
 select case when coalesce(p_metadata->>'size',p_metadata->>'contentLength','') ~ '^[0-9]{1,15}$'
  then greatest(1,coalesce(p_metadata->>'size',p_metadata->>'contentLength')::bigint)
  else 5242880 end
$$;
revoke all on function public.kano_beta_media_bytes(jsonb) from public,anon,authenticated;
create or replace function public.kano_beta_media_can_insert(p_name text,p_metadata jsonb)
returns boolean language plpgsql volatile security definer set search_path=pg_catalog as $$
declare uid uuid:=auth.uid(); incoming bigint; total_bytes numeric; own_bytes numeric; total_count bigint; own_count bigint;
begin
 if uid is null or p_name is null or p_name !~ ('^'||uid::text||'/[0-9a-f]{64}$') then return false; end if;
 incoming:=public.kano_beta_media_bytes(p_metadata);
 if incoming>5242880 or (p_metadata->>'mimetype' is not null and p_metadata->>'mimetype' not in ('image/png','image/jpeg','image/webp','image/gif')) then return false; end if;
 -- Serialize admission checks when the Storage service holds the transaction.
 -- This is not a replacement for monitoring actual provider usage and in-flight uploads.
 perform pg_advisory_xact_lock(1581001,1800);
 select coalesce(sum(public.kano_beta_media_bytes(metadata)),0),count(*),
  coalesce(sum(public.kano_beta_media_bytes(metadata)) filter (where split_part(name,'/',1)=uid::text),0),
  count(*) filter (where split_part(name,'/',1)=uid::text)
 into total_bytes,total_count,own_bytes,own_count
 from storage.objects where bucket_id='kano-media';
 -- Existing users over the cap keep all reads and existing records; only future
 -- new object admission is refused. No auto-delete or cleanup of orphaned files.
 return own_bytes+incoming<=26214400 and own_count<500 and total_bytes+incoming<=734003200 and total_count<10000;
end $$;
revoke all on function public.kano_beta_media_can_insert(text,jsonb) from public,anon,authenticated;
grant execute on function public.kano_beta_media_can_insert(text,jsonb) to authenticated;
-- Forbid signed upload URL minting, copy/move/resumable operations for this bucket.
-- Existing user-only path RLS and immutable update/delete guards still apply.
drop policy if exists kano_beta_media_admission on storage.objects;
create policy kano_beta_media_admission on storage.objects as restrictive for insert to authenticated with check (
 case when bucket_id='kano-media' then
   storage.allow_only_operation('storage.object.upload') and public.kano_beta_media_can_insert(name,metadata)
 else true end
);
-- Return only the caller's consumption plus a coarse global availability flag.
-- Does not expose object names, account IDs, totals for other accounts or credentials.
create or replace function public.kano_beta_storage_usage()
returns jsonb language plpgsql stable security definer set search_path=pg_catalog as $$
declare uid uuid:=auth.uid(); total_bytes numeric; own_bytes numeric; total_count bigint; own_count bigint;
begin
 if uid is null then raise exception 'Authentication required' using errcode='42501'; end if;
 select coalesce(sum(public.kano_beta_media_bytes(metadata)),0),count(*),
  coalesce(sum(public.kano_beta_media_bytes(metadata)) filter (where split_part(name,'/',1)=uid::text),0),
  count(*) filter (where split_part(name,'/',1)=uid::text)
 into total_bytes,total_count,own_bytes,own_count from storage.objects where bucket_id='kano-media';
 -- Leave exact byte counts only per caller; no global/account enumeration.
 return jsonb_build_object('usedBytes',own_bytes,'maxBytes',26214400,'objects',own_count,'maxObjects',500,
 'available',own_bytes<26214400 and own_count<500 and total_bytes<734003200 and total_count<10000);
end $$;
revoke all on function public.kano_beta_storage_usage() from public,anon,authenticated;
grant execute on function public.kano_beta_storage_usage() to authenticated;
commit;
select 'Kano 1.8 public-beta admission guards installed. Run 09 verification and the live Storage test before opening registration.' as result;
