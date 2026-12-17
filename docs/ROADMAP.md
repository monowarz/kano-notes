# Kano · Feedback decisions and revised roadmap
Phase 1.1 — 16 December 2026

## Product direction
Kano (可能 / Kanō — possible; kah-NOH, as proposed by the user). The idea is a private space that makes intimidating work feel possible: capture a thought, develop it naturally, organize only when useful. Keep the warm minimalism, round corners, restrained typography and meaningful motion. Name and mark are design approvals, not trademark clearance.

## Feedback decisions
| # | Request | Decision / status |
|---|---|---|
| 1 | Simple side-panel arrows | Phase 1.1: chevrons point toward movement; left rail collapses left / expands right, right inspector expands left / closes right. |
| 2 | Visual editor, no visible Markdown; single surface, read-first floating control | Phase 1.1 interaction prototype: a pencil/book circle, real formatted content, desktop dock above document, mobile bottom dock. Opening existing notes = inert reading; creating a note = immediate editing to reduce capture friction. Enter returns to paragraph from a heading, quote or code; inline marks reset. Lists continue until Enter on an empty item (Phase 1.2 correction). Shift+Enter = soft break. Full production Tiptap implementation Phase 2. |
| 3 | Saved, user-colored tags | Phase 1.1: shared registry, reusable selectable tags, custom color, case-insensitive reuse. Colors are consistent wherever the tag appears. |
| 4 | Auto-save when connected and idle | Phase 1.1 local saves on edit. Phase 2 transactional local saving. Phase 4 queued remote updates after approximately 0.8–1.2s idle, plus reconnect and note switching when app can run. |
| 5 | Saved locally / Synced & Saved | Phase 1.1 shows Saved locally only after successful storage. Phase 4 implements remote acknowledgment statuses below. |
| 6 | Imports and exports | Prototype exposes basic .md import (1 MiB input cap) and per-note .md export. Phase 5 tests interoperable Markdown, bulk/ZIP and genuine DOCX import/export. |
| 7 | Images and GIFs | Phase 2 local attachment integration. Phase 4 sync. Phase 5 portable media exports. See budget below. |
| 8 | Defer planned features intelligently | Phase 1.1 is design validation, not a claim that production phases are complete. |
| 9 | Keep minimalism | Retain existing shell, restrained motion and selective disclosure. Avoid adding dashboards, social feeds, or productivity guilt. |
| 10 | User selectable accent | Phase 1.1: Forest (default), Ocean, Lavender, Coral, Amber, Slate, plus native custom color. Derive suitable text/selection shades per theme; fixed brand accent on logo remains recognizable. |
| 11 | Onboarding and Daily Page clarity | Phase 1.1: skippable replayable interactive tour. Rename navigation to Today; one optional date-specific note, no streaks or required entries. |
| 12 | Read/edit link sharing | Phase 4B after authenticated sync and access control; private by default, owner-controlled roles, revocation/expiry. |
| 13 | Collaboration | Phase 6B: verified-account invitations, foreground co-edit sessions and conservative conflict review; full CRDT/presence deferred. |
| 14 | Kano name and welcome concept | Phase 1.1: Kano name, meaning and encouraging welcome copy. |
| 15 | Logo from pencil-K concept | Phase 1.1: original rebuilt vector geometry, two colors, rounded pencil and diagonal stroke, measured gap between circle/stroke/pencil, clear light and dark asset variants. No downloaded pencil asset reused. |

## Editor behavior and human factors
The edit/read toggle is a deliberate safety mechanism: reading does not enable accidental typing; a new note immediately invites writing. Maintain the exact same rendering geometry and typography in both states. When editing, show formatting controls only then; buttons should preserve caret selection, format selected text or future text and clearly indicate active formatting. Enter starts a plain paragraph after heading, quote, code or inline marks. Bullets, numbered items and checklists continue on Enter and exit when the item is empty, per the Phase 1.2 correction. Shift+Enter creates a line break within the current block. The production editor must provide proper undo/redo, selection, IME, keyboard shortcuts, large document performance, safe paste and cross-device format fidelity. Desktop controls above writing surface support mouse/keyboard; phone controls are thumb-reachable above device keyboard. Do not rely on a keyboard appearing or on viewport resize working identically on iOS and Android; test real hardware.

