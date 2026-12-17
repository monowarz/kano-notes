# Kano | Phase 6B — write together
Version 6.1.0

This is a complete cumulative build, not a patch. Everything from prior phases remains: offline-first editor, tags, optional sync and sharing, Word and Markdown portability. Phase 6A adds private internal note links, derived backlinks, local related suggestions and a focused connection map. Phase 6B adds verified-account invitations, read/edit member roles, near-live shared writing, and recoverable unpublished drafts. Begin with START-HERE.md. See docs/CONNECTIONS.md and docs/INTEROPERABILITY.md. No paid dependency, subscription or API key from an external paid service is required. A real Supabase project has NOT been created or configured for you. See SUPABASE-SETUP.md for activation and limitations.

## 1. Choose a test route

### Standalone desktop and mobile previews
Open the separately delivered Kano-Phase-6B-Preview.html or Kano-Phase-6B-Mobile-Preview.html. These are actual offline-capable local editors with Account & sync and the Share note dialog. A standalone HTML preview intentionally does not connect to cloud accounts; use the hosted build or local server. The mobile preview embeds the actual responsive app at 360/390/430 px, not native phone emulation. Test with sample notes.

### Test actual syncing without a cloud project (recommended)
1. Extract the entire source ZIP. Node.js 22+ is recommended; no npm downloads are needed to run the already built app.
2. Double-click Start-Kano-Sync-Demo.bat on Windows, or run **node start-sync-demo.cjs**. Keep the server window open.
3. Visit **http://127.0.0.1:8001/** on Chrome. This address is intentionally different from the normal local workspace.
4. Settings → Account & sync → Try local sync demo. Create a made-up test email address and password of at least eight characters. Do NOT use your real account password or important personal notes.
5. Review the empty cloud, then Upload this workspace → confirm Connect & sync. Wait for Synced & saved.
6. Open the same URL in a separate Chrome profile (or an incognito window). Ordinary tabs share one local database and are not independent devices. In the second profile choose Try local sync demo → Sign in with the same invented credentials → Use cloud workspace.
7. Edit a note in one profile, return to reading, and use Settings → Account & sync → Sync now in the other. To simulate offline changes, use Chrome DevTools → Network → Offline separately in each profile. Re-enable the connection and wait for acknowledged sync. Also try editing the same note offline in both profiles: a conflict copy appears in the library.

The demo is a loopback-only, in-memory HTTP contract emulator. It uses real client HTTP requests with separate authenticated test accounts and private media access, but it is NOT Supabase or a secure production backend. Its remote data and sessions disappear when the process exits. Your browser's local demo notes may still remain. Never use this server for sensitive or real cloud data.

### Try collaborating without a cloud project
1. Run the same local sync demo. In profile A, attach an invented account and create a synced text-only note.
2. In profile B, create a DIFFERENT invented account on the same demo project. You may close the workspace attachment review: accepting invitations does not require uploading private notes.
3. In A, open Share note → Invite people to collaborate. Enter B’s email, choose Can read or Can edit, then Invite.
4. In B, open Settings → Account & sync → Collaborations, find the invitation from A, Accept, then Open. A opens the same note via Open shared writing.
5. Editing begins only after tapping the pencil. Try typing in different paragraphs. After a short idle period local drafts publish automatically; the other active session receives the update. If you both change the same paragraph offline, a review preserves both versions.
6. Remove access or switch the member’s role from A. Verify B stops reading/writing after its next online check. Reconnect an offline recipient to test revocation. Local recovery drafts can be exported independently.

The local demo does not send email, and neither does the real invitation flow. You must tell people to open Kano with the same project and verified account. The shared editor uses version-checked foreground polling, not a character-level CRDT. See docs/COLLABORATION.md for limitations and QA.

### Try sharing without a cloud project
1. Follow the local demo steps above. Create a text-only note and return to reading; wait for **Synced & saved**.
2. Tap Share note (the connected-dot icon) in the note toolbar. Select Can read or Can edit, select expiry (7 days is default), confirm and create the link.
3. Copy the URL before closing the dialog. Open it in another browser profile. For the edit link, tap Edit note, edit title and formatted body, and tap Save changes. The owner receives the change via Sync now or normal polling.
4. For conflicting edits, open two separate guest windows, start edits on both, save one then the other. The stale draft will remain in the second tab, with Download draft and Load latest controls. It does not overwrite the newer version.
5. Revoke or replace the link from the share dialog, or Settings → Account & sync → Shared links. A guest refresh detects revocation, and subsequent server writes cannot succeed.

**Demo only:** loopback links work only on the same running local demo server. No anonymous public deployment has been performed.

