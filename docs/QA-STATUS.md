# Kano 1.1 | Quality and release report
December 17, 2026. Build 4efd50f288a648e4 (unconfigured prebuilt application).

## Automated regression
| Group | Result |
|---|---:|
| TypeScript strict core and entry | Pass |
| Unit and IndexedDB integration, including public config validation | 107/107 |
| Desktop writing and responsive browser flows | 54/54 |
| Offline PWA, backup, cache integrity and update | 22/22 |
| Cloudflare-style hosting, migration and recovery | 9/9 |
| DOCX/Markdown/ZIP transfer | 23/23 |
| Connected notes | 29/29 |
| Sync client and contract emulator | 24/24 |
| Guest sharing | 39/39 |
| Account collaboration | 31/31 |
| Accessibility, Appearance and large library release checks | 28/28 |
| Total numbered automated checks | 366/366 |

Separate checks: standalone file offline editor, generated artifact hashes and CSP/SRI/independent recovery, public-config configured build (see logs), prebuilt extraction/local server. Raw current logs in docs/v1.1-test-logs. Previous phase QA reports are historical.

## Critical regression that was missing in v1.0
A real browser test recreates host behavior: /index.html redirects to /. It reproduces net::ERR_FAILED with the old HTML and worker, then deploys the new local assets and uses the independent recovery page. Existing IndexedDB note survives. New worker loads canonical root, external chunks, CSS and fonts from cache, reloads online, starts cold offline, resolves explicit index.html from offline cache and passes clean 390px and 1440px profiles. Existing PWA regressions also confirm failed integrity checks cannot activate and normal updates preserve data.

## Actual launch gates
The new GitHub workflow runs every test before publishing, transfers the exact artifact, deploys to the known existing Cloudflare Worker, then verifies every production asset SHA and worker bytes, CSP header and an actual HTTPS offline mobile-width Chromium launch. It has not run on the user's GitHub/Cloudflare account in the development environment. Local regression is not a test of the actual provider. Dependency advisory gate runs in GitHub CI (registry access unavailable in this environment). No real device/VoiceOver/TalkBack/Narrator or independent safety certification.
Supabase schema unchanged. Browser account/sharing/collaboration tests use a local emulator. Real PostgreSQL/Auth/Storage/RLS/SMTP have not been executed here. Verify SQL and actual three-account smoke tests before real data. No private credentials or cloud data used in development. Shared text collaboration is near-live and versioned; no E2E encryption, native packages or public signup abuse protection. Provider quotas and local storage eviction still apply.
