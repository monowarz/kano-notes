# Kano Phase 6B | Connect your real cloud for $0
Version 6.1.0 · December 17, 2026

## Phase 6B: verified account collaboration migration

Do not activate on a real note library before testing against a dedicated empty test project. SQL has not been executed against live Supabase here. The emulator is a contract test, not a security certification.

1. Apply the baseline and link migrations in order (see below): `supabase/setup.sql`, then `supabase/share.sql`. Do not reset a working existing project.
2. Apply `supabase/collaboration.sql` in SQL Editor as database administrator. It adds a membership table, three internal functions, eight authenticated RPCs, and a note-invalidation trigger. The app needs no service-role key and no direct grants.
3. Run `supabase/verify-collaboration.sql`. Inspect every boolean. Expect 11 matching functions and correct privilege checks. A failure means stop, not relax security. Supabase Auth must have email verification enabled for public registration.
4. Create THREE separate EMPTY disposable verified test accounts A, B and C. Keep previous live-test users separate because each test inserts harmless notes.
5. On Windows PowerShell, set the environment variables already listed in this guide for A/B, and additionally `$env:KANO_TEST_EMAIL_C = "your-third-test-email"` and `$env:KANO_TEST_PASSWORD_C = "your-third-test-password"`. Set `$env:KANO_ALLOW_LIVE_TEST = "YES"` only for disposable test accounts. Run `npm ci`, `npm run build`, then `node tests/live-collaboration-smoke.cjs`. Do not share credentials in screenshots or source code. Stop if any assertion fails.
6. Review the test’s specific permission checks, then run the two-profile manual test in START-HERE. Back up real data before applying a verified migration to the actual project. Update all clients to 6.1.0 before testing collaboration.

The owner invites an email address without checking whether that account exists. Recipient must sign in with a verified email in the same project to accept; thereafter the grant is bound to account UUID. Owner email and note title appear in the scoped inbox. No invitation email is sent. Members do not need to attach their private library; only the owner needs synced eligible writing. Roles/removal are checked by the server with the same owner-head lock as personal sync. Sign-out does not revoke membership. Offline archive, trash or addition of private attachments/links invalidates memberships only once the server receives that change. Explicit online removal is the immediate action. Never assume remote copies disappear.

Document updates use compare-and-swap plus conservative 3-way merge in the foreground. Unchanged polling responses carry only version/permission; hidden tabs stop polling. There are no cursor-presence broadcasts, comments, attachment sharing, or CRDT operations. Free quotas apply; monitor them. Drafts are browser-local (not included in .kano), scoped to the project/account, not encrypted, and must be exported separately for backup. Use separate browser profiles with people you do not trust.

## Phase 4B update: sharing is intentionally a separate migration

**Do not run the sharing migration against valuable production data yet.** The prior sync backend and the new sharing SQL have not been exercised on a live Supabase instance in this development environment. The supplied loopback demo checks the contract, not actual PostgreSQL or RLS.

1. For a new project, follow the Phase 4A baseline below and run `supabase/setup.sql`. Existing Phase 4A projects retain data and need not recreate the database.
2. Run the read-only `supabase/verify.sql` and `tests/live-supabase-smoke.cjs` with two empty disposable accounts to verify baseline isolation. Do not use your main account.
3. In a dedicated **test** project, apply `supabase/share.sql` and `supabase/verify-share.sql`. The only anonymous RPCs should be `kano_share_read` and `kano_share_write`; owner create, status, list and revoke require authenticated access. Direct table access and helper RPC execute are denied.
4. Use another pair of **empty** disposable test accounts. Set the same environment variables as below and run `node tests/live-share-smoke.cjs` after `npm ci` and `npm run build`. The script inserts two disposable text notes, creates and rotates temporary links, checks cross-account isolation, validates rich writing, and revokes links. Delete test data through the Dashboard afterwards.
5. Once baseline and sharing verification have passed and you have reviewed policy grants, back up your workspace and apply the migration to your actual project's SQL editor. Upload the prebuilt Web ZIP to a stable HTTPS origin. Keep the origin unchanged for local data access.
6. Sign in and connect your local workspace, wait for **Synced & saved**, open a text-only note and tap its link icon. Default is Can read and 7-day expiry. An edit link explicitly grants anyone holding the URL permission to edit title and formatted content. Copy the link before closing the dialog. To stop access, tap Revoke or replace the link.
7. Validate live links in a wholly separate browser profile. In Settings → Account & sync → Shared links, review/revoke links for all your notes. A paused sync or sign-out does NOT revoke links. Trashing, archiving, or adding media revokes the link when the corresponding change is synced, not while the owner is offline.

