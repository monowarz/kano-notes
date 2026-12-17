# Kano — Start here
**Cumulative Phase 6B / 6.1.0 build**

This ZIP already includes all implemented phases. You do **not** need to install the previous phase ZIPs or combine code manually. The project is still in development; the final release package will use this same cumulative approach and include final verification/deployment steps.

## 1. Start using Kano on Windows (local only)
1. Extract the whole source ZIP into a normal folder, not into your Downloads ZIP preview. Do not delete the `dist` folder.
2. Install Python 3 if you do not have it. No packages are required for the supplied launcher.
3. Double-click **Start-Kano-Windows.bat**, or open a terminal in the extracted project and type:
   ```
   python start-local.py
   ```
4. Keep that window open. Chrome/Edge should open **http://localhost:8000/**. If it does not, open that exact address yourself. That address is the workspace identity; always use the same hostname and port for your local installation.
5. Complete or skip the welcome tour. Create a note. Return to reading and wait for **Saved locally**.
6. Open Settings → Install & offline. Wait for **Ready offline**. If your browser offers Install app, you can install Kano as a desktop PWA. You don't need to create an account for local writing.
7. Make a backup via Settings → Backup & recovery → Create a backup. Keep it privately.

If you only want to experiment, open the separate desktop or mobile HTML preview. These previews use a separate browser storage context and intentionally do not connect to cloud accounts. Don't confuse sample/preview data with your actual workspace.

## 2. Update an older Kano version
1. In the old build, let changes save and sync, and make a .kano backup.
2. Close all tabs/installed app windows on that device and stop the old local server.
3. Extract this **complete** build. Keep the same local URL or publish the new prebuilt web files to the same hosted origin/project path.
4. Reopen and wait for the new offline cache to install. In Settings → Install & offline, apply any update shown.
5. Verify your notes and an existing attachment before using new features.
6. Update every connected device before using private note links. Older versions cannot interpret the newly added link mark. The database name is unchanged. A backup with links must be restored with v6.0.0 or newer. If you change origin/profile, use a .kano backup or explicit cloud connection to move data; don't copy browser database files.

## 3. Put Kano on the web
1. Choose a static HTTPS host you trust (a dedicated GitHub Pages project is one option).
2. Upload the **contents** of the supplied web ZIP, not the ZIP itself, to the hosting root/path. The same contents are in source `dist/` including `.nojekyll`, `index.html`, `manifest.webmanifest`, `sw.js` and `icons/`.
3. Enable HTTPS and open the deployed URL. Check that notes work, the version is current, and Settings → Install & offline says Ready offline.
4. Never upload backups, personal notes, service-role keys, passwords, credentials or database admin secrets to a public repository. The web assets themselves contain no personal records.

Hosting makes the app accessible, **not yet your personal note data**. Cross-device note sync is optional and requires the setup below.

## 4. Connect the same note library on every device
1. If you only want to test sync, sharing and collaboration, run `node start-sync-demo.cjs` (Node 22+). Open http://127.0.0.1:8001/ and follow README's demo instructions with invented credentials. This is temporary, loopback-only and not a production database.
2. For real sync, create a dedicated Supabase project on its free plan. Before putting real notes in it, follow **SUPABASE-SETUP.md**. In SQL Editor, apply `supabase/setup.sql` for baseline sync, and `supabase/share.sql` for share links, then `supabase/collaboration.sql` for invitations and shared writing, in that order. Run the read-only verify SQL checks and the supplied live smoke scripts (two accounts for personal sync/link sharing and three for collaboration) on empty disposable accounts. If SQL/testing fails, stop and fix it. Do not run destructive resets.
3. Configure email/password Auth for your own verified account. The built-in email sender has restrictions; see the setup guide. Keep verification for public signup.
4. Copy your Supabase project HTTPS URL and publishable or legacy anon key. Never copy a secret/service-role key or database password into Kano.
5. In Kano Settings → Account & sync → Connect Supabase account, enter the public connection details and your own credentials. Sign in.
6. Review your local and cloud note counts. On the first real device, explicitly choose Upload this workspace if the cloud is empty. If connecting a new device to your existing library, select Use cloud workspace. Merge only when both contain notes you want to keep.
7. Wait for **Synced & saved**. Create a harmless test note, edit it, and confirm it reaches another profile/device. Verify a private link and attachment also reach the second device. Do not assume a network connection means sync succeeded.
8. Free service quotas and provider policies apply. The current code adds no paid service, automatic billing, or subscription. Native App Store distribution is not included in this release.

## 5. Install on mobile and desktop (PWA)
Open the same trusted HTTPS URL on each device.
- iPhone/iPad: Safari → Share → Add to Home Screen; choose Open as Web App if shown.
- Android: Chrome menu → Install app or Add to Home screen if available.
- Windows: Chrome/Edge install option if offered.
- Browser: simply use the URL.

Open the installed app once online, connect the same account if desired, and wait for Ready offline and Synced & saved. Then try writing offline. The device saves locally and syncs while the app is open and connected. OS storage eviction remains possible; maintain .kano backups.

## 6. Explore Phase 6A
1. Open a note, tap Edit, then select a phrase or place the caret in its body.
2. Tap **Link a note** (chain icon) in the formatting dock; search for another note and choose it.
3. Return to reading, then click the link. The previous note is available via the Back to… control.
4. Open Note details (Info) → Explore connections, or More → Connections, to inspect links, backlinks and related suggestions. Switch to Map for the focused view.
5. Export a library as Markdown + images ZIP to carry links among the included notes. The full .kano backup keeps exact IDs and all content.

## 7. Test collaboration
1. In the local sync demo (step 4 above), set up two DIFFERENT invented accounts in separate browser profiles. Owner A explicitly attaches the private workspace and syncs a text-only active note. Recipient B can close the attachment review after sign-in.
2. A: open Share note → Invite people to collaborate. Enter B’s account email, select Can read or Can edit, and invite.
3. B: Settings → Account & sync → Collaborations → Accept → Open. If you don't see it, refresh, verify the email and same project.
4. A: in the collaboration panel, choose Open shared writing. Both users can read; authorized editors tap the pencil. The editor saves local drafts and publishes after a short idle period. Independent paragraph changes merge; competing changes need your decision.
5. Test going offline, writing, then reconnecting. To recover a draft after closing or reloading, use Settings → Account & sync → Collaborations → Local recovery drafts. Export important drafts before clearing site data or making a backup.
6. A can change a role or remove a member, and B can leave. Public links remain managed separately. For real accounts, complete the SQL migration and live verification described in SUPABASE-SETUP.md first.

## 8. Develop and test (optional)
Node 22+, Python 3. From the extracted source directory:
```
npm ci
npm run check
npm run build
npm test
npm run test:browser
npm run test:pwa
npm run test:standalone
npm run test:transfer
npm run test:connections
npm run test:sync
npm run test:share
npm run test:collaboration
```
Automation uses headless Chromium and temporary loopback infrastructure. Live database and real-device tests are separate release gates. See docs/QA-STATUS.md, docs/CONNECTIONS.md, docs/INTEROPERABILITY.md and SUPABASE-SETUP.md.
