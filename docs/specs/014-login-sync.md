# 014 — Login, syncing between devices, and app lock

| Status | Approved by | Approved on | Size |
|---|---|---|---|
| Approved | User | 2026-12-23 | Large |

Large because it adds network access and an outside service, changes how entries
are written, and changes the project's privacy promise.

Decisions: `docs/discovery/grill-notes.md`, D19 and D20 (user, 2026-12-23). Items marked
**(assumed)** were not confirmed by the user.

## Problem and outcome
- Problem, and who has it: the app's one user wants to log and see entries on
  several devices. Today each device has its own separate journal, joined only by
  hand with backup files.
- Result we want: sign in on another device and see the same journal, without the
  hosting service being able to read it and without slowing down logging.
- How we'll measure it: an entry made on one device appears on the other, no entry
  is lost, and logging a meal still takes under 30 seconds on a phone.

## What this changes in the project's rules
Approving this spec approves the direction. The exact wording below still needs a
decision record, and these are updated before any building starts.

| Today | Becomes |
|---|---|
| "Data stays on the device" (`CLAUDE.md`, `health-data-privacy.md`) | Data stays on the device unless the user signs in. Then an encrypted copy is stored online |
| No backend (ADR-0001) | One managed service for sign-in and encrypted storage |
| One permitted network address (ADR-0012) | The chosen service's address is added |
| "Everything stays on this phone. No account, no cloud." (Welcome) | "Everything stays on this device unless you sign in to sync." |

The same promise appears on the Your data screen, the About screen, the last setup
screen, and in the user guide. All of them must change together.

## Scenarios
**Main success**
- Given a phone with existing entries and no account
- When the user signs in with an emailed code, chooses an encryption password, saves
  the recovery code, and later signs in on a laptop
- Then the laptop shows the same entries, and an entry added on either device appears
  on the other

**Variations**
- V1: Never signs in. The app works exactly as it does today and contacts no service.
- V2: Logs entries offline while signed in. They save at once and sync later.
- V3: Signs in on a device that already has entries. Both sets are kept and combined.
- V4: Edits, backdates, deletes, or undoes a deletion on one device. The other device
  shows the same result.
- V5: Comes back after 15 minutes. The app asks for the PIN, or Face ID or Touch ID.
- V6: Signs in on a new device from the Welcome screen and skips setup, because the
  profile arrives with the entries.

**Failures and edge cases**
- E1: Wrong or expired emailed code, or wrong encryption password -> a calm message
  says what to try again. Nothing on the device changes.
- E2: No connection while signing in -> "You're offline. You can keep logging and sign
  in later."
- E3: The service is down or syncing fails -> logging continues. The Sync screen shows
  when it last worked and offers "Try again".
- E4: Forgotten encryption password -> after signing in with an emailed code, the
  recovery code sets a new one, and all entries are kept.
- E5: Encryption password, recovery code, and every signed-in device are lost -> the online copy
  can't be recovered. The app says this before the account is created.
- E6: The same entry changed on two devices -> the latest change wins.
- E7: Both devices changed the diet stage while offline -> both changes stay in the
  history, and exactly one stage is current.
- E8: One device has an older app version -> it stops syncing, keeps its entries, and
  asks for an update. It never overwrites newer data.
- E9: A device's clock is wrong -> entries keep the time the user gave them, and a
  wrong clock can't make an old change win over a newer one.
- E10: A device is lost -> the user can sign it out from another device. It stops
  syncing, but entries already on it may still be there, and the app says so.
- E11: The app locks during a half-filled form -> the draft is there after unlocking.
- E13: The sign-in expires (at least once a month) -> logging continues, and the Sync
  screen asks for a new emailed code. The encryption password isn't needed again.
- E12: The first sync is interrupted -> it continues later, with no missing or
  duplicated entries.

## Requirements
**Account and sign-in**
- FR-1: Signing in must be optional. No screen may require it.
- FR-2: The user must sign in with a one-time code sent to their email. Only the
  user's own email address is accepted. On first use, the user chooses an encryption
  password, and each new device asks for it once.
- FR-3: Before syncing is set up, the app must state what is stored online, who can
  read it, and that losing both the encryption password and recovery code can lose the
  online copy. It must also explain that the emailed code can't decrypt entries.
- FR-4: The app must show a recovery code once, let the user copy or save it, and
  continue only after the user confirms that they have it.
- FR-5: The user must be able to change the encryption password, get a new recovery code (the old
  one stops working), and use a recovery code to set a new password.
- FR-6: "Sign in" must be on the Welcome screen and in More.
- FR-7: The user must see their signed-in devices and be able to sign any of them out.

