# Kano Phase 6A | QA report
Version 6.0.0 · December 17, 2026

## Final automated checks

| Group | Result |
|---|---:|
| TypeScript no-emit | Passed |
| Unit / IndexedDB integration (including link derivation, privacy, export, backup, sync merge) | 91/91 |
| Editor and responsive browser flows | 54/54 |
| PWA/offline/backup/migration | 22/22 |
| Document transfers | 23/23 |
| Connected knowledge desktop and mobile-width browser flows | 29/29 |
| Account sync (including new link navigation on second device) | 24/24 |
| Guest sharing and private link revocation | 39/39 |
| Standalone file preview | Passed |
| Independent python-docx reader | Passed |
| Extracted source ZIP, prebuilt demo launch without node_modules | Passed |

282 numbered checks passed across the final build, plus separate smoke checks. Final browser suites ran sequentially in isolated Chromium contexts. Account sync and sharing used a loopback contract emulator, not a live Supabase deployment.

## New verified behavior

- Selecting words becomes normal rich inline link text; link IDs are stable, caret insertion creates target title, typing afterward does not extend the mark.
- Undo/redo and unlink preserve writing, keyboard Enter follows a read-mode link, return path navigates back.
- Backlinks and locally reasoned suggestions are shown separately in the details dialog; one-hop diagram displays actual incoming/outgoing relationships.
- Target rename/move keeps custom link label and current target resolution; archive opens read-only, Trash prevents navigation, restore revives link.
- Cold offline reload preserves marks. Full backup retains exact link IDs including local version records. Portable ZIP export/import remaps to new target copies; old and new sets stay isolated. Links outside a package become text with warning.
- Mobile-width link picker and map fit the 390×844 test viewport; moving through a link shows a back affordance. Screenshots included.
- Imported private note link and image reached a separate browser profile over the emulator. A shareable note could be published before adding its private link; sync revoked its old capability; new public share creation was blocked.
- Earlier Word fixture and independent reader verification, local edit UI, offline cache integrity, prior backups, share and sync regression suites all passed.

An early connection test exposed a delayed editor-focus/title focus race, corrected by synchronous selection/focus on mode transitions. Other intermediate test failures were test selection/navigation mismatches and clicking an aria-disabled link without forcing the simulated click. Final checks passed. Past Phase 4/5 sync timing observations remain documented in historical QA; the final sync test verified actual receipt replay and a single accepted operation.

## Remaining work, limitations and decisions

- Real devices (iPhone/Android/Windows installed app), Safari/WebKit and Firefox and real software keyboards are not certified; 390px tests use Chromium viewport emulation.
- No live Supabase project was configured, and actual SQL, RLS, private bucket and guest privilege behavior have not been evaluated on production database. Use the supplied setup and disposable live scripts before important data. No new migration is needed for private links; update every connected client version before creating linked notes.
- The connection map is one-hop and capped to 8 cards per direction, rather than a force-directed entire-library graph. Related suggestions are lexical tag/word matches with reasons, not semantic AI.
- Linked notes cannot be publicly shared under the existing Phase 4B policy; their private IDs stay in the personal workspace. An already public old revision can still be available until revocation/linked revision sync; explicitly revoke online when necessary.
- Word and standalone Markdown cannot recreate private connections; use Markdown ZIP containing both endpoints or a full .kano backup. DOCX has existing formatting limitations, and Word UI itself was not tested.
- Current release is a PWA and web app plus local launchers, not app-store-native packages or live production deployment. Phase 6B real-time collaboration and Phase 7–8 release hardening remain.
