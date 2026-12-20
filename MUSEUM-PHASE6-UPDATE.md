# Kano 1.8.0 — Idea Museum Phase 6
## Public beta & release readiness

This update completes the planned release-readiness phase. It keeps your existing Kano design, Library, Studio, Spaces, connections, tables, editor, imports/exports, profiles, local-first PWA and Supabase accounts. It adds self-service email confirmation and password recovery, a private storage meter, database admission safeguards and a five-account live test. No new paid service, domain, repository, or Firebase migration. Do not open registrations to the general public until all live checks below pass.

## 1. Prepare your existing installation
1. Open Kano online, wait for **Synced & saved**, then Settings → Backup & recovery → Export backup. Save the file outside Git. Other users should also back up their own libraries.
2. In the existing Supabase project, open Authentication → Sign In / Providers (or the equivalent user signup settings). Temporarily turn **Allow new users to sign up** off. Existing accounts can still sign in. Do not delete any users or reset the database.
3. If you have applied SQL 04–07 for previous Museum phases, continue below. If not, follow the earlier included update guides in order, applying only missing migrations. Do not rerun initial setup on your live database.

## 2. Install the database guard (required)
1. Extract the 1.8.0 cumulative update ZIP into a temporary folder. In Supabase SQL Editor, choose New query, paste the complete contents of supabase/08-PUBLIC-BETA-GUARDS.sql, and Run.
2. It should return the installation success message. The migration is transactional and idempotent; if any assertion fails, STOP and share the SQL error. It checks that the existing private bucket/size/MIME guard and Storage operation helper are available. Do not remove existing RLS policies to force success.
3. Run supabase/09-VERIFY-PUBLIC-BETA.sql in a separate query. This read-only checklist should show private_bucket = true, kano_beta_media_admission as RESTRICTIVE / INSERT, RLS enabled and all direct anon/authenticated grants false on Kano private tables; anon_usage_should_be_false = false, owner_usage_should_be_true = true, anon_sync_should_be_false = false. The aggregate rows provide the actual capacity numbers, not user contents.
4. While registration remains closed, use your existing account to upload a small image, reopen on another device, and open a previously saved image. This checks real Supabase Storage operation and metadata behavior. Do not continue if any existing function breaks.

New-media admission limits: 5 MiB per object, 25 MiB / 500 objects per account, 700 MiB / 10,000 objects across the project Kano media bucket. These are deliberately conservative beta limits, not a guarantee of unlimited bandwidth or provider quota enforcement under concurrent in-flight uploads. Size may be conservatively estimated as 5 MiB when Storage preflight omits metadata. A near-cap small upload may therefore be refused. Existing files are not deleted or made inaccessible if an account exceeds the cap; only new uploads can be refused. Identical immutable blobs can be reused. PDFs and text count toward separate note-data storage, not this media meter. Deleted notes may leave immutable unreferenced media in storage; do not manually delete the bucket or its existing contents. The owner should monitor actual Supabase database, storage, and egress usage.

If the new guard blocks valid standard uploads, keep signups closed and ask for help. An emergency owner-only rollback is to run:
```sql
drop policy if exists kano_beta_media_admission on storage.objects;
```
This removes only the new beta admission restriction, NOT the older ownership/immutability/bucket guards or any data. Until fixed, keep registration closed; the new storage meter may still show beta limits while the admission guard is absent.

## 3. Update the existing GitHub repository
1. GitHub Desktop → select kano-notes → Repository → Show in Explorer.
2. Copy the CONTENTS of the extracted cumulative update ZIP into that folder, replace matching files, including .github/workflows/release.yml. Preserve .git, the existing repo, configuration and other base files. The cumulative overlay is intended for an existing Kano 1.2+ repository; for a clean source checkout use the full-source ZIP instead.
3. Commit: Kano 1.8.0 - Public Beta & Release Readiness. Push origin.
4. GitHub → Actions → Verify and deploy Kano. Wait for BOTH verify and deploy to pass. Do not bypass failing checks. The existing KANO_DEPLOY_ENABLED=true, Supabase public configuration and Cloudflare deployment secrets are unchanged. Do not put passwords, service-role keys or backups in Git.
5. Open https://kano.monowarz137.workers.dev/ and check Settings for version 1.8.0. Apply any offered update, or close and reopen after syncing. Repeat on installed PWAs; do not uninstall or clear site data.

## 4. Enable real verification and password recovery
**Important:** Supabase's built-in SMTP service is limited to authorized project-team addresses and very low throughput. It is not a general public signup mail service. See [Supabase custom SMTP](https://supabase.com/docs/guides/auth/auth-smtp). Use a suitable free SMTP provider only if its current plan and sender verification allow your users; no paid provider is required by the code, but no unlimited free mail delivery is guaranteed. If you cannot configure dependable free mail delivery, keep the beta restricted rather than disabling confirmation.

