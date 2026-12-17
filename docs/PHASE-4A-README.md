# Kano | Phase 4A — accounts & local-first sync
Version 4.0.0

The approved Phase 3 offline writing interface continues unchanged. Phase 4A adds optional account connection, private per-account cloud sync, conflict-safe reconciliation, local pause/resume, media transfer, and an offline-first durable sync outbox. No paid dependency, subscription or API key from an external paid service is required. A real Supabase project has NOT been created or configured for you. See SUPABASE-SETUP.md for activation and limitations.

## 1. Choose a test route

### Standalone desktop and mobile previews
Open the separately delivered Kano-Phase-4A-Preview.html or Kano-Phase-4A-Mobile-Preview.html. These are actual offline-capable local editors with the new Account & sync settings. A standalone HTML preview intentionally does not connect to cloud accounts; use the hosted build or local server. The mobile preview embeds the actual responsive app at 360/390/430 px, not native phone emulation. Test with sample notes.

### Test actual syncing without a cloud project (recommended)
1. Extract the entire source ZIP. Node.js 22+ is recommended; no npm downloads are needed to run the already built app.
2. Double-click Start-Kano-Sync-Demo.bat on Windows, or run **node start-sync-demo.cjs**. Keep the server window open.
3. Visit **http://127.0.0.1:8001/** on Chrome. This address is intentionally different from the normal local workspace.
4. Settings → Account & sync → Try local sync demo. Create a made-up test email address and password of at least eight characters. Do NOT use your real account password or important personal notes.
5. Review the empty cloud, then Upload this workspace → confirm Connect & sync. Wait for Synced & saved.
6. Open the same URL in a separate Chrome profile (or an incognito window). Ordinary tabs share one local database and are not independent devices. In the second profile choose Try local sync demo → Sign in with the same invented credentials → Use cloud workspace.
7. Edit a note in one profile, return to reading, and use Settings → Account & sync → Sync now in the other. To simulate offline changes, use Chrome DevTools → Network → Offline separately in each profile. Re-enable the connection and wait for acknowledged sync. Also try editing the same note offline in both profiles: a conflict copy appears in the library.

The demo is a loopback-only, in-memory HTTP contract emulator. It uses real client HTTP requests with separate authenticated test accounts and private media access, but it is NOT Supabase or a secure production backend. Its remote data and sessions disappear when the process exits. Your browser's local demo notes may still remain. Never use this server for sensitive or real cloud data.

### Normal Windows local app and website
For the prebuilt local PWA, double-click Start-Kano-Windows.bat (Python 3 required), or run python start-local.py. Keep the normal URL **http://localhost:8000/** to preserve earlier local data. This launcher does not provide the demo backend; connect to your configured HTTPS Supabase project instead.

For the website, extract Kano-Phase-4A-Web.zip into a trusted static HTTPS host such as a dedicated GitHub Pages project. The deployable ZIP has only static app assets, no notes, passwords, or SQL credentials. Configure the Supabase project separately. Once loaded, Settings → Install & offline verifies the app cache; the browser can offer installation (Safari on iOS, Chrome on Android, Chrome/Edge desktop). Use the same account on each installed or web app. First successful secure load is required. Never upload backups or real credentials to a public repository.

## 2. Upgrade without losing data
The IndexedDB name (kano-workspace-v2) is retained. Phase 4A adds schema version 3 tables sync and auth, leaving notes, media, local checkpoints and recovery unchanged. Close other Kano tabs and stop the old server first, then serve Phase 4A at the exact same origin and port. The Phase 3/2 upgrade path is automated. A file preview, a different port, a different hostname, another profile, and an installed mobile browser may have different local storage. Use Phase 3's .kano backup to transfer if the previous and new origins differ. The .kano backup format stays compatible; it does not include access tokens, refresh tokens, account config, cloud cursors, or the pending outbox.

## 3. What sync means

