# Kano 1.6.0 — Idea Museum Phase 4: Tables & Planning

December 20, 2026

## What's new

A table is one private Library item. There is no separate planner account, database table, or paid service. Create it in Library or a Space. Use the Tables filter, favorites, multiple Spaces, tags, existing connections, archive, trash, and restore. Table actions are directly editable rather than using the note read/write toggle. The original writing editor is unchanged.

### Ten starting points

| Template | Default view | Purpose |
| --- | --- | --- |
| Blank | Table | Create your own properties |
| To-dos | Table | Tasks, priorities and due dates |
| Content planner | Board | Ideas, platforms, deadlines and sources |
| YouTube planner | Board | Research to script, film, edit and publish |
| Project tracker | Grouped table | Progress, blockers, due dates and priorities |
| Hook bank | Grouped table | Opening lines by type and score |
| Written posts | Board | Drafts and publication |
| Newsletter planner | Board | Issues and send dates |
| Short-form planner | Board | Reels, shorts, hooks and editing |
| Content calendar | Calendar | Publication dates and formats |

Create a table from the structure of an existing table (no rows copied). Each table can switch among **Table**, **Board**, and **Calendar**. View options set the grouping, date property, sort property/direction, and grouped table display. A Board needs a single-select property; a Calendar needs a date property. A fresh blank table offers to add the required property.

- Select a row to open its details. Title, completion, text, numbers, dates, single/multi-select, checkbox, rating, URL, Library relationships, and subtasks can all be edited.
- Add a property, rename it, change option names and preset colors, reorder columns or delete properties. To avoid unintended data conversion, existing property types are fixed (create a new property if needed).
- Move board items between statuses by dragging on desktop, or open the row and change its status on any device. The same rows appear in every view. Completed items may be hidden; search and property filters are available. Calendar entries without a date appear below the calendar.
- With a Library item property, check saved notes, links, images or other items; open linked items from the saved row. Links do not duplicate the underlying files. A table's own curated Connections work as before.
- Use the existing Focus mode to give a wide table more room. On a phone, horizontally scroll within the board, grid or calendar, not the entire page. Row details open in a properly sized dialog; on desktop the row editor opens on the right.

## Step 1 — Protect current work

Open Kano while online. Wait for **Synced & saved**. Settings → Backup & recovery → Export backup. Keep the .kano backup somewhere safe. Do not clear browser data, delete/recreate the repository, or remove your installed home-screen app.

## Step 2 — Apply the database migration (mandatory for syncing tables)

1. Open your **existing** Kano Supabase project.
2. Click SQL Editor → New query.
3. Open the extracted update's `supabase/07-MUSEUM-TABLES.sql` in a text editor. Copy **all** the SQL, paste into the query, and Run.
4. Expected result: **Kano 1.6 table migration and smoke tests passed**. If Supabase shows an error, stop and send the exact error; do not deploy yet.
5. If 04, 05 or 06 were not installed, run each missing migration in numeric order, before 07. They are included in the ZIP. Existing earlier setup and auth must already work.

07 is an additive trigger with temporary-table validation tests. It does not create a user-facing table, grant extra access, expose private records, or require new secrets. Existing per-account RLS and RPC remain intact. It retains table data if an old version sends a note without the new field, and strips JSON on permanent deletion. The trigger's real PostgreSQL execution must be checked in your Supabase SQL Editor; the local demo is not your production project.

## Step 3 — Deploy through GitHub Desktop

1. Extract the ZIP to a temporary folder.
2. Open GitHub Desktop → existing `kano-notes` repository → Repository → Show in Explorer.
3. Copy the **contents** of the extracted ZIP into the repository root. Replace files when Windows asks. Keep all other existing files, especially `.git`, `.github`, and environment configuration. Do not copy the outer ZIP folder into the repo.
4. In GitHub Desktop enter commit summary: `Kano 1.6.0 - Idea Museum Tables and Planning`.
5. Click **Commit to main**, then **Push origin**.
6. Open the GitHub repository → Actions → Verify and deploy Kano. The verify job should succeed, followed by deploy. Do not bypass the release gates. If any step fails, open it and copy the actual error/log.
7. Open your existing Kano website (same Worker URL). No new Firebase, Cloudflare, GitHub, or Supabase project is needed. Keep existing GitHub secrets and variables, including deployment enablement.

This cumulative update includes Phase 0 through Phase 4 changes. It does not replace the existing base repository or deployment credentials. The previous corrected dependency lock is retained (rope-sequence 1.3.4, no invalid ^1.4.0 request).

## Step 4 — Update phone and desktop apps

Open Kano online in the browser and installed PWA. Use Settings → Offline / update controls if a new update is offered. Apply after saves are complete. Close and reopen the app online if needed. Confirm version 1.6.0 in Settings. Repeat for other devices. Same account and same app URL.

## Step 5 — Acceptance checklist

1. Library → **New table** → Content planner → create. Add a row, select a status, set a date, add a Library relationship, and save.
2. Switch Board → Table → Calendar. Check the status and date remain; move the board row between columns, then verify it in Table.
3. Add a custom Number or Select property. Edit values and option colors. Use search and the property filter. Export CSV.
4. Put the table into two Spaces through Manage spaces. Remove it from one Space; confirm it remains in the other and Library. Test archive / trash / restore with a disposable table.
5. While offline, add a planning item; reconnect and wait for Synced & saved. Sign into the same account on another device and verify the latest row.
6. For your five people, register five different real emails using the production auth screen. Confirm email and sign in on a second device. Each account should see only its own library. Run the acceptance test before opening registration more broadly. Check email delivery and password resets; local test accounts are not real Supabase accounts.
7. Export a full backup and restore only in a safe disposable workspace; do not restore over your main data for a test. Export a portable ZIP containing the table and related notes and import it as new copies. Confirm links map to the new copies.

## Export choices and constraints

- CSV opens in spreadsheet apps; formula-like text is escaped to reduce spreadsheet formula injection. CSV is export only, not structured CSV import.
- Single Markdown and Word files contain readable row/property text; they do not recreate a functional planner. Source-linked values are placeholders rather than private object IDs.
- Kano portable Markdown/Word ZIP includes structured table JSON and CSV. Relations to included items are remapped to the imported copies. Relations to omitted items are removed with a warning. Full .kano backup preserves the original planning data, views, IDs, memberships and connections.
- Each table: maximum 300 rows, 20 custom properties, 32 choices per select, 30 subtasks per checklist, 12 related Library items per relation field, and 512 KiB of compact JSON. Existing account limits still apply. These constraints help keep local storage, sync, mobile responsiveness and the free-tier database predictable.
- Independent row/cell edits can merge. Conflicting changes to the same cell or simultaneous structural changes can produce a conflict copy instead of silent overwrite. Do not concurrently edit the same table from outdated clients. Upgrade devices together.
- Table sharing and real-time multi-person table editing are **not** enabled in this phase. Existing document sharing/collaboration is unchanged. User registration and private account sync are retained. Export CSV or a ZIP to share a table copy.
- No external AI, paid API, new database, or extra hosting service. No promise of unlimited free storage, email sends, or bandwidth; actual usage remains governed by the existing hosts.

The HTML previews are local-only tests. Production Supabase SQL, email confirmation, real-world iOS Safari/PWA, and live Cloudflare deployment still require your actual environment. Never clear unsynced local data to force an update.
