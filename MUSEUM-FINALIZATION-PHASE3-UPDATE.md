# Kano 2.0 — Idea Museum
**Finalization phase 3 of 3 · December 21, 2026**

This is the complete 2.0 release candidate, not another app or database. Kano remains your local-first Idea Museum, with K-notes for focused writing. Your existing account, notes, IDs, tags, spaces, connections, tables, sources, share permissions, settings, and deployment origin remain in place. No additional paid dependency, hosting service, domain or API key is introduced in 2.0.

## 1. Update your existing deployment

If you have already deployed 1.10.0 successfully, use the 2.0 update ZIP. The full source ZIP is for a clean checkout, recovery or independent review; do not replace your .git folder or create another hosting project.

1. Open the existing Kano at https://kano.monowarz137.workers.dev/. Finish editing on each device. Wait for **Synced & saved** and export a complete .kano backup from Settings → Backup & recovery. Keep backups outside your repository. Do not delete website data or uninstall a PWA with unsynced work.
2. Confirm that SQL migrations 01–08 and 10 have been applied to the **existing Kano** Supabase project. If 1.10.0 was deployed following its guide, no SQL changes are needed for 2.0. If migration 10 was skipped, run the full `supabase/10-SOURCE-PREVIEWS.sql` once in the existing Supabase SQL Editor; the expected result is **Kano 1.10 source preview guard ready**. Migration 09 is a read-only audit and should pass before inviting users. Do not repeat initial setup or reset a production database. If you are coming from a substantially older version, apply only missing migrations according to the included earlier guides first.
3. In GitHub Desktop select **monowarz/kano-notes**. Fetch origin, then Pull origin if offered. Make sure your local changes are committed or backed up. Open Repository → Show in Explorer.
4. Extract **Kano-2.0.0-Finalization-Update.zip** into a temporary folder. Copy the *contents* into the cloned repository root (where package.json, src and .github already live). Replace matching files. Do not delete the .git directory. Do not copy a ZIP into the repository or create an extra enclosing folder.
5. GitHub Desktop: review changes (no backups, passwords, secrets or .env files), commit to main with summary **Kano 2.0.0 - Idea Museum Finalization**, then Push origin.
6. GitHub → Actions → **Verify and deploy Kano**. Keep your existing repository variables/secrets unchanged. `KANO_DEPLOY_ENABLED` should be the repository variable with value `true` only when you intend to deploy. The existing live site stays separate from the portfolio.
7. Wait for the **verify** and **deploy** jobs to pass. Verify runs npm ci, production advisory audit, lock check, TypeScript, build, artifact hashing, unit tests and all browser suites. Deploy downloads the exact verified artifact and checks the hosted HTTPS bytes, security headers and offline reopening. Dependabot runs are not the main deployment. If a gate fails, inspect the specific red step rather than bypassing it.
8. Open https://kano.monowarz137.workers.dev/. In Settings → Install & offline, confirm version 2.0.0 and **Ready offline**. If an update is waiting, save work on every open Kano tab/device first, then apply the ready update. Close/reopen installed PWAs normally. Do not clear data.

No change to the portfolio repository, DNS, existing Worker, Supabase project, OAuth/SMTP settings or public config variables is needed solely for 2.0.

## 2. What changed in finalization

- **Fast Library.** Cached derived search text (not a second copy of the saved database), reused short-date formatters, one sorting key per item, a single pass for navigation counts, bounded card excerpts and 80-item initial batches. Full note content is still searchable and exportable. A visible result is never discarded because its excerpt is shorter.
- **Media.** Local image thumbnails are read as they approach the viewport, at most three concurrent requests, with a bounded 32-entry/20 MiB thumbnail cache. Remote thumbnails are also viewport-driven. Original media is unaffected. Preview errors fall back to source labels/icons. Remote thumbnails and streamed videos require network access.
- **Keyboard and touch.** Focus survives collection rerenders, menu dismissal and dialog return when practical. Skip to workspace targets the visible gallery, reader or Studio. Mobile card menu targets are 44px with a reserved type-label row; 320px phones use one column. Facets and source actions have larger tap areas. Source detail expansion adjusts with the viewport. Reduced-motion preferences reduce decorative movement. Notes remain editable/selectable while app chrome is not accidental text selection.
- **Offline update safety.** A new service worker stores its exact verified release before becoming available; the previous coherent shell is retained for old tabs' fingerprinted JS/CSS/font requests only. An incomplete or corrupt new cache cannot replace the active app. Old navigations are not served by the prior cache. This supplements rather than replaces local-first data persistence and backups.
- **Release discipline.** Exact locked runtime dependencies retained, explicit CI audit remains, automated performance, responsive, thumbnail loading, keyboard and upgrade regressions added. Source preview retry avoids unsupported URLs (which could previously be rescheduled indefinitely). No new SQL migration.

## 3. Check the preview and actual devices

The separate Desktop and Mobile Preview HTML files use sample local data only. They do not sign into your production accounts. The Mobile Preview simulates mobile widths; it is not proof of Safari on a physical iPhone. For the real verification:
- Windows: Edge/Chrome, web and installed PWA. Open, edit, close/reopen offline, reconnect and verify sync.
- iPhone: Safari → Share → Add to Home Screen; on supported Safari versions choose Open as Web App if shown. Open the added app, sign in, allow local workspace to finish opening, check Install & offline, create an offline note in airplane mode, fully close and reopen, then reconnect and check sync on Windows. Keep work backed up; iOS can evict browser storage.
- Android: Chrome → Install app or Add to Home screen (menu wording varies). Repeat offline edit, reopen, sync and touch checks.
- Keyboard: on a phone edit a multi-paragraph document with the keyboard open, use formatting/undo and ensure caret remains visible. Inspect landscape and portrait, source reflection, file picker, tags, right-click/long-press and bulk operations.
- Desktop: test Tab, Shift+Tab, Escape, Shift+F10, touchpad/right-click, browser back, reduced motion and zoom.
- Accessibility: VoiceOver on iOS and NVDA/Narrator on Windows; ensure headings, save status, dialogs, item menus and forms announce correctly. Automated tests do not certify WCAG compliance.

