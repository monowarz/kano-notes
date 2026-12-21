# Kano 1.9.0 · Museum Rearchitecture QA

## Result
- Type check: PASS.
- Unit tests: 152 passed, 0 failed. No dependency upgrades.
- Dependency check: 70 installed package manifests matched the committed lock.
- Final built artifact: release 1.9.0, 21 canonical hash-verified assets, release build ID 1815e9aeff1a66fb, SRI, isolated recovery page. No public credentials configured in test artifact.
- Local browser validation: all 19 retained regression suites passed during implementation. Some ran before the final visual polish; the fresh default Museum tests were rerun against the final artifact. CI reruns all suites against the committed configuration.
- 27 new default Museum shell checks passed. Six more checks cover five simulated accounts and absence of runtime exceptions.
- QA widths: 360 / 390 / 430 / 768 / 1024 / 1440 / 1920. Automated assertions for fit, no horizontal overflow, and real interaction. Desktop and mobile screenshots inspected locally; user interface spacing corrected.
- Database: no new SQL, tables, auth, credentials, Worker routes, model downloads or backend dependency. Existing v1.8.0 schema and migrations retained.

## Test groups
| Group | Result |
|---|---|
| Standalone, browser, PWA, hosting, account, refinement | PASS |
| Museum foundation, cards/Library, sources, curation, tables, Idea Studio, public beta | PASS |
| Transfer, internal links/connections, sync, sharing, collaboration, release | PASS |
| New default museum layout and interactions | PASS (27 checks) |
| New default museum multi-account regression | PASS (5 account pairs, two contexts each) |

The retained tests explicitly exercise the supported classic split workspace (not a hidden testing UI); the new browser tests leave the tab preference untouched. The new default tests exercise creation from the unified menu, gallery/K-notes relationships, card right click and keyboard focus, explicit bulk select, long hold on simulated mobile touch, trash/restore, source/table creation, nested Space reference identity, record identity, search/filter return, browser Back/Forward, scroll restoration and no runtime exceptions.

## Remaining gates
- The five account flows run against the local account/sync demo server; no actual production registration, real email verification, Supabase permission/security audit, physical device testing or real Cloudflare deployment was performed.
- Local Chromium mobile emulation is not Safari/WebKit on a physical iPhone. The earlier keyboard-resize regression passes in emulation only.
- Existing metadata fetching behavior is unchanged; some social/web titles and thumbnails cannot be fetched, and provider embedding restrictions remain. Phase 2 is dedicated to that.
- Studio remains its existing full-featured dialog, not yet a dedicated page. Phase 2 finishes source/Space/Studio/table flows.
- Navigation view snapshots are session-local and do not sync preferences across devices. In-memory state survives opening/closing items, not a full browser restart.
- This release does not implement new real-time multiuser table editing or introduce paid APIs.
- Full performance/load tests, physical devices, live account isolation/quotas, accessibility user testing and final readiness belong to Phase 3.
