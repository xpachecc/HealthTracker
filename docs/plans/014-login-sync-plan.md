# Plan: Move to Cloudflare, then login and sync

| Status | Approved by | Approved on | Spec |
|---|---|---|---|
| Approved | User | 2026-12-24 | `docs/specs/014-login-sync.md` |

Decision record: `docs/adr/0014-login-sync-service.md`. App name `daily-health` chosen by the user on 2026-12-24.

## Approach
Two releases. **Release 1** moves today's app to its Cloudflare address, with no login, so the move is proven before
anything new is added. **Release 2** adds login, sync, and the lock. The parts that can lose or expose data are built and
tested first, and screens come after them. The test app's code isn't reused. Only what it proved is.

Today's app has what syncing needs: every write goes through `src/repositories/dexie/base-repository.ts`, which also
records it in the `changes` table, and deleted entries keep a marker.

## Decisions needed with this plan
1. **Address:** `daily-health.journal-sync-test.workers.dev`. A later change to any part of it means another backup and
   restore. To drop `journal-sync-test`, change the account's workers.dev name or use an own domain **before** phase 1.
2. **Name shown in the app:** "Daily Health" on the Home Screen, page titles, and messages. **(assumed)** The database and
   backup file format keep their old internal names. Renaming those would make existing backups unreadable.
3. **How the app is published:** from the Mac with Cloudflare's `wrangler` tool, only as part of `/release`. No Cloudflare
   key is stored in GitHub, and a push to `main` stops being a release once the old address is retired.
4. **One new development tool:** `wrangler`, which also runs the sync service and a local D1 in tests. It isn't part of the
   app that people download.
5. **Script size limit:** the app is at 250.3 KB of 251 KB. Proposed: 252 KB for release 1 and 280 KB for release 2. The
   second figure is a guess. It is measured in phase 4, and going over it means stopping to ask.

## Changes to the decision record
Found while reading the code. Approving this plan approves them, and step 2.1 records them.

| ADR-0014 says | This plan | Why |
|---|---|---|
| Each record has a random id | The id is a keyed hash of the entry's table and id, made with a key from the data key | The profile, settings, and starter foods have the same fixed id on every device. Random ids would make duplicates, and plain ids would show what the record is |
| Sync code loads only when needed | It is stored with the app but runs only after the user chooses to sign in | The lock and sync screens must open offline, so they belong in the offline copy |
| (Spec) Expected to need a new database version | Sync details go in a separate database on the device, `healthtracker-sync` | Entries need no migration, and an older app version can still open them |

## Phase 1: Move the app (Release 1)
**Delivers:** today's app at the new address, with a tested way to bring entries over.
**Files:** `cloudflare/app/wrangler.jsonc`, `cloudflare/app/worker.js`, `public/_headers`, `vite.config.ts`, `index.html`,
`src/app/strings.ts`, `src/features/data-transfer/strings.ts`, `.github/workflows/deploy-pages.yml`, `docs/USER_GUIDE.md`

- [x] **1.1** Add the Worker that serves the app. A missing file is a 404, and other addresses open the app. Copy the
      restyle test copy, which fixed the blank-app fault. Turn preview addresses off and ask search engines not to list it.
- [x] **1.2** Show the new name. Keep `DB_NAME`, `EXPORT_FORMAT`, and the backup file check unchanged.
- [x] **1.3** Add a "This app has moved" note to the GitHub build only, on Today and in More, with the steps to export and
      restore. It never blocks logging.
- [x] **1.4** Test: a backup made by the live version restores in the new build, and all 11 tables match exactly, deleted
      entries included (AC-25).
- [x] **1.5** Test against the Worker running locally: headers, inner addresses, a missing file, offline use, and updating.
- [ ] **1.6** Update the user guide. Release with `/release`. The user exports, restores, compares, and confirms.

**Checks**
- [ ] A missing script returns 404, never the app's page
- [ ] The content security policy is present on `/`, `/today`, and `/journal/<date>`
- [ ] The app sends no request except to its own address
- [ ] The old address still works, and its entries are untouched
- [ ] `bash scripts/check.sh full` passes

