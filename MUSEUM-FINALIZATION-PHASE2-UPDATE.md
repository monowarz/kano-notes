# Kano 1.10.0 — Source Intelligence & Curation
**Finalization phase 2 of 3 · December 21, 2026**

This is an incremental update to Kano 1.9.0, not a new application or hosting project. The Library is still the museum and K-notes is still the writing workspace. Your existing accounts, spaces, notes, memberships, tables, connections, shares, import/export and PWA installation remain in place.

## Update in place (do these in order)

1. Open the current Kano on the device you usually use. Wait for **Synced & saved**. In Settings → Backup & recovery, create a full .kano backup. Keep that outside the repository.
2. **Supabase:** open the existing Kano project → SQL Editor → New query. Open the ZIP's `supabase/10-SOURCE-PREVIEWS.sql` in a text editor, copy the entire SQL file and run it. It is transactional, repeatable, does not delete or rewrite existing records, and performs isolated temporary-table probes. The expected result is **Kano 1.10 source preview guard ready**. If it errors, stop and save the error. Do not run any destructive setup script. This migration assumes SQL 01–08 were previously applied; do not skip missing migrations. SQL 09 is the existing read-only audit. The new trigger preserves preview metadata even if an older client omits it during sync.
3. In GitHub Desktop, choose your existing **monowarz/kano-notes** repository. Fetch origin and pull any remote changes. On main, make sure any existing edits are saved. Optional: make a branch/tag at the current working release as a rollback reference.
4. Extract the **Kano-1.10.0-Source-Intelligence-Update.zip**. Copy the contents inside the extracted folder into your cloned repository root; replace matching files, including the hidden `.github` folder. Do not copy the outer ZIP or erase `.git`. Do not replace your cloud/backend configuration with example values. The complete source ZIP is an alternative recovery copy, not an additional patch.
5. Commit in GitHub Desktop: `Kano 1.10.0 - Source Intelligence and Curation`. Push origin.
6. GitHub → kano-notes → Actions → **Verify and deploy Kano**. Open the run for your commit on main. Wait for green verify and deploy jobs. If a job fails, expand the first red step and keep the complete error text rather than rerunning blindly. No changes are needed to your existing GitHub secrets, Cloudflare Worker or project URL. Keep Dependabot changes separate. No npm dependency has been upgraded.
7. Visit your existing Kano URL (the Cloudflare Worker). Refresh once or accept the app's update notification when safe. Close and reopen installed PWAs. Do not clear site data or uninstall to force an update.
8. Open Settings → Install & offline and confirm 1.10.0. Test a known old document and Space, then save a public YouTube or Vimeo link. Test a site article and an unsupported social link. Confirm your own title/reflection stays unchanged, a preview is fetched where supported, and the same item is visible on a second signed-in device. For offline testing, first open the hosted app online, then disconnect, capture/edit, reconnect and confirm sync. See the finalization checklist below.

No payment, new account service, new project, API token, custom domain, or portfolio website change is required. Existing provider free-tier rules and quotas still apply; account email delivery and storage are not unlimited. Keep the same verified email/auth settings. No deployment was performed for you in this development environment.

## What changed

### Save and curate
- Use Create → Save a link or paste a full URL onto the Library collection (not into a text field). Desktop drag/drop one image, GIF or PDF into the Library to open a capture confirmation. Source title and reflection are optional; choose a destination and existing tags under Organize.
- Kano saves the item before fetching public metadata. The user may opt out of network preview. YouTube, Vimeo, TikTok and X use bounded public preview adapters. Instagram, Threads, Reddit, LinkedIn, GitHub, Medium and a small set of known publishers attempt public metadata where available.
- Auto-preview requests use reconstructed canonical public URLs only. Tracking queries, fragments and credentials are not forwarded. Unsupported/private/shortened links or blocked provider endpoints remain saved and editable. Kano does not scrape arbitrary hosts, bypass logins, download other people's videos, fabricate analytics or pretend provider metadata is guaranteed.
- Automatic title, provider, creator, short description and thumbnail are displayed when available; title never replaces a manually edited title. Explicit refresh, hide preview, pending/unavailable status, bounded offline retry, source metadata search, full backup and portable ZIP export are supported. Remote thumbnails are best effort and require internet, not an offline download. Source descriptions and reflections are saved locally and synced.
- Source-specific filters cover the expanded provider list. Source card fallbacks show the host or file type rather than an empty media panel; saved source titles/descriptions are searchable.

