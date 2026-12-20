# Kano 1.2.1 — Idea Museum, Phase 0
Foundation update, December 20, 2026. The first step toward Kano 2.0; this is not the mixed-media Library yet.

## What changes
- Only tags referenced by existing nondeleted, nontrashed notes are shown as reusable tags. Archived note tags remain useful; Trash retains tags for its own filter and restoration. Unselected new tag drafts do not persist. Old unreferenced dictionary records remain hidden rather than being physically deleted under the old sync protocol: a concurrent offline edit may still reference one. A later versioned migration can safely garbage-collect them.
- Nine preset tag colors. Choose a color when creating a tag; tap the colored dot of an existing tag for its accessible palette. Legacy custom colors are preserved until changed. Application accent color remains fully customizable.
- Six-dot block handle: when editing, hover over or select a top-level paragraph, heading, list, checklist, quote, code block or image. Click/right-click the handle for Move up/down, Duplicate, Copy as Markdown, Delete. Drag to reorder on desktop; the touch handle supports tap/long-press and drag, with move buttons as alternatives. Undo/redo covers the changes. Entire lists/quotes are moved as top-level blocks, not individual internal list items. Dragging beyond the visible region is not yet auto-scrolling; use move buttons for long notes.
- The controls are outside the editable document, so no new persisted block schema or Markdown syntax is introduced. Read mode, keyboard formatting, notes, profile, prior accounts, sharing and existing persistence stay intact.
- Version bumped to 1.2.1; builds are regenerated through the standard verification pipeline.

## Install as an overlay on the existing working 1.2 repo
1. Open Kano on each device and wait for Synced & saved. Export a .kano backup from Settings → Backup & recovery. Do not clear site data.
2. GitHub Desktop → select monowarz/kano-notes → Fetch origin → Pull origin if available. Confirm main is selected.
3. Extract Kano-1.2.1-Museum-Phase0-Update.zip. Copy its contents into the existing clone, preserving .git. Replace matching files when Windows asks. Do not commit the ZIP or manually copy generated previews into GitHub.
4. Commit as "Kano 1.2.1 - Idea Museum foundation" and Push origin.
5. In GitHub Actions → Verify and deploy Kano, wait for verify and deploy to pass. Keep failures visible; do not disable tests. If you already deployed 1.2, no new SQL migration, keys, account, hosting project or settings are required.
6. Open the same existing Cloudflare Kano URL. Settings → Install & offline → Check for updates → Apply ready update. Reopen installed PWAs and verify the version on every device.
7. Try a disposable note with three paragraphs and formatting. Use the six-dot handle to move, duplicate, delete and undo. Create a tag, pick a preset color, remove its last reference, and reopen the tag dialog. Check that the tag has disappeared. Verify current notes, tags, profile and sync still work. On iPhone/Android verify tap, long hold, keyboard, clipboard and scrolling using the physical device.

If 1.2 has not been deployed, first follow the prior 1.2 update instructions and apply its existing 03-LIBRARY-DELETION.sql migration before applying this patch. No SQL changes are introduced here.

## Five independent accounts are mandatory
Phase 0 adds a local browser regression creating five separate demo accounts with unique names/credentials, writing a private note to each, and signing in to every account on a fresh browser context to check that it only receives its own note. The backend is a local contract emulator, not the live Supabase project. Public release still requires verified real email signups, password reset, real server-side access isolation, media quotas, cross-device sync and all Library item types, Spaces, tables, and new features verified for five independent accounts, under the free-tier resource limits. No requirement to enable billing. This gate must not be dropped.

## Next
Phase 1: mixed Library foundation and additive, versioned item/space/membership architecture — without changing legacy IDs or silently overwriting existing documents. See the Idea Museum blueprint. Do not run migrations on production before backups, disposable-cloud testing and old-client compatibility verification.

The supplied source is an incremental update; the standalone preview contains demo notes only and does not connect to your existing account. No production deployment or SQL execution was performed on your behalf.
