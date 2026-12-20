# Kano 1.3.0 — Idea Museum, Phase 1
December 20, 2026

## What is included
- Library replaces All notes. Existing writing, Inbox, Today, Spaces, Favorites, Archive and Trash remain. Existing notes automatically appear under Documents; no data conversion or new IDs.
- Quick Cards: optional title and up to 12,000 characters of literal text in a compact composer. Save card commits the thought. After saving, changes are stored locally and synced using the same account. Quick edit is available in the reader for simple cards. Cards with rich formatting, images, links, headings or lists automatically open the full editor, so quick editing cannot flatten them. Alt+N remains New note; Alt+Shift+N opens Quick card (outside Today).
- All, Documents and Cards type filters combine with existing tag filters, grid/list, sorting and selection. Global search includes both kinds. Use the expand icon beside the Library heading on desktop (>900px) to browse a wider gallery; open an item to return to the original reading layout. Grid is still the default and the mobile navigation/large capture button remain familiar.
- Convert to document keeps the same note ID, content, formatting, tags, location, favorite state, share identity, backlinks and local history. The conversion changes classification only. Archive, restore, Trash, permanent delete and bulk operations continue to use the existing canonical record.
- Portable note ZIPs carry optional Card classification (and untitled state). Standalone .md/.docx files are ordinary documents when reimported; full .kano backup preserves exact type and IDs. The existing backup envelope stays version 1 because this addition is backward-compatible. The sync engine performs one complete baseline catch-up on first upgrade to restore item types ignored by old releases while retaining the old baseline for conflict resolution.
- Phase 0's block handles, tag palette, used-tag behavior, warm light theme, neutral dark mode and existing fixes are included.

## Important: install the database migration first
This overlay is cumulative from Kano 1.2 or the 1.2.1 Phase 0 update. Do not use it as a standalone repository.

1. In Kano, wait until Synced & saved on your devices. In Settings → Backup & recovery, create a private .kano backup. Keep it outside the repository. Don't delete any browser/PWA storage.
2. In Supabase, open the **existing Kano project** (not Legends or your portfolio). Open SQL Editor → New query. Open the included `supabase/04-MUSEUM-ITEMS.sql` in a text editor, copy the entire script, paste it into SQL Editor and click Run.
   - It adds one trigger to existing account-owned note records. It does not rewrite your notes or modify the existing account system, policies, storage or other project.
   - A transaction tests old-shaped writes, conversion, invalid values, daily-note safety and tombstone scrubbing in a temporary table before commit. Look for the success message: Kano Museum item type migration and temporary-table tests passed.
   - If you have not yet applied 1.2's `supabase/03-LIBRARY-DELETION.sql`, apply that existing migration first. Stop on any SQL error; do not deploy the update until resolved.
3. Open GitHub Desktop → select `monowarz/kano-notes` → Fetch origin → Pull origin if needed. Keep main selected. Open Repository → Show in Explorer.
4. Extract the 1.3.0 update ZIP. Copy its **contents** directly into the cloned repository root. Replace matching files. Leave .git, config, existing hosting secrets/variables and your Supabase project intact. Do not upload the ZIP itself, the private backup, node_modules, dist or the linked standalone preview.
5. GitHub Desktop → commit with summary `Kano 1.3.0 - Idea Museum Library and Cards` → Push origin.
6. GitHub Actions → Verify and deploy Kano. Wait until both verify and deploy are green. Do not bypass or disable a failing test. If the post-deploy check fails, send its expanded error.
7. Open the same live Kano URL. Use Settings → Install & offline → Check for updates → Apply ready update if offered. Reopen home-screen/desktop PWAs. Check that Appearance says 1.3.0. Repeat on every device; updating old clients is strongly recommended.
8. Create a disposable Card, apply a tag, view the Cards filter, edit it, convert it to a Document, and check that it keeps the same note and tag. Reload while offline after the app is ready. Then reconnect and check sync from another device. Keep backups until you verify your data.

No new Firebase/Supabase project, domain, API key, billing upgrade, Cloudflare Worker or GitHub repository is needed. Existing free-tier limits still apply. Avoid enabling paid billing.

## Mandatory real-account acceptance before inviting users
The automated browser test runs five separate email/password registrations against a local Supabase-contract emulator. It verifies that every account starts empty, creates a private Card and Document, and signs in from a fresh isolated browser context with just its own items. It does not use production passwords or your live project.

On your deployed site, create or invite five distinct test accounts using inboxes you can access. If email confirmation is enabled, follow the confirmation email and existing project sender/registration limits. Test the same email/password from another browser profile or physical device, and password reset and profile photo persistence. For each user, create both kinds of item, tag, archive/restore, edit, test offline and reconnect, and check that the other four accounts cannot see the private content. Check Supabase project's free resource usage; do not enable billing. Do not call it production-ready until these live checks pass. Sharing remains explicit and uses the same existing permissions.

## Compatibility and rollback
Older Kano releases may show Cards as normal notes. The 04 trigger preserves the stored Card/Document marker when those clients write payloads that omit it. The new client catches up once to recover types; nevertheless, update every installed device and avoid intentionally downgrading after creating Cards. A missing trigger before deploy could let an old client erase classification (not the note itself). The trigger is additive; if a UI release must be rolled back, keep the trigger and backups in place. Restore an app build, not an older database snapshot, unless data recovery actually requires it.

The standalone review preview is offline-only with local demo notes; it does not connect to production or show your actual account. Production SQL was not run by the developer in this environment. Native Safari/iPhone and Android keyboard behavior should be checked on physical devices; Chromium tests are not a substitute.

## Next phase
Phase 2: capture website and social/video URLs, source-specific metadata and thumbnails, allowed video embedding, attached reflection notes and item-to-item relationships, with offline queuing and safe manual fallback. Then nested/multi-membership Spaces, tables, and optional local AI. These are not silently enabled in this build.
