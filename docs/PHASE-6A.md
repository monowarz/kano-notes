# Kano Phase 6A — Connect your ideas

**Version 6.0.0**

This cumulative release keeps the same minimal UI and offline-first editing, plus:
- Link a note via the edit dock or Ctrl/Command + Shift + K. At a caret, the chosen note's title is inserted; selected text is kept. A link is not a public share URL.
- Stable links survive target renames and moves; reading-mode tap or keyboard Enter follows them, with a return path.
- Note details and More → Connections show outbound references, automatic backlinks and related suggestions with reasons.
- An optional focused directional map shows only explicit one-hop connections, capped for readability and responsive on phones.
- Undo and redo, archive/trash/missing target handling, full .kano backups, and Markdown portable ZIP link remapping.
- Private links use the existing account-sync and share security contracts. No new service, schema migration or paid dependency.
- Fixed an existing editing race: delayed editor focus could steal title focus during rapid interactions. Focus changes now happen synchronously at deliberate mode transitions.
- The tour includes a safe interactive connection example; no sample connection is automatically added to your real workspace.

Use START-HERE.md in the source ZIP for launch, upgrade, web, cloud and install directions. Future final package will be one complete, deployable codebase, not a patch collection. Update all synced devices to this version before adding private links.

Limitations: map is one-hop, not an entire-library graph; suggestions are lexical, not semantic AI. Word and isolated exports keep readable text when links cannot travel. Guest share links cannot expose private note links. Physical-device and live production database checks remain pending.

Next: Phase 6B authenticated collaboration and real-time co-editing, then performance, accessibility, installation and release hardening.
