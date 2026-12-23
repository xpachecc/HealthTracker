# ADR-0014 — Service and encryption design for login and syncing
Status: Accepted, subject to "Test first" · Date: 2026-12-23 · Decided by: user ·
Related: spec 014, ADR-0001, ADR-0003, ADR-0012, `health-data-privacy.md`

## Context
Spec 014 adds one optional account that syncs encrypted entries between the user's devices.
The app has no backend today. This decision picks the service, the encryption design, and the lock method. Changing
the service later is possible, because it holds only encrypted copies. Changing the encryption design later is
costly, because everything online must be encrypted again.

What the choice must satisfy:

| Need | Measure |
|---|---|
| One user only | The service refuses every other email address (AC-1, AC-2) |
| Emailed code plus encryption password | The encryption password never reaches the service (AC-7) |
| Sign out a lost device | Refused at its next connection (AC-6) |
| Data size | About 60 MB in two years. Estimate: 30,000 changes (ADR-0003) × 2 KB each, assumed |
| Upkeep | One person, no server to patch |
| Cost and region | Free plan, United States (user, 2026-12-23) |

## Options
Prices and limits were read from the providers' public pages on 2026-12-23. They can change.

| | A. Supabase | B. Firebase | C. Dexie Cloud | D. Cloudflare Workers + D1 |
|---|---|---|---|---|
| Cost | $0, or from $25 a month | $0 within daily limits | €0 for up to 3 users | $0, or from $5 a month |
| Free storage | 500 MB | 1 GiB | 100 MB | 5 GB |
| Email and password | Built in | Built in | Emailed code by default. A password needs our own server | We would build it |
| Close sign-up | Setting in the dashboard | Not checked | Configurable, details not found | We would build it |
| Sign out one device | Possible with our own access rule | Needs a server or extra rules | Not checked | We would build it |
| Our own encryption | Fits: stores what we send | Fits: stores what we send | Not built in. Works against its merging | Fits |
| Service backups | None on free. Daily, kept 7 days, on paid | Not on free | Not checked | 7 days on free, 30 on paid |
| Region choice | 17 listed. Fixed once chosen | Chosen for entries. Not stated for accounts | Not stated | Not checked |
| Main weakness | Free projects pause after 1 week without use | Session control needs server code | Doesn't meet the sign-in need as is | Most security code to write ourselves |

**E. Keep what we have.** Backup files move entries by hand. It costs nothing and is the most private, but doesn't
meet the need to log on several devices.

## Decision
The user chose the service, sign-in method, and storage location on 2026-12-23 (D20). The user approved the
rest the same day.

### 1. Service: Cloudflare's free plan
An earlier draft proposed Supabase, because it includes password sign-in. The user preferred Cloudflare. Using its own
sign-in service removes option D's main weakness, because we don't write a sign-in system.

| Part | Cloudflare product | Free limit |
|---|---|---|
| App files | Workers static assets | Free and unlimited requests |
| Sign-in | Zero Trust Access, emailed one-time code | 50 users |
| Sync service | Workers | 100,000 requests a day, 10 ms of processing each |
| Encrypted storage | D1 database, restricted to the US | 5 GB in total, 100,000 rows written a day |

- Only the sync part (`/api/`) requires sign-in. The app itself opens without it, including offline.
- Access allows one email address. The sync service also checks the sign-in on every request and refuses anything else.
- Sign-in lasts up to one month, the longest Access allows.
- The US restriction must be set when the database is created. It can't be added or changed later.
- The free plan can restore the database to any point in the last 7 days. Deleted encrypted records can be recovered
  for that long.

### 2. Encryption: the service gets only locked data
- A random **data key** is made on the first device and encrypts every synced record (AES-GCM, 256-bit). Each record
  is tied to its own id, so the service can't swap records unnoticed.
- The encryption password is stretched on the device (PBKDF2-SHA256, 600,000 rounds, the current OWASP figure), then
  split into two unrelated values. One proves to the service that a new device may join. The other never leaves the
  device and locks the data key.
- The recovery code is random (128 bits or more) and locks a second copy of the data key.
- Changing the encryption password locks the data key again. Entries don't need to be uploaded again.
- PBKDF2 is chosen over the stronger Argon2id because browsers have it built in. Argon2id would need WebAssembly,
  which would mean loosening the content security policy. To make up for it, the password must have at least 12
  characters, and the form suggests a password manager.
- Only the browser's own encryption functions are used. No encryption is invented here, and the design gets a security
  review before release.

**Forgotten encryption password:** sign in with an emailed code, then use the recovery code.

### 3. Syncing
- Uses the existing change log and the single write path (ADR-0003). Entries save locally first.
- The service stores one locked record per entry, with a random id, a version number, and a deleted marker. Entry
  types, dates, and text are inside the locked part.
- "Latest change" uses the device's clock corrected by the service's clock at last contact. This is kept apart from the
  times the user enters. A clock changed while offline can still be wrong until the next contact.
- Check-ins keep a time for each answer, so same-day check-ins can be combined (FR-13).
- After each sync, stage history is rebuilt so that one stage is current.
- Each record carries a format version. An older app stops syncing when it meets a newer one.

### 4. Devices and deletion
- Each device has its own entry in a device list. The service checks it on every request, so a signed-out device is
  refused at once. Access can only end all of a user's sessions, not one device's. A new device can join only with the
  encryption password, so a stolen sign-in alone isn't enough.