**Syncing**
- FR-8: Entries must be encrypted on the device before upload. The service must never
  receive anything that lets it decrypt them, including the encryption password itself.
- FR-9: Every entry must save on the device first. Saving must never wait for the
  network.
- FR-10: Syncing must cover entries, profile, foods, custom symptoms, and settings,
  including edits, deletions, and undone deletions.
- FR-11: Drafts, on-device backups, the PIN, and any AI key must never sync.
  **(assumed)**
- FR-12: New entries from every device must be kept. For the same entry, the latest
  change wins.
- FR-13: Two check-ins for the same day must become one that keeps answers given on
  only one device. If both devices answered the same question, the latest wins.
  **(assumed, see Open questions)**
- FR-14: First sign-in must combine what is on the device with what is online, and
  save a backup on the device first.
- FR-15: The Sync screen must show the state: up to date, syncing, waiting for a
  connection, or needs attention, and when it last synced.

**Lock**
- FR-16: While signed in, the app must lock after 15 minutes away, including when it
  was closed. The lock is offered only when signed in. **(assumed)**
- FR-17: The lock must open with a PIN of at least 6 digits, or Face ID or Touch ID
  where the device supports it. **(length assumed)**
- FR-18: The encryption password must open the lock and reset a forgotten PIN, including
  offline. After 5 wrong PINs, only the password works. **(assumed)**
- FR-19: While locked, no entry, name, or count may be visible.
- FR-20: The app must say that the lock keeps out casual viewers and doesn't encrypt
  what is stored on the device.

**Leaving**
- FR-21: Signing out must ask "Keep on this device" (default) or "Remove from this
  device". Remove is available only when everything has synced.
- FR-22: While signed in, "Delete all my data" must delete this device's data and
  the online copy. Other devices stop syncing and ask whether to keep or
  remove their entries. They must never upload the deleted journal again. **(assumed)**
- FR-23: While signed in, "Replace everything" from a backup must say that it changes
  all devices, and ask for confirmation. **(assumed)**

## UX brief
- **Sign in:** "Sign in to sync" and "Continue without signing in". Signing in opens
  Cloudflare's page for the email address and code, then returns to the app. That page's
  layout is only partly ours to change.
- **First-time setup:** what is stored and the risk, then the encryption password, then
  the recovery code, then done.
- **New device:** encryption password with a show button, and "Use recovery code".
  Password managers must be able to fill the field.
- **Unlock:** PIN pad in the bottom half of the screen with keys of at least 48 by 48
  px, "Use Face ID or Touch ID" where supported, and "Use password instead".
- **Sync:** status, last sync, devices, change encryption password, new recovery code, sign out.
- Every screen needs default, focus, disabled, loading, error, and offline states.
- Screen readers announce errors and lock changes. Nothing relies on color alone.
- The screens use the approved design system. If spec 013 is approved, they use its
  style, so building 013 first avoids designing them twice. Mockups come after this
  spec is approved.

## Data
- Entities and fields added or changed: account and sync state, the list of devices,
  and lock settings, all kept outside the user's entries. No entry field is removed.
- Indexes, schema version, and migration: expected to need a new database version with
  a tested migration and a backup first. The plan confirms this.
- Effect on export and import: the backup format doesn't change. Account, sync, and
  lock details are never exported. Manual backups work with or without an account.

## Privacy and medical safety
- Data that leaves the device, only when signed in: the email address, encrypted
  entries, and what is needed to check the encryption password without revealing it.
- The database is stored in the United States only.
- After deletion, Cloudflare can restore the encrypted database for up to 7 days on the
  free plan. The app must say so.
- What the service can still see: the email address, internet address, sync times,
  number of devices, and the amount and size of encrypted data. It can't see the
  contents. The app must say this in plain words.
- No health data in web addresses, logs, error reports, or emails from the service.
- No analytics or tracking from the service.
- Wording that needs care: never promise that data can't be lost or that syncing
  replaces a backup. Error messages stay calm and never blame the user.

## Quality needs
- Logging a meal takes under 30 seconds while signed in, with unlocking counted
  separately. Unlocking with a PIN takes under 5 seconds.
