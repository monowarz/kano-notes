# Kano 2.1.0 | Foundations and navigation
December 21, 2026

This is the first checkpoint of the three-phase 2.1 roadmap. It retains the existing GitHub + Cloudflare Worker + Supabase architecture, account system, offline editor, sync, cards, sources, tables, export and document sharing. No new paid account, hosting change or service is needed.

## What changed
- K-notes and Library have different canonical ownership. New personal notes are K-notes; documents, cards, links, files and tables belong in Library. A Space can reference both. A reference never creates another copy or moves a K-note into Library.
- Older documents have no reliable origin metadata. They stay visible in Library. Legacy daily notes stay in K-notes. Right-click an ordinary document and choose Move to K-notes, or reverse the operation. Multi-select ordinary documents for bulk conversion. IDs, rich text, timestamps other than updated, tags, source references, revisions and Space memberships are preserved. The action can be undone. Archived or trashed items can be restored before classification.
- Gallery-first K-notes. The regular click opens a full reader. Right-click > Open in panel allows a desktop reading panel with a draggable separator (keyboard arrows also work). Phone opens the full reader. The main navigation does not resize.
- Search anything searches both collections with origin and Space paths. The magnifier in K-notes searches only K-notes. The Library/Space field searches that collection only. K-notes favorites filter is inside K-notes.
- Clean cards with no per-card ellipsis. Right-click on desktop or long-hold on touch for actions. Shift+F10 on a focused card also works; the reader has actions. Right-click blank collection area for creation controls. Archive, Trash and Import are compact sidebar utilities. Sidebar scrolls naturally.
- Spaces have optional preset emoji, hover/focus child creation, nested folders and an empty-space guide. The main Create button adds content or existing items to the Space. Create subspaces through navigation, empty-space guidance, or context menu. New documents created in Spaces live in Library.
- Mobile type facets scroll horizontally and tuck away on downward scrolling; they reappear when scrolling up. Added colored category icons and corrected welcome wording. User content remains untouched.
- Canonical classification and emoji are validated in backup, local merge, cloud sync and portable Kano ZIP export. Markdown or Word alone are content formats; import into the desired collection. A full .kano backup contains the entire workspace, including collection and Space metadata.

## Install the update (existing Kano repository)
1. On every currently used device, let Kano finish syncing. Settings > Backup & recovery > download a complete .kano backup to a safe folder. Keep local-only unsynced notes before proceeding. Backups contain private information: do not upload them to GitHub.
2. Open Supabase, select the **existing** Kano project, open SQL Editor > New query. Open supabase/11-CANONICAL-COLLECTIONS.sql from the extracted update in a text editor, copy the complete file, paste into SQL Editor, and Run. This is an additive trigger and self-test; it does not rewrite notes or create another account/project. It must return "Kano 2.1 collection protection ready". If it errors, stop and capture the full error instead of deploying. SQL files 01 through 10 should already be installed from earlier releases; do not rerun setup or reset your database.
3. In GitHub Desktop open the existing kano-notes clone. Fetch origin, then Pull if required. Make sure no unrelated edits are pending.
4. Extract the update ZIP directly into the cloned repository root (the directory containing package.json, src, supabase and .github). Replace existing matching files. Do not replace the .git folder or put the update inside a new subfolder. Keep your existing configuration, repository variables/secrets and Cloudflare Worker.
5. GitHub Desktop: commit with summary "Kano 2.1.0 - Collection foundations", then Push origin. Open GitHub Actions > Verify and deploy Kano. Wait for both verify and deploy to finish. If verify is red, do not disable tests; send the exact failing step or log.
6. Open your existing Kano Worker URL. Reload and let the application update. On an existing installed phone PWA, close it completely and reopen online. Use Settings > Install & offline > Check for updates when shown. Do not clear website storage if unsynced local data may exist.
7. Check Settings for v2.1.0, open K-notes, create one note, and confirm it does not appear in Library. Make a Library document and compare. Add the K-note to a Space using Create > Add from K-notes. Check both search scopes. Confirm Synced & saved, then sign in to another device and confirm the same classification and emoji. Test offline writing, reconnection, and account isolation. Re-export a fresh .kano backup.

## Fresh clone / recovery
Use the complete source ZIP only if starting from scratch or recovering source. It includes historical SQL and documentation. Do not use the existing data setup scripts on an already configured project. The existing Cloudflare free plan and Supabase limits still apply. No guarantee of permanently unlimited free hosting.

## Deployment safety
GitHub Actions continues to run the automated release gates, then deploys to the existing Worker only when enabled. The earlier canonical sharing and account rules still apply. The new SQL trigger preserves omitted metadata from old-client updates, rejects invalid categories and emoji, and scrubs it from tombstones. Older clients cannot distinguish K-notes from Library and may reject a conflicting type change; update all devices before editing. No production database changes or deployment were performed here. A real Supabase SQL execution and live five-user sign-in/sync check remain necessary.

## Next phases
Phase 2: stronger persistent link previews (including provider restrictions and honest fallbacks), closer masonry-style gallery, simplified connection tool, redesigned Idea Studio workflow and real guided onboarding, richer responsive visual treatment.
Phase 3: freeform connected canvas and Chrome new-tab extension with secure sync. The extension is not included in this package.
