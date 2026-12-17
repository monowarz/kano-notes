# Kano | Phase 3 — installable, offline-first workspace

Phase 3 keeps the approved Phase 2 writing interface and adds the installable web app, offline startup, verified portable backups, recovery and local storage management. The complete runtime is local; no API keys, accounts, analytics, external fonts or subscription are required.

## Choose how to try Kano

**Desktop preview:** open the separately delivered Kano-Phase-3-Preview.html. This is the self-contained working editor with local storage and backup tools. It is not the installable PWA.

**Phone layout review:** open the separately delivered Kano-Phase-3-Mobile-Preview.html and switch among 360, 390 and 430 px. It embeds the responsive app rather than a screenshot. Use sample notes: iframe storage can differ from top-level browser storage.

**Windows local app:** extract the entire source archive, keep its dist folder, and double-click Start-Kano-Windows.bat (Python 3 required), or run:

    python start-local.py

Open http://localhost:8000/ (the launcher attempts to open it for you). Do not switch to 127.0.0.1 or another port: each origin has independent local storage. Close the previous server before starting this one. Settings → Install & offline shows when the app files are cached. Chrome/Edge may offer installation. No npm install is required to run the prebuilt dist.

**Website / install on phones:** extract the separately delivered Kano-Phase-3-Web.zip into the root of static HTTPS hosting. It contains only deployable app assets. A no-cost option is a dedicated GitHub Pages public repository with Pages configured for the branch/root (never commit notes or backups). Relative manifest and service-worker scope also work under a project subpath. Choose an origin you control and trust; browser databases are scoped by origin, not URL path. Prefer a dedicated hostname rather than sharing an origin with unrelated or untrusted apps. Enable HTTPS. Open the published URL from each device, wait for Ready offline, then install using the platform browser.

- iPhone/iPad: Safari → Share → Add to Home Screen → Open as Web App if offered.
- Android: Chrome menu → Install app or Add to Home screen.
- Windows/desktop: Chrome or Edge install option when offered.

The app installation UI is browser-dependent. This is a PWA, not a native App Store, Play Store or Microsoft Store release. First successful online or localhost load is required before offline startup. An HTTPS deployment has not been published on your behalf.

## Keep your existing notes

The existing IndexedDB name (kano-workspace-v2) is retained and its schema upgrades to version 2 with a recovery table. If you ran Phase 2 at http://localhost:8000/, close all Phase 2 tabs, stop the old server, then launch the Phase 3 dist at the exact same origin. Kano upgrades the existing database automatically; its notes, tags, images, and local versions are retained. This upgrade path is tested.

If you used a differently named downloaded HTML file, your browser may isolate that storage. The new preview may open a fresh sample workspace. Don't delete the old copy. At the old origin, you may be able to serve Phase 3 and use its new .kano backup feature; otherwise export important Phase 2 notes as .md and download media individually, then import them. Phase 1 migration still reads eligible legacy localStorage only when no database exists. The mobile preview is not recommended as the only copy of important data.

## Phase 3 features

### Install & offline

The hosted build has a manifest, original Kano app icons (including maskable icon), a service worker and all code/font assets bundled locally. The active release is served from a versioned cache. Installation precaches the complete release with SHA-256 integrity checks; incomplete or incorrect app updates do not replace a healthy release. Settings shows Ready offline only when the controlling worker confirms all required cached URLs exist. If a cached file disappears, reconnect and use Repair offline files. The repair never clears IndexedDB.

When an update is available while Kano remains open, Apply ready update waits for local save to complete before activating and reloading the current window. Browsers may also activate a waiting worker automatically after all previous clients close. Other tabs are not forcibly reloaded. Close other Kano windows before important updates. If network/storage is unavailable, the old verified cache can still operate provided the browser has not removed it.

Connection state is only the browser's reported network state, not synchronization. Saved locally means a local transaction has completed, not that the data reached a server.

### Backup & recovery

