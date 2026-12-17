# Kano Phase 6A — Connected knowledge

Version 6.0.0

## Design

Connections are a writing tool, not a new folder hierarchy. Ordinary notes still look like ordinary notes. In editing, the chain icon in the format dock is **Link a note** (Ctrl/Command + Shift + K when the body is active). Select a phrase within one text block, or put the caret where you would like the target's title. Choose an active existing note from the searchable picker. The visible text is editable, normal rich text; no Markdown notation is required. To change/remove a link, position the caret inside it, reopen the picker, and select another note or Remove link. Undo/redo treat link edits as document changes. Code spans/blocks and multi-paragraph selection are not linkable. Current note and trash are excluded from new targets.

Return to read mode to follow a link; Enter also opens a keyboard-focused link. A temporary Back to… button returns to the previous note and scroll position; standard library navigation resets the trail. The custom label does not auto-rename (it is your prose), but the note's ID points to the actual title/location. Archived targets can open read-only; trashed or missing targets remain marked unavailable and are not silently deleted. Restore a trashed target to revive the link. To repair a missing destination, edit its link text and choose a new destination.

Open Note details → Explore connections (or More → Connections):
- **Links from this note**: outgoing explicit references, deduplicated by target.
- **Linked from (backlinks)**: notes referring here. Derived directly from structured writing; undo, restore, rename and sync need no separate backlink database. Trashed source notes are excluded; archived sources are labeled Archive.
- **Related notes**: at most five local suggestions, ranked by shared normalized tags, title words, and body terms. Existing connections, archived/trash and self are excluded. Reason is shown. This is lightweight lexical matching, not AI semantic search or a guarantee that two notes are relevant.
- **Map**: a bounded, directed one-hop view (up to eight incoming/outgoing cards each, remainder in List). It deliberately avoids a sprawling force-directed graph. Tap a card to open its note; the next note's connections can be explored in turn. Unavailable targets stay visible in outgoing lists. No unrelated suggestion is drawn as an actual edge.

The link mark is `noteLink` with one validated local noteId. No URL runs, no network is needed to resolve it, no separate index is synced. Private marks travel in the existing note record during sync. The target may not be present yet (e.g. archived in another library or missing); a missing target must never block an otherwise valid sync record. Links follow the original stable IDs, including in conflict copies; the existing conflict reconciliation does not invent new targets from names. Update all clients before creating linked notes.

## Export and data control

- A full .kano backup preserves structured marks, local IDs, attachments, historical versions, tags and metadata. Phase 6A imports earlier backups; earlier versions cannot restore/render the new mark safely.
- Markdown ZIP exports use standard relative file links for targets included in the same selected package. Import generates fresh IDs for every packaged note and maps relative references to the new copies, including Markdown links to a .txt/.docx in the same ZIP. It does not trust raw exported local note IDs. External URLs are never opened or fetched by the importer. Relative link anchors/fragments and complex Markdown syntax may be simplified. A self-link is kept as text. Unresolved links are text.
- Word, standalone Markdown, and Markdown ZIPs without the destination preserve the readable label, not private IDs. Word and incomplete ZIP exports warn. For links to survive an export/import, select all connected notes in Settings → Export notes → Markdown + images ZIP.
- The app does not send link contents or suggestion text to AI services. The only network data is user-consented cloud syncing or separately invoked guest sharing, as before.

## Share policy

Private note IDs are not public share URLs. Existing Phase 4B share policy rejects unknown/private marks. Kano will not create guest read/edit URLs for a linked note. When an existing shared note receives a private link and that revision is synced, the server revokes its active share; offline changes do not immediately revoke server access, so explicitly revoke online first if needed. Already viewed/copied text cannot be recalled. Word/Markdown export can be used to create a separate plain copy when you intend external sharing. No additional Supabase migration is introduced in Phase 6A. The local emulator verifies behavior, while actual SQL/RLS live checks remain necessary.

## Next
Phase 6B focuses on authenticated collaboration, permission boundaries and live co-editing; release hardening/device and native/PWA validation follow. 