1. Keep new registrations off while arranging SMTP. In the existing project's Authentication email/SMTP settings, configure a verified sender, host, port, SMTP username and password from your chosen provider. Keep the SMTP credentials ONLY in Supabase provider settings. Do not change your portfolio hosting or DNS routing. If sender verification needs a DNS TXT record, verify the record and its scope separately.
2. In Authentication → Sign In / Providers → Email, turn **Confirm email** on. Keep email/password login enabled. Existing users remain intact. Accounts created when confirmation was disabled may not have demonstrated mailbox ownership, so audit those separately rather than resetting or silently removing them.
3. Authentication → URL Configuration: keep your existing correct Site URL (https://kano.monowarz137.workers.dev/). Do not set this to the portfolio.
4. Authentication → Email Templates → Confirm signup. Set a helpful subject (e.g. Verify your Kano email), and body:
```html
<h2>Welcome to Kano</h2>
<p>Your verification code is <strong>{{ .Token }}</strong>.</p>
<p>Enter this code in Kano. If you did not create this account, ignore this email.</p>
```
5. Email Templates → Reset password. Subject: Reset your Kano password. Body:
```html
<h2>Reset your Kano password</h2>
<p>Your reset code is <strong>{{ .Token }}</strong>.</p>
<p>Enter the code in Kano to choose a new password. If you did not request this, ignore this email.</p>
```
Use the token template, not a recovery-link-only template. Kano completes the code flow and returns to sign-in. Official [email template variables](https://supabase.com/docs/guides/auth/auth-email-templates).
6. Keep the provider's rate limits enabled. Do not enable CAPTCHA in the dashboard yet: a compatible UI challenge is not implemented in this release. Check the actual mail provider's free daily limit and delivery logs. Kano has a resend cooldown but client-side controls are not abuse protection. If suspicious signups occur, turn off new registrations immediately.
7. Briefly enable new registrations for a controlled five-person test. Use five separate actual email addresses with owner consent; do not send credentials or codes to ChatGPT. Create accounts through Kano's registration form. Check receipt and enter codes; verify that all five can log in. On one account, use Forgot password? to enter the emailed recovery code and a new password; verify old password no longer signs in and previous notes remain.
8. On each account create a note, quick card, link, table, and Space, and confirm separate libraries. On a second device, sign in as that user and verify the content. Verify that every user can use editing, offline saves, tags, search, transfers, connections, and Studio. AI drafting remains optional and only on supported hardware/browser; it is not necessary for ordinary use. Test collaboration invitations and explicit read/edit guest links with accounts that consent.
9. Keep registration disabled again until you've reviewed the test results below. There is no per-project signup cap in this code, so open registration can attract more than five users. Start with a controlled beta.

## 5. Live five-account automated acceptance test (recommended)
For a clean test, use FIVE NEW, EMPTY, verified disposable accounts, never your existing account or an account with user notes. Register them using the code flow, but do not enter the workspace through the UI after verification (the app may create default account settings). The test refuses to write if any account already has sync records or media. It writes one harmless test note per account and one tiny test image; it does not delete test records or intentionally fill storage.

On Windows, open PowerShell in the Kano repo folder, with Node 22 installed:
```powershell
npm.cmd ci
powershell -NoProfile -File .\tools\run-live-beta.ps1
```
Enter YES, the project URL, the publishable/anon key (not service_role), and the disposable account credentials when prompted. Password input is masked and used only in the test process. No Git changes or deployment occur. If your local script policy blocks it, inspect the script and run it in a PowerShell session allowed by your organization; do not disable security policy system-wide. A failed test is a launch blocker; do not reuse test accounts containing records on a rerun. For sharing and collaboration, the separate existing live-release test uses three different empty accounts and is documented in earlier setup guides.

Then verify actual physical iPhone/Android/Windows: online load and sign-in, install PWA, save note offline, restart offline and edit, reconnect and confirm sync. Test keyboard/formatting, imports/exports, images, appearance, and account switching on each. Browser emulation is not a substitute for these tests. For an app-shell update problem, https://kano.monowarz137.workers.dev/recovery.html repairs app files only; it is NOT the password reset page.

## 6. Keep the beta free and private
- Stay on the free plans, and monitor the actual provider dashboards for DB, Storage, egress, Auth, mail and Worker limits. Check after onboarding five users and weekly during beta. Do not upgrade or input billing details just to pass tests. Supabase's limits and availability may change.
- Run SQL 09 periodically. If DB size exceeds 350 MB, media approaches the admission budget, or provider usage approaches its free limit, pause signup and investigate. Rate limits and quotas are not a promise of uninterrupted hosting. Storage admission is not a full project quota or DDoS defense.
- Do not publish user data or credentials. Each library remains private by account unless an item is explicitly shared. Cloud data is not end-to-end encrypted. The app's privacy notice explains local saves, cloud sync, sharing and backups.
- For account removal requests: confirm the user's identity securely, ask the user to export a backup and revoke shares, then the project owner removes ONLY that UUID's objects through Supabase Storage API/Dashboard before deleting the Auth user (Storage ownership can block Auth deletion). Existing DB foreign-key cleanup removes their dependent records. Never delete an entire bucket. Local copies on their devices are not remotely erased; the user should remove those when ready. There is no automated account-deletion endpoint in this release. Provide a clear support/contact channel to actual beta users.
- If a deployment fails, keep the previously working release and restore it through the existing Cloudflare deployment history if needed. Do not delete database data. Recovery page only repairs cached app files. An app-version rollback does not revert the SQL migration automatically.

## Release status
Local regression and simulated account checks are documented in docs/MUSEUM-PHASE6-QA.md; actual live service, mail and physical-device verification must be completed by the owner. This is a public-beta release candidate, not proof of a production security audit.

Once all live checks pass, enable signup for the intended beta audience. Existing accounts, login and notes remain the same. No new UI or features have been removed.
