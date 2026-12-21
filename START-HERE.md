> **Current release: Kano 2.2.0.** Existing installations: follow [KANO-2.2-MUSEUM.md](KANO-2.2-MUSEUM.md) before deploying, including SQL migration 12 (and 11 if not already applied). The remaining document describes the earlier installation baseline.

# Kano 2.0 — Start here

For the current source package, use [MUSEUM-FINALIZATION-PHASE3-UPDATE.md](MUSEUM-FINALIZATION-PHASE3-UPDATE.md). This replaces the old setup checklist below for existing deployments. The ZIP intentionally omits built files: run npm ci and npm run build before using the local server.

---

# Kano 1.1 — One-time setup, automatic updates
December 17, 2026 · Integrated engineering release

**Use this complete package instead of the old 1.0 source.** The website address, note database, appearance, editor and features remain the same. No new database is needed; don't touch Legends or the portfolio. This deployment uses the existing Worker kano at https://kano.monowarz137.workers.dev/.

## 0. Keep your existing data
- If the previous Kano still opens, finish editing, wait for Synced & saved, and export a .kano backup from Settings → Backup & recovery. Save any shared recovery drafts separately.
- If the old app shows ERR_FAILED, don't clear website data, IndexedDB, cookies or remove the installed iPhone app while unsynced data may exist. The new release includes a repair page; use only application-file repair after deployment.
- Leave your Supabase project as it is. The SQL files are supplied for new installations or verification, not a destructive reset. If you already ran 01-SETUP-KANO.sql and 02-VERIFY-KANO.sql, there is no new SQL migration.
- Keep GitHub repository monowarz/kano-notes. If you enabled GitHub Pages for it earlier, disable/unpublish **that repo's site only**. Do not modify the monowar.eu.org portfolio repository. If a Pages deployment workflow exists in kano-notes, remove it when replacing this repo's files. Avoid enabling Cloudflare's own Git build integration simultaneously; the provided GitHub Actions workflow is the only deployment pipeline.

## 1. Set up your GitHub repository connection
Go to https://github.com/monowarz/kano-notes/settings/secrets/actions and open the **Variables** tab. Create these repository variables:

| Name | Value |
|---|---|
| KANO_SUPABASE_URL | Your existing https://PROJECT-REF.supabase.co project URL |
| KANO_SUPABASE_PUBLIC_KEY | Your existing sb_publishable_... key (legacy anon also accepted) |

Find these in your Supabase dashboard's Connect / Settings → API Keys. The build embeds only these public connection values. Do not enter email/password, database password, secret/service_role key, or access tokens. You can leave both variables absent for local-only/manual connection development.

## 2. Set up Cloudflare deployment permissions once
1. Open https://dash.cloudflare.com/ and select the same account that hosts the existing Worker **kano**.
2. Workers & Pages → kano. Confirm its public URL is https://kano.monowarz137.workers.dev/. Copy the account ID from the account/Worker overview.
3. Cloudflare API Tokens → Create Token → Edit Cloudflare Workers template. Restrict resources to this account, and to the existing Kano Worker if granular scope is available. Use a dedicated token, not Global API Key. Review permissions and create the token. Copy it privately.
4. On GitHub repo kano-notes → Settings → Secrets and variables → Actions → **Secrets** tab, add:

| Name | Value |
|---|---|
| CLOUDFLARE_ACCOUNT_ID | Your Cloudflare account ID |
| CLOUDFLARE_API_TOKEN | The dedicated Cloudflare token |

5. Variables tab: add **KANO_DEPLOY_ENABLED** with value **true** when you're ready for pushes to main to deploy. Until then CI tests only. Keep the token in GitHub Actions Secrets. Never commit it or paste it in chat.

Official setup: https://developers.cloudflare.com/workers/ci-cd/external-cicd/github-actions/

## 3. Put the complete maintained source into GitHub
Use GitHub Desktop (easiest) or your existing Git CLI.

