# Kano 1.7.0 — Idea Museum Phase 5: Idea Studio

December 20, 2026

Kano moves from collecting information to making something of it. Idea Studio is an optional area of the existing private workspace, not a separate account, dashboard, or paid service. Existing notes, cards, links, media, tables, nested Spaces, sharing and offline editing remain in place.

## 1. What changed

Open **Idea studio** from the sidebar (on phones, open navigation first). It is also available in an item's action menu or Connections panel.

| View | What to do |
| --- | --- |
| Revisit | Rediscover older items based on their last edit date. Choose 7, 14, 30 or 90 days, a Space and item type. Skip a suggestion for the current session. |
| Connections | Choose an item. Kano ranks other active items using shared tags and informative saved words, explains matches, excludes already linked items, and lets you explicitly connect them. |
| Find ideas | Enter a topic, words or a question. See ranked matching items, a real saved-text excerpt and the reason for the match. Filter by Space or type. |
| Reflect | Select up to four starting items, then create a new normal document with real links, questions and a next step. It opens for editing in Inbox. Your original items aren't rewritten. |

Use **Use in reflection** on a result to add it to your starting points. Remove it by tapping its chip. From Connections, **Use starting item** adds the anchor itself. After building a set, tap **Reflect**. Change the document title and tap **Create reflection**. Reflections sync like any other note, or save offline until you're connected.

The index uses saved titles, tags, written notes, source details, reflections, timestamped moments and supported text in table properties/rows. It does not download, scrape or invent source text. It does not transcribe videos, read the contents of binary PDF files or perform OCR. Image/PDF items can be found through their title, tags and saved annotations. Suggestions are weighted word/tag matching, not semantic embeddings or generative answers. Only the latest 1,500 active items are searched in this bounded initial index, with capped text and terms per item. Revisit also considers older active items outside that search index. Archive and trash are excluded. Space matching includes additional Space memberships. No private content is sent to a new service.

## 2. Optional local AI drafting

The non-AI Studio, including suggestions and reflection prompts, works offline without installing a model. A supported desktop Chrome browser may expose its built-in on-device LanguageModel API. This capability varies by browser, device, operating system, and available model. Look in **Reflect → Local AI drafting** after picking sources.

1. Review the excerpts (maximum four, up to 900 characters each).
2. Optionally enter a focus question.
3. Click **Check availability**. If unavailable, simply use the reflection prompts.
4. If available, click **Generate local draft**. If a download is offered, **Download model & draft** is an explicit choice; Chrome manages the model, not Kano. It can need substantial disk space and a stable, unmetered connection. Cancel if you don't want to continue.
5. Review or edit the unverified output. Tick **Include this reviewed draft in the document** only if you want to save it. Create reflection.

There is no AI API key, paid inference or server model setup. Chrome's published desktop requirements include 22 GB free storage on the Chrome profile volume and suitable hardware; the free-space requirement is not the model download size. On-device generation depends on model availability. No mobile generative support is promised. Browser model availability and generation were simulated in automation; actual model download and hardware inference have not been verified. See [Chrome Prompt API](https://developer.chrome.com/docs/ai/prompt-api) and [built-in AI requirements](https://developer.chrome.com/docs/ai/get-started).

Generated output may be incorrect. Kano displays it as literal, untrusted text, never executes it, and only includes it on explicit confirmation. Model input consists of the selected bounded excerpts and the optional question, not the entire Library. Selected sources, skipped items, index and unsaved draft are ephemeral for the current Studio session. A reflection document you create is stored and synced normally.

## 3. Update your existing app (no new SQL migration if you're on 1.6)

1. Open Kano online. Wait for **Synced & saved**.
2. Settings → Backup & recovery → Export backup. Keep the backup outside Git.
3. If you're coming from Kano 1.6.0 and already applied SQL 04–07, **do not run any new SQL**. This phase uses the existing item and note schema. If you're earlier than 1.6, apply missing migrations 04, 05, 06, 07 in that order using the corresponding included phase guides. Verify migration success before deploying. First deployment of an older base may also require earlier configuration.
4. Extract the cumulative ZIP to a temporary folder.
5. Open GitHub Desktop → your existing kano-notes repository → Repository → Show in Explorer.
6. Copy the **contents** of the extracted ZIP into the existing repository root and replace matching files. Preserve .git, existing .github workflow/config, other base files and environment configuration. Do not replace the entire repository or create a new project. The ZIP is a cumulative overlay for your existing Kano repository, not a standalone new repo.
7. Commit with summary: **Kano 1.7.0 - Idea Studio**. Push origin.
8. Go to GitHub → Actions → Verify and deploy Kano. Wait for both verify and deploy to pass, including the production live-host check. Do not bypass release gates. Send the actual failing log if there is any error.
9. Open your existing Kano URL and installed PWA online; apply available update in Settings, or close and reopen after saving. Confirm version **1.7.0**. Repeat on other devices. Do not clear site data or uninstall the PWA.

No new Firebase, Supabase or Cloudflare project, API token, subscription, or new domain. Existing service free-tier quotas still apply. At least five accounts must remain supported, subject to normal Auth and storage limits.

## 4. Acceptance checks on your actual deployment

- Register/sign in using separate accounts; verify their libraries and Studio results are isolated.
- Save a pair of notes with distinctive, overlapping terms; search them, select them, and create a curated connection.
- Create a reflection from two items. Open the linked sources; ensure the original notes are unchanged.
- Reopen on another signed-in device; ensure the reflection and connection sync.
- Open the installed app offline after caching online, search saved content and create a reflection; reconnect and verify sync.
- Switch to mobile and dark mode; test navigation, filters, source selection and creating a document.
- If available and desired, check native local model availability, explicitly download, generate and review. Do not depend on the optional model for core functionality.

The release's local verification uses test accounts, a simulated backend, and Chromium including narrow-screen emulation. Actual Supabase Auth/RLS/storage, physical iOS/Android devices, model availability, and live production deployment remain real-world gates. See docs/MUSEUM-PHASE5-QA.md for results.
