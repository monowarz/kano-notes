# Kano Phase 6B — Write together
**6.1.0 · December 17, 2026**

The cumulative Phase 6B build extends Kano's existing offline-first, private-by-default workspace. It preserves the approved writing experience, accent customization, green brand, responsive layouts, Markdown and Word transfers, image/GIF attachments, private note connections, personal sync and public guest links.

## What's new
- Email-address invitations for known verified accounts. The recipient sees the invitation (including sender identity, note title and role) in Account & sync → Collaborations, and explicitly accepts.
- The owner controls read/edit rights and removal; recipients can decline or leave. Neither guests nor invited readers gain access to the owner's library, tags, spaces or attachments.
- Focused shared writing uses the same visual editor and read/edit pencil toggle for desktop and mobile. Formatting toolbar is available only in edit mode. No Markdown syntax in the writing surface.
- Automatic save to local recovery draft, then version-checked publish after short inactivity. Active sessions exchange confirmed revisions; unchanged polling transfers only a small version/permission response. Independent top-level paragraph changes can merge; overlapping changes show both copies and require a deliberate choice.
- Version-safe retry, local draft recovery/export after offline editing, role downgrade and revocation. The owner's personal note syncs back into their library after the shared session closes.
- A migration and read-only privilege verification SQL file, a separate three-verified-account live smoke script, and a zero-cost demo using two separate browser profiles with invented credentials.

## Deliberate design choices
Keep collaboration inside Share note and Account & sync. No extra notes/sidebar branding, no public account directory, or clutter from collaborator avatars in the normal private writing view. An explicit invitation does not send an email, and a recipient need not upload their private notes. Public links are separate permissions. Rich collaboration is text-only until attachment-specific permission design is audited. Account memberships are server-enforced when the server has received a change; copies already read or saved cannot be revoked.

This is near-live, conservative block-level co-editing, not character-level CRDT synchronization or live cursors. Cold offline access covers your own library and your existing unpublished collaboration drafts, not arbitrary new shared notes. Unpublished collaboration drafts are browser-local and excluded from .kano backups: export them separately. Local storage is not encrypted. Real Supabase SQL and physical iPhone, Android, Windows device verification remain pending.

## Test it
See START-HERE.md, README.md and docs/COLLABORATION.md. The supplied standalone previews cannot open a real session. Run the prebuilt local demo without npm install using Node 22+ to try two accounts. For actual cross-device collaboration, apply and verify the supplied SQL migrations in a dedicated free Supabase project, host the static web build over HTTPS, and use distinct verified accounts on that project.

## Next phase
Phase 7: performance, mobile keyboards, navigation and accessibility, animations and reliability. Phase 8: final release hardening and cumulative handoff with step-by-step deployment and installation for web, Windows, Android and iOS. The free route remains an installable PWA; paid application-store distribution is outside the zero-cost scope.
