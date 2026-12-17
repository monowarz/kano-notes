# Kano Phase 6B | QA report
Version 6.1.0 · December 17, 2026

## Final automated checks
| Group | Result |
|---|---:|
| TypeScript no-emit | Passed |
| Unit / IndexedDB integration | 99/99 |
| Writing and responsive browser flows | 54/54 |
| PWA/offline/backup/update | 22/22 |
| Document transfers | 23/23 |
| Connected knowledge | 29/29 |
| Account sync | 24/24 |
| Guest sharing | 39/39 |
| Verified-account collaboration contract (desktop + phone-width profiles) | 31/31 |
| Standalone file preview | Passed |
| Independent python-docx reader | Passed |
| Manifest and precache integrity | Passed |
| Cumulative extracted source demo without node_modules | Passed after extraction check |

**321 numbered checks passed**, in addition to separate smoke checks. The final browser suites ran sequentially in isolated Chromium profiles. The remote account and collaboration suites run against a temporary loopback HTTP contract emulator, not real Supabase. Raw logs are included in docs. Earlier phases remain cumulative.

## New tested scenarios
- Recipient signs in without uploading private workspace; account email normalized; pending invitation not allowed to read note; sender identity displayed before acceptance.
- Anonymous and uninvited accounts denied; guessed invite ID cannot accept, role-change or remove. Direct reader write denied; private workspace still isolated.
- Role changes propagate without document download when unchanged; server returns scoped content only. Owner and mobile client display the same shared document.
- Offline draft persists; independent paragraphs converge; overlapping edit after reload presents both versions; Use latest and Publish my draft are explicit decisions. Stale direct writes and image payload rejected. Lost acknowledgment does not duplicate writes.
- Role downgrade preserves draft and prevents publishing. Revocation stops future reads/writes and unpublished draft export still works. Owner sees edit in private library after shared session closes. Archive invalidates memberships; restore doesn't revive them.
- Mobile-width writing fits and includes formatting dock. Screenshots are from headless Chromium width simulation.

## Regression fix
An extra collaboration shortcut in the Settings page changed the mobile layout enough to intercept a backup button. The shortcut was removed to preserve the established navigation. Collaboration remains in Account & sync, as well as Share note. Full PWA mobile restore passed on the final build. The initial failure log is retained as PHASE6B-PWA-FIRST-RUN.txt.

## Not yet verified / limitations
- Real Supabase project, PostgreSQL migration execution, actual RLS/grants, email confirmation and production availability are not certified. The supplied verify-collaboration.sql and opt-in three-account live smoke script are mandatory test-project steps before relying on real data.
- Physical iOS/Android/Windows keyboard, installed PWA, screen-reader, multi-user load and browser storage behavior remain Phase 7–8 work.
- Version-checked near-live foreground polling and conservative disjoint-block merge, not a character-level CRDT or live cursors/comments. Structural overlap requires review. No attachment/private-note-link collaboration. Recipient may see stale content while disconnected. Copies already made cannot be revoked.
- Local recovery drafts are scoped to the account/project in browser localStorage, not encrypted or included in .kano; export them before clearing site data. Storage quota/eviction can affect drafts, and local failure is shown. New shared notes require an online session to open.
- Invitees must use the same project and verified email. No invitation email delivery. Memberships persist until changed/removed or content invalidated; guest links are separate.
- No native app-store builds, paid services, or deployment created. The supplied PWA route is designed to avoid app-store fees; free-tier quotas and policies apply.