## 4. Five-account launch gate (must pass before inviting people)

Code and local demo support five separate accounts and cross-device private workspaces. The real Supabase instance is not accessible to the local test environment. Production readiness is conditional on the following, not an unconditional claim based on a green build.

1. Keep general registration closed during preflight if it has not already been validated. In your existing Supabase project, inspect Auth email/password, email confirmation, redirect URLs, and storage/database usage. Do not disable email verification for a public service merely to get around mail limits.
2. Supabase's built-in SMTP is intended for limited test mail and does not deliver to arbitrary external users by default. Public self-service registration and password reset require working email delivery. Follow https://supabase.com/docs/guides/auth/auth-smtp and your existing email setup. Choose a free sender/service only if the actual current plan supports your users and verified sender. No unlimited free email, storage, egress or inference is promised. Test actual verification and password reset mail.
3. Use five **new empty disposable accounts** under your control for the live smoke. They must have distinct emails and passwords. Never supply real private user credentials to a test runner. Provision them in Supabase for the restricted test or through Kano registration during a controlled signup window. If using administrator-created accounts, this tests data isolation but does not test public signup mail.
4. After the GitHub verification/deployment, open PowerShell in the repository. If dependencies are not installed, run:
   ```powershell
   npm ci
   ```
   Run the included live test:
   ```powershell
   powershell -NoProfile -ExecutionPolicy Bypass -File .\tools\run-live-beta.ps1
   ```
   The script prompts for your Supabase public project URL and publishable/anon key (NOT service_role), then five email/password pairs. It requests explicit confirmation and checks that all five are empty before writing harmless tests. It performs live sync, asset access and private authorization checks. Passwords are entered through masked prompts and not added to Git. It leaves test data in those disposable workspaces; do not use your main accounts.
5. Independently sign into each account using the live website. For each, create a document, card, source, image/PDF, table and nested Space; tag and connect items. Verify the same content in a second independent browser/device. Confirm other accounts cannot see it unless explicitly shared, and test viewer/editor sharing only with intended people. Export and offline-reopen at least one account. Sign out and sign into another account on the same device to check there is no data leakage.
6. Inspect Supabase storage/database and Worker usage. The existing 1.8 beta safeguards allow up to 5 MiB per media object, 25 MiB / 500 media objects per account, and 700 MiB / 10,000 objects across Kano’s media bucket, subject to actual aggregate provider quotas and conservative admission checks. Five accounts at the media cap would total 125 MiB before other users and overhead. Text/PDF data, egress, database and email have separate limits. Confirm remaining capacity supports five actual users. Delete **only** the disposable test accounts/data by your documented admin procedure if desired; never empty the production database.
7. Open registration only after both actual signup/recovery and the private five-account checks pass. Start with your five users before unrestricted public access. Ask each to independently perform capture, search, connect, write, export and offline reopen. Record confusing steps and real-device bugs. This qualitative usability test has not been simulated as five human participants.

## 5. Recovery and rollback

If a live check fails, keep registration restricted. Keep the last working version and real data. If the deployment itself is bad, use the existing repository's revert workflow: in GitHub Desktop locate the 2.0 release commit, revert it (preserve your .git history) and push the revert to the existing main branch. Wait for the verified prior source to deploy. Alternatively use the previous tested deployment through your existing Cloudflare rollback procedure. Recheck the live website before inviting users. SQL 10 is additive; do not undo it or reset tables merely to roll back the UI. Previous clients may omit some metadata that they cannot display.

If only application cache files are corrupt, use the recovery page at https://kano.monowarz137.workers.dev/recovery.html for application-file repair. Do not delete IndexedDB/local workspace data, remove accounts, clear all site data or restore over current files without a backup. Server-side rollback cannot recover unbacked unsynced local changes.

## 6. Local development

Use Node 22, already used by the workflow. The source archives intentionally do not include node_modules, private config, dist or built demo modules; CI generates them.
```powershell
npm ci
npm run verify
npm start
```
Visit http://localhost:8000/. For a local account/sync demo with fictitious data after building, run `node start-sync-demo.cjs`. The standalone HTML previews can be opened without installing dependencies, but production deployment must use the built artifact.

## Scope and caveats

The 2.0 package preserves the established Kano identity and system rather than replicating Eden's proprietary UI. No change to the tool stack: modular code, TypeScript core, Tiptap, Dexie/IndexedDB, Supabase Auth/Postgres/Storage, Cloudflare Worker/PWA and GitHub Actions. No standalone native App Store or Play Store build; installation is PWA. No universal external-link preview/transcript access, hidden paywall scraping, guaranteed external provider video playback, always-available device AI, or real-time collaboration for every item type. Local AI remains optional where supported; deterministic connections and prompts work without it. Desktop/mobile/tablet browser regressions, local five-account demo, mock provider endpoints and dependency advisories are tested; physical devices, live deployment/config, real SMTP, real-world core web vitals and five-human user testing remain production acceptance gates. Read the accompanying QA report for exact evidence.