## Saving and sync states
| State | Meaning | Indicator |
|---|---|---|
| Local write pending | In-memory edit not yet committed locally | Saving locally… |
| Local transaction complete | Note durable on current device | Saved locally |
| Remote pending (offline/unavailable/paused) | Local save succeeded; outbox has unsynced changes | Saved locally · sync pending |
| Sending changes | Online and processing outbox | Syncing… |
| Server confirmed latest local revision | Remote acknowledgment received, no unacknowledged operations | Synced & saved |
| Local write failed | Data not durably committed locally | Not saved — export/retry |
| Cloud failure | Device still safe, remote copy not current | Saved locally · sync failed |

Connectivity alone never constitutes synchronization. Phase 2 uses IndexedDB transactions and short durable batching with explicit boundaries (save on committed changes, note switch, focus/visibility changes when possible). Phase 4 remote writes debounce around 0.8–1.2 seconds idle, retry pending changes on reconnect and resume, and merge concurrent compatible text operations. Page closing and background execution are not guaranteed browsers; incomplete acknowledgment remains in outbox. No silent overwrite of offline edits. No server claims in Phase 1.1.

## Attachment design (local subset implemented in Phase 2)
Storage is a free-quota concern, so set conservative, configurable upload limits:
- JPG, PNG, WebP: up to **8 MB per source image**, default resize longest side to 2560px and target at most **2 MB** per stored optimized copy. Offer source retention only when explicitly needed, and show the resulting actual size. Never silently drop transparency.
- Animated GIF: **5 MB per file**; preserve animation rather than silently converting it. Static poster or tap-to-play where reduced motion, mobile performance or user preference calls for it. Over-limit files show an honest resize/retry message.
- Validate actual decoded media type and dimensions; reject corrupt files and unsafe SVG/script content. Attachment blobs are separate from note text; use IndexedDB in web/local SQLite/file storage later instead of base64 in localStorage.
- Deduplicate by content hash where practical. Display per-workspace cloud usage and cap sync before consuming the free project quota; no automatic paid upgrade. Users still own local files and can export them. Attachment upload/download status and offline availability are distinct from note sync.
- Limits are proposed initial values, not commitments of lossless compression or unlimited media storage.

## Sharing and collaboration (backend required)
Sharing is per note. Owner explicitly chooses:
1. Private — default; owner only.
2. View — named invite or opt-in revocable/read-only token link. Never reveal entire workspace.
3. Edit — authenticated invited collaborators by default. A write permission is server-enforced, not just a disabled editor.
Owner can disable links, remove members, set expiration, see sharing status, and choose whether attachments are included. Public/anonymous edit links (if ever desired) require a distinct explicit opt-in and anti-abuse/rate-limit work; do not enable by default. Link tokens must be unguessable with server-side authorization, revocation and scoped asset access. No raw account credentials or note contents embedded in URLs.

Phase 6B delivers near-live text collaboration through version-checked foreground sessions and three-way merging for disjoint blocks. Character-level CRDT and cursor presence are later improvements, not part of this build. Test concurrent edits, cursors/presence, revoked access, offline edits, auth expiration, deletion, server policies, collaboration conflict recovery, and private data boundaries. The free tier is shared across users and has finite storage/egress; scale and free service continuity cannot be guaranteed. Never advertise end-to-end encryption before designing it for shared-note key management.

## Revised implementation order
1. **Phase 1.1: design foundation revision** — Kano brand, rich-text interaction prototype, tags, accent, tour.
2. **Phase 2: core production app** — TypeScript, Tiptap/ProseMirror visual schema, transaction/undo, repository/IndexedDB, local image/GIF attachments, search, tags and preferences. Phase 2 preserves the approved shell instead of rewriting it in React.
3. **Phase 3: installable offline PWA** — cache app assets, offline startup/download policy, local recovery, install guidance, real iOS/Android/Windows checks.
4. **Phase 4A: authentication + sync** — Supabase project (free plan), RLS, per-device outbox, revisions/CRDT, attachment sync, explicit status indicators, no unexpected billing.
5. **Phase 4B: per-note sharing** — private/read/edit permissions, invited collaborators, revocable links, scope/expiry and security tests; no simulated share icon.
6. **Phase 5: import/export** — real DOCX and Markdown round-trips, folder/ZIP, attachments and lossless backup, migration fixtures and warnings.
7. **Phase 6A: connected knowledge** — links/backlinks, related notes and optional graph; **Phase 6B: account-based near-live co-editing** after Phase 4B security—and only when solo editing is robust.
8. **Phase 7–8: performance, accessibility, native review and release hardening** — device tests, animation profiling, sync/recovery failure simulations, security audit and release. Optional app-store distribution only if zero-cost membership/distribution allowance exists.

