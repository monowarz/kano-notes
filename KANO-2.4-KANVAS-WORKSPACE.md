# Kano 2.4.0: Kanvas workspace

## Update from 2.3.2 (do not replace your database)

1. Back up your current workspace from Kano Settings > Backup and restore. Export a full .kano backup, not just Markdown.
2. Open the existing Kano Supabase project, not a new project. Open SQL Editor > New query. Paste and run the complete `supabase/14-KANVAS-COLLECTION.sql` file from this ZIP. It follows migrations 01–13. Expect "Kano 2.4 Kanvas collection ready". It adjusts validation triggers only, does not rewrite notes or alter access policies. Stop if the query reports an error.
3. Extract the update ZIP into the existing kano-notes clone, preserving all folder paths; replace matching files. Do not delete .git, your Cloudflare Worker configuration or secrets. In GitHub Desktop, review changes, commit "Kano 2.4.0 - Kanvas workspace" and push origin.
4. Open GitHub Actions > Verify and deploy Kano. Wait for both verify and deploy to pass, including the live site test. Do not cancel, skip or disable tests. Do not merge unrelated Dependabot updates simultaneously.
5. Open https://kano.monowarz137.workers.dev/ and reload; apply any Kano update when prompted. Reload installed PWAs on all devices. Older clients do not understand the new Kanvas collection, so use the updated version on every device before creating items in K-Library.
6. Extract the separate Chrome New Tab ZIP to a dedicated folder. If you previously loaded an unpacked extension, replace its files in that same folder, then open chrome://extensions and select Reload on Kano Kanvas. If a fresh installation, enable Developer mode and select Load unpacked with the extracted folder. No Chrome Web Store fee or new service required. Open a tab and verify the Google search field, theme toggle and action icons.

## Behavior

- Existing Library and K-notes remain where they were, including any previously canvas-created material. New canvas creations and pasted images are assigned to K-Library. Expand Kanvas to reveal it.
- Add existing items to Kanvas without moving them. Reset Kanvas only clears placements. K-Library items remain.
- Save session (disk icon) stores the layout and visual connections, not duplicate file bytes. Open a session to restore the layout, replacing the currently active arrangement. Missing, trashed or archived items are skipped. The item contents and colors are live references. Saving a session is not an immutable content backup.
- Copy to Library creates a separate item with a new identity, retaining the original. K-notes copy as documents. Images share their underlying private asset reference; edits remain independent. Saved sessions are not copied as ordinary documents.
- On Kanvas, use the open-item icon to edit a source or card; clicking a link capsule body or the redirect icon opens its original URL. Drag the capsule to move it. On Library cards the separate redirect icon opens the URL.
- Right-click blank Kanvas to add items, create or save a session. Right-click an item for size and background color. Text scales with the block. Use Ctrl+V / Cmd+V with an image on the clipboard. Clipboard permission/format support depends on the browser.
- The Chrome new-tab extension redirects to Kano rather than copying accounts/notes into an extension store. Its only function is to replace the new-tab page; Open Kano returns to the normal workspace. Google search uses Google directly.
- Theme remembered before the app renders; extension redirect opens on a dark background to reduce white flashing. Chrome itself may briefly show its own loading surface and may prioritize the browser address bar over webpage autofocus.
- GIF previews retain a still poster for performance; original GIFs remain available when opened.

## Cost and safety

No new backend service or paid dependency. Existing Cloudflare and Supabase free-tier quotas still apply. The SQL migration is required before using the new collection with cloud sync. Test your real account and second device after deploy; the local demo tests do not operate on your production Supabase project.