**To undo:** keep using the old address, which still has every entry. Entries added at the new address since the move must be
exported and restored there with Combine.

## Phase 2: Encryption and merging rules
**Delivers:** the two parts that must be right, as code without a network or screens.
**Files:** `src/domain/sync/` (merge rules), `src/infra/sync-crypto/` (browser encryption), rules and guides

- [ ] **2.1** Before any code: update `CLAUDE.md`, `health-data-privacy.md`, ADR-0001, ADR-0012, and ADR-0014 with the
      spec's new wording and the table above. The wording shown in the app changes in phase 7, when it becomes true.
- [ ] **2.2** Encryption: data key, password stretching, recovery code, and locked records, only with the browser's own
      functions. A record is tied to its id and format version. The recovery code uses letters and numbers that are easy to
      copy, with a check for typing mistakes.
- [ ] **2.3** Timing page on a test address, for the user's iPhone. Target: under 2 seconds. Over it, stop and ask. This
      closes the open test in ADR-0014.
- [ ] **2.4** Merge rules: latest change wins by corrected time, with a fixed rule for ties. Check-ins combine per answer.
      Then rebuild stages with `rebuildTimeline`, and remove duplicate notices with `alert-dedup`.
- [ ] **2.5** Tests: published test values for each function, a wrong key, a changed or swapped record, and random
      sequences of edits on two devices that must always end the same.

**Checks**
- [ ] Two devices end with the same data in any order of syncing, including with one clock an hour wrong
- [ ] A record moved to another id doesn't open
- [ ] No encryption package is added
- [ ] `bash scripts/check.sh full` passes

**To undo:** revert the commit. Nothing uses this code yet.

## Phase 3: Sync service
**Delivers:** the service and its database, refusing everyone but the user.
**Files:** `cloudflare/app/` (service routes under `/api/`), `cloudflare/app/migrations/`, `cloudflare/app/*.test.ts`

- [ ] **3.1** Tables for the locked keys, devices, and records. Store only hashes of device tokens and password proofs.
- [ ] **3.2** Check the sign-in on every request: signature, issuer, audience, expiry, and the one allowed address. Missing
      settings mean refusal. The address is a Cloudflare secret, never in the repository.
- [ ] **3.3** Routes: state, set up, join, records in batches, devices, change password, new recovery code, delete all.
- [ ] **3.4** Slow down repeated wrong passwords, limit sizes, and never log request contents.
- [ ] **3.5** "Delete all" leaves a marker, so a device that was offline can't upload the old journal again.
- [ ] **3.6** Tests with a local D1: each refusal, two devices writing at once, a signed-out device, and delete all.
- [ ] **3.7** Measure a first sync of the two-year test data: time, processing per request, and D1 rows written.

**Checks**
- [ ] No sign-in, another address, an expired sign-in, and a forged one are each refused (AC-2)
- [ ] The two-year first sync stays under 100,000 D1 rows in one day. Estimate: up to 90,000 (30,000 changes × about 3 rows
      each, with indexes), which is close. If it doesn't fit, it continues the next day and the app says so
- [ ] Each request stays under the free plan's 10 ms of processing
- [ ] `bash scripts/check.sh full` passes

**To undo:** revert the commit. The service isn't published yet.

## Phase 4: Syncing on the device
**Delivers:** two test browsers that stay the same through the real service code.
**Files:** `src/application/sync/`, `src/application/ports/`, `src/db/`, `src/repositories/dexie/base-repository.ts`,
`src/app/services.ts`, `vite.config.ts`

- [ ] **4.1** Separate sync database: data key that scripts can't export, device token, position, and record versions.
- [ ] **4.2** Add the clock correction and the changed check-in answers to new `changes` rows. These are extra values without
      an index, so the database version stays 1.
- [ ] **4.3** Send local changes from `changes`, and apply incoming ones without sending them back. Entries from an unknown
      newer format stop syncing and ask for an update.
