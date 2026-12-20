# Kano 1.2.1 Museum foundation verification
December 20, 2026

## Results
- Complete release verification command: passed all included suites (type check, build/artifact validation, 117 unit tests, standalone, desktop/mobile browser, PWA/offline, hosting, accounts, refinement, museum foundations, transfer, connections, sync, share, collaboration, release).
- During this verification run the additional emulated-touch check discovered a real delayed-caret behavior. Fixed control selection to follow the touched block without cancelling native editing events and rebuilt. The earlier full-suite run started before the touch-only fix and ended after it; it is not a clean single-artifact certification.
- Final build (beca885e790d23a7): TypeScript check passed; 21 canonical precache assets hash-verified; 117/117 unit tests; 54/54 desktop/mobile browser checks; 31/31 museum-foundation checks (including emulated touch long hold and movement, five registrations and five fresh-context logins).
- Tests were local with the loopback backend emulator and Chromium including emulated phone input, not production Supabase or physical iOS/Android. No live authenticated cloud calls, external production deploy, independent security audit or real email confirmation was attempted.
- GitHub Actions must rerun the complete verification pipeline on the exact merged artifact before deploying. Do not bypass it.

## Scope
Note and tag fields, file descriptors, backup versions, auth, cloud RPCs and SQL are unchanged. Unreferenced tag dictionary records stay hidden for legacy synchronization safety; no unsafe automatic deletion. Existing historical custom tag colors survive until edited; new/different colors use a preset. Top-level block actions use normal ProseMirror transactions, not persisted schema changes. Blocks can be moved within the visible area or moved using menu actions; cross-document drag, long-document drag auto-scroll and nested list-item moves are not included. Real device keyboard/clipboard/gesture tests remain required.

## Five-user release gate
The five dummy accounts each start empty, save distinct notes, and recover only their own note on fresh browser contexts. Phase 0 establishes the simulation baseline; at Kano 2.0 release, five verified live accounts must be capable of registration, login, recovery, full functionality (all implemented element types), isolation and cross-device synchronization inside free tier quotas. No paid dependencies.
