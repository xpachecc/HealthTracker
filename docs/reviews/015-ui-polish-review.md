# Review: 015 UI polish
Date: 2026-12-23 · Commit reviewed: `b1e185f` on `feat/015-ui-polish` · Spec: `docs/specs/015-ui-polish.md`
Reviewer: a separate read-only reviewer without the build conversation. It also looked for ordinary bugs. `/code-review`
was not run separately, and `/security-review` was not needed: network, import, export, and the content policy are unchanged.

## Verdict: pass with notes
No critical finding, and no risk found to data, privacy, or medical wording. The fixes below were checked by the builder's
tests and pictures. The reviewer has not seen them.

## Acceptance criteria
| Criterion | At review | After the fixes |
|---|---|---|
| AC-1 header everywhere | PARTIAL: some routes untested | Meal, food, and journal day added to `polish.spec.ts`. Note details are still untested |
| AC-2 form header | PARTIAL: some forms untested | Food edit, meal edit, and setup added. Symptom edit and stage entry are still untested |
| AC-3 theme button | PASS | System theme on a dark phone added |
| AC-4 menu | PASS, but Close was covered | Fixed, with a real-tap test |
| AC-5 left edges | PARTIAL: test skips text buttons and choice rows | Not changed. Checked in pictures only |
| AC-6 equal widths | PASS | |
| AC-7 findings 1 to 11 | PARTIAL | 44 screens pictured in both themes, not every picture was opened. The avatar menu and Fluids sheet have tests, not pictures |
| AC-8 accessibility | PARTIAL: cut-off outlines | Fixed, with a test |
| AC-9 existing behavior | PASS | |
| AC-10 tap counts | PASS | |

## Findings
| # | Severity | Finding | State |
|---|---|---|---|
| 1 | Important | The bottom tabs covered the avatar menu's Close button | Fixed, tested |
| 2 | Important | The Fluids sheet took the tile styles and sat mid-screen | Fixed, tested |
| 3 | Important | Focus outlines were cut off on two Today controls | Fixed, tested |
| 4 | Minor | Back did nothing on the first tap after a check-in from a journal day | Fixed, no test for this path |
| 5 | Minor | Time options could mark the wrong choice | Fixed, no new test |
| 6 | Minor | Empty card line on Your symptoms list | Fixed |
| 7 | Minor | Weight and temperature units stacked in Check-in | Fixed, seen in a picture. "Edit" beside fluids was also lined up |
| 8 | Minor | A class with no effect in the header | Fixed |
| 9 | Found while fixing | At 200% text a long title did not fit beside the header buttons | Fixed, tested |

## Checks after the fixes
`check.sh all` passes: 2,055 unit tests, 16 build checks, 187 browser tests (Chromium, 390 px). Safari engine: 179 passed,
8 failed, the same 8 by name as before 013. Styles 7.2 KB, scripts 246.6 KB.
Two journal unit tests failed once while all suites ran side by side. They looked for text before it had loaded. They
passed alone and in two later full runs.

## Not checked
A real iPhone: the status bar area, the keyboard, Airplane Mode, and the 30-second meal.

## Found by GitHub's check on `5d21aae` (2026-12-24)
Linux has a wider system font. At 200% text, labels in the tabs, menu rows, Add sheet, two-part switches, and stage guide
did not fit. Reproduced on the Mac with Verdana, then fixed by letting long words wrap and capping the tab labels. One
focus test counted Today's controls before they had loaded; it now waits for them.
