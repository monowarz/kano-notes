# Kano 1.7.0 — Idea Studio QA

## Design and engineering
- Preserve existing private account, repository, sync, storage, installation, editor and table architecture. No new database columns, third-party dependencies, model API keys, user data tracker, or external inference endpoint.
- Build an ephemeral, bounded lexical index from the mounted account's active local library. Similarity excludes existing connections in both directions; users explicitly save a connection. Validate linked source IDs at reflection time.
- Source selection and optional model output are session-scoped; closing Studio or changing accounts discards unsaved selection/draft. A saved reflection is ordinary rich-text document content with note-link marks, and existing offline outbox/sync.
- All source fields and model text are escaped in UI; generated text is rendered as inert text nodes in the created document. A model output is never included by default. No execution, automatic actions or tools exposed to the model.
- Maintain responsive Kano brand UI. Screenshots inspected at 1440×900 and 390×844; mobile modal fits its viewport. Current checks are Chromium emulation rather than physical phones or Safari.
- The hosting test simulates legacy canonical redirect failure, recovery and local data retention. The previous test asserted that no network request at all occurred after Playwright enabled page-offline emulation; Chromium may independently check /sw.js. The updated gate also blocks **all** origin responses during offline navigation and requires the note to load and no app asset to be requested. Only an unsuccessful browser service-worker update check is allowed. This makes the check a stronger offline-origin failure simulation, not a bypass.

## Local verification
See MUSEUM-PHASE5-TESTS.txt for run-by-run evidence. TypeScript, release artifact hashes, clean lockfile offline dry-run plus installed manifest verification, unit tests and browser tests run with the pinned existing toolchain. Five separate test accounts and five independent second-device sessions were used in the new test. A mocked browser model checks selected-only input, review, opt-in, inert output and session destruction. There is no proof of actual hardware inference or real browser download.

## Release gates still outside this environment
- Real npm registry clean install in GitHub Actions, exact artifact deployment, production HTTPS and offline reboot.
- Actual Supabase SQL (earlier migrations if missing), Auth/confirmation, per-account RLS, private media and sharing.
- Actual Chrome model availability and download, Safari/physical iOS/Android/Windows installed-app checks.
- Free tier quotas are finite. No hosted AI or unlimited public SaaS guarantee.

## Boundaries
Search uses exact normalized words and tags, not semantic embeddings. It uses at most the most-recent 1,500 active items and bounded text; no full PDF binary indexing, OCR, transcript retrieval, crawling, or automatic writing. Revisit uses edit dates rather than behavioral tracking. Reflections link up to four current active items. The optional browser model receives only excerpts up to 900 characters per source plus focus and title; drafts are capped at 4,000 characters. Verify the model output yourself. This is an incremental update, not a new repository.
