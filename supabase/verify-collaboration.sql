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