### Normal Windows local app and website
For the prebuilt local PWA, double-click Start-Kano-Windows.bat (Python 3 required), or run python start-local.py. Keep the normal URL **http://localhost:8000/** to preserve earlier local data. This launcher does not provide the demo backend; connect to your configured HTTPS Supabase project instead.

For the website, extract Kano-Phase-6B-Web.zip into a trusted static HTTPS host such as a dedicated GitHub Pages project. The deployable ZIP has only static app assets, no notes, passwords, or SQL credentials. Configure the Supabase project separately. Once loaded, Settings → Install & offline verifies the app cache; the browser can offer installation (Safari on iOS, Chrome on Android, Chrome/Edge desktop). Use the same account on each installed or web app. First successful secure load is required. Never upload backups or real credentials to a public repository.

## Phase 5: note portability

- Import notes: use the sidebar or Settings; select .md, .markdown, .txt, .docx or ZIP files. Batch imports, ZIP files and files with formatting warnings show review before creating copies.
- Per-note More menu: Export Markdown, Export Word (.docx), or Export note + images (.zip).
- Settings → Export notes: choose active notes, all notes, or current space when applicable; export Markdown + original stored images or one Word document per note.
- Formats are parsed/generated entirely in the browser, even offline. Tables and advanced Word layout are simplified; .kano backup remains the lossless workspace transfer format. Limits and compatibility are in docs/INTEROPERABILITY.md.

## 2. Upgrade without losing data
The IndexedDB name (kano-workspace-v2) is retained. Phase 4A added schema version 3 tables sync and auth; Phase 6B retains that schema, leaving notes, media, local checkpoints and recovery unchanged. Close other Kano tabs and stop the old server first, then serve Phase 6B at the exact same origin and port. The Phase 3/2 upgrade path is automated. A file preview, a different port, a different hostname, another profile, and an installed mobile browser may have different local storage. Use Phase 3's .kano backup to transfer if the previous and new origins differ. The .kano backup format stays compatible with prior backups; backups with new private note links require Phase 6A or later. Update all connected devices before creating private links. Backups do not include access tokens, refresh tokens, account config, cloud cursors, pending outbox, or local collaboration recovery drafts. Export unpublished collaboration drafts separately.

## 3. What sync means

- **Local first:** typing saves through the IndexedDB transaction queue; network is never required to write. Even if a provider is down, your local saved notes remain available.
- **Optional:** sign in, review local/cloud note counts, explicitly upload, use cloud (with local recovery point), or merge. Nothing is uploaded before connection consent. Connecting to a different account always requires a fresh choice.
- **Private remote workspace:** Supabase Auth identity scopes every server record and immutable media object to the signed-in user. The client accepts only HTTPS Supabase project URLs and publishable/legacy anon keys (or the explicit localhost demo).
- **What syncs:** notes and structured formatting, favorites, archives/trash, spaces, tag registry and colors, and referenced static images or GIFs including poster. Stable internal link marks live inside note content; derived backlinks and related suggestions do not sync separately. Appearance (theme, accent, font, text size, sidebar, sort), current selection, local version checkpoints, recovery points and in-session undo history remain device-specific. Local backups are independent of accounts.
- **Automatic:** local changes trigger a check around 1.1 seconds after the durable save; active app also checks on focus/reconnect and around every 45 seconds. It sends changed records, not repeated wholesale backup uploads. An idle confirmed local revision with no remote delta avoids rebuilding the local document index. No background execution guarantee after the OS closes the app.
- **Acknowledgment:** Saved locally · sync pending, syncing, offline, paused, updates waiting, sign in again, or sync needs attention describe actual state. Synced & saved appears only after accepted remote operation/consistent delta check and local transaction success. Device network availability alone does not imply sync.
- **Reconciliation:** compare durable remote base to local and newly pulled changes, combine changes to distinct notes/fields, merge tag membership by additions/removals, and preserve both versions on overlapping title/content or note metadata edits. The cloud note keeps its original ID; the other revision becomes a deterministic conflict copy (in the library, not Trash). Concurrent edits of the same tag color/space metadata use the cloud value, and Kano notifies of such a resolution. No live co-editing or character-level CRDT yet. Finish reading mode before receiving remote note changes; outgoing sync can happen while editing if no remote content needs applying.
- **Outbox:** persist exact batch ID and pending records in the same database before network push. Server uses atomic head compare-and-swap and operation receipts; a lost acknowledgment safely retries the same operation. Batches put dependencies before notes. The last 256 accepted operations are retained for deduplication; much older retries still use three-way reconciliation.
- **Media:** immutable path user-id / SHA-256, byte verification and original MIME, size and decoded dimensions. Downloaded referenced images are committed atomically with notes. Only changed asset descriptors trigger uploads. Media is not fetched if the local copy already has matching bytes. Private bucket, no overwrite/deletion by client.
- **Safe restoration:** pause cloud sync (or sign out) before restoring a .kano backup or undoing a replacement. Restoring resets the sync baseline and requires explicit reconnection. This prevents accidental cloud deletion. Cloud sync never hard-deletes notes, so merging can reintroduce archived/trash records or notes absent from an older backup. Single recovery point is kept for explicit cloud replacement.
- **Pause/sign-out:** pauses stop automatic sync requests while local creation remains available. Explicit share management is still available online. Pausing or signing out does not revoke active links. Sign-out clears local credentials, retains saved local notes, and attempts server session revocation. A shared browser profile is not a private vault; sign-out does not erase local notes. Re-authenticate to resume an existing connection; a different account needs explicit connection.

