# Kano 1.1 | Real-device and deployment acceptance checklist

Complete on disposable data first. The automated logs support browser behavior; the boxes below are deliberately not pre-checked.

## Stable hosted origin
- [ ] GitHub Actions Verify and deploy Kano: verify and deploy jobs both green; actual HTTPS offline check passed.
- [ ] Open the existing Cloudflare Worker HTTPS URL, not file://, and check Settings → Install & offline displays Kano 1.1.
- [ ] Confirm Ready offline, reload, and verify existing local notes remain.
- [ ] Never upload personal backups/secrets. Check the public source repository contains no personal notes, secrets or credentials; only dist is published to Cloudflare.
- [ ] Deploy a test update at the same URL; close old tabs and apply available update; confirm notes remain.

## Each platform (iPhone Safari installed, Android Chrome installed, Windows Chrome/Edge, web)
- [ ] Install/open once online; app icon/name and standalone window are correct.
- [ ] Read mode ignores typing; edit mode opens keyboard/caret and formatting controls are reachable.
- [ ] Heading Enter returns to paragraph. List Enter continues; empty item Enter exits. Undo/redo works; test dictation/IME and keyboard shortcuts if applicable.
- [ ] Portrait, landscape, 200% zoom, reduced motion, dark/system theme and custom accent: no clipped controls; Appearance scrolls without collision.
- [ ] Test VoiceOver, TalkBack or Narrator: focus moves to dialogs, named buttons announce, Escape/back closes where expected, drawer controls are not tab stops when hidden. Test actual soft keyboard, selection handles, paste, scroll and mobile safe area.
- [ ] Create note, choose tag color, import Markdown and DOCX, export both, insert photo/GIF, test airplane mode. Save locally, close/reopen offline. Browser/device may evict storage; keep backup.
- [ ] Restore a disposable .kano backup in a separate profile; ensure note, tags, media and links match. Export unpublished shared drafts separately.

## Actual Supabase project
- [ ] Dedicated project, private bucket, RLS, expected grants and restrictive guards verified by supplied SQL.
- [ ] Three empty, controlled verified accounts pass tests/live-release-smoke.cjs.
- [ ] Sign in to same test account on real devices; confirm notes, links, images and offline edits sync both ways. Verify stale/conflicting edits preserve data. Validate pause/sign-out/sessions and reconnect.
- [ ] Open read/edit link in a separate guest browser; deny read-only write; revoke link, reload guest, confirm unavailable.
- [ ] Invite verified test member; accept, edit both devices, change role, remove access; confirm uninvited account cannot see note/media. Try independent vs overlapping edits, role changes while offline; preserve local draft.
- [ ] No sensitive real notes until all tests pass. Check provider usage/quota and confirm no paid add-ons. Backup real data before migration.
- [ ] For any broad public rollout: independent security review, accessible real-device testing, end-user signup/email/reset delivery, explicit abuse controls, privacy/terms, operational monitoring, load/backup/incident plans. Free-tier availability and unlimited usage are not promised.