1. Click the GitHub repo's green Code button → Open with GitHub Desktop; or Desktop → File → Clone Repository → monowarz/kano-notes. Choose a normal local folder.
2. Extract this ZIP. The top-level **kano-notes/** folder is the complete source project.
3. Open the cloned repository folder. Make sure it is **kano-notes**, not your portfolio. Replace the old website-only files with the contents of the new **kano-notes/** folder. **Do not delete the cloned repository's .git directory.** Copy hidden folders/files too, particularly .github/ and .gitignore. Do not copy an extra enclosing kano-notes folder into the clone. If a .github folder existed, replace the obsolete Pages workflow with .github/workflows/release.yml.
4. In GitHub Desktop, review changes. The repository root now contains package.json, package-lock.json, wrangler.jsonc, src/, tools/, pwa/, tests/, supabase/, .github/, START-HERE.md. The supplied .gitignore excludes generated dist/previews/ and node_modules from Git. It also ignores backups/secrets; never add any manually.
5. Commit to main: "Kano 1.1 — integrated release architecture". Push origin.
6. On GitHub click Actions → **Verify and deploy Kano**. A push runs type checking, dependency advisory check, build, artifact verification, all tests, then deployment only if KANO_DEPLOY_ENABLED is true. It uses the exact tested build. Existing project name is kano; same URL and origin. The post-deploy job verifies actual Cloudflare bytes, security headers and cold offline launch.
7. If you pushed before enabling deploy, go to Actions → Verify and deploy Kano → Run workflow → main. Wait for both verify and deploy jobs to turn green. If a test or audit fails, inspect the log rather than disabling safety tests. A failed post-deploy check means do not use sensitive data; inspect Cloudflare deployment details and use a known-good previous version if needed. The old broken initial release is not a known-good rollback target.

**After this one-time setup, updates = edit source, commit and push.** No manual upload, Python build, repeated dashboard setup or extra GitHub repository. Do not upload source to Cloudflare directly; only the output dist is deployed.

### Alternative immediate repair (if GitHub integration is not ready)
Use the **prebuilt dist/** folder included in this ZIP and deploy to the same existing Worker (the prebuilt release has no project URL or key configured, so fresh devices use manual setup). With Node 22+ installed, open a terminal in the extracted kano-notes project folder:
```powershell
npx wrangler@4.175.0 login
npx wrangler@4.175.0 deploy --config wrangler.jsonc
```
Review the account and existing Worker name kano. Do not deploy a different project or reset bindings. This is a fallback; the GitHub Actions path is recommended so future deployments always run tests. If you want prefilled connection details via local CLI, set the two public environment variables, run npm ci and npm run verify before deploying.

## 4. Repair your previous installation safely
Once the new production deployment has passed its checks:
1. Close all open Kano browser tabs and installed app windows.
2. Reopen https://kano.monowarz137.workers.dev/ online and wait for the new worker. If it opens normally, go to Settings → Install & offline → Check for updates → Apply ready update if shown. Wait for Ready offline; the app should display Kano 1.1.
3. If it still shows ERR_FAILED, open **https://kano.monowarz137.workers.dev/recovery.html** in the same browser profile. This is a separate page that is not served by the old app shell cache. Click Repair application files. Close other Kano tabs, then Return to Kano. It only unregisters Kano's worker and removes Kano's app files; it does not touch notes, local settings, account credentials or drafts.
4. On iPhone, force-close Kano from the app switcher and reopen online. A Safari tab and Home Screen app can have separate storage contexts: repairing the Safari context may not repair the installed context. If needed try reopening again after the new deployment. Do not uninstall until you've confirmed all synced notes and any local-only notes/drafts are backed up. If the installed app is still inaccessible and unsynced data may exist, stop and ask for recovery assistance instead of clearing Safari or deleting data.
5. Make a harmless note, test reload and actual airplane-mode close/reopen. Confirm it syncs after reconnecting. Do not rely on width simulation alone.

## 5. Connect and install on new devices
- Your existing Supabase account works; sign in, don't create a duplicate account. Once GitHub public variables are configured, project URL and key are prefilled. If the cloud has the real library choose Use cloud workspace. Upload this workspace only for the first deliberate upload to an empty cloud.
- iPhone Safari → Share → Add to Home Screen → Open as Web App if available. Android Chrome menu → Install app. Windows Chrome/Edge → Install page as app. Stay on the same trusted HTTPS origin. Each installation has its own local storage and uses the same cloud account for sync. Wait for Ready offline.
- For ordinary sign-up retain verified email confirmation. Supabase's default SMTP is limited; use your own eligible email initially, and set up proper SMTP before allowing broader public registration. See SUPABASE-SETUP.md.
- Before important notes: run live Supabase test with three separate empty verified accounts. The test is opt-in, uses no primary account and writes harmless data. Then follow docs/DEVICE-AND-LAUNCH-CHECKLIST.md, including actual physical device and screen-reader tests.

## 6. Use / develop without deployment
Node 22+ installed. In the extracted source directory, `node serve.cjs` serves the already built application at http://localhost:8000/ without any npm install (or double-click Start-Kano-Windows.bat). If you'd like to modify code:
```powershell
npm ci
npm run verify
npm start
```
Verify executes type checking, a fresh production build, artifact hashes and all automated tests. For a local demo with no real cloud: run node start-sync-demo.cjs, visit http://127.0.0.1:8001/, use invented data only. Desktop/mobile preview HTML files are in previews/; they are actual local editor previews, not deployable PWA files.

## 7. Cost and boundaries
All code is supplied, and no paid development service or native store membership is required. Cloudflare Static Assets hosting + GitHub Actions public repo + Supabase Free is a free-tier path. Firebase Cloud Storage currently requires Blaze billing, hence no backend migration for Kano. Free plans impose quota, email and pause limits; public apps need security/abuse, legal/privacy, email recovery, uptime and operational review. The release was not published to your account by the developer; actual live Cloudflare and Supabase verification require your setup. See docs/ARCHITECTURE.md and docs/QA-STATUS.md. Do not claim this is an independently audited public production service.
