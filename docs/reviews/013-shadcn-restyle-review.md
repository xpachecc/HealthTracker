# Review: 013 shadcn restyle
Date: 2026-12-23 · Commit reviewed: `c985779` on `feat/013-shadcn-restyle` · Spec: `docs/specs/013-shadcn-restyle.md`
Reviewers: a separate read-only reviewer without the build conversation, and `/code-review` (high)

## Verdict: FAIL
Two acceptance criteria are not met. Both faults were in the app before the restyle, but spec 013 now requires them.
No risk to data, privacy, or medical wording was found. This file covers what matters for the release decision.

## Acceptance criteria
| Criterion | Status | Evidence |
|---|---|---|
| AC-1 screens match, light and dark | PARTIAL | Pictures taken. The user has not accepted them yet (6.4) |
| AC-2 behavior tests pass | PASS | Full check below. Edited tests are listed in the plan |
| AC-3 tap counts no higher | PASS | Tap-count tests unchanged and passing |
| AC-4 accessibility in both themes, 48 px controls | PARTIAL | Tests pass, but the size check misses some screens (S3) |
| AC-5 contrast | **FAIL** | C1 |
| AC-6 note styles kept, no red health value | PASS | `selected-state.test.tsx`, `tokens.test.ts` |
| AC-7 selection shown without color | **FAIL** | C2 |
| AC-8 network, offline, policy, URLs, fonts | PASS | Build-artifact tests |
| AC-9 old entries and backups | PASS | Step 6.5, all 7 checks |
| AC-10 360 px and 200% text | PARTIAL | Tests pass, but miss some screens (S3) |

## Critical
- **C1. Faint focus ring on the Undo message in dark mode.** `src/ui/controls.css` (`.c-snackbar-action`). Contrast is
  2.37:1 and the spec needs 3:1. Light mode is 3.69:1. The old app had 1.65:1 in dark mode. `tokens.test.ts` doesn't
  check this pair.
- **C2. The chosen quick amount looks like the others.** `src/ui/QuantityInput.tsx:94`. Screen readers hear it as
  selected, but it has no check mark, bold text, or fill.

## Should fix
- **S1. A field can sit behind the Save bar on the meal form.** `src/features/meals/components/MealForm.tsx:157`. The bar
  now stays on screen, and no space is reserved for it when focus moves. Found by reading; not reproduced.
- **S2. Focus rings are cut off** in food search results (`FoodSearch.tsx:34`) and the More list (`MoreScreen.tsx:32`).
- **S3. `layout.spec.ts` misses some screens and sheets**, though plan steps 4.4 and 5.6 are ticked. Missing: editing a
  meal, a symptom, and a stage period, one note, and the stool type, change stage, earlier meal, add symptom, fluids,
  restore, food, and entry menu sheets. Notes and a journal day are checked only when empty.
- **S4. The chosen duration and pain location** show only a check mark, without the filled style.
  `DurationChips.tsx:28`, `PainLocationChips.tsx`.
- **S5. The project setup commit `a1bfd41` is on this branch.** It is not part of the restyle. Keep it as its own commit
  when merging, so that undoing the restyle doesn't undo it.

## Checks run on `c985779`
| Check | Result |
|---|---|
| `bash scripts/check.sh all` | Pass: 2,042 unit, 16 build-artifact, 162 Chromium tests |
| WebKit at 360 px, every browser test | 154 pass, 8 fail |
| WebKit at 390 px, without `update.spec.ts` | 153 pass, 8 fail (run just before the last line-wrap change) |

The 8 WebKit failures have the same titles as on the unchanged app.

## Not checked
- A real iPhone (6.8), including the 30-second meal and Airplane Mode. Most of the 8 WebKit failures are offline tests, so
  the phone check matters.
- `/security-review` was not run. The change doesn't touch the API key, network access, the security policy, or
  import and export logic.

---

# Second review, after the fixes
Date: 2026-12-23 · Commit reviewed: `f119bf3` · Reviewer: a new read-only reviewer without the build conversation

## Verdict: PASS
No acceptance criterion is broken in code. C1, C2, and S1 to S4 are fixed and have tests. S5 still applies when merging.
AC-1 still needs the user to accept the pictures (6.4), and the iPhone trial (6.8) is open.

## Found in the second review and fixed after it
The reviewer suspected both, and measuring in Chromium and WebKit confirmed them. These fixes were tested by the builder,
not reviewed again.
- **Log again opened partly scrolled down.** The first fix for S1 made the page jump when Save got focus. The space is now
  reserved for the form's own fields only.
- **At 200% text the Save bar could still cover a field** in WebKit. More space is now reserved as text grows.

`focus.spec.ts` covers both. Those tests failed on `f119bf3` and pass now.

## Left as they are (all in the app before the restyle)
- On screens with the bottom tabs, a control reached by keyboard can sit behind the tabs. Found by reading.
- Food filters and food tags show a choice by fill and bold text, without a check mark. AC-7 allows this.
- The food status "✓ Tolerated" shows its mark even when another status is chosen, so it can look selected.

## Not checked
A real iPhone. Not opened by the layout test: the sheets for deleting your own symptom, undoing a restore, and keeping a
draft.
