# Kano Phase 2 implementation contract

Follow ROADMAP.md (user feedback decisions and revised phase order) and DESIGN-SYSTEM.md. Keep the warm original visual system. Replace the dependency-free contenteditable demonstration with React/TypeScript + Tiptap/ProseMirror structured editor, semantic serialization, robust transactions, selection and formatting commands, undo/redo, Markdown projection and migration strategy. Production Editor read-only state and editable state use the same surface; new notes enter editing immediately.

Use IndexedDB/Dexie for note records, settings, reusable tag registry, attachments (blobs), revisions and local search; do not put base64 images in localStorage. Use UUID IDs independent of filenames/titles. Debounced durable local transactions and clear local error state. Prepare attachment caps and future sync outbox per ROADMAP.md. Do not claim sync before server acknowledgment.

Phase 2 acceptance: desktop/mobile document creation, real formatting (heading/quote/list/inline reset per user), IME and keyboard navigation, safe paste, scroll/selection, undo/redo, tags and colors, custom accent, focus and mode toggle, local attachment caps, local save recovery, search, archive/restore, and responsive verified interactions on actual browsers. No unimplemented controls. Phase 3–8 as documented.