**Limits and deployment:** The guest uses a 256-bit random secret in the URL fragment (sent in POST bodies, not URL query parameters) and a public project key, not a user's auth token. Only a SHA-256 hash is stored by the server. The fragment can remain in browser history, clipboard and forwarded messages; treat it as a password. Access is not end-to-end encrypted. Recipients may retain content they read or download; revocation only prevents future server access. Guest drafts are not silently copied into IndexedDB and are not durable after closing a tab. Use Download draft before leaving. Shared content is text-only (maximum 512 KiB JSON, 4,096-character title, 32 nesting levels); attachments are private and a note containing media cannot be shared in this release. One active link per note, 100 per account, expiry options 1/7/30 days. Public link mode has no public search, named invitations, comments, cursor presence, or character-level concurrent editing. Named account invitations are provided separately by Phase 6B. Rate limiting/abuse controls must be evaluated before a public launch; sharing endpoints use the hosted database quota. Do not publish sensitive data during testing.

## Baseline account and synchronization setup


The app and SQL are supplied; no project was created, SQL was not executed against a live Supabase database, and no real account credentials have been requested or used. Complete the steps below using your own dedicated project before using real notes. The loopback demo tests the client/server contract without a real cloud account. This guide is for personal testing, not public production sign-up.

## 1. Create a dedicated Free project
Visit https://supabase.com/dashboard and create a new project on the **Free** plan. Keep the project dedicated to Kano. Save its database password securely for administration; the app never needs that password. Do not enable a paid plan, custom domain, or any paid add-on.