## Acceptance of Phase 1.1
Check name/mark, light/dark preview, phone editor behavior, heading/inline-format reset and mouse selection, tag reuse and custom accent, one optional Today note, and import/export discoverability. Browser interaction QA is pending in this execution environment; inspect locally before treating the prototype as release-ready.

## Phase 1.2 refinement
See PHASE-1.2.md for the follow-up interaction decisions, tag commit, edit history, list continuation, brand behavior, rewritten onboarding, and mobile review. Production roadmap and phase boundaries remain unchanged.

## Phase 2 implementation
See PHASE-2.md and QA-STATUS.md for the shipped local-first implementation and actual verification. React shell rewrite deferred; Phase 3 remains offline installability and data recovery.

## Phase 3 implementation status
Version 3.0.0: PWA shell, local recovery and install guidance are implemented. Backup/recovery moved forward from Phase 5 so users have full local portability before sync. Manual unused-media cleanup protects referenced images and local versions. Actual cloud sign-in, remote sync, sharing and DOCX still follow the existing roadmap. Browser automated QA is not physical-device certification.

## Phase 4A implementation status
Version 4.0.0 implements optional email/password account connection, Supabase REST/RPC and private-storage client, per-record durable outbox, atomic head compare-and-swap sync, deterministic note conflict preservation, image/GIF transfer, pause/resume and accurate local/remote acknowledgments. Local demo and automated browser tests pass; real Supabase project setup and live RLS verification are still required. Appearance and local checkpoint history remain device-specific. Phase 4B code and loopback tests are now available; production activation is gated on live account isolation and sharing security verification.

## Phase 4B implementation status
Version 4.1.0 implements scoped, expiring read/edit links with a one-note guest editor, CAS saves, draft export on conflict, revocation and rotation, a manager, private-by-default text-only scope, and separate Supabase sharing migration. Live production project verification remains pending. Phase 5 targets DOCX and portable exports; invitations and realtime collaboration remain later.


Version 5.0.0 implements offline Word (.docx), structured Markdown/text, multi-file and ZIP imports, per-note and bulk portable exports with image files and tag metadata. Local transaction appends preserve existing notes. Tables/advanced Word formatting are simplified with warnings; .kano remains the full-workspace recovery format. Phase 6A connected knowledge is next.

Version 6.0.0 implements private ID-stable rich inline note links, insertion/edit/removal and keyboard navigation, automatic backlinks, reasoned local related suggestions, and an optional directed one-hop map. Portable Markdown ZIP exports round-trip links among included notes. Guest sharing excludes private links using the existing access policy. Phase 6B authenticated live collaboration follows security checks; Phase 7–8 performance, device validation and release preparation remain. A final cumulative package will include the entire application and step-by-step setup instructions; no sequential phase installation required.

## Phase 6B implementation status
Version 6.1.0 provides email-bound invite acceptance, member read/edit changes and revocation, account-scoped shared writing using the owner record and version checks, conservative independent-block merge, visible conflict choices and durable local recovery drafts. See COLLABORATION.md. Physical device and production SQL tests remain release gates. Next: Phase 7 performance, accessibility, keyboard/mobile behavior and hardening; Phase 8 complete release packaging and setup.

## Kano 1.0 — Phase 7 and Phase 8
Appearance responsive redesign, batched library/search rendering, deferred editor work, continuous typing save bound, keyboard/focus and reduced-motion refinements, PWA release identity, hosted CSP, storage privilege hardening and cumulative distribution completed. See QA-STATUS.md for the 351 passing numbered checks and DEVICE-AND-LAUNCH-CHECKLIST.md for remaining real-device, real-cloud and public-launch gates. This is a PWA release package for personal use and controlled testing; future CRDT/live cursors, native-store builds and audited public service are outside this release.
