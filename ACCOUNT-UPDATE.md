# Kano 1.1.1 — Accounts
## Install over the existing 1.1 source
This is a **source update**, not a new repository and not a database reset.
1. Back up any important existing notes (Settings → Backup & recovery). Keep account credentials private.
2. Open GitHub Desktop, select monowarz/kano-notes, main branch. Fetch origin / Pull origin to keep the fixes made on GitHub.
3. Extract Kano-1.1.1-Accounts-Update.zip. Copy the contents of its kano-notes folder directly into your existing cloned repository. **Merge and replace the matching files; do not delete other files or the .git directory.** Include .github/ if shown. The package preserves the previous deployment delay/retry and fixes page.goto in the live test.
4. Commit "Kano 1.1.1 — Account-first experience" and Push origin.
5. In GitHub Actions wait for Verify and deploy Kano, both verify and deploy green. The live test now checks the unauthenticated production gate, app file integrity, security headers and offline gate. It does not sign into a real account.
6. Open https://kano.monowarz137.workers.dev/ online. If the old version is shown, Settings → Install & offline → Check for updates → Apply ready update. Do not delete your old installation or clear storage for an update.
7. If you already have a logged-in, cloud-connected Kano 1.1 account, its workspace is carried forward; sign out and sign in if you want to test the new login screen. Otherwise select Create account, fill name, birth date, preset avatar, email and password. Confirm email if requested, then sign in. Your new account starts without sample notes.
8. Tap your avatar in the sidebar (or Settings → Account & sync → Edit your profile). Choose an illustrated avatar or upload a custom JPEG, PNG or WebP (input up to 8 MB; resized to 256 × 256 and stored as a small JPEG). Name, birth date, preset avatar, and chosen photo are private profile data. Verify your same login on another device.
9. Create a harmless note, check sync on another device, edit offline, reopen and reconnect. Sign out, test the login screen again. A new sign-in needs internet; existing signed-in devices remain usable offline. Avoid signing out while unsynced if you need those changes on another device.

## No new infrastructure
Uses the existing Supabase Auth, cloud workspace RPCs and private kano-media bucket with per-account paths. No SQL changes; existing GitHub variables and secrets stay unchanged. No new fees or paid plan needed within existing quotas. Do not enter the project URL or key on the login screen.
- Supabase Auth's default email sender can send mail only to the project team's addresses. Test with your eligible email first. Keep confirmation enabled; configure a suitable SMTP provider before wider registration. See https://supabase.com/docs/guides/auth/auth-smtp.
- Profile information is in the user's own Supabase Auth metadata (never used as roles or authorization); photo is stored privately under the signed-in user's existing media path. No permission rules were loosened. Photo versions are immutable under existing rules, so replacing a photo does not delete the previous cloud object. Photo upload/replacement uses the existing storage quota.
- Notes, spaces, tags, referenced media and profile are shared across devices. Appearance, onboarding, undo and local note version history remain device-specific. Workspace backups do not include credentials/profile. Profile editing needs connectivity.
- The sign-in gate and owner-specific IndexedDB workspaces prevent ordinary UI access to other accounts. This is not device-level encryption: someone with access to the browser's developer tools or user profile can inspect locally cached data. Use separate OS/browser profiles on shared devices.

## Existing notes
A previously cloud-bound workspace is associated with its original Supabase identity and retained. Device-only/unbound data is not silently merged or uploaded. If legacy notes exist, Export previous local workspace is offered on the sign-in screen (or after signing in with the matching old identity via the profile screen). Keep this .kano backup; import or restore deliberately via the account's Backup & recovery settings, review before reconnecting, and do not overwrite cloud data inadvertently.

## Test locally
Use the full 1.1 source plus this patch: npm ci; npm run verify. Run node start-sync-demo.cjs and open http://127.0.0.1:8001/?account-demo=1 to test account-first mode locally with invented credentials only. The normal local unconfigured build and standalone editor preview stay account-optional for testing. Guest shared links continue to open outside the login gate.
