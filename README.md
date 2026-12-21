> **Current release: Kano 2.3.2 (Kanvas pointer and camera hotfix).** If you already applied 2.3.1, see [KANO-2.3.2-KANVAS-FIX.md](KANO-2.3.2-KANVAS-FIX.md). The prior mobile gallery fix is retained. For first-time Kanvas installations, follow [KANO-2.3-KANVAS.md](KANO-2.3-KANVAS.md) before deploying, including SQL migration 13 (and 11/12 if not already applied). The remaining document describes the earlier installation baseline.

# Kano 2.0 — Idea Museum

**Start here:** [MUSEUM-FINALIZATION-PHASE3-UPDATE.md](MUSEUM-FINALIZATION-PHASE3-UPDATE.md). No new SQL migration beyond the existing SQL 10 source-preview guard. Source packages require npm ci and a build; the standalone previews are separate. See [finalization test evidence](docs/MUSEUM-FINALIZATION-PHASE3-TESTS.txt).

## Earlier: Kano 1.10.0 — Source Intelligence & Curation
See [MUSEUM-FINALIZATION-PHASE2-UPDATE.md](MUSEUM-FINALIZATION-PHASE2-UPDATE.md) for the required additive SQL 10 migration if not already installed. Existing accounts, documents, data and deployment settings are retained.

## Earlier: Kano 1.8.0 — Public Beta & Release Readiness

See [MUSEUM-PHASE6-UPDATE.md](MUSEUM-PHASE6-UPDATE.md). Public launch still requires real five-account verification and physical-device checks.

## Earlier: Kano 1.7.0 — Idea Studio
See [MUSEUM-PHASE5-UPDATE.md](MUSEUM-PHASE5-UPDATE.md).

## Earlier: Kano 1.6.0 — Tables & Planning

See [MUSEUM-PHASE4-UPDATE.md](MUSEUM-PHASE4-UPDATE.md) for the table engine and mandatory earlier 07 SQL migration.

## Earlier: Kano 1.5.0 — Curated Spaces & Connections

See [MUSEUM-PHASE3-UPDATE.md](MUSEUM-PHASE3-UPDATE.md) for Spaces, subspaces and item connections.

## Earlier: Kano 1.4.0 — Idea Museum Sources

**Previous update from 1.2.x or 1.3.0:** follow [MUSEUM-PHASE2-UPDATE.md](MUSEUM-PHASE2-UPDATE.md) first. It includes the required additive SQL migrations and the source-preview Worker setup (no new service or key).

## Earlier: Kano 1.3.0 — Idea Museum Phase 1

See [MUSEUM-PHASE1-UPDATE.md](MUSEUM-PHASE1-UPDATE.md) for Library, Cards, the **required** additive Supabase migration, five-account acceptance, and installation on your existing repository.

## Earlier: Kano 1.1.1 — account-first update

See [ACCOUNT-UPDATE.md](ACCOUNT-UPDATE.md) for installation, profile, local isolation, legacy notes and account acceptance steps. The original architecture below remains in place.

## Architecture established in Kano 1.1
アイデアを形にする。はい、可能です。 — Your ideas, made possible.

Kano is a local-first, installable notes application for iOS, Android, Windows and web. This is a complete cumulative engineering release, not a UI redesign or a migration to a different database. Use START-HERE.md for the one-time integrated deployment.

## Technology
- TypeScript domain, editor, sync, validation and transport modules; ES module frontend, existing UI behavior retained in explicit imported JS modules. No remote JavaScript or CDN dependency for writing.
- Tiptap/ProseMirror rich-text editor; Dexie / IndexedDB transactions and durable local saves. Legacy JS compatibility helpers keep old workspaces readable.
- esbuild bundles and splits JS into separately cacheable content-addressed chunks, CSS and fonts; Node-based build and local server, pinned npm lockfile.
- Installable PWA with canonical-URL pre-cache, SRI, version-specific hashes, bounded cache identity and recovery page independent of the app engine.
- Supabase PostgreSQL/Auth/private Storage, explicit RPC permissions, RLS, compare-and-swap, sync outbox, revocable read/edit sharing and account invitations. Same schema and project as 1.0.
- GitHub Actions verifies the pinned build, runs full regression, then optionally deploys the exact tested artifact to Cloudflare Workers Static Assets. It verifies the actual public deployment bytes and offline reboot. Ordinary local-first operation still needs no dynamic service. Phase 2 adds a single, optional, narrowly scoped same-origin source-preview Worker route.

## Start locally
Node 22+:
```sh
npm ci
npm run verify
npm start
```
After a build, use the generated dist folder and `node serve.cjs`. Windows launcher opens http://localhost:8000/. Preview files are separate offline-only review tools. For the test backend, `node start-sync-demo.cjs`, open http://127.0.0.1:8001/ and use only invented credentials; the in-memory emulator is not a production database.

## Repository structure
```
src/main.ts           typed browser entry, startup and recovery handling
src/core/             typed editor/data/transport/format modules
src/*.mjs            UI modules (workspace, guest, icon set, offline)
src/styles.css       approved Kano design, unchanged except recovery affordance
pwa/                 manifest icons, worker template, standalone recovery
tools/               reproducible build, local host, release verifier
supabase/            prior compatible setup, checks, database policy
tests/               unit, browser, live database and live-host tests
.github/workflows/   test-first GitHub → Cloudflare deployment
wrangler.jsonc       static Worker deployment, existing Worker name kano
dist/                compiled release; only this is served
```
Public connection values may be set as KANO_SUPABASE_URL and KANO_SUPABASE_PUBLIC_KEY at build time (both required or neither). Build rejects secret/service-role keys; the approved public key is intentionally distributed. Existing users retain their own locally stored account configuration. Unconfigured releases allow manual connection. Do not place credentials, private note data or backups in Git.

## Safety and limitations
See docs/ARCHITECTURE.md, docs/QA-STATUS.md, docs/DEVICE-AND-LAUNCH-CHECKLIST.md, and SUPABASE-SETUP.md. Real project SQL/Auth/security behavior, physical Safari/Android/Windows and production public verification are separate release gates. Current backend integration tests use an emulator; not an independent security audit. Browser storage can be evicted; keep .kano backups. Shared writing is near-live version-checked text-only, not CRDT, and not end-to-end encrypted. No native store fee, native app packaging, paid SMTP, public SaaS security audit or unlimited free storage is promised.

Historical Phase 1–8 docs are retained for design rationale; the current instructions supersede their build/deployment portions.

## Kano 1.2 update
For an existing installation, follow REFINEMENT-UPDATE.md before deploying this source patch.
