---
name: release
description: Takes reviewed work live safely - pre-release checks, a rollback plan, the user's approval, and a live check. Use to deploy, ship, or roll back.
disable-model-invocation: true
---

# Release

The live app is on Cloudflare at https://daily-health.journal-sync-test.workers.dev.
It is published from the owner's Mac with `bash scripts/publish.sh publish`, and
only as part of this skill. Any push to `main` also publishes the old address,
https://xpachecc.github.io/HealthTracker/, which shows how to move.

## Prepare

1. List the commits that will go live since the last row in
   `docs/platform/RELEASES.md`.
2. Check each one, and stop at the first failure:
   - The review passed, with no critical findings open
   - The pull request's CI check passes on the exact commit being released. The
     publishing workflow runs only the unit tests, so lint, type checks, and
     browser tests are covered only by the pull request
   - Release flags in `.env` are what the user expects
   - If the schema or export format changed: the upgrade is tested from every
     earlier version, and an export from the live version imports cleanly
   - `docs/USER_GUIDE.md` matches what the user will see
3. Ask the user to export their data from the live app and save the file off the
   phone before any release that changes stored data.
4. Write the rollback plan: the commit to return to and the steps. Reverting the
   code does not undo a schema upgrade that a phone has already run, and an older
   version may not work with upgraded data. For those releases, plan to fix
   forward, with the export as the backup.
5. Agree on the live check, and what would trigger a rollback.

## Get approval

Show the user the changes, the risks, the rollback plan, and the live check. Wait
for a clear yes for this release. An earlier approval doesn't cover it.

## Release and check

1. On the commit that passed CI, run `bash scripts/publish.sh publish`. Don't open
   the installed app until it says PUBLISHED. Test the live address with made-up
   data. Then merge the pull request into `main`, and follow the "Deploy to GitHub
   Pages" workflow until it finishes.
2. Do the live check. A finished workflow isn't proof. Installed phones keep the
   old version until the user taps "Restart app" on the update notice, so check
   there too:
   - Today opens, and refreshing an inner page still works
   - Earlier entries are still there
   - A test meal saves and can be deleted
   - The app opens in airplane mode
   - The new feature works
3. Claude can't see the user's phone. Ask the user to do those steps and report.
4. If a trigger is met, recommend rolling back or fixing forward at once.
5. Add a row to `docs/platform/RELEASES.md`, and tell the user what is live and
   what was checked.

## Roll back

Confirm with the user. Run
`npx wrangler rollback --config cloudflare/app/wrangler.jsonc`, then revert the
release on a branch and merge it to `main`. Reverting `main` alone changes only
the old address. Repeat the live check, and record it. Then use `/fix-bug`.
