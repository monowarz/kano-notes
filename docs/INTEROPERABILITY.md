# Kano · Document interoperability

**Updated for Phase 6A / 6.0.0**

Your notes should be useful outside Kano, without a paid converter or an AI API. All conversion runs in the browser. A working cloud connection is unnecessary for import and export; cloud sync, if connected, runs afterward as usual.

## Import

1. Open **Import notes** in the sidebar (on mobile, open Menu) or Settings.
2. Select one or multiple .md, .markdown, .txt, .docx, or .zip files.
3. Single, warning-free documents import immediately. ZIP archives, batches and documents with formatting warnings display a review with note titles, image count, simplifications and a destination selector.
4. Confirm. Kano creates new notes, never overwrites the source files or existing notes. The entire accepted batch appends in a single local transaction; if the transaction or file parsing fails, nothing is appended. Referenced unsupported images can be intentionally omitted with a warning instead of blocking the whole file.
5. Existing tag colors take priority if a tag name already exists. New Markdown front-matter tags or portable-package tags become available in the tag picker.

Plain text is literal, not interpreted as Markdown. The Markdown importer supports common headings, bold/italics/strike/underline, inline code, code blocks, quotes, rules, ordered/bullet/checklists, nested lists, simple front matter (title and bracketed tags), and local standalone image references inside a ZIP. A first level-one heading becomes the note's title. HTML is not executed; complex Markdown syntax and tables may be simplified. Link labels and URLs become readable text unless a ZIP contains the relative destination document; those links are converted into private internal note connections. No URL is fetched. Remote images are never fetched.

## Word (.docx)

**Supported core structure**: title or first Heading 1, headings, paragraphs, line breaks, bold, italic, strike, underline, common numbered and bullet lists, inline code/quote/checklist/rule styles used by Kano, and supported embedded JPG/PNG/WebP/GIF images. Word documents are real OOXML packages; exported files contain document, styles, numbering, relationships and media. They are not renamed HTML documents.

**Not pixel-perfect Word reproduction**: tables import as readable text rows. Heading levels beyond Kano's available levels are mapped to subheadings. Headers, footers, comments, footnotes, tracked changes, fields, special numbering, image positioning, fonts, page geometry and advanced style/layout may be simplified or omitted; complex links become readable text. Media in inline positions or complex nested layouts may move to separate blocks. Import cannot reliably detect every unsupported Word feature. Macros and embedded executables are not executed or imported. Encrypted files, old binary .doc, .docm and unsupported archive encodings are not supported. WebP may be converted to PNG for Word compatibility; GIF bytes are embedded, but Word may show a still frame. Inspect exports before relying on formatting. A python-docx-generated fixture was imported and a Kano-generated document was successfully opened with python-docx. Microsoft Word, LibreOffice and physical iOS/Android installations have not been tested.

## Export

| Choice | What you get |
|---|---|
| More → Export Markdown | One UTF-8 .md text document. Images are named placeholders; choose ZIP to keep image files. |
| More → Export Word (.docx) | A formatted Word document, supported images embedded. |
| More → Export note + images (.zip) | Markdown file plus the original **stored** media, relative links and tag metadata. |
| Settings → Export notes | Active library, all notes including archive/trash, or current space; a ZIP of Markdown + media or Word files. |
| Settings → Backup & recovery | The full .kano workspace backup, including structured content and stored media, local checkpoints and workspace metadata. |

Portable ZIPs include notes/, media/ (Markdown packages if there are images), kano-manifest.json, and a short README.txt. All names are generated safely. Media files are retained once per distinct stored asset, referenced by relative paths. KANO's media pipeline may have resized or optimized original uploads; a portable ZIP preserves the resulting stored file, not an unretained original. On reimport, tags and their colors (unless existing tags conflict) are restored; notes are new copies in the chosen destination. The original space name is informational. Archive/trash/favorite status, revision history, timestamps, account secrets and share capabilities are not recreated. Markdown ZIP exports preserve private internal links between included notes via relative file paths. On import, the destination IDs are remapped to the new copies, not to old workspace notes. Links outside the package become text with a warning. Word and standalone Markdown preserve the display label, not the private link. A .kano backup retains exact link IDs. Choose .kano for full local recovery.

## Bounds

- Up to 200 notes per import or bulk export; up to 128 MiB of selected input or ZIP output.
- Markdown/plain text per file: 1 MiB. DOCX per file: 32 MiB.
- Archive: up to 2,500 entries, 160 MiB expanded, 32 MiB per entry. Stored or deflate ZIP; no encryption or ZIP64.
- Image input: 8 MiB; stored static image: 2 MiB, up to 2,560 px longest side. GIF: 5 MiB, up to 4,096 px longest side. Local total 100 MiB including posters. Image dimensions and signatures must pass validation.
- For cloud syncing, existing Phase 4A caps remain in place. A local import can succeed when the cloud limit prevents synchronization. Keep a backup and resolve sync status before relying on a second device.
- Current browsers must support ZIP deflate decompression and local storage. No paid conversion service is configured.

## AI workflow

Ask an AI tool to produce Markdown with clear headings, lists, code or checklists. Save the output locally as .md and import it; the result becomes rich text you can edit normally. Export to Markdown when you want to give your notes to an AI tool, choosing what to share. Kano does not automatically send notes to AI or make network requests during format conversion.
