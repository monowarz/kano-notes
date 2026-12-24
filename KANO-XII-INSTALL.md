# Kano × Legends — Native Kanvas tools
Source patch for **Kano 2.4** with the XI connector already installed. No replacement Chrome extension is needed.

## Installation

1. Back up the `kano-notes` repo. Extract this ZIP directly into `C:\Users\monow\OneDrive\Documents\GitHub\kano-notes`. Replace matching files, keeping local config and any uncommitted work.
2. In the existing Kano Supabase project, open the **SQL Editor → New query**. Open `supabase/15-KANVAS-DECOR.sql` from the ZIP, paste the whole file into the editor, and click **Run**. It adds a validation/preservation trigger and tests temporary records; it does not rewrite existing records. This assumes the 14-KANVAS-COLLECTION migration is already applied. If any error occurs, do not deploy the client; the migration transaction rolls back.
3. In Command Prompt in your Kano repo, run:

   ```bat
   npm ci
   npm run check
   npm run build
   npm test
   npm run test:kanvas
   ```

   `npm ci` installs the locked dependencies, including esbuild; it requires npm registry access on your computer. If a check fails, stop and share the error. Optional new-feature scenario: `node tests/legends-companion-browser.cjs`.
4. Push the source through **your existing** Kano Cloudflare deployment flow. Do not create a new Worker or overwrite your production environment variables. If using a non-Firebase custom Legends domain, keep the configured `KANO_LEGENDS_ORIGIN` build variable and exact hosting allowlist from the prior connector.
5. Reload Kano and open a new Chrome tab. The extension already opens the hosted Kanvas, so the web deployment updates both.

## How to use

- The monochrome Legends locator at the bottom-right is fixed to the screen. Click once to create/find the actual Legends object in your Kanvas world. Click that object's mark to expand the board. Drag its header to move it, drag the bottom-right handle to resize, or use its connection port to link to another object. It scales with zoom. Saved canvas sessions store its position, size and connections. The expanded/collapsed state and connection address are device-local; the widget itself is a native K-Library item, not a normal Library item.
- Enter your **existing, verified** Legends HTTPS hosting address if required. The iframe uses the actual signed-in Legends board, not a second task database. Sign in within the panel if the browser isolates storage. Oaths are view-only. Kano's theme is passed only to the allowed Legends origin; no task data or authentication tokens are sent to Kano.
- X hides the canvas widget and finder without deleting the object or its links. Right-click blank Kanvas → **Show Legends** to bring it back; **Find Legends** centers the camera.
- Right dock: T (text), line, rectangle, ellipse. Text supports size, alignment, weight, italic, foreground and background; line supports direction, stroke, dashes and arrowheads; shapes support fill and outline. Click the selected object's format button to edit; use the same native resize and connection controls.
- Click **Kanvas ▾** → up to six recently saved sessions. Opening a session still asks before replacing the current arrangement. K-Library uses your normal sorting and consistently sized session/element tiles. Subspaces use consistent card widths.
- Google search suggestions show the entered search plus matching local submitted queries. This is not a live Google prediction API: keystrokes are not sent to Google until you choose a search.

## Validation scope
TypeScript check, production build and 174 automated tests passed using a recovered complete Kano source tree. Existing Kanvas browser regression and the focused native-widget scenario use synthetic demo accounts, including an iframe mounting test (not a live Firebase login). SQL is supplied with an in-transaction temporary-table probe; it was not executed against your Supabase project. Your deployed cross-origin sign-in and mobile Safari should be smoke-tested after installation. Reload all active Kano clients before creating new native drawing objects.
