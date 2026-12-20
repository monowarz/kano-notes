# Kano 1.4.0 — Idea Museum, Phase 2 QA
December 20, 2026

## Source-specific automated checks
- Source classification: supported provider host allowlists, YouTube video/short/live IDs, rejection of credentials and executable/unsupported URLs, no arbitrary embedding.
- Source record validation, bounded PDF signature / byte length, timestamp format and duplicate ID checks.
- Merge independent writing and source moment metadata; permanent deletion scrubs the payload.
- Full backup and portable note package round-trip preserve link metadata and original PDF bytes; individual Markdown includes readable URL / moments.
- Worker unit checks: fixed provider URL, rejected invalid query/cross-origin request, bounded body, non-executable JSON projection. No real YouTube request made.
- Local account emulator: five separate signups; first account creates a YouTube source while offline, reconnects, receives simulated title and creator metadata, opens simulated official player with a timestamp, and switches to writing without recreating the iframe.
- First account uploads a GIF, loads a local gallery thumbnail, stores and downloads a sample PDF payload, and checks type/provider filters. Other four create distinct source links. Fresh independent browser contexts retrieve only their own source records. First account also downloads the same PDF bytes on another device and checks 390px layouts.
- Older-client write omitting museumSource succeeds while preserving the source on the emulator; no uncaught browser errors. Existing Phase 1 five-account Card/Document and Phase 0 block-control tests still run.

## What these tests do not claim
- No migration has been run against your Supabase production project; the SQL includes transactional probes using only temporary tables. Run migration 04 (if not installed) and 05 and check the results before deploying.
- The five-user tests use isolated real browser contexts against a loopback Supabase-contract emulator, not five production accounts or real email delivery. Test real signup/verification and sync on the deployed URL before inviting users. A custom SMTP service may be necessary for external verified email registration.
- YouTube title/thumbnail and embedded playback are simulated in browser tests to keep them deterministic and offline-capable; actual provider requests may be blocked, restricted or unavailable. The Worker validation route is checked in post-deployment CI; live video playback must be confirmed manually on hosted Kano.
- Desktop and responsive mobile emulation are Chromium; native iOS Safari/Android behavior, installed home-screen lifecycle and hardware keyboard behavior require physical-device checks.
- PDF bytes are checked for format signature and exact transfer; Kano does not scan files for malware, parse PDF pages, download video content or guarantee video playback.
- Image and PDF quotas are deliberately bounded. Larger PDFs or arbitrary social/website scraping are not included. Existing account, storage, RLS and share access remain; source metadata is excluded from shared writing projections.

## Release procedure
See MUSEUM-PHASE2-UPDATE.md. Full command log: MUSEUM-PHASE2-TESTS.txt.

## Final release gate result

- `npm run verify` exited successfully.
- TypeScript check, production build, hash/SRI artifact validation: passed.
- 128 unit tests passed; 0 failed.
- 395 explicit PASS checks in the release log across browser, PWA, hosting, account, refinement, Museum Foundation, Library, Sources, transfer, connections, sync, sharing, collaboration and release suites.
- No live deployment performed.
