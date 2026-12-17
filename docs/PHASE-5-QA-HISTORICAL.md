# Kano Phase 5 | QA report
Version 5.0.0 · December 17, 2026

## Automated checks

| Group | Result |
|---|---:|
| TypeScript no-emit | Pass |
| Unit / IndexedDB integration | 85/85 |
| Editor and responsive browser flows | 54/54 |
| PWA, offline, backup and migration | 22/22 |
| Account sync including new imported batch | 23/23 |
| Share links and HTTP contract | 36/36 |
| Document transfers | 23/23 |
| Standalone file preview | Pass |
| Independent python-docx reader | Pass |

243 numbered automated checks, plus separate smoke checks. The test suites use isolated Chromium browser contexts and a local sync/sharing contract emulator. Log files are included. Earlier sync runs showed intermittent lost-acknowledgment/resume-title assertions, also observed in Phase 4B. The receipt check now waits for and verifies an actual server receipt replay and a single applied write instead of relying only on the DOM status/general counters. Final isolated sync suite passed with the actual import-to-second-device check. Earlier included logs are historical observations; this isn't a claim that every browser scheduling edge is solved.

## Transfer checks

- A genuine compressed DOCX fixture made with python-docx imported offline; title, Heading 1/2, four run styles, bullet/numbered lists, flattened table, and local image rendered.
- DOCX download worked offline. Independent python-docx reader opened the exported package and confirmed title, styled paragraphs, numbering and embedded image.
- Exported Word reimported as a new note. Matching image bytes deduplicated; Markdown ZIP contained original stored PNG bytes and relative links.
- A separately generated deflated ZIP with two documents, image, and task imported together. Review and cancellation were non-mutating.
- Corrupt batch member and traversal archive rejected before creating notes. Atomic transaction tests verified stale-workspace rejection, missing-asset rollback and deduplication.
- Bulk exports produced note packages with tag metadata and the expected Word files. Offline reload retained imported notes.
- 390 px mobile layout verified import review fit and menu actions accessible; screenshots included.
- Imported batch, image and task synced to a separate mobile-width context on the loopback emulator.

## Known limitations and release gates

- DOCX interoperability verified via a real independent OOXML library, not Microsoft Word/LibreOffice UI. Complex Word layouts and formats may be simplified; table editor is not implemented. Word export of animation and fonts may appear differently outside Kano.
- Physical iOS/Android/Windows devices, OS-level file picker/browser download behavior, and WebKit/Firefox compatibility not certified. Browser previews are Chrome-based responsive tests.
- Live Supabase project and RLS/storage policies remain unverified. Loopback emulator tests do not certify production access controls. Run earlier supplied live verification scripts on a disposable dedicated Supabase project before trusting production sync/sharing.
- No app store listing/native builds or public hosted instance created. PWA install remains the zero-paid-development route; browser support, hosting and service quotas apply.
- ZIP export preserves currently stored attachments, not discarded raw source files. Full backup .kano remains available. See INTEROPERABILITY.md for detailed bounds and unsupported features.
