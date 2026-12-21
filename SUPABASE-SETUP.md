> **Existing Kano installations, v2.2.0:** follow [KANO-2.2-MUSEUM.md](KANO-2.2-MUSEUM.md) for the additive preview guard migration 12. Do not repeat the initial database setup below.

# Kano 1.1 | Optional cloud setup (free-tier path)

**Read this before attaching real notes.** The frontend, SQL and client integration tests are included. No real Supabase project, database execution, email sender or production security audit has been performed. A live test with disposable accounts is mandatory before relying on the cloud, sharing or collaboration. Local-only use requires none of this.

## 1. Create a dedicated project
Visit https://supabase.com/dashboard → New project, select Free, give it a name such as Kano, and choose a region close to you. Keep the database password private; it never belongs in Kano. Do not enable paid add-ons. Wait for provisioning.
As of December 17, 2026, the Free plan lists 500 MB database and 1 GB storage, and projects can pause after a week of inactivity. Check current limits at https://supabase.com/pricing. Kano additionally limits registered cloud records to 16 MiB per account and registered unique media to 100 MiB; orphan uploads and traffic can still consume quota. Monitor project usage. Provider limits can change; local saving continues without cloud.

## 2. Apply SQL and verify
If you already applied and verified the Kano 1.0 SQL in your existing project, do not recreate or reset it. Kano 1.1 uses the identical SQL schema.
1. SQL Editor → New query. Open **supabase/01-SETUP-KANO.sql** from this source directory in a plain text editor. Copy ALL contents, paste in SQL Editor, Run once. It combines baseline, sharing, collaboration and release guards in one transaction; stop on error. For an existing Kano project, back up and first validate against a separate disposable project, then use the same non-destructive setup. Never reset an existing library.
2. New query → copy all of **supabase/02-VERIFY-KANO.sql** → Run. Expect RLS true on all five Kano tables, no direct grants to public/anon/authenticated, correct RPC privileges (only kano_share_read/write exposed to anon), private kano-media bucket and both original owner storage policies plus four RESTRICTIVE release guards. All expected-true columns in the final verification should be true. The empty direct-grants result is intentional. Use individual verify files if the SQL Editor only displays the last result; inspect all checks.
3. If any check fails, stop. Do not disable RLS, make the bucket public or grant direct table access as a workaround.

## 3. Configure authentication
Authentication → enable Email/password; set Site URL to your exact published HTTPS URL (for local testing, use http://localhost:8000/ as an allowed redirect if needed). Allow only your actual redirect URLs. Keep verification enabled; confirm provider email links, then return to Kano and sign in manually.
Supabase's default sender is development-only and currently limited to project-team email addresses with strict rate limits. For private personal use, create/verify the account with the email you control on your Supabase project team. For controlled test users, you can use Authentication → Users → Add user/Create user if available, confirming only addresses you independently own/verified. Do not add guests to the project team, turn off verification for public registration, or expose admin credentials. For general signup/invitation/password recovery, configure and test an appropriate SMTP provider (free quotas may apply); this package does not supply that service or a self-service password-reset UI. Once your private users are established, consider disabling new public signups while keeping existing access. Do not open public registration without abuse and operational review.

## 4. Get client details
For integrated deployment, set these as the two GitHub Actions variables in START-HERE.md. This pre-fills them for new users/devices; only public keys are permitted.
In dashboard Connect or Settings → API Keys copy:
- Project URL: https://YOUR-PROJECT-REF.supabase.co
- Publishable key beginning sb_publishable_ (legacy anon key also accepted).
Never paste secret/service_role keys, database password, SMTP credentials or access tokens into the app or GitHub. The publishable key is intentionally client-visible; private data depends on server access policies.

## 5. Run actual cloud test BEFORE real notes
Use three DISTINCT, empty, disposable verified email/password accounts A, B, C that you control. Do not use your main Kano account. Test refuses nonempty workspaces and writes harmless test data (it does not delete anything). The complete package includes generated modules and runs on Node.js 22+ without npm install. This test checks actual Auth, idempotent sync, image hash and unauthorized media access, direct-grant denial, guest read/edit/rotation/revoke, invitations, read/edit roles, conflicts, revocation and private-note isolation. It is not a full security audit.

In Windows open PowerShell in the extracted **kano-1.0** source folder. Run these lines (prompts avoid typing passwords into command history):
```powershell
$env:KANO_PROJECT_URL = Read-Host "Supabase project HTTPS URL"
$env:KANO_PUBLIC_KEY = Read-Host "Publishable or anon key"
foreach ($s in 'A','B','C') {
  [Environment]::SetEnvironmentVariable("KANO_TEST_EMAIL_$s", (Read-Host "Disposable email $s"), "Process")
  $sec = Read-Host "Disposable password $s" -AsSecureString
  [Environment]::SetEnvironmentVariable("KANO_TEST_PASSWORD_$s", [System.Net.NetworkCredential]::new('', $sec).Password, "Process")
  Remove-Variable sec
}
$env:KANO_ALLOW_LIVE_TEST = "YES"
node tests/live-release-smoke.cjs
```
If any check fails, stop cloud activation and fix the issue; share the redacted error only. Do not rerun on now-populated accounts; create fresh disposable ones. After success close the shell to remove temporary environment variables; test accounts/media remain until you review and remove them in the dashboard. Do not delete a real account. If you cannot create three verified disposable accounts yet, use the app local-only and test offline/hosting; do not take unverified collaboration or sharing into real use.

## 6. Connect your own Kano library
Open trusted hosted HTTPS app or the normal local server (not file previews). Settings → Account & sync → Connect Supabase account. Paste project URL/public key then sign in (or create your permitted account and verify email). Review the two note counts:
- **Upload this workspace** for the first chosen workspace when cloud empty.
- **Use cloud workspace** for a new device joining an existing library; avoids copying starter sample notes.
- **Merge both workspaces** only when both have wanted notes. Conflicts may create copies.
Wait for **Synced & saved**. Verify edits, image and note link on a different profile/device. Test actual offline edits and reconnect. Appearance and local checkpoints stay device-specific. When changing origin, take a backup and transfer by sync or .kano; never assume local browser data follows the URL.

## 7. Share safely
Only synced active text-only eligible notes (no image attachments/private links) can be shared. Open Share note → Can read or Can edit with expiry. Default read; treat URL as a bearer secret. Copy before closing, remove/revoke explicitly to stop future access. Sign-out/pausing does not revoke. An edit URL allows anyone holding it to edit. Recipients can retain copies; revocation cannot erase them.
For named collaboration, owner selects Invite people to collaborate, enters verified account email in same project, chooses permission; recipient opens Settings → Account & sync → Collaborations → Accept and Open. No invitation email sent. Member can use account without attaching their library. Owner can remove/change role. Changes publish while app open online, version checked; separate block edits can merge, overlapping edits require review. Save/download local recovery drafts separately before clearing browser storage. No shared media, live cursor presence, or character-level CRDT.
Use docs/DEVICE-AND-LAUNCH-CHECKLIST.md for real device and launch gates. See docs/SYNC-PROTOCOL.md, SHARING-PROTOCOL.md and COLLABORATION.md for details.

## Official setup references
- https://supabase.com/pricing
- https://supabase.com/docs/guides/getting-started/api-keys
- https://supabase.com/docs/guides/auth/auth-smtp
- https://supabase.com/docs/guides/auth/rate-limits
- https://supabase.com/docs/guides/storage/security/access-control
- https://supabase.com/docs/reference/javascript/auth-admin-createuser (admin-only; never use a privileged key in browser)
