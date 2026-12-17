# Kano Phase 5 — Own your ideas

**Version 5.0.0**

The focus is data portability without turning the writing screen into a file manager.

## What changed

- Genuine local Word (.docx) import and export, including familiar headings, basic formatting, lists, and embedded compatible images.
- Richer Markdown import and export; plain text stays literal; simple tags metadata recognized. Markdown's source syntax is not exposed in the rich editor.
- Multi-file imports and ZIP folders; a concise review for potentially lossy or batch imports. Choose a destination before saving. Existing notes and files are never replaced.
- Export a note to .md, .docx or image-inclusive .zip. Settings supports bulk download as Markdown/media or Word ZIP. A portable manifest retains tag colors, not private credentials or share secrets.
- Bounded ZIP parsing, CRC checks, safe archive paths, no external image downloads, XML declaration rejection, and a single IndexedDB transaction for import. Identical stored images deduplicate.
- Transfer messages use the same neutral status/toast design as the rest of Kano. Desktop and mobile layouts retain the existing design language.
- No new npm dependencies or paid API. Existing PWA, sync and sharing features remain available. No new Supabase schema change is needed for Phase 5 (the earlier sync/share migrations are still necessary if you enable those features).

## Try it

1. Open the desktop preview, or the mobile preview for a narrow viewport.
2. In Import notes select a real .docx or several .md files. Word files containing a table will explain the conversion; choose an import destination.
3. Open the imported note. Use More → Export Word (.docx) and open the downloaded document in your preferred Word-compatible program.
4. Try image-inclusive ZIP export and then import the ZIP as new copies. In Settings → Export notes, choose a scope and output format.
5. For full data safety, keep a .kano backup as well. Preview browser data is isolated by browser/origin; use a backup to move it deliberately, and hosted HTTPS for actual cross-device sync.

## Decisions and limits

Kano stays a notes editor, not a full Word page-layout application. Word imports and exports preserve supported structures, not exact pagination or every feature. Remote images and executable content are not loaded. Tables become readable text; unsupported structures can be simplified. Single-file imports without warnings proceed automatically for fast capture. Portable exports preserve note text, media and tags, rather than recreating a workspace. See INTEROPERABILITY.md for full notes.

Phase 6A: connected knowledge — internal note links, backlinks and related notes, designed without adding daily-life clutter. Phase 6B: authenticated collaboration and live co-editing, after live sync and authorization checks. Native app store packaging and production validation remain future work.