## 4. Sharing decisions and limitations
- One active link per note; a replacement revokes the old capability. 1/7/30-day expiry choices, default 7 days. Maximum 100 active links per account. Only a random capability hash is stored remotely; copy the raw URL immediately after creation.
- Anyone holding a valid URL can read or edit according to its permission. Guest RPCs never receive account access tokens, return only title/document/note version/permission/expiry, and write only title and formatted writing plus projections and update time. This is link-based collaboration, not an invitation or authenticated membership system.
- Guest writing needs internet and explicit Save changes. Drafts remain in the open tab and can download as Markdown; they do not become part of the guest's personal workspace. Revision checks reject stale drafts; retrying identical saved content is idempotent.
- Active notes containing images/GIFs or private internal note links cannot be shared. Text document size max 512 KiB, title max 4,096 characters and nested structure max 32 levels; server validation can impose stricter representation sizes. Attachments, tags and spaces never become public.
- Synced archive, trash, or media/invalid content insertion revokes the link; offline local changes cannot revoke until acknowledged. Use explicit online revocation for immediate server-side disable. Existing content may have been downloaded or copied and is not remotely erased.
- Raw link URLs can remain in browser history or clipboard. Share privately; no end-to-end encryption, recipient identity, public discovery, full CRDT, or production abuse protections.
- Supabase sharing is a separate optional migration in supabase/share.sql; **verify against a live dedicated project before enabling it for important notes**. The demo does not execute actual SQL/RLS.

## 5. No-cost limits and privacy
Use a dedicated Supabase Free project (see setup instructions). Initial app-level cloud cap: 16 MiB total record data and 100 MiB registered unique image/poster bytes per account. Max individual record 4 MiB, batches up to 200 records or 8 MiB. Local media cap remains 100 MiB. These deliberately modest limits protect personal usage; they are not a guarantee against all provider quota use. Uploaded media is immutable and cloud orphan cleanup is not implemented yet, so unreferenced or failed-upload objects can still consume provider storage. Review usage in the dashboard. Stay on the Free plan; no billing API, automatic upgrade, or paid service is configured. Free setup can be paused or restricted by provider policies.

Cloud data is account-private with database/storage access policies, **not end-to-end encrypted**. Local data, .kano backups and local authentication tokens are stored by the browser (not app-level encrypted). Use a trusted, dedicated origin, keep it free of unrelated scripts/apps, and keep portable private backups. An email confirmation flow depends on Auth provider setup; the built-in SMTP is limited to permitted team addresses. For personal use create your own verified user first, then disable public registration if desired; public signup needs appropriate SMTP configuration.

## 6. Developer verification

    npm ci
    npm run check
    npm run build
    npm test
    npm run test:browser
    npm run test:pwa
    npm run test:standalone
    npm run test:sync
    npm run test:share
    npm run test:transfer
    npm run test:connections
    npm run test:collaboration

Node 22+ / Python 3. Browser tests use Playwright Core and headless Chromium; set KANO_CHROMIUM if needed. No live Supabase credentials are needed for automated tests. All browser tests use isolated profiles and the sync suite uses the loopback contract emulator. **Production Supabase SQL/RLS and real-device testing still need verification against your project.** An opt-in live integration script, tests/live-supabase-smoke.cjs, is supplied for two empty disposable accounts; see SUPABASE-SETUP.md.

Source structure: src/core/repository.ts (Dexie schema and transactional apply), sync-types.ts, sync-records.ts (canonical records, validation, merge, media), sync-engine.ts (durable heads/deltas/outbox), cloud.ts (auth & HTTPS RPC/storage transport), src/app.js (account and save status UI), supabase/setup.sql (RLS and transactional RPC), start-sync-demo.cjs (temporary demo server).

## Next phase
Phase 7 — performance and accessibility, including mobile keyboard behavior, animation, and release/security review. Phase 6B implements authenticated invitations and near-live co-editing; real Supabase verification remains pending. Physical iPhone/Android/Windows, browser-specific keyboards and installed-app storage remain unverified.