- With both devices online and open, a change appears on the other within 30 seconds.
- Two years of entries (the project's test dataset) finish a first sync within 2
  minutes on a normal home connection.
- WCAG 2.2 AA in light and dark, at 360 px wide and at 200% text size.
- Uses established encryption, not a design made for this app. The encryption and
  sign-in design gets a security review before release.

## Acceptance criteria
- AC-1: Without signing in, every existing test passes and no request leaves the app's
  own address (covers FR-1)
- AC-2: Only the user's email address can sign in. Any other address, and any request
  without a valid sign-in, is refused by the service, not only hidden in the app (covers
  FR-2)
- AC-3: Syncing can't be set up until the storage and loss statement is shown, and
  can't be finished until the recovery code is confirmed (covers FR-3, FR-4)
- AC-4: After changing the encryption password, or using a recovery code, all entries are
  readable. The old encryption password and the used or replaced code no longer work (covers FR-5)
- AC-5: "Sign in" works from Welcome and from More. A new device skips setup when a
  profile arrives (covers FR-6)
- AC-6: A device signed out from another device can't sync after its next connection
  (covers FR-7)
- AC-7: A test that inspects everything sent finds no readable entry text, encryption
  password, PIN, recovery code, or AI key (covers FR-8, FR-11)
- AC-8: With the network off or the service failing, saving a meal takes no longer than
  when signed out, and it syncs once later (covers FR-9)
- AC-9: Adding, editing, backdating, deleting, and undoing on one device gives the same
  result on the other for each kind of synced data (covers FR-10)
- AC-10: Two devices that change different and identical entries offline end up with the
  same data. New entries are all kept, and the latest change wins, including when one
  device's clock is an hour wrong (covers FR-12, E9)
- AC-11: Same-day check-ins made on two offline devices combine as FR-13 says (covers
  FR-13)
- AC-12: Stage changes made on two offline devices leave exactly one current stage and
  lose none of the history (covers E7)
- AC-13: Signing in on a device with entries keeps both sets, creates a backup first,
  and makes no duplicates when interrupted and resumed (covers FR-14, E12)
- AC-14: Each sync state appears in the matching situation, with the last sync time
  (covers FR-15)
- AC-15: The app stays unlocked at 14 minutes away and is locked at 15, whether left
  open in the background or closed (covers FR-16)
- AC-16: PIN, supported Face ID or Touch ID, and encryption password each unlock the
  app. The password works offline, and the PIN is refused after 5 wrong tries (covers FR-17,
  FR-18)
- AC-17: While locked, no personal data is on the page, including for screen readers.
  A half-filled form returns after unlocking (covers FR-19, E11)
- AC-18: The lock settings state its limits (covers FR-20)
- AC-19: Signing out keeps entries by default. Remove is unavailable while changes are
  waiting, and leaves no entries on the device when used (covers FR-21)
- AC-20: After "Delete all my data", the live database holds no entries or keys, and a
  device that was offline doesn't upload them again (covers FR-22)
- AC-21: Replacing from a backup while signed in warns first and gives the same result
  on all devices (covers FR-23)
- AC-22: An older app version refuses to sync with newer data and loses nothing (covers
  E8)
- AC-24: When the sign-in expires, entries still save, and syncing resumes after a new
  emailed code without the encryption password (covers E13)
- AC-25: Entries exported from the old address and restored at the new one match exactly
  (covers the move)
- AC-23: No screen or guide still says that data never leaves the device when signed
  in (covers the rule changes)

## Out of scope
- More than one person, invitations, caregiver or doctor access, and public sign-up
- Encrypting entries stored on the device
- Signing in with a password, passkey, Google, or Apple
- Choosing between versions when an entry changed twice
- Reading or editing entries outside the app
- Encrypted backup files
- Changing the 15-minute lock time

## Dependencies and limits
- Needs a decision record (`/design-architecture`) before the plan. It chooses the
  encryption design and lock method. The service is Cloudflare's free plan (user,
  2026-12-23).
- The app moves to a Cloudflare address. Entries don't follow by themselves: the user
  exports a backup on the old address and restores it on the new one. The old address
  stays up until the user confirms that everything arrived.
- The app's existing merge rules for restoring backups were made for one device. They
  help, but don't meet FR-13 or E9 as they are.
- A web page can't control what the phone shows in its app switcher, so an entry may be
  visible there. The app must hide what it can when it goes to the background.
- The service may delete unused accounts or charge more over time. Manual backups stay
  available for this reason.

## Open questions
- Is combining same-day check-ins right? With "latest change wins" for the whole
  check-in, pain logged on the phone could disappear when sleep is logged on the
  laptop. (Not blocking. This spec assumes combining)

## Change log
- 2026-12-23: First draft
- 2026-12-23: Approved by the user (email and password version)
- 2026-12-23: Back to Draft. The user chose Cloudflare, emailed codes with a separate
  encryption password, and storage in the United States
- 2026-12-23: Approved by the user (Cloudflare version)
- 2026-12-24: The user named the app `daily-health`. No requirement changed
