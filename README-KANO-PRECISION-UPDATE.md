# Kano 2.4 — Kanvas Precision Update

This source patch follows the **Kano 2.4 Native Kanvas Tools** package. It fixes the companion/new-tab header overflow and replaces modal-first drawing with direct manipulation. No Legends-side deployment or extension reinstall is required.

## Install (Windows)

1. Back up your local Kano repository and keep your existing production configuration. Extract the ZIP contents into:
   `C:\Users\monow\OneDrive\Documents\GitHub\kano-notes`
   Allow it to replace matching files.
2. In **your existing Kano Supabase project**, open **SQL Editor → New query**. Open `supabase/16-KANVAS-DRAWING.sql` from the extracted files, copy the entire SQL file into the editor, and click **Run**. Expect the result `Kanvas direct drawing protection ready`.
   - Migration 15 must already be applied (it was included in the preceding patch).
   - The migration updates validation functions, enabling small canvas elements and backward arrowheads. It does not rewrite existing items or sessions.
   - If the SQL reports an error, stop here: the transaction should roll back. Do not deploy an incompatible client.
3. In Command Prompt, from that same directory:

   ```bat
   npm ci
   npm run check
   npm run build
   npm test
   ```

   If you already have the exact dependencies installed, you can skip `npm ci`. It fixes missing dependencies such as esbuild when needed. Stop and share any errors.
4. Commit and deploy through your existing Kano Cloudflare workflow. Keep the existing Worker address, environment variables, Supabase configuration, and Legends origin allowlist.
5. Hard-refresh the Kano web app (Ctrl+Shift+R), close old Kano tabs and open a new Chrome tab. The extension uses the hosted Kanvas surface; it picks up the hosted update. All clients should reload before new small drawing elements are created.

## Using the tools

- **Text (T):** click or drag a box on the board, then type. Double-click existing text to edit. Ctrl+Enter commits; clicking away also saves. Escape cancels the current edit. Resize using corner handles; choose size, bold, italic, alignment, text color and optional fill from the selected element's contextual bar.
- **Line (L):** drag from start to end in any direction. Shift snaps to 45° increments. Resize by dragging either endpoint. Choose stroke color, width, dashed/solid stroke and arrowheads.
- **Arrow (A):** same direct drawing interaction, with an arrow at the end you drew toward. Either endpoint remains editable.
- **Rectangle (R), ellipse (O):** drag to draw; Shift creates a square/circle. The selected shape has corner handles, stroke color, weight, dashes and fill options. Reset a color to return to the theme default (or a transparent fill).
- **V** returns to selection; **H** toggles panning mode. Hold **Space** temporarily to pan. **Escape** exits a drawing tool. **Ctrl+D** duplicates a selected drawing beside the original. **Delete** removes its placement only. **Ctrl+Z** / **Ctrl+Shift+Z** undo/redo supported canvas changes. The bottom toolbar provides touch-accessible undo/redo, zoom and fit.
- Use connection ports to link drawings to existing cards and the native Legends element. Save arrangements with **Save session**; reopen through Kanvas's recent-session list or K-Library.
- The fixed Legends finder now sits clear of the bottom toolbar on narrow screens. Native, zoomable, draggable, resizable and connectable Legends behavior is retained.
- Google search remains a private, local suggestion list (the entered search and matching previously submitted queries), not live Google autocomplete.

The drawing tools use world-space placement and the existing Kanvas data model. Regular note/card resizing retains its existing minimum sizes. Small drawings use a 16-unit minimum for persisted geometry. Text uses a 64×44 minimum. Original item contents and links remain separate from saved session placements, as before.

## Local validation

Production build, TypeScript check, 178 unit tests, focused direct-drawing and Legends widget browser scenarios, and the original Kanvas regression were run against a recovered complete source tree. The large-board scenario used 1,000 elements and 999 links, including Chromium touch-pinch emulation. The browser tests use synthetic demo accounts and do not exercise your live Supabase or Firebase account. The SQL migration includes temporary-table checks run as part of its transaction; it has not been applied to your live database. Physical device/mobile Safari and actual installed Chrome extension deployment still need live smoke testing.

No production credentials, compiled output, node_modules or personal account data are included.
