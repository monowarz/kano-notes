# Kano Phase 2 — working local-first core

## Implementation record
1. Replaced body contenteditable commands with Tiptap 3.35.2, a ProseMirror canonical JSON schema, transaction undo/redo and selection-aware formatting. Read and edit use the same editor. Retained approved shell/brand/tour/appearance and mobile layout.
2. Added Dexie/IndexedDB repository. Separate metadata, note, attachment and content revision stores; debounced queued writes; explicit completion/failure/conflict. Saved locally means the transaction resolved. Original Phase 1 localStorage remains untouched during same-origin migration.
3. Added structured image/GIF nodes with local binary blobs. Validated signatures and actual decode; static resize and transparency-safe WebP/PNG path; GIF preserved and click-to-play; image download, remove, undo, local usage display and caps. No external images automatically fetched from pasted HTML.
4. Added bounded prior-content recovery modal and same-origin stale-tab protection. Restore saves a pre-restore checkpoint.
5. Kept Markdown projection and existing text/Markdown import/export. Images export as explicit text placeholders pending complete portable media support. No DOCX yet.
6. Built standalone desktop and mobile review HTML files with zero runtime dependency on network/CDNs.

## Deliberate deviations and boundaries
The roadmap initially called for a React/TS rewrite. This phase uses modular TypeScript, Tiptap and Dexie with the accepted HTML/CSS/controller shell so visual regressions are minimized. React is deferred, not simulated. Phase 2 is verified in Chromium desktop and emulated mobile contexts; physical keyboard/touch/IME and other browser verification remain. Local revision checkpoints are not full version history, and edit undo is session-only (eight recently opened note editors). Local media removal preserves blobs for recovery, so unused media requires future cleanup. No cloud sync claims; no installable PWA/native package yet.

## Limits
- Static input: 8 MiB; output: 2 MiB and 2560px longest side, preserve alpha.
- GIF: 5 MiB and no side over 4096px; static poster/play manually.
- Decoded static guard: 40 megapixels / side at most 10000px.
- Local stored asset quota: 100 MiB including posters; browser quota may be lower.
- Basic import: .txt/.md/.markdown up to 1 MiB.
- Durable checkpoints: 12 per note, at least 30 seconds between ordinary checkpoints, plus pre-restore capture.
- Save delay: 300ms after edits; queued writes plus best-effort flush on mode/view switch, blur and visibility/page hide.

## Next
Phase 3: installable offline PWA with stable hosting origin, storage persistence/recovery export, offline startup tests, recovery safeguards, physical mobile platform verification and media cleanup. Further phases remain in the roadmap.