- [ ] **4.4** First sign-in on a device with entries: save an on-device backup, then combine. Match foods and symptoms as
      Combine does today. Starter foods are sent only if they were changed.
- [ ] **4.5** Run after a save, on opening, on reconnecting, and every 20 seconds while open. Never make a save wait.
- [ ] **4.6** Keep the service worker away from `/api/`, so sign-in isn't answered by the offline copy.
- [ ] **4.7** "Replace everything" and "Undo last restore" also remove entries on other devices that aren't in the file.
- [ ] **4.8** Tests: stop at every step and resume, offline edits on both sides, and each kind of data in AC-9.
- [ ] **4.9** Measure the script size.

**Checks**
- [ ] Without signing in, no request is made and no sync database is created (AC-1)
- [ ] Nothing sent contains readable text, a password, a PIN, a recovery code, or an AI key (AC-7)
- [ ] Drafts, on-device backups, and secrets are never sent
- [ ] `bash scripts/check.sh full` passes

**To undo:** revert the commit. The entry database hasn't changed version.

## Phase 5: Sign-in and Sync screens
**Delivers:** setting up, joining from a second device, and seeing what syncing is doing.
**Files:** `docs/ux/014-login-sync-mockup.html`, `src/features/account/`, `src/features/onboarding/`, `src/app/modules.ts`

- [ ] **5.1** Mockups with `/design-ui`. **Stop for the user's approval.**
- [ ] **5.2** First-time setup: what is stored and the risk, encryption password, recovery code, confirmation.
- [ ] **5.3** New device: password or recovery code, from Welcome or More. Setup is skipped when a profile arrives.
- [ ] **5.4** Sync screen: status and last time, devices, change password, new recovery code. After the emailed code it says
      "Not syncing yet" until the password is entered, because the test showed that "Signed in" misled.
- [ ] **5.5** Tests for each state, offline, an expired sign-in, wrong passwords, 360 px, 200% text, and screen readers.

**Checks**
- [ ] Setup can't finish without confirming the recovery code (AC-3)
- [ ] After a password change, the old password and old recovery code fail (AC-4)
- [ ] `bash scripts/check.sh full` passes

**To undo:** revert the commit.

## Phase 6: Lock, sign out, and delete
**Delivers:** the privacy screen, and safe ways to leave.
**Files:** `src/features/account/`, `src/app/lifecycle.ts`, `src/app/App.tsx`, `src/application/data/data-service.ts`

- [ ] **6.1** Lock after 15 minutes away, also when closed. Nothing personal stays on the page. Drafts return.
- [ ] **6.2** PIN, Face ID or Touch ID, and password. The PIN is stored only in stretched form.
- [ ] **6.3** Sign out, keeping entries by default. Remove is offered only when everything has synced.
- [ ] **6.4** "Delete all my data" also deletes the online copy. If the service can't be reached, say so and delete nothing.
- [ ] **6.5** Tests at 14 and 15 minutes, five wrong PINs, unlocking offline, and deleting while another device is offline.

**Checks**
- [ ] While locked, the page has no entry, name, or count, also for screen readers (AC-17)
- [ ] An offline device doesn't bring deleted entries back (AC-20)
- [ ] `bash scripts/check.sh full` passes

**To undo:** revert the commit.

## Phase 7: Review, trial, and Release 2
**Delivers:** login and sync, live.
**Files:** user guide, wording in the app, `docs/reviews/014-login-sync-review.md`

- [ ] **7.1** Change every "stays on this phone" text, and add a test that finds any left over (AC-23).
- [ ] **7.2** `/review-build` with `/security-review` of the encryption, sign-in, and service. Fix, then review again.
- [ ] **7.3** Trial on a separate test address with made-up entries, on the user's iPhone and laptop: both directions,
      Airplane Mode, recovery code, Face ID, PIN, same-day check-ins, and signing out a device.
