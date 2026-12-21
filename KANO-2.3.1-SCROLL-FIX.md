# Kano 2.3.1 | Mobile gallery scroll fix

This is a targeted follow-up to Kano 2.3.0 (Kanvas), not a fresh installation. The GitHub Actions verification job reported a failure at the mobile gallery return scroll assertion. Because verification precedes deployment, the failed verification did not deploy the new build.

## Install over your existing repository

1. In GitHub Desktop, select monowarz/kano-notes and fetch/pull any incoming changes. Confirm that the 2.3.0 Kanvas commit is already present.
2. Extract the 2.3.1 scroll-fix ZIP. Copy its contents into the root of your existing kano-notes clone (the folder containing package.json), preserving subfolders. Replace matching files. Do not delete other files or copy over the .git directory.
3. Commit the changes as `Kano 2.3.1 - Fix mobile gallery scroll restoration` and push origin on main.
4. Open GitHub Actions and select the new run for that commit. The verify and deploy jobs should both complete successfully. Do not rerun the previous failed commit as a substitute for pushing the patch.
5. Once deployed, refresh Kano. On an installed PWA, close/reopen it to receive the updated application, and check its version under Settings / Install & offline. Test opening an item from a scrolled Library and returning.

## Requirements

No new dependency, database migration, configuration change, or Chrome extension reinstall is required for this hotfix. If the 2.3.0 Kanvas migration (SQL 13, with its prerequisites) has not yet been applied, complete the original guide before using Kanvas cloud synchronization. Do not rerun already-applied migrations just for this hotfix. Do not clear site storage or uninstall the app to update it.

## What changed

- Capture the scroll offset, current filters and facet-bar posture before leaving an actual visible gallery.
- Reapply the facet-bar posture before rebuilding the gallery, and temporarily disable its transition and native scroll anchoring during programmatic restoration.
- Restore the scroll offset immediately and through the next masonry paint frames. Ignore programmatic scroll events during restoration.
- Cancel stale restoration when opening another item, loading another view or interacting with the list.
- Keep the browser-history and original mobile-scroll assertion, plus tests for real scrolling, filter-bar posture, delayed layout, repeated history navigation and normal scrolling after restoration.
- Version/build metadata updated to 2.3.1.

Existing account data, design, content types, Kanvas and the release gate are unchanged. See the release test log for the checks actually run. GitHub deployment and physical-device testing remain necessary.
