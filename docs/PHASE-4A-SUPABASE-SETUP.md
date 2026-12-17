# Kano Phase 4A | Connect your real cloud for $0
Version 4.0.0 · December 17, 2026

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
Deploy the contents of Kano-Phase-4A-Web.zip to a static HTTPS host you trust, e.g. GitHub Pages in a dedicated public repository. Upload the app assets only, not SQL admin secrets, .kano backups or real notes. Enable HTTPS. A different origin is a different browser database; a different browser profile/device has independent local data.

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
