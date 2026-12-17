# Kano Phase 4B | QA report
Version 4.1.0 · December 17, 2026

## Final release checks
| Test group | Result |
|---|---:|
| TypeScript no-emit | Pass |
| Unit / IndexedDB integration (including 7 new sharing tests) | 76/76 |
| Prior browser writing and interactions | 54/54 |
| PWA / offline / backup / migration | 22/22 |
| Account and sync integration | 22/22 on two isolated reruns |
| Sharing browser / HTTP integration | 36/36 |
| Offline standalone file preview | Pass |
| Prebuilt dependency-free local demo startup | Pass |

210 numbered automated checks pass across the final build, plus separate smoke checks. The account/sync suite passed twice in isolation after its one intermittent resume-title assertion during simultaneous browser test execution. The prior Phase 4A regression suite had also passed earlier in this phase. We retain the parallel failure log; this is an unresolved intermittent observation, not a claim of zero bugs. See the included logs for details.

## Sharing verified
- Private local notes do not offer live link creation before account connection.
- 256-bit capability in the fragment; server emulator stores only hash. Unknown token returns unavailable.
- Anonymous mobile read, read-only typing blocked, dark theme, no personal IndexedDB boot, no horizontal overflow. No owner metadata in guest response.
- Direct HTTP read-only writes rejected. Other signed-in account cannot inspect, list/revoke owner links or pull owner workspace. Guest cannot call own-workspace RPCs without authentication.
- Link rotation invalidates previous token; revoked guest refresh removes displayed content.
- Guest edit UI on phone, explicit save, rich-text bold preserved, original cloud note updated, owner receives exact title/body via existing sync.
- Guest offline save preserves draft, not acknowledged; reconnect and retry succeeds. Competing guest edit rejected without overwriting winning version. Draft Markdown download works; load latest after confirmation works.
- Direct malformed/attachment/nesting attempts rejected by demo validation. Retry after lost response does not double-apply. Guest writes preserve note identity, space, tags and favorite state.
- Owner can manage all active links from Account & sync and revoke. Expired token rejected. Synced archive revokes permanently; image-containing note not eligible. Guest can return to personal workspace.
- Unit checks for URL config/secret key, exact same loopback origin, token/hash, safe schema/size/attrs and scoped result decoding.
- Desktop management and phone reading/editing screens visually examined. Fixed same-document fragment navigation and oversized save/return button; final mobile screenshot reviewed.
- Prior editor, lists, tags, import/export, GIF, dark mode, PWA, backup/recovery and Phase 2/3 migration checks passed. Phase 4A database schema unchanged.

## Remaining gates
- **No real Supabase project was configured and no PostgreSQL setup/share SQL executed.** The local demo is an HTTP contract emulator, not SQL, RLS or production security verification. The opt-in live baseline and sharing tests use two empty disposable accounts (separate pairs). Run both and inspect routine/table grants before activating sharing on a project with important notes.
- No physical iOS/Android/Windows app-install testing or actual native keyboards, OS lifecycle/eviction, Safari/Firefox, larger-workspace stress or public hosting validation. Guest draft only in tab; browser beforeunload protection is best effort. Guest need internet to save.
- Link possession confers permission, not identity (no named invites). One active link per note, 100/account, max 30 days. Revocation prevents future server reads/writes but cannot remove existing recipient copies. Unconfirmed offline local archive/trash/media updates do not revoke until sync.
- Text-only links. Shared notes with images/GIFs are blocked; media remains private. No real-time simultaneous character-level editing; stale drafts retained for manual merge. No end-to-end encryption, comments, collaborators list, rate limiting/abuse controls or production security audit.
- Sharing/free plan provider quotas and guest traffic limits need real hosting review. No paid service or public deployment created.

## Reproduce
    npm ci
    npm run check
    npm run build
    npm test
    npm run test:browser
    npm run test:pwa
    npm run test:sync
    npm run test:share
    npm run test:standalone

Full logs included. Run browser suites sequentially for release checks; Chromium contexts emulate responsive viewports, not real devices. Prebuilt demo runs on Node.js 22+ without npm dependencies. Use only invented credentials in loopback demo.
