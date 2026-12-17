# Kano | Phase 4B — Controlled note sharing
Version 4.1.0 · December 17, 2026

## What's new
- Link icon in each note toolbar opens a quiet sharing dialog. Default private. Text-only active notes are eligible once their current content is acknowledged by the cloud.
- Choose Can read or Can edit. Select an expiry (1, 7 or 30 days; 7 days default). Confirm anyone holding the link gets the selected permission. Copy the generated link; its secret is not retained by Kano for later copying.
- Replace link to change permission or rotate it; old links cease granting new access. Revoke immediately while online. Account & sync → Shared links manages all active links for the authenticated account, even when not browsing those notes.
- Guest view is a separate document screen with Kano branding, read-first presentation, optional dark theme, responsive formatting dock, undo/redo and explicit save for edit links. No private library or app account is required for the guest.
- Save edits directly to the original cloud record. Competing drafts do not overwrite the newer revision. Download a rejected draft as Markdown, then load latest and merge manually. Owner receives guest edits through normal sync; Phase 4A conflict-copy protection still applies.
- Guest saving requires internet; offline draft remains in the tab, with explicit download. No false cloud-save confirmation.

## Try now
Extract the Source ZIP and run Start-Kano-Sync-Demo.bat (Node.js 22+) or node start-sync-demo.cjs. No npm install required for prebuilt demo. Use invented accounts and sample notes only. Open Settings → Account & sync → Try local sync demo, register and connect the workspace. Wait for Synced & saved. Create a text-only note and use its link icon. Open links in separate browser profiles or an incognito browser. The demo only works on the same machine/server and loses remote data on exit. Standalone desktop/mobile previews still test offline writing; they cannot create actual links.

## Decisions and limitations
V4.1 retains the V3 IndexedDB schema and portable backup compatibility. One active link per note, 100 per account, 7-day default. Attachments and GIFs excluded from sharing until separately scoped media authorization is implemented; no recipient can browse other notes, tags or spaces. Guest access is by possession of a secret URL, not identity, and is not end-to-end encrypted. Revocation cannot erase retained copies. Pause or sign-out is not revocation. Archive/trash/media insertion revokes once synced. Real Supabase setup, SQL/RLS tests, live hosting and physical mobile device testing remain pending. Local testing does not prove production security.

## Next
Phase 5 — DOCX import/export, richer portable Markdown/media export and interoperability. Named invitations, image-aware links, comments and real-time collaborative editing remain later.
