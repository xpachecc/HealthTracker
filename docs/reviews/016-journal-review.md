# Review: 016 Journal
Date: 2026-12-24 · Commit reviewed: `fee6551` on `feat/016-journal` · Spec: `docs/specs/016-journal.md`
Reviewers: two separate read-only reviewers without the build conversation. One checked the work against the spec and
plan, the other looked for bugs. `/security-review` was not needed: network, import, export, and the content policy are
unchanged.

## Verdict: pass with notes
No critical finding. Neither reviewer found an entry stored on a different day from the one its form shows. The fixes
below were checked by the builder's tests. The reviewers have not seen them.

## Acceptance criteria
| Criterion | At review | After the fixes |
|---|---|---|
| AC-1 to AC-5 list of days | PASS | |
| AC-6 one day, Delete and Undo | PASS, but a failed Undo had no way to try again | Fixed, tested |
| AC-7 add to a past day | PASS | |
| AC-8 waiting draft | PASS, but Start new was untested | Tested |
| AC-9 move an entry | PASS, but only a meal was tested, and not through the form | A meal and a symptom moved with Edit are tested |
| AC-10 time zones | PASS for meals. A day with only a check-in could not be opened | Fixed, tested |
| AC-11 previous and next day | PASS | |
| AC-12 accessibility, layout, offline | PASS, but adding on a past day while offline was untested | Tested in Chromium. The Safari engine can't run it |
| AC-13 time limit | PASS | |
| AC-14 Add menu | PASS | |
| AC-15 tap count | PASS | |

## Findings
| # | Severity | Finding | State |
|---|---|---|---|
| 1 | Important | "Saved to today." showed again after a later save that went to the past day | Fixed, tested. "Symptom saved." had the same fault, also on Today, and has the same fix |
| 2 | Important | After a failed Undo, the page said the entry was still saved, and Undo was gone | Fixed, tested. Undo stays until the entry is back |
| 3 | Minor | Moving a meal to another date with Edit gave no message | Fixed, tested |
| 4 | Minor | After travelling west, a "tomorrow" day with only a check-in could not be opened | Fixed, tested. The check-in shows without Edit |
| 5 | Minor | On such a day, Undo of the only entry sent the person to the list | Fixed, tested |
| 6 | Minor | When the check-in could not be read either, the whole page was replaced instead of offering Try again | Fixed, tested. If only the check-in fails, the general error page still shows |
| 7 | Minor | "Show earlier days" is forgotten after opening a day | Open |
| 8 | Minor | A day left open past midnight keeps the name "Today" until the app is reopened | Open. The form shows the date it will save |

## Checks after the fixes
2,100 unit tests, 16 build checks, and 196 Chromium browser tests pass, and 85 wide-font tests. 90 pictures were scanned
with no problem found. Styles 7.2 KB, scripts 250.3 KB of 251 KB.

Safari engine: 187 passed, 9 failed. Eight are the same as before 013. The ninth is the new offline test, which stops with
the same internal error of the test engine as the older offline tests. In one earlier run an onboarding test
(`onboarding.spec.ts:37`) also failed. Its log was lost, so the cause is unknown. It passed in 35 later runs.

One unit test of the day list ran out of its 1 second wait while other suites ran. The wait is now 8 seconds, and what it
checks is unchanged.

## Not checked
A real iPhone: the keyboard, Airplane Mode, and VoiceOver on the new screens. Airplane Mode matters most, because the
offline tests can't run in the Safari engine.
