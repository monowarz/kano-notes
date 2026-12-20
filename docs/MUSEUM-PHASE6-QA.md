# Kano 1.8.0 — Phase 6 QA / release candidate
Date: 2026-12-20

## Completed local tests
- TypeScript type check, release build, artifact integrity check, locked dependency resolution (offline dry-run), 152 / 152 unit tests.
- All 18 earlier browser/integration suites and the new public-beta suite passed. The PWA test initially encountered a timing race when the reloaded HTML title appeared before the JS global was defined; the wait now checks for the global safely. Its full retest passed 22 checks. No PWA runtime behavior was weakened.
- Five isolated new accounts using a simulated backend each registered, confirmed email with a numeric code, signed in, created a private card and synced. Wrong verification or recovery codes rejected; resend throttled; offline recovery blocked; mismatched passwords rejected without consuming the code; recovery sign-in returned to login; old password rejected; new password restored access to the same private card; used recovery code rejected; mobile layout and browser runtime checked.
- Media usage and admission: simulated own usage, other user isolation, immutable re-use at capacity, unreferenced objects counted, bad signatures refused, another account still allowed.
- SQL 08 executed twice on a local PostgreSQL-compatible PGlite database fixture: operation and user ownership guards, sizes/types, unchanged other buckets, existing over-cap object reads, new-write refusal, separate account admission, aggregate budget and anon RPC refusal. The test stubs Supabase storage and auth schemas/operations; it does not certify the managed Storage service or real concurrent uploads. Optional fixture: KANO_PGLITE_MODULE points to an installed PGlite CommonJS entry; test command node tests/beta-policy-fixture.cjs. This is not a new application dependency.
- Five-account live verification script and updated public-host checks are supplied but not executed in this environment. Production GitHub/Cloudflare deployment, real mail sending/OTP, RLS/Storage semantics, actual iOS/Android/Windows devices, load testing, free-plan quotas and external penetration testing are not verified here.
- Current workflow action versions are retained to avoid untested major-version deployment changes; GitHub may still report Node deprecation warnings. Checkout credentials no longer persist; verified artifacts retained seven days. GitHub's production audit and deployment gates still execute. No production secrets or active session tokens are required by these local checks.
- Standalone desktop/mobile previews are offline review tools, not a real account service. The source and local demo account server expose the new auth flows; actual deployment needs the email settings in the guide.

## Required live acceptance gates
See MUSEUM-PHASE6-UPDATE.md. Keep public signup closed until the owner confirms:
1. Backup/export; existing project SQL 08 & 09; real Storage read/write.
2. Existing accounts and new five separate verified accounts, email recovery, previous-password rejection.
3. Deployed artifact hash, HTTPS security headers, offline cold boot, repair page.
4. Five-account private data and private file isolation; sharing/revocation and collaborators limited to permitted note; actual devices and offline reconnect.
5. Monitor free-plan usage and mail deliverability; owner-supported privacy and deletion process.

No public rollout, database mutation, real account creation, external AI API, paid service, or separate portfolio deployment was performed for this release.
