# Kano | Phase 4A — Optional account & local-first sync
Version 4.0.0 · December 17, 2026

## What has changed
Kano's existing writing, offline readiness, backup tools and minimal layout are preserved. Settings → Account & sync adds account sign-in, an explicit initial workspace choice, cloud status, pause/resume, sign-out and manual Sync now. No unsolicited upload. A first device uploads its saved workspace; another device can join with cloud notes or merge both libraries. Cloud replacement retains a reversible local recovery point.

**Synced content:** rich note documents, tags and colors, spaces, archive/trash/favorite state, referenced images and GIFs (including posters). **Device-local:** appearance settings, selection, undo history, saved local versions and recovery points. Data sync stays optional. Cloud data is private by account policy, not end-to-end encrypted.

## Sync behavior
Local transactions happen first, regardless of connection. Once saved, a durable change batch waits for the remote account. The client checks deltas, merges non-overlapping changes, creates a conflict copy for competing edits instead of overwriting either version, and awaits server acknowledgment. It retries the same operation identifier if the server response is lost. Shared metadata conflict uses the cloud value with notice. Received remote edits wait until reading mode if necessary. Recovery and .kano backup restores are intentionally disconnected/paused operations that require a fresh connection choice.

| Status | Meaning |
|---|---|
| Saving locally… | Local write has not completed |
| Saved locally | Local transaction completed, no account sync |
| Saved locally · sync pending | Waiting for remote acknowledgment |
| Saved locally · syncing | Exchanging saved records |
| Saved locally · offline | Cloud unreachable; local notes remain safe |
| Saved locally · updates waiting | Finish editing to receive remote changes |
| Saved locally · sync paused | Sync paused manually |
| Synced & saved | Server acknowledged latest durable local changes |

## Run it
The HTML previews retain all local features. The Web ZIP is ready for static HTTPS hosting. Source ZIP includes prebuilt PWA, Windows local launcher, loopback sync demo launcher, and Supabase setup/read-only verification SQL. Run node start-sync-demo.cjs and open http://127.0.0.1:8001/ in two separate profiles to test the real client workflow using invented credentials. Demo data is temporary, not production.

A genuine Supabase Free account/project owned by the user is required for internet sync. The project setup and real two-account verification are documented; no account was created, no SQL executed on a live project and no payment configured. The included live test must be run with disposable accounts before important notes are used. Actual phone installation still requires testing. Remote storage orphan cleanup, public SMTP, true CRDT collaboration and share links are not implemented yet. App quotas conservatively cap registered cloud media at 100 MiB per account and text records at 16 MiB, but provider quota can still restrict service. Portable backups remain important.

Next: 4B — revocable note sharing and read/edit access, only after live account isolation is verified.