- [ ] **7.4** The user creates the sign-in rule for `/api/` in Zero Trust, for one address. Create the new D1 database,
      restricted to the United States, and confirm the restriction before use. It can't be changed later.
- [ ] **7.5** Release with `/release`, after a fresh backup.
- [ ] **7.6** Once the user confirms, and only then: retire the old address and delete the test apps and their database. Ask
      before each deletion.

**Checks**
- [ ] The live database shows no readable text
- [ ] Signed out, the live app behaves as before and sends nothing
- [ ] All checks and the trial pass

**To undo:** publish the version before Release 2. Entries stay on each device and logging continues, but syncing stops. The
online copy stays until it is deleted.

## Coverage
| Criterion | Phase | Test or manual check |
|---|---|---|
| AC-1 | 4, 7 | Existing tests, and a browser test that fails on any outside request |
| AC-2 | 3, 7 | Service tests, and a live check with another address |
| AC-3, AC-5 | 5 | Browser tests |
| AC-4 | 3, 5 | Service and browser tests |
| AC-6 | 3, 7 | Service test, and the trial |
| AC-7 | 4 | Browser test that reads everything sent |
| AC-8 | 4 | Time test with the service failing |
| AC-9, AC-10, AC-12 | 2, 4 | Rule tests, and two browsers with the local service |
| AC-11 | 2, 7 | Rule tests, and the trial |
| AC-13 | 4 | Test that stops at every step |
| AC-14 | 5 | Screen tests for each state |
| AC-15, AC-17, AC-18 | 6 | Browser tests with a set clock |
| AC-16 | 6, 7 | Browser tests, and Face ID in the trial |
| AC-19, AC-20 | 6 | Two browsers with the local service |
| AC-21 | 4, 5 | Two browsers. The warning is a screen test |
| AC-22 | 4 | Test with a newer record format |
| AC-23 | 7 | Text search test |
| AC-24 | 5 | Browser test with an expired sign-in |
| AC-25 | 1 | Test, and the user's comparison |

Speed: 30 seconds between devices and 2 minutes for a first sync (phases 3 and 4), unlocking in 5 seconds (phase 6).

## Risks
| Risk | How we reduce it |
|---|---|
| Entries are lost in the move | Backup first, exact comparison in a test, and the old address stays until the user confirms |
| Entries are added at the old address after the move | A note there says the app has moved. Combine brings late entries over |
| Merging loses an entry | Rules tested alone with random sequences, and an on-device backup before the first sync |
| The online copy can be read | Encryption on the device, a test of everything sent, and a security review |
| The password and recovery code are lost | The app says so first. Manual backups keep working and aren't encrypted, so they must be stored safely |
| Someone gets into GitHub or Cloudflare and changes the app | Two-step sign-in on both, and no publishing key in GitHub |
| The free plan's daily limits are reached | Measured in phase 3. Entries stay on the device and sync later |
| Syncing works in tests but not on the iPhone | Proven in the test app, and tried again in 7.3 |

## Release notes
- Release flags to turn on: none for Release 1. Login stays off in the live app until Release 2.
- Schema and export version changes: none planned. If phase 4 shows one is needed, stop and ask.
- Order: Release 1, the user's confirmation, phases 2 to 7, Release 2, then retiring the old address.
- How we'll know it works live: Release 1, entries match and it opens in Airplane Mode. Release 2, a made-up meal appears
  on the second device within 30 seconds and is then deleted.

## Changes to this plan
- 2026-12-24: First draft.
- 2026-12-24: Phase 1 notes. The size limit stays at 251 KB, because the app is at 250.8 KB. The new address is shown as text
  and not as a link, because a link from an installed iPhone app opens a window with separate storage. Backup file names
  keep `healthtracker-`. `wrangler` is 4.170.0, the newest found that supports this Mac's Node. The exact table comparison
  between the live build and the new one was run by script on this Mac. The lasting test is `round-trip.test.ts`.
- 2026-12-24: Approved by the user, including the address, name, publishing from the Mac, `wrangler`, and size limits.
