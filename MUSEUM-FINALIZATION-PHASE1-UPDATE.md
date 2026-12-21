# Kano 1.9.0 — Museum Rearchitecture
**Finalization phase 1 of 3 · December 21, 2026**

Kano now opens as an idea museum. The update changes how you discover, create,
organize and open information, not how your existing account or note data is stored.
It retains Kano's original identity rather than reproducing another app's interface.

## Install on your existing repository (recommended)

You already have a deployed Kano repo and Cloudflare Worker. Use the cumulative
**1.9.0 Museum Rearchitecture Update ZIP**. It includes earlier changes as well.
The complete source ZIP is a recovery/clean-project option, not a second update.

1. Open the currently deployed Kano on your usual device. Confirm the latest
   changes are **Synced & saved** before continuing. From Settings → Backup &
   recovery, **Create a backup** and keep that .kano file somewhere safe.
2. In GitHub Desktop, select your existing **kano-notes** repository, Fetch
   origin, and pull any updates. Ensure you are on `main` and that there are
   no uncommitted changes you need to preserve. You can create a local branch
   or tag at the current release as a rollback reference.
3. Extract the update ZIP into a temporary folder. Copy the contents **inside**
   that folder into your cloned kano-notes folder; allow replacement of the
   matching files. Include the hidden `.github` directory. Do not erase
   the repository's `.git` folder, deployment credentials or local config.
   The update does not contain your personal notes or any secret keys.
4. In GitHub Desktop, inspect the changes. Commit with a description such as
   `Kano 1.9.0 - Museum Rearchitecture`. Push origin.
5. Open GitHub → kano-notes → Actions → **Verify and deploy Kano**. Wait for
   the run for your new commit on main. It must pass **verify** and **deploy**.
   If deploy is skipped, check the existing `KANO_DEPLOY_ENABLED` setting
   and the existing deployment setup rather than creating a new host.
6. Visit your current Kano Worker URL. Refresh normally; if an update notice
   appears, allow it after saving edits. On iPhone/Android/Windows, close and
   reopen the installed PWA after the update. Do not clear site data, uninstall,
   change hostname, or recreate your account merely to get the new layout.
7. Check a known note, an existing Space, a card, and an existing source/table.
   Then create a quick test card and confirm it appears from a second signed-in
   device. Remove the test card normally if desired.

**Supabase:** no new SQL, account registration configuration, key, or paid
service for 1.9.0. Keep the same project, Worker name and URL. If you previously
skipped the 1.8.0 beta migration, follow the existing
[MUSEUM-PHASE6-UPDATE.md](MUSEUM-PHASE6-UPDATE.md) for SQL 08 and the
read-only SQL 09 audit. Earlier releases also require their corresponding
migrations in order. Do not rerun destructive setup or create a new project.

**Cloudflare/GitHub:** keep the existing deployment credentials and environment
variables. The app and portfolio remain separate; nothing in this ZIP deploys
to the portfolio repository. No dependencies were upgraded. The known
rope-sequence 1.3.4 lock remains unchanged. Keep Dependabot PRs separate from
this feature release.

## What changed

- **Library is the home:** desktop/tablet wide gallery by default; Cards,
  Documents, Links, Images, PDFs and Tables are first-class items, recognizable
  by their type labels, thumbnails (when available) and saved tags. Grid/list,
  filter, sort, bulk selection and the existing source/provider/date filters
  remain available. A scoped search box searches just this collection; global
  search still searches your whole Library.
- **K-notes** is the document-only smart view. The original editor, floating
  read/edit toggle, rich formatting, undo/redo, block drag handles, Today and
  all existing document features stay intact. A document created here appears
  in Library without another copy. Cards/sources/tables are separate item types.
- **Create** opens a single menu for document, quick card, link, image/GIF,
  PDF, table, Space/subspace and document import. Inside a Space you can create
  a new item or attach an existing Library item. In K-notes, New note takes
  you straight to writing.
- **Item actions**: right-click or ellipsis on a card, keyboard context menu
  (Shift+F10/Context Menu key) and mobile long hold. Open/edit, favorites,
  selection, tags, connections, spaces, archive, trash and restore are
  appropriate to the item's state. Secondary actions include sharing,
  export, versions and supported collaboration. The original source URL is
  available from a link. Text selection and native editing menus remain
  available in writing fields.
- **Navigation**: from the museum gallery, an item opens its own reader;
  back restores the collection, active query, filters and scroll. Browser
  Back/Forward restores museum navigation within the session. View context
  is held in memory, not synced to another device. The original optional
  split view is available with the expand/contract control; the preference is
  kept for the current browser tab. A fresh tab defaults to the museum.
- **Spaces**: existing parent/child structure, canonical items, multiple
  memberships and connections are retained; right-click the Space in the
  tree for appropriate commands. No duplicate note is made.
- **Mobile**: a single Create FAB, direct Library and K-notes navigation,
  bottom-sheet-style item menu, explicit select command, existing swipe
  drawer and bottom keyboard formatting dock. The desktop reader shows a
  back control only when it needs one. The new writing shortcut exposes Today.
- Existing Idea Studio remains usable from the sidebar, including offline
  search, prompts and supported optional on-device model. The dedicated
  Studio route and deeper source/tables presentation are phase 2 work.

## Before giving it to other people

This is an intermediate feature release, not a certification that public
production is ready. Local tests use headless Chromium and an isolated
account/sync demo, not your actual Supabase project. The browser-width checks
are not real iPhone/Android/Windows device tests. Test your actual devices,
five distinct real accounts, account recovery and permissions before public
launch. Do not use real private notes as test data.

Check that the same account from web and phone sees the same original notes.
Make an offline edit, wait for the local save, reconnect and verify sync.
Repeat with a safe sample of each type. Confirm that a different account sees
none of your private items. The prior free-tier guardrails still apply;
unlimited storage and universal social metadata are not promised.

If the new layout is not your preference, use the library's split-view
control; the underlying data and original writing features are unchanged.
If verification fails, do not bypass checks. Share the actual first failed
step. To roll back, use the last known-good commit/release via your existing
GitHub/Cloudflare deployment path. Never restore an old data backup just to
switch the interface.

## Preview files

The standalone desktop HTML is a local-only sample workspace. The mobile
preview contains the same interface in resizable phone frames. They are
review tools, not the hosted app, and cannot use your production account or
production cloud data. Open the desktop preview in a modern browser. Use
the Create menu to exercise card/link/table capture and K-notes.
Changes in these previews do not modify your deployed Kano.

## For local development

In the repo folder run:

```powershell
npm ci
npm run dev
```

For the release gates:

```powershell
npm run verify
```

The GitHub workflow performs the same verification before deployment. Old
regression suites explicitly exercise the optional split layout (which keeps
the former quick-capture shortcuts), and new museum-shell suites specifically
exercise the fresh default experience. See the bundled QA report and log.

## Next phases

- **1.10.0:** provider-specific metadata, reliable title/image fallback,
  offline enrichment, source detail and reflection, deeper Spaces, dedicated
  Studio and table workflows. Fetching for every website/social platform is
  not improved by this release; existing YouTube/manual/fallback behavior
  is retained and some providers restrict embeds/metadata.
- **2.0.0:** final device, security, latency, accessibility, actual
  five-account and deployment tests, usability trial, release readiness.
