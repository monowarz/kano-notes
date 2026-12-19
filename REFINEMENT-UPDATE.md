# Kano 1.2 — Everyday flow

An overlay for the deployed Kano 1.1.1 account-first repository. Cloudflare, GitHub Actions, Supabase Auth, the existing account database, and the offline PWA architecture stay in place. Do not reset your project.

## Before updating
1. Open Kano on each device and wait for **Synced & saved**. Export a .kano backup in Settings → Backup & recovery. Do not clear site data.
2. Open the existing Kano project in Supabase → SQL Editor → New query. Open supabase/03-LIBRARY-DELETION.sql from this ZIP, copy the entire script, paste it, and click Run. It adds a server-side deletion protection trigger without deleting existing records or changing Auth, project credentials, or storage policies. Run it once (safe to repeat). If it fails, stop and retain the error text.
3. In GitHub Desktop, select monowarz/kano-notes, Fetch origin, then Pull origin if available. Verify you are on main.
4. Extract the ZIP, then copy its contents into your existing cloned repository directory. Keep the existing .git, settings and other files. Replace files when Windows asks. Do not upload the ZIP itself.
5. Review changes, commit to main with "Kano 1.2 - Everyday flow", then Push origin.
6. In the repository's Actions tab open **Verify and deploy Kano**. Wait for both verify and deploy to pass. If deployment fails, open the failed step; do not disable verification.
7. Open your existing Cloudflare Kano URL. Settings → Install & offline → Check for updates → Apply ready update when available. Close and reopen the installed app. Verify Settings indicates Kano 1.2.0 on all devices **before permanent deletions or deleting spaces**. Keep the same account; no new account or changed keys needed.

## Daily usage
- Grid is now the default, including a one-time migration for existing installations; you can switch back and your preference is retained.
- Empty library: desktop collection quotes and right-hand desert illustration; on mobile, the illustration and main capture CTA.
- Select notes: long-press a card, tap other cards, or use the selection icon. In selection mode, Select all applies to the current filtered collection, including cards not yet rendered. Bulk actions depend on the collection. Trash supports restore and permanent delete. Confirm permanent deletion.
- Filter by tags: tap the funnel near layout and sort; select one or more tags. Multiple selected tags are combined with AND. Clear filters with the pill X or the filter dialog.
- Delete a space: open it; tap collection ellipsis → Delete space. The emphasized default **No, keep my notes** rehomes notes in Inbox; archived/trashed notes remain archived/trashed. **Yes** sends active and archived notes from that space to Trash. Existing trashed notes stay trashed.
- Dark mode uses neutral charcoal independently of the selected accent; Light mode uses warm paper. The mobile logo opens the navigation drawer, and a deliberate swipe starting just inside the left edge of the library can also open it. The system edge gesture takes priority where applicable.
- Mobile editing uses the visual viewport, compact formatting dock next to the reading button, tighter paragraphs, one block per Enter, and caret visibility adjustments. Standard text selection remains inside the note editor and displayed notes, not on interactive controls.
- Profile photo loading uses stable decoded image data from the existing private cached Blob, eliminating invalidated temporary URLs; uploaded profile pictures remain in the same account storage.

## Safety and limitations
Permanent deletion clears the note's contents and local note revision history. A small deletion marker (ID + blank record) remains for sync and to prevent resurrection. It is not forensic erasure: prior exported backups, earlier recovery points, server media, and copies held by other people may still exist. Shared links and collaborations are revoked through existing Trash eligibility rules when sync processes the deletion. Back up important notes. Run the migration before deploying and only use destructive operations after updating all clients. Physical iOS/Android keyboard behavior and your live Supabase migration still require a device/live-project test; local tests use browser emulation and a simulated backend.

The three quotes and author labels use the wording supplied by the product owner; authorship has not been independently verified.