Settings → Backup & recovery → Create a backup exports one .kano file, even offline. It includes the current workspace: notes including archive/trash, rich note content, spaces, tag colors, appearance settings, stored image/GIF blobs and GIF posters, and local checkpoints. The currently retained pre-restore recovery point, app cache, and in-session undo/redo history are not included. Markdown remains an open single-note export; attached image bytes are included in .kano, not Markdown.

Restore from backup validates the file's format, manifest, size, document structure, references, image signatures, checksums and browser image decoding before presenting a summary. An explicit checkbox enables the replacement. It is a replacement operation, not a merge. The current workspace is kept as one pre-restore recovery point and the replacement runs in a single IndexedDB transaction; quota or revision failures leave the prior workspace intact. Undo last restore swaps the active workspace with that point; discard it deliberately to recover storage. Back up first; the recovery point is local and can itself be lost when the browser clears data. Recovery points may increase disk usage.

.kano files are NOT encrypted and contain private notes and media. Store privately; never put them in a public deployment repository. SHA-256 detects accidental changes but is not authentication or encryption. Files created in Phase 3 use format version 1 (see docs/BACKUP-FORMAT.md).

If a local save is blocked or stale, resolve the failure before workspace restore/cleanup/update. Export unsaved important notes individually as Markdown before reload. The backup action requires a successful local save rather than silently exporting an outdated snapshot. The browser can close before an asynchronous write completes; wait for Saved locally.

### Local storage

Displays actual active attachment bytes against Kano's 100 MiB local media cap, browser-origin storage estimate if available, and actual persistent-storage status. Requesting protection asks the browser; it may be denied and does not prevent deliberate clearing of site data. A portable backup is still important. Review unused images removes only media not referenced by any active/archived/trashed note or saved note checkpoint and unused for at least an hour. It rechecks references and the workspace revision at commit. The distinct recovery point retains its own media. This is opt-in and clears in-session undo history; close other tabs first. No automatic deletion.

### Existing writing tools

Read-first note surface, pencil/book mode control, semantic rich editor, desktop top / phone bottom formatting bar, undo/redo, heading and inline-format reset, bullet and number continuation/exit, task checkboxes, local versions, colored rounded tag chips, spaces, Inbox, Today, favorites, search, archive/trash, Markdown/text import, Markdown export, theme and custom accents. Interactive tour is replayable and now introduces offline access and portable backup. JPG, PNG, WebP inputs up to 8 MiB; optimized to ≤2 MiB and 2560 px when needed. GIF ≤5 MiB, tap-to-play, poster included in storage. Individual images can be downloaded.

## Develop and verify

Node 22+ and Python 3 recommended.

    npm ci
    npm run check
    npm run build
    npm test
    npm run test:browser
    npm run test:pwa
    npm run test:standalone

The build produces both previews in the project parent directory and a complete dist folder. Test runner uses Playwright Core and a bundled headless Chromium dev dependency on Linux. On Windows/macOS, set KANO_CHROMIUM to a compatible installed Chrome/Chromium executable. Tests use fresh temporary isolated browser contexts and local HTTP servers. The Phase 2 test fixture is included for actual migration testing. npm run dev builds then serves dist on loopback port 8000. Use http://localhost:8000/ consistently.

Runtime notices in assets/third-party-notices.txt and embedded in the HTML. Refresh them using node generate-notices.cjs after dependencies change. The approved HTML/CSS shell remains; TypeScript rich editor/storage modules stay modular for the upcoming sync work.

## Still to do

Cloud sign-in and multi-device sync, true remote status, secure read/edit link sharing, collaboration, interoperable DOCX import/export, advanced Markdown and bulk formats. Physical iPhone, Android, Windows and Safari/Firefox device/keyboard/install testing remain necessary before public release. Installed PWA browser storage is not a cross-device backup and may differ from ordinary browser tabs. No paid services configured; hosting provider free-tier terms can change. Phase 4A is authentication and local-first sync architecture, with no automatic paid upgrades.
