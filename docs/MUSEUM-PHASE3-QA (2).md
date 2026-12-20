# Kano 1.5.0 — Phase 3 QA

## Release boundaries
This is a cumulative patch for the existing Kano repository, not a new project or deployment. No production credentials, SQL execution, or live account data were accessed in development. No changes to the user's Cloudflare/Supabase configuration or portfolio website were made.

## Tested behavior
- TypeScript check, production build, static hash/SRI verification (21 assets).
- 134 passing unit tests (existing 128 plus 6 curation tests); validation, independent merge, observed removals, cycle repair, deletion/promotion, full backup and portable Markdown relationship ID remapping.
- Clean npm lock resolution from a disposable directory, and all 70 installed package manifests match their locked versions and dependency declarations. The rope-sequence range is ^1.3.0. A full clean offline install could not fetch an uncached wrappy tarball; the restricted environment cannot make a real online npm registry installation. GitHub Actions must execute npm ci online.
- Browser tests: desktop/mobile editing, undo/redo, migration, keyboard, info, resizing. PWA tests: cache integrity, offline reopen, explicit update and full backups.
- Phase 3 browser test registers five separate accounts in a local Supabase-compatible emulator, adds shared items to nested Spaces, records explicit relationships, tests map and offline capture, signs in from independent browser contexts, verifies each account sees its own records, tests safe deletion and reparenting, and checks legacy metadata preservation. This is not a real Supabase/SMTP registration test.
- The prior build of this phase passed the refinement, inline connections, Library, Sources and transfer suites. They cover mobile keyboard geometry, note deletion, photo persistence, account separation, source capture, GIF/PDF, filtering, tags, Word and Markdown import/export. Final source also passes 54 browser, 22 PWA, 35 curation, 29 inline connection, 24 sync, 16 account, and 1 standalone checks; complete release verification remains a mandatory GitHub Actions gate.

## Design decisions / limits
- The primary Space is still stored for backward compatibility. Memberships are additional references; Inbox remains the capture location unless explicitly moved. Parents do not automatically display descendants; users open each child separately.
- Deleting a Space with Yes trashes only items exclusively assigned to that Space as primary location, never a shared item; direct subspaces move up to the deleted parent's parent. Permanent item deletion clears private curation metadata and existing connections to deleted targets are marked unavailable.
- Curated connections are directional, private, and manually created. Local suggestions are lexical/tag based, not AI; no new services. Same-target concurrent context edits prefer the remote value. Exceeding limits on simultaneous edits produces a conflict copy. Table templates and optional local AI are later phases.
- Standalone previews use local demo storage and do not validate real production sign-in, email, iOS Safari PWA behavior or live embeds. SQL self-tests execute only when the migration is run against the actual Supabase project. Verify them and the real hosted app before onboarding real users.

The cumulative ZIP was extracted over the Kano 1.2 base in an independent test directory. Type check, build, artifact integrity, and 70-package manifest verification passed; release hash matched the tested build.
