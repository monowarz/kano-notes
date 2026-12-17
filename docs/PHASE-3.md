# Kano | Phase 3: Offline, installation & recovery
**Version 3.0.0 · December 17, 2026**

Kano is now an installable Progressive Web App (PWA) with a local-first workspace. The user-approved writing experience is deliberately unchanged. Phase 3's new controls are grouped into Settings rather than added to the reader or formatting bar.

## New in Phase 3

| Feature | What it actually does |
|---|---|
| Install & offline | On HTTPS or localhost, a service worker caches the entire app, including editor and fonts. Status verifies required app files are available; explicit repair can recover missing cache entries. |
| Installable identity | Kano name, original green pencil-K mark, normal and maskable app icons, standalone launch and relative paths for static hosting. |
| Safe updates | SHA-256 integrity-checked release cache. The new release waits while the previous one is in use; Apply ready update saves local content before activation. Broken releases are rejected. |
| Whole-workspace backup | One .kano file includes rich notes, spaces, user-colored tags, settings, photos, GIFs and posters, archived/trash notes and local note versions. Works offline. |
| Restore | Preview counts and date, validate all checksums and media, explicit confirmation, atomic replacement with one pre-restore recovery point. Undo last restore swaps current and previous workspace. |
| Storage management | Actual active image usage, browser-origin estimate and granted/not-granted persistence status. Explicit review of unreferenced images unused for at least one hour; archive, trash and saved revisions protected. |
| Welcome tour | Adds an offline and backup step to the existing interactive feature introduction. |
| Upgrade | Same-origin Phase 2 database upgrades automatically; existing notes, media and metadata retained. |

## Try it

- Desktop HTML preview: open locally. No server needed. This version does not register a service worker; it already contains all the application code.
- Mobile HTML review: actual responsive UI inside a 360/390/430px frame. Use sample notes; this is not a physical-phone test.
- Windows: extract the source ZIP, double-click Start-Kano-Windows.bat with Python 3 installed, or run python start-local.py, then visit http://localhost:8000/. The prebuilt PWA is inside dist. No npm downloads required for running it.
- Website: extract the Web ZIP into HTTPS static hosting, e.g. a dedicated GitHub Pages repository under a trusted origin. Never put note backups in a public repository. Use a stable URL. No deployment was published for you.
- At Settings → Install & offline, wait for Ready offline, use your browser's installation option, then disable the connection and reopen Kano. Local changes can still save.
- At Settings → Backup & recovery, download your entire workspace; try restoring the backup on another browser. Restoration replaces the destination workspace, rather than merging it.

## Product decisions and boundaries

Backup files were moved forward from Phase 5 because safety and manual portability should precede sync. The file format uses a binary container rather than JSON base64 blobs; it is documented in the source. SHA-256 checks detect corruption, not malicious authorship or identity. Backups are unencrypted, and the separate pre-restore recovery point can consume additional local storage. A backup does not contain that point or the in-memory undo stack; it does contain saved note checkpoints.

The “Saved locally” indicator is unchanged. Kano does not pretend a network connection means cloud sync. Persistence depends on browsers and their storage policies. A different origin or browser has separate notes; keep backups. Install behavior and keyboard/UI need testing on physical iOS, Android and Windows devices. No paid service configured.

**Next phase:** 4A — optional accounts and reliable local-first multi-device sync. Phase 4B — scoped read/edit links and access controls. Phase 5 — interoperable DOCX and advanced import/export. Collaboration follows after security and sync verification.
