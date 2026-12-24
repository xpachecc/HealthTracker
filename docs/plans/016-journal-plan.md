# Plan: A working Journal

| Status | Approved by | Approved on | Spec |
|---|---|---|---|
| Approved | User | 2026-12-24 | `docs/specs/016-journal.md` |

## Approach
Reading comes first, because it is safe and useful alone: the list of days, then one day. Adding to a past day comes last,
because it changes three forms that already work. Entry rows, the check-in card, and stage labels are reused from Today.

## Decisions needed with this plan
1. **Script size limit: 248 KB to 251 KB (1.2% more).** The app is at 246.7 KB. A throwaway draft of both screens measured
   248.8 KB, without the date handling, separate modules, or full screen reader text. Those are estimated at 1 to 1.5 KB,
   which gives about 250 KB. The styles limit stays at 15 KB.
2. **"Log again" on a past day means "I had this again now".** The new meal starts as Now, the form shows that, and
   the app says it was saved to today before returning to the day. This is an exception to FR-9. "Log symptom after this"
   does start on the past day.

## Phase 1: The list of days
**Delivers:** Journal lists days with counts, stage, and check-in. It replaces the message that is always shown.
**Files:** `src/repositories/types.ts`, `src/repositories/dexie/` (meals, reactions, daily health),
`src/domain/journal/day-summary.ts` (new), `src/application/modules/types.ts`, `src/features/*/contributions.ts`,
`src/app/shell/JournalScreen.tsx`, `src/app/shell/JournalDayList.tsx` (new), `src/app/strings.ts`,
`scripts/check-size.test.ts`

- [ ] **1.1** Add `newestLocalDates(limit)` to the three repositories: live rows only, newest first, read through the
      `localDate` index. Stop reading once enough days are found. Copy the pattern of `listEarlierByDay`. Test: deleted
      rows and days with only deleted rows are left out.
- [ ] **1.2** Add pure functions that merge the dates, count meals, drinks, and symptom groups, and always put today
      first. Test: AC-1, AC-2, a check-in-only day, and a stage-change-only day (V5).
- [ ] **1.3** Let each module contribute its own part of a day's summary, as `todayContributions` does, so the Journal does
      not import from features directly.
- [ ] **1.4** Build the list from the mockup: day rows, "Another day" with a date limit of today, "Show earlier days", the
      empty state with Add an entry, and the load error with Try again. Place `StageDayLabel` and `StageJournalRows`, which
      were made for this list. Test: AC-3, AC-4, AC-5, E8.
- [ ] **1.5** Time test on the two-year dataset plus daily check-ins: the first 30 days in under 1 second (AC-13).
- [ ] **1.6** Set the approved script limit, with a comment that names this plan.

**Checks**
- [ ] The empty message is not in the page while entries load, or when loading fails
- [ ] A row is one link that reads as one sentence, and is at least 48 px tall
- [ ] No text mentions missed days or days in a row (`npm run lint:copy` and a test)
- [ ] `bash scripts/check.sh full` passes

**To undo:** revert the phase's commit. No stored data is involved.

## Phase 2: One day
**Delivers:** a day shows its entries in one list, with every action Today has.
**Files:** `src/app/shell/JournalDay.tsx` (new), `src/application/modules/types.ts`, `src/features/meals/`,
`src/features/reactions/`, `src/features/daily-health/components/`

- [ ] **2.1** Let meals and reactions contribute rows for a date: load, time, row component, delete, and restore. Merge them
      by time, newest first. Reuse `MealTimelineRow` and `ReactionTimelineRow` unchanged.
- [ ] **2.2** Give `TodayCheckInCard` a date, with today as the default, and use it here. Remove `CheckInJournalMarker` and
      `CheckInJournalAddEntry` once nothing uses them.
      Their tests in `CheckInJournal.test.tsx` move to the new card and keep proving the same criteria (006 AC30, AC33).
- [ ] **2.3** Add previous and next day, the stage line, and one Undo message for the whole day. A future or invalid date
      goes to the Journal list. Test: AC-6, AC-11, E1, E6.
- [ ] **2.4** Test: moving a meal to another date updates both days (AC-9), and an entry keeps its day after a time zone
      change (AC-10).

**Checks**
- [ ] Today looks and works as before: its tests pass unchanged
- [ ] After Delete then Undo, the entry is back with the same details
- [ ] `bash scripts/check.sh full` passes

**To undo:** revert the phase's commit. Phase 1 keeps working, and days show the previous minimal page.

