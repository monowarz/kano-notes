# Kano backup container 1
Binary container, not a ZIP or conventional document. MIME application/vnd.kano.backup, extension .kano. No encryption or authentication. Intended for whole-workspace portability and recovery.

- Offset 0, 8 ASCII bytes: KANO3B01.
- Offset 8, unsigned 32-bit little-endian JSON manifest byte length.
- Offset 12, 32 raw bytes: SHA-256 digest of the exact manifest bytes.
- Offset 44: UTF-8 JSON manifest, up to 32 MiB.
- Immediately following, raw asset blobs in manifest asset order: original stored media then optional GIF poster for each asset. No base64 or compression layer. Exact length required. Aggregate media ≤100 MiB including posters.
- Manifest object: format "kano-backup", version 1, createdAt (Unix ms), workspace (schema version 1, notes, settings, spaces, tagLibrary, lastId), revisions (bounded local note checkpoints), assets (metadata sans blobs, bytes, posterBytes, checksum, optional posterChecksum and posterMime). SHA-256 hex lowercase for media checksums. Note document is Tiptap JSON; Markdown/plain fields are projections. Image nodes reference asset IDs, not URLs.
- Decode validates format, UTF-8, checksum, bounds, IDs and uniqueness, workspace metadata, document schema, image references, file signatures and image decode; unsupported or tampered files are rejected before mutation. Verified content digest becomes restored media hash.
- App restore: save current pending edits, validate candidate, transactionally replace metadata/notes/assets/revisions and retain one separate pre-restore snapshot. Optimistic metadata revision rejects stale tabs. Backup never contains its own nested recovery point. Undo swaps prior/active snapshots.
- Local file compatibility depends on browser support for Blob, IndexedDB, and Web Crypto; use HTTPS/localhost if a file preview cannot generate or verify checksums.