- **Local first:** typing saves through the IndexedDB transaction queue; network is never required to write. Even if a provider is down, your local saved notes remain available.
- **Optional:** sign in, review local/cloud note counts, explicitly upload, use cloud (with local recovery point), or merge. Nothing is uploaded before connection consent. Connecting to a different account always requires a fresh choice.
- **Private remote workspace:** Supabase Auth identity scopes every server record and immutable media object to the signed-in user. The client accepts only HTTPS Supabase project URLs and publishable/legacy anon keys (or the explicit localhost demo).
- **What syncs:** notes and structured formatting, favorites, archives/trash, spaces, tag registry and colors, and referenced static images or GIFs including poster. Appearance (theme, accent, font, text size, sidebar, sort), current selection, local version checkpoints, recovery points and in-session undo history remain device-specific. Local backups are independent of accounts.
- **Automatic:** local changes trigger a check around 1.1 seconds after the durable save; active app also checks on focus/reconnect and around every 45 seconds. It sends changed records, not repeated wholesale backup uploads. An idle confirmed local revision with no remote delta avoids rebuilding the local document index. No background execution guarantee after the OS closes the app.
- **Acknowledgment:** Saved locally · sync pending, syncing, offline, paused, updates waiting, sign in again, or sync needs attention describe actual state. Synced & saved appears only after accepted remote operation/consistent delta check and local transaction success. Device network availability alone does not imply sync.
- **Reconciliation:** compare durable remote base to local and newly pulled changes, combine changes to distinct notes/fields, merge tag membership by additions/removals, and preserve both versions on overlapping title/content or note metadata edits. The cloud note keeps its original ID; the other revision becomes a deterministic conflict copy (in the library, not Trash). Concurrent edits of the same tag color/space metadata use the cloud value, and Kano notifies of such a resolution. No live co-editing or character-level CRDT in Phase 4A. Finish reading mode before receiving remote note changes; outgoing sync can happen while editing if no remote content needs applying.
- **Outbox:** persist exact batch ID and pending records in the same database before network push. Server uses atomic head compare-and-swap and operation receipts; a lost acknowledgment safely retries the same operation. Batches put dependencies before notes. The last 256 accepted operations are retained for deduplication; much older retries still use three-way reconciliation.
- **Media:** immutable path user-id / SHA-256, byte verification and original MIME, size and decoded dimensions. Downloaded referenced images are committed atomically with notes. Only changed asset descriptors trigger uploads. Media is not fetched if the local copy already has matching bytes. Private bucket, no overwrite/deletion by client.
- **Safe restoration:** pause cloud sync (or sign out) before restoring a .kano backup or undoing a replacement. Restoring resets the sync baseline and requires explicit reconnection. This prevents accidental cloud deletion. Cloud sync never hard-deletes notes, so merging can reintroduce archived/trash records or notes absent from an older backup. Single recovery point is kept for explicit cloud replacement.
- **Pause/sign-out:** pauses stop cloud requests while local creation remains available. Sign-out clears local credentials, retains saved local notes, and attempts server session revocation. A shared browser profile is not a private vault; sign-out does not erase local notes. Re-authenticate to resume an existing connection; a different account needs explicit connection.

## 4. No-cost limits and privacy
Use a dedicated Supabase Free project (see setup instructions). Initial app-level cloud cap: 16 MiB total record data and 100 MiB registered unique image/poster bytes per account. Max individual record 4 MiB, batches up to 200 records or 8 MiB. Local media cap remains 100 MiB. These deliberately modest limits protect personal usage; they are not a guarantee against all provider quota use. Uploaded media is immutable and cloud orphan cleanup is not implemented yet, so unreferenced or failed-upload objects can still consume provider storage. Review usage in the dashboard. Stay on the Free plan; no billing API, automatic upgrade, or paid service is configured. Free setup can be paused or restricted by provider policies.

Cloud data is account-private with database/storage access policies, **not end-to-end encrypted**. Local data, .kano backups and local authentication tokens are stored by the browser (not app-level encrypted). Use a trusted, dedicated origin, keep it free of unrelated scripts/apps, and keep portable private backups. An email confirmation flow depends on Auth provider setup; the built-in SMTP is limited to permitted team addresses. For personal use create your own verified user first, then disable public registration if desired; public signup needs appropriate SMTP configuration.

## 5. Developer verification

    npm ci
    npm run check
    npm run build
    npm test
    npm run test:browser
    npm run test:pwa
    npm run test:standalone
    npm run test:sync

Node 22+ / Python 3. Browser tests use Playwright Core and headless Chromium; set KANO_CHROMIUM if needed. No live Supabase credentials are needed for automated tests. All browser tests use isolated profiles and the sync suite uses the loopback contract emulator. **Production Supabase SQL/RLS and real-device testing still need verification against your project.** An opt-in live integration script, tests/live-supabase-smoke.cjs, is supplied for two empty disposable accounts; see SUPABASE-SETUP.md.

Source structure: src/core/repository.ts (Dexie schema and transactional apply), sync-types.ts, sync-records.ts (canonical records, validation, merge, media), sync-engine.ts (durable heads/deltas/outbox), cloud.ts (auth & HTTPS RPC/storage transport), src/app.js (account and save status UI), supabase/setup.sql (RLS and transactional RPC), start-sync-demo.cjs (temporary demo server).

## Next phase
Phase 4B — secure per-note read/edit sharing, revocation and explicit permissions. No sharing links yet. Phase 5 will implement DOCX and richer interoperable exports. Collaboration/live co-editing follows after security and sync verification. Physical iPhone/Android/Windows, browser-specific keyboards and installed-app storage remain unverified.
