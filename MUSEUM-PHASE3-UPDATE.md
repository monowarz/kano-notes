# Kano 1.5.0 — Idea Museum, Phase 3: Curated Spaces & Connections
December 20, 2026

## What changed
* Create a subspace inside any Space. Navigate the expandable tree or child-space chips, and use the Space actions menu to rename or move a Space. Moving a Space into itself or a descendant is forbidden. Each Space shows its direct items; child Spaces open separately.
* A Library item can belong to more than one Space without duplicates. Add from Library searches across active items, including documents, cards, links, images and PDFs. Select multiple items. Manage spaces (in Note actions or Note details) selects additional Spaces, while Move to space changes the primary location. Bulk Add to spaces supports multiple items. Inbox is a capture location, not an additional Space; adding an Inbox item to a Space retains its primary Inbox location unless you explicitly move it.
* Removing an item from a Space leaves it in Library and in its other Spaces. Deleting a Space defaults to **No, keep my notes**. Shared items remain in their other Spaces; direct children move up one level. Selecting Yes trashes only items whose primary and only membership is the deleted Space.
* Open Explore item connections (reading header / source action) or Note actions → Connections → Connect items. Select multiple other saved items, choose Related to, Inspired by, Builds on, In contrast to or References, and optionally write up to 300 characters of context. Incoming connections appear automatically. Outgoing relationships can be removed with Undo. A trashed or missing target is unavailable, not silently replaced. The existing inline note links, backlinks, local related suggestions and map remain; the map also shows curated edges. No AI service or scraping was added.
* All metadata works offline and syncs with existing account data. Full .kano backup preserves hierarchy and relationships. Portable Markdown/Word ZIPs preserve relationships between included items with remapped IDs, not links to private IDs from the original workspace. Full backup is required for Space trees and multi-space memberships. Existing Markdown/Word single-file exports do not include curated metadata.

## 1. Back up
Open your current installed Kano or browser app. Wait for Synced & saved. Settings → Backup & recovery → Export backup. Keep the .kano file somewhere safe; this is a precaution, not a required restore. Keep your existing repository, Supabase project, Cloudflare Worker and authentication configuration. Do not delete existing data or reinstall Kano.

## 2. Supabase migration
Go to your existing Kano project → SQL Editor → New query. Open the extracted ZIP's supabase folder.
- If 04-MUSEUM-ITEMS.sql and 05-MUSEUM-SOURCES.sql already ran successfully, run only **06-MUSEUM-CURATION.sql**.
- If you are upgrading from 1.2.x, or missed a previous migration, run 04, then 05, then 06 in separate queries. Wait for each success before the next.
- Paste the entire 06 file and click Run. Expected final result: "Kano 1.5 curation migration and smoke tests passed".
- It is additive and repeatable. No new tables, buckets, API keys, grants, or auth settings. The trigger preserves metadata omitted by older clients and strips it from permanent deletion markers. The migration runs checks against a temporary table, not your real notes. Do not skip it if using account sync, and stop if SQL Editor reports an error. Never run a reset or delete statement.
- For a fresh deployment from pre-1.2, use all earlier setup migrations as instructed by the prior release docs first.

## 3. GitHub Desktop
1. Extract the update ZIP into a temporary folder. In GitHub Desktop select kano-notes → Repository → Show in Explorer.
2. Copy the **contents** of the extracted folder over the cloned repo, replacing matching files. Do not copy the containing folder, delete the hidden .git directory, or remove unrelated files. The ZIP is cumulative over 1.2 and contains the corrected package-lock.json (rope-sequence dependency constraint is ^1.3.0, not the nonexistent ^1.4.0).
3. Commit to main with summary "Kano 1.5.0 - Curated Spaces and Connections"; Push origin.
4. Open https://github.com/monowarz/kano-notes/actions. Wait for Verify and deploy Kano. Verify must pass before deploy. The existing KANO_DEPLOY_ENABLED=true variable, existing public Supabase variables and Cloudflare secrets remain unchanged. Do not merge unrelated Dependabot PRs to fix an installation failure.
5. Do not change the Worker name, custom domain or portfolio repository. The existing URL remains https://kano.monowarz137.workers.dev/. The current workflow verifies the actual hosted release after deploy.
6. If npm ci reports an error, send the *first failing step and actual error*. Do not bypass tests or remove the lockfile.

## 4. Update the installed apps
Open the current Kano URL online in the browser and installed PWA. In Settings → Offline / update controls, check for updates and apply when ready. If necessary close and reopen Kano while connected. Check the version in Settings (1.5.0); keep the same account, domain and installed shortcut. Repeat on phone and computer. Do not clear website data while unsynced changes exist.

## 5. Acceptance test
1. Create a Space named Film and a subspace named Research. Create another Space named University.
2. Add a card or link to Film / Research. In University → Add from Library, select that item. It appears in both but only once in Library. Edit in one location; read the updated content in the other.
3. Connect that item to a second item using Connect items; choose a relationship and context. Open the other item and see the incoming connection. Test list and map and navigation.
4. Create a subspace and item while offline. Reconnect, wait for Synced & saved, and sign in with the same account on another device. Verify the structure and connections.
5. In a disposable test Space, remove an item from the Space and confirm it stays in Library. Delete the Space with No and verify its children move up. Test Yes only with disposable items.
6. Register five distinct people with verified email addresses. Each should create their own private Space and items, then sign in on another device. Test account isolation, registration, confirmation and password recovery with the production email configuration before inviting anyone. Local demo tests are not a substitute for hosted authentication/SMTP and physical-device checks. Keep the existing free tiers; no new paid or AI service.
7. Test a .kano backup; export two connected items to a ZIP and import into a test workspace (creates new copies).
 
## Limits and behavior decisions
Up to 32 additional spaces per item and 100 outgoing connections, with 300 characters of context per connection. Concurrent independent memberships/relationships merge; observed removals win over edits to the same relationship, and concurrent edits to the same connection prefer the remote version. Over-limit concurrent changes are retained in a conflict copy rather than silently dropped. Concurrent parent cycles are cut deterministically. Parent-tree changes are metadata; no separate duplicates. Search and list filters include all memberships. Existing per-account cloud text/media limits remain; account limits and email delivery depend on your free-tier plan and configuration. This release is focused on curated organization, not live social feeds, table templates or AI. Phase 4 will introduce tables/planner templates.
 
The supplied desktop and phone HTML previews run locally; account sync and production preview/embedding behavior require the hosted site. The SQL smoke tests must run in Supabase; the local development environment does not have your database. If an upgrade fails, protect the local data and backup, revert the offending client commit if necessary, and leave the additive migrations installed. Avoid running old and new clients simultaneously.
