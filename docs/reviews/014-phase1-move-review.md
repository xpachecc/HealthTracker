# Review: 014 phase 1, the move to Cloudflare
Date: 2026-12-24 · Commit reviewed: `08842bc` on `feat/014-move` · Plan: `docs/plans/014-login-sync-plan.md`
Reviewer: a separate read-only reviewer without the build conversation, which also looked for bugs. `/security-review` was
not run, because there is no login or sync yet and the content policy is unchanged. It is planned for phase 7.

## Verdict: pass with notes
No critical finding. The fixes were checked by the builder's tests. The reviewer has not seen them.

## Acceptance criteria
| Criterion | At review | After the fixes |
|---|---|---|
| AC-25 entries match after the move | PARTIAL: one comparison by script, and the user's comparison to come | Script result recorded below. The user's comparison happens at the release |

## Findings
| # | Severity | Finding | State |
|---|---|---|---|
| 1 | Important | The release steps don't mention Cloudflare. Merging first would point the old app to an address that isn't live | Order and rollback are in `DEVELOPMENT.md`. The `/release` skill itself is unchanged until the owner agrees |
| 2 | Important | The publish command sent whatever was in `dist/`, such as a build for the old address | Fixed: `scripts/publish.sh` builds from a clean commit and checks the result |
| 3 | Important, unlikely | Opening the app seconds after publishing could store a mixed copy and leave it blank | Reduced: the script waits until the new version is served ten times in a row. Not ruled out for every server |
| 4 | Important | The note didn't warn about drafts, or say to choose Combine for late entries | Fixed, tested |
| 5 | Minor | The note was missing on Welcome | Fixed, tested |
| 6 | Minor | The update test's server answered a missing file with the app, unlike the real host | Fixed |
| 7 | Minor | No lasting browser test shows the note | Open. Checked by script at 360 px, at 100% and 200% text, with no accessibility fault or sideways scrolling |
| 8 | Minor | `check.sh` lacked the Cloudflare run that GitHub does | Fixed |
| 9 | Minor | Old name in `EXPORT_FORMAT.md` | Fixed |
| 10 | Minor | On Android both icons could get the same name | Fixed: the old address keeps the old name |

## Move test (2026-12-24, made-up data)
A backup from a build of the live version (`1434d87`) was restored in the new app on the local Cloudflare server. All 11
tables matched exactly, including one deleted stage and two deleted meals. Exercise and goals were empty, because the app has no screens for them. The old address
kept every entry after its update.

## Not checked
The real address, publishing, and an iPhone: installing, the file picker, and restoring there.