- "Delete all my data" removes the records, keys, and device list through the sync service. A device that comes back
  later is refused, and stops syncing. The email address stays in the user's own Zero Trust settings.

### 5. Lock
- PIN on every device. Face ID or Touch ID through the browser's passkey support, only where the device reports it.
- The lock hides the app. It doesn't protect the stored data key, which matches the user's "privacy screen" choice.
- The password opens the lock offline by unlocking the copy of the data key kept on the device.

### 6. Network policy
- Syncing uses the app's own address, so the content security policy needs no new address. Signing in opens
  Cloudflare's page and returns. Neither happens until the user chooses to sign in.
- The sign-in and sync code loads only when needed, so people who never sign in don't download it.

## Consequences
- + No server to run, $0 to start, and the service can't read entries.
- + The app gets its own address, so it no longer shares browser storage with other `github.io` sites.
- + Moving to another service means uploading the locked records again, not redesigning the app.
- − The service sees the email address, internet address, sync times, and the number and size of records.
- − The service could withhold records or return an old version. The app can detect altered records, but not every
  missing one.
- − Someone who can change the published app could make it send out the password or entries. The GitHub and
  Cloudflare accounts need two-step sign-in and careful release habits.
- − The move to a new address needs a backup and restore on each device, because browser storage belongs to an address.
- − The project gains its first outside service, a new kind of failure, and ongoing upkeep.

**Strongest argument against:** this is a lot of security-sensitive work for one person's convenience. If logging on a
second device turns out to be rare, backup files do the job with no online copy at all.

## Test first
Try these in a small throwaway build with made-up data before writing the plan:
1. Protecting only `/api/` on a free `workers.dev` address, with the app still opening signed out and offline.
   Cloudflare's documentation suggests this works but doesn't show this exact case. If it fails, a domain is needed.
2. Sign in, lock, sync, and unlock data on an installed iPhone app and a laptop, under the real content security policy.
3. Face ID unlocking in the installed iPhone app, including offline. If it fails, only the PIN and password are used.
4. The time that password stretching takes on the user's phone. Target: under 2 seconds.

### Results (2026-12-23, throwaway test, made-up data)
| Test | Result |
|---|---|
| 1. Protect only `/api/` on `workers.dev` | **Passed.** The app's files open signed out, `/api/` requests go to the sign-in page, and a real emailed-code sign-in reached the sync service. The user reports the app opened offline on the iPhone. No domain is needed. |
| 2. Sync between iPhone and laptop | **Passed.** The user reports entries appeared in both directions, including one added offline. The online database held 2 devices and 4 entries, with no readable text found. Conflicts, deletes, and signing out a device passed only on the Mac, with two simulated devices and a stand-in sign-in. |
| 3. Face ID in the installed iPhone app | **Passed, as reported by the user,** online and offline. |
| 4. Password stretching time on the phone | **Open.** No phone time was recorded. About 0.05 seconds on the Mac. |

Not tried in this test: the recovery code on a new device, the PIN, and combining same-day check-ins. One lesson for
the screens: after the emailed code, "Signed in" was mistaken for "syncing", so say "Not syncing yet" until the
encryption password is entered.

## When to revisit
- The free plan changes, or the project pauses during normal use.
- A second person needs access.
- Browsers add Argon2id.

## Sources
Read on 2026-12-23.
- Supabase: [pricing](https://supabase.com/pricing), [regions](https://supabase.com/docs/guides/platform/regions),
  [sign-up setting](https://supabase.com/docs/guides/auth/general-configuration),
  [sessions](https://supabase.com/docs/guides/auth/sessions), [email](https://supabase.com/docs/guides/auth/auth-smtp),
  [restore limit](https://supabase.com/changelog/27497-paused-free-plan-projects-are-restorable-for-90-days)
- Firebase: [pricing](https://firebase.google.com/pricing), [quotas](https://firebase.google.com/docs/firestore/quotas),
  [sessions](https://firebase.google.com/docs/auth/admin/manage-sessions)
- Dexie Cloud: [pricing](https://dexie.org/pricing), [sign-in](https://dexie.org/cloud/docs/authentication),
  [conflicts](https://dexie.org/cloud/docs/consistency)
- Cloudflare: [Workers](https://developers.cloudflare.com/workers/platform/pricing/),
  [D1](https://developers.cloudflare.com/d1/platform/pricing/),
  [D1 recovery](https://developers.cloudflare.com/d1/reference/time-travel/),
  [D1 location](https://developers.cloudflare.com/d1/configuration/data-location/),
  [Access plans](https://www.cloudflare.com/plans/zero-trust-services/),
  [emailed codes](https://developers.cloudflare.com/cloudflare-one/integrations/identity-providers/one-time-pin/),
  [session length](https://developers.cloudflare.com/cloudflare-one/access-controls/access-settings/session-management/),
  [Access on Workers](https://developers.cloudflare.com/workers/configuration/cloudflare-access/),
  [static files](https://developers.cloudflare.com/workers/static-assets/billing-and-limitations/)
- Security: [OWASP password storage](https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html),
  [browser key functions](https://developer.mozilla.org/en-US/docs/Web/API/SubtleCrypto/deriveKey),
  [WebAssembly and content security policy](https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Content-Security-Policy/script-src),
  [device unlock check](https://developer.mozilla.org/en-US/docs/Web/API/PublicKeyCredential/isUserVerifyingPlatformAuthenticatorAvailable_static)