## Phase 3: Add to that day
**Delivers:** Meal, Drink, Symptom, and Check-in can be added to a past day, and the person returns to it.
**Files:** `src/features/_shared/entry-day.ts` (new), `src/app/shell/QuickAddSheet.tsx`, `BottomNavContainer.tsx`,
`src/features/meals/components/MealFormScreens.tsx`, `src/features/reactions/components/` (`NewReactionScreen`,
`ReactionForm`, `EditReactionScreen`), `src/features/daily-health/`

- [ ] **3.1** Add one shared helper: the day a form was opened from, its start time (that date at the current clock time),
      and where to return. The day travels in the router's state, as `MealFormReturnState` does, not in the address.
      Test: time zones, and a day when the clocks change.
- [ ] **3.2** On a day page, + and "Add to this day" open the Add sheet titled "Add to Fri, Oct 23", and its tiles pass the
      day. The Check-in tile shows "Done" for that day, not for today. Test: AC-14, both ways.
- [ ] **3.3** Meal and drink forms start on that day. A waiting draft keeps its own date, and Start new uses the day.
      Test: AC-8.
- [ ] **3.4** The symptom form always goes to Today after Save, Cancel, or Delete. Make it return to the day it came from,
      for new and edited symptoms, with its "Symptom saved" message. Keep the day through "Log that meal" and back.
- [ ] **3.5** "Log symptom after this" starts on that day. "Log again" follows decision 2.
- [ ] **3.6** Browser test: from a past day, add each of the four types, and check the stored day and the return (AC-7).
      Count the taps (AC-15).

**Checks**
- [ ] Opened from anywhere else, every form still starts as Now and returns where it does today
- [ ] A meal added to a past day gets the stage note of that day's stage, not today's
- [ ] A failed save keeps the form and its date (E4)
- [ ] No food, symptom, or note text is in any page address
- [ ] `bash scripts/check.sh all` passes

**To undo:** revert the phase's commit. Entries already added stay on their days, and older versions can read them.

## Phase 4: Finish and review
**Delivers:** proof on phone sizes, corrected guides, and a test copy.
**Files:** `test/e2e/`, `docs/USER_GUIDE.md`, `docs/ux/000-app-ui.md`, `docs/ROADMAP.md`

- [ ] **4.1** Add both screens to the layout, accessibility, header, and offline tests (AC-12). Run the layout tests with a
      wide font too, because GitHub's Linux machine found faults that way in 015.
- [ ] **4.2** Take light and dark pictures of the four mockup screens and compare them.
- [ ] **4.3** Correct the user guide ("Past days") and the design guide (6.8, and search and filters marked as later).
- [ ] **4.4** Run `/review-build`, then refresh the test copy for the owner's iPhone trial.

**Checks**
- [ ] The 8 Safari-engine tests that failed before 013 are compared by name, and no other test fails
- [ ] Sizes are within the limits

**To undo:** revert the feature's merge.

## Coverage
| Criterion | Phase | Test or manual check |
|---|---|---|
| AC-1, AC-2 | 1 | Unit tests of the summary, and a screen test |
| AC-3, AC-4, AC-5 | 1 | Screen tests |
| AC-6 | 2 | Screen test, and a browser test of Delete and Undo |
| AC-7 | 3 | Browser test for each of the four types |
| AC-8 | 3 | Form test with a waiting draft |
| AC-9, AC-10 | 2 | Tests with the real local database |
| AC-11 | 2 | Screen test |
| AC-12 | 4 | Layout, accessibility, and offline browser tests |
| AC-13 | 1 | Time test |
| AC-14 | 3 | Screen test on a past day and on Today |
| AC-15 | 3 | Tap-count browser test |

## Risks
| Risk | How we reduce it |
|---|---|
| An entry is saved on the wrong day | The menu names the day, the form shows it, tests read the stored day, and + is unchanged elsewhere |
| A form change breaks logging for today | It comes last, in its own commit, and existing form tests must pass unchanged |
| A draft gets the wrong date | A draft's date is never changed (AC-8) |
| The list gets slow after years of use | It reads only the days shown, through the index, with a time test |
| The size goes over 251 KB | Measured after every phase. Over the limit, stop and ask |

## Release notes
- Release flags to turn on: none.
- Schema and export version changes: none.
- Order of release steps: `/release`, with the owner's approval. The local record of the 2026-12-24 release goes with it.
- How we'll know it works live: open Yesterday, add a test meal to it, see it there, and delete it.

## Changes to this plan
- None yet.
