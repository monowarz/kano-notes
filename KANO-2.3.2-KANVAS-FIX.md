# Kano 2.3.2 | Kanvas pointer and camera hotfix

Targeted update for the 2.3.1 source already committed to your kano-notes GitHub repository. 2.3.1 passed the mobile gallery and masonry checks on GitHub, but the release verification stopped at the Kanvas pointer move assertion.

## Install
1. Open GitHub Desktop and select monowarz/kano-notes. Fetch/pull if needed. Confirm the current branch includes the 2.3.1 commit.
2. Extract the 2.3.2 update ZIP and copy the contents into the existing cloned repository root (where package.json is located). Replace matching files and retain the subdirectory structure. Do not delete any other files or the .git directory.
3. Commit on main using `Kano 2.3.2 - Fix Kanvas pointer geometry` and push.
4. Open the new Verify and deploy Kano run in GitHub Actions. Verify and deploy must both pass. Do not rerun the old failing commit in place of pushing the fix.
5. After deployment, refresh Kano. Installed PWAs can be closed and reopened. Drag a card on Kanvas after Fit all items; resize it, reload, and verify the new position and size remain.

## What changed
- Fit and discrete zoom publish the camera and rendered hit targets together, rather than updating internal geometry before a later animation frame.
- A gesture uses the last painted camera, and its final release position is included in the durable move/resize even if browser pointer moves are coalesced.
- Continuous drag, pan, and pinch rendering remains frame-batched.
- A harmless cross-tab revision probe no longer makes the app inert; genuine revision application retains the existing storage safety guards.
- A deterministic regression checks that fit is atomic. This new assertion fails against 2.3.1 and passes against 2.3.2. Actual Chromium pointer drags keep their original movement assertion, additionally checking the expected distance at the real zoom. Resize now checks both dimensions.
- Version and release metadata updated. The prior mobile scroll fix and all other features remain present.

## No additional setup
There is no new database migration, new package dependency, hosting configuration, GitHub secret/variable change, or extension reinstall for 2.3.2. Keep the existing SQL migration 13 (and prerequisites) from the original Kanvas release. If that migration has not been applied, follow the original 2.3.0 Kanvas setup guide before using cloud-synced Kanvas. Do not clear site data or uninstall Kano simply to update.

The release workflow continues to run the normal safety gates. The accompanying QA log states precisely which checks completed locally; production deployment and real-device testing are separate.