Current Free plan information (checked December 17, 2026, https://supabase.com/pricing): 500 MB database, 1 GB file storage, 5 GB egress and 5 GB cached egress, subject to provider limits; Free projects can pause after a week of inactivity. Kano also restricts total registered cloud records to 16 MiB and unique referenced/stored descriptors to 100 MiB per account. Orphan blob uploads may use extra storage. If the provider restricts cloud usage, Kano continues saving locally. No automatic upgrade. Monitor your project usage regularly.

## 2. Initialize the private backend
In your project dashboard, open **SQL Editor → New query**. From the extracted source project, open **supabase/setup.sql**, copy the complete contents into SQL Editor, and run them in the dedicated project. This is a transaction. If it errors, stop, copy the error message (not keys/passwords) and fix before continuing.

What it creates:
- Kano sync head, record and operation receipt tables.
- Row Level Security (RLS) enabled; anon/authenticated roles have no direct table access.
- Two authenticated-only RPCs deriving user identity from auth.uid(), never from user-supplied account IDs. Head lock and compare-and-swap prevent concurrent overwrites. Receipts make retries idempotent.
- Private kano-media bucket, file MIME and size restrictions, authenticated owner-folder read/insert policies. No client update/delete policy.
- Per-user record and registered unique media caps. No sharing/collaboration policies are added in Phase 4A.

Run **supabase/verify.sql** as a read-only dashboard inspection. Expect three tables with RLS true, zero direct table grants for anon/authenticated/PUBLIC, execute grants for authenticated (not anon/PUBLIC), a nonpublic bucket, and owner-folder read/insert policies. This is not a substitute for actual two-account behavior tests (see section 6). Avoid adding broad storage or table policies; they could weaken the isolation. Do not run destructive resets on a project with notes.

## 3. Configure Auth
In Authentication settings, ensure Email/password is enabled. Set Site URL to your trusted hosted Kano URL (or the normal local server URL if testing); add only your own valid redirect URLs. Keep email verification enabled for public sign-up. Kano deliberately does not consume confirmation-link tokens automatically; confirm the email in the provider flow, then sign in manually.

Important free-tier limitation: Supabase's built-in email sender is for development and, by current documentation, restricts delivery to project-team email addresses and imposes strict rate limits. For a personal project, use the email you registered with for your Supabase organization, create your verified user, then optionally disable new signups. Alternatively, if the dashboard offers a direct verified-user creation control, create your own test user there. Do not disable email confirmation for a public application just to bypass delivery limitations. A real public signup/recovery workflow requires correctly configured SMTP and verification; no SMTP service was configured here.

Official docs:
- https://supabase.com/docs/guides/auth/auth-smtp
- https://supabase.com/docs/guides/auth/rate-limits
- https://supabase.com/docs/guides/getting-started/api-keys
- https://supabase.com/docs/guides/storage/security/access-control

## 4. Connect Kano
Open the project's Connect or API settings. Copy:
1. Project URL in the form https://your-project-ref.supabase.co
2. **Publishable key** (starts with sb_publishable_) or legacy **anon** JWT key.

Never enter the secret key, service_role key, database password, SMTP password or management access token into Kano. The UI rejects nonpublishable keys. A publishable key is designed for clients, but private data must still be protected by the supplied access policies.

Open a hosted HTTPS Kano web build (or the normal source launcher at http://localhost:8000/).
Go to Settings → Account & sync → Connect Supabase account. Enter the URL, publishable key and your email/password. Choose Create account if it is your own permitted address and not yet registered; verify the email, then sign in. If sign-up email delivery is blocked, check Supabase Auth rather than repeatedly retrying.

The app displays the local and remote note counts:
- **Upload this workspace**: empty cloud. Explicitly confirms uploading local data.
- **Use cloud workspace**: pull your existing cloud onto this device, preserving old local notes in a recovery point; recommended when joining from a new device with sample notes.
- **Merge both workspaces**: preserve both sets; overlapping differences may produce conflict copies. Use when both have real notes that you want to keep.

Wait for Synced & saved. Verify a change on the second browser or device before relying on cloud storage. On each new device, enter the same public project connection and sign in with your account. Use cloud workspace to avoid merging fresh sample notes with actual notes.

## 5. Install everywhere (no app-store fee)
Deploy the contents of Kano-Phase-6B-Web.zip to a static HTTPS host you trust, e.g. GitHub Pages in a dedicated public repository. Upload the app assets only, not SQL admin secrets, .kano backups or real notes. Enable HTTPS. A different origin is a different browser database; a different browser profile/device has independent local data.

- iPhone/iPad: Safari → Share → Add to Home Screen, Open as Web App if shown.
- Android: Chrome menu → Install app or Add to Home screen if available.
- Windows: Chrome or Edge install option if offered.
- Web: just open the hosted URL.

Wait for Settings → Install & offline → Ready offline on each device before disconnecting. Authentication is optional and network is unnecessary for local writing. Cloud sync occurs when the app is open, connected and authenticated. Appearance and local checkpoint history are device-specific.

## 6. Two-account live verification (strongly recommended)
The automated UI tests used a real loopback HTTP contract emulator, not a live Postgres/Supabase deployment. Validate production SQL and actual policy behavior before putting important notes there.

The included **tests/live-supabase-smoke.cjs** is an opt-in check that requires TWO EMPTY DISPOSABLE test accounts in your dedicated project. Do not use your personal accounts. The script refuses nonempty workspaces, writes a harmless test note and a small test image, retries an operation ID, checks block on unauthorized reads, and leaves only disposable test data. Run npm ci and npm run build if generated modules are missing; the source archive already contains generated modules. Set environment variables privately in a temporary shell, never in project source:
- KANO_ALLOW_LIVE_TEST=YES (explicit opt-in)
- KANO_PROJECT_URL
- KANO_PUBLIC_KEY
- KANO_TEST_EMAIL_A
- KANO_TEST_PASSWORD_A
- KANO_TEST_EMAIL_B
- KANO_TEST_PASSWORD_B

Run:
    node tests/live-supabase-smoke.cjs

This script expects both verified disposable accounts to exist. It tests actual sign-in, private upload, CAS push, idempotent ack, deltas, media bytes, separate account isolation, anonymous RPC denial, direct table denial. Clean up the disposable account's media from the dashboard before deleting the test users (deletion is an admin operation; check exactly which account you are deleting). Remove test environment variables when finished. Do not share passwords with the assistant or commit them. If any check fails, stop and fix the setup before using real data.

## 7. Troubleshooting
- Saved locally · offline: network/provider unavailable; changes remain local and retry later. Open Kano and wait; on Free, paused project may need resuming in dashboard.
- Sync needs attention: open Account & sync for the actual error. Verify SQL ran fully, project URL/key, quota, RLS and media policies. No need to clear local storage.
- Updates waiting: return to reading mode to allow remote edits to apply safely. New local edits are still saved.
- Sign in again: session expired/revoked. Sign in with same account. No destructive reset.
- After restore: pause or sign out before .kano restore; it resets baseline and requires explicit review/reconnection. Do not merge if you intend the replacement to delete old cloud records; this release never hard-deletes remote notes.
- Storage cap: review unused local images and keep backups. Remote blobs are immutable; orphan cloud media cleanup is a later security-reviewed feature. Do not manually delete objects referenced by notes.
- Another tab changed workspace: close other Kano tabs, export any unsaved important changes, reload and retry. Separate profiles are required for independent device testing.

Cloud data is protected by account policies but not end-to-end encrypted. Browser profile data and tokens are not encrypted by Kano. Sign-out leaves local notes. Backups contain private data and should be stored securely. Never confuse a synchronized copy with a complete backup.


## Phase 6A compatibility
No extra migration is required for private internal note links. They are stored in the existing private structured document. The existing sharing validator excludes unknown/private formatting; notes with private internal links are ineligible for public guest share links and any active share is revoked after the linked revision syncs. Earlier copies on the guest browser cannot be recalled. Update all connected devices to Phase 6A or later before using the new mark. Test this in your dedicated live project before real notes.