### Work with sources
- Desktop source viewer and rich-text reflection sit side by side at wider widths. Mobile shows the source first, a quick Reflection button, and expandable source details/connection actions to preserve writing space. Videos use click-to-load official YouTube, Vimeo and TikTok players where permitted, not autoplay. YouTube and supported Vimeo links support manually saved timestamp moments.
- Open original remains available. Video embedding can fail because a creator or provider disables it. PDFs still retain original bytes and download; no unsafe in-app PDF renderer was added. Images/GIFs retain original Kano file handling.
- Existing Library connections, outgoing context and backlinks remain accessible. Sources show shared-tag suggestions and an entrypoint into Idea Studio. Suggestions are based on actual saved tags, not invented AI context.

### Spaces and Idea Studio
- Add existing Library items to multiple spaces without duplicating them. Child spaces show item counts and favorites appear first within a space. Favorites refer to the same global item, not a new per-space pin system.
- Idea Studio now opens as a dedicated page in Museum mode, with Revisit, Connections, Find ideas and Reflect. The original classic layout can still use the dialog. On-device model use is optional and browser/hardware dependent; no paid model or new cloud provider is required. The deterministic prompt and relationship tools work without AI.

### Tables
- The same table model supports blank plus nine templates; inline name pencil, date, checkbox and status edits, board movement, grouped table, calendar, CSV, row inspector and custom templates remain available. Desktop rows open an inspector on the right in Museum mode; mobile calendar switches to a readable agenda. Right-click a row name opens its native Kano details instead of the browser context menu.

## Preview files
The Desktop and Mobile Preview HTML files are standalone local sample workspaces. They do not connect to your production backend; provider enrichment is available when the app is hosted on the Worker. Mobile Preview simulates responsive frame widths; it is not a real iPhone Safari or Android test. Do not paste confidential source links into demo screenshots.

## Compatibility and security notes
The original museumSource v1 envelope remains the same. The compact, separately validated museumPreview v1 field is optional, tied to exactly the same saved source URL. It is retained in sync, backup and portable exports. Old clients omit this new field; migration 10 preserves it in that case. A tombstone removes it. Preview data never includes executable provider embed HTML. The Worker uses a narrow host/path allowlist, rejects cross-origin calls, forbids redirects, caps responses and timeouts, and has best-effort per-isolate request limits. No arbitrary URL proxy or provider login cookies. This is not an independent security audit or a guarantee against every abuse scenario. Free service ceilings still apply.

Do not commit your private profiles, real backup files, service-role key or API token. Keep your existing public project settings and Cloudflare secrets unchanged.

## Rollback
If the new release has a genuine problem, first make sure unsynced work is backed up. In GitHub Desktop revert the release commit (do not delete the database) or redeploy the prior verified Worker build using your existing deployment procedure. Keep SQL 10 installed; it is additive and preserves metadata through older clients. An older client may not show the new preview fields. A rollback does not recover unsynced changes lost from deleted browser storage.

## Finalization gate
This release was tested locally, including the demo backend with five isolated accounts, cross-device data and browser tests. Actual live public provider availability, your hosted production deployment, Supabase-trigger runtime in your database, real five-account quota and real physical-device testing are **not** verified by these local results. Public signups remain subject to your existing Supabase Auth settings, email-confirmation rate limits and free quotas. For the production acceptance test, use five real test accounts under your control, create at least one of each item type, verify private isolation plus cross-device sync and backups, then confirm the live use and storage dashboards. There is no OS share-target capture in this release (paste/drop work; iOS and browser support varies). No universal Instagram/Facebook thumbnail or transcript access, no collaboration on tables, no native app-store package and no guarantee of unlimited usage. Phase 3 focuses on physical-device UX, security, performance and release hardening instead of adding categories.
