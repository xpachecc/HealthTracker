# Plan: Polish the UI and add a header

| Status | Approved by | Approved on | Spec |
|---|---|---|---|
| Approved | User | 2026-12-23 | `docs/specs/015-ui-polish.md` |

## Approach
Shared styles first, because most findings come from them. Then the header, then the screens in order of daily use.
Each phase leaves a working app. Everything stays on `feat/015-ui-polish`.

## Phase 1: Shared controls
**Files:** `src/ui/{classes.ts,controls.css,SegmentedControl,ScalePicker,DateTimeField,PrepPicker,UnitPicker,QuantityInput}`,
`src/ui/icons/`, `scripts/check-size.test.ts`

- [x] **1.1** Add equal-column option grids and the segmented track; line up text buttons and choice rows with 16 px
- [x] **1.2** Move the scale value to the label line
- [x] **1.3** Copy the needed icons from the installed Hugeicons set
- [x] **1.4** Set the script limit to 248 KB, with a note to this plan
- [x] **1.5** Test: a new browser test measures left edges and option widths (AC-5, AC-6)

**Checks**
- [x] No target is under 48 px at 360 px wide
- [x] `bash scripts/check.sh full` passes

**To undo:** revert the phase's commit

## Phase 2: Header, theme button, and menu
**Files:** new `src/app/shell/{AppHeader,ProfileMenu}.tsx`; `ScreenHeading.tsx`, `AppShell.tsx`, `TodayScreen.tsx`,
`src/features/settings/`

- [x] **2.1** Build the header on `ScreenHeading`, so titles, focus, and document titles keep working
- [x] **2.2** Theme button, saved through `services.settings.update`
- [x] **2.3** Avatar menu with the existing `Sheet` and `ListRow`
- [x] **2.4** Back on sub-screens, and the form header
- [x] **2.5** Test: theme from each setting, reload, menu keyboard use, sticky header, 200% text (AC-1 to AC-4)

**Checks**
- [ ] A focused field is never hidden under the header or the Save bar
- [x] `bash scripts/check.sh full` passes

**To undo:** revert the phase's commit

## Phase 3: Daily screens
**Files:** Today, Add sheet, Log meal, Log symptom, Check-in, meal and symptom details

- [x] **3.1** Today: stage card, joined totals, check-in row, one entry list with ⋯ inside
- [x] **3.2** Forms: group fields in cards; scales keep the full width
- [x] **3.3** Test: update only the tests that check the changed wording or layout, and list each one here

**Checks**
- [x] Tap counts are unchanged (AC-10)
- [x] `bash scripts/check.sh all` passes

**To undo:** revert the phase's commit

## Phase 4: Other screens and review
**Files:** Journal, Progress, Foods, More and its sub-screens, Notes, setup

- [x] **4.1** Apply the same cards, lists, and spacing
- [x] **4.2** New pictures of every screen and sheet in both themes, checked against findings 1 to 11
- [x] **4.3** Update `docs/ux/000-app-ui.md` with the wording below, the user guide, and the roadmap
- [x] **4.4** `/check-readiness`, `/review-build`, then refresh the test copy for the owner's iPhone trial

**Checks**
- [x] `bash scripts/check.sh all` passes; the 8 Safari-engine tests that failed before 013 are compared by name

**To undo:** revert the phase's commit

## Design system wording to add
- 3.3: "Page content starts at 16 px and card content at 32 px. Options in one group have equal widths."
- 3.5 `AppHeader`: "Sticky, at least 64 px. Title, then the light/dark button and the avatar. Sub-screens start with
  Back. Full-screen forms show Cancel or Back and a centered title only."
- 3.5 `ProfileMenu`: "A sheet from the avatar: Your profile, Preferences, Care team, Your data."

## Coverage
| Criterion | Phase | Test or manual check |
|---|---|---|
| AC-1, AC-2 | 2 | Browser test over every route |
| AC-3, AC-4 | 2 | Component and browser tests |
| AC-5, AC-6 | 1, 3, 4 | Browser measurements |
| AC-7 | 4 | Pictures and the owner's review |
| AC-8 | 1 to 4 | Existing accessibility, layout, and focus tests |
| AC-9, AC-10 | 3, 4 | Existing suites and the list of changed tests |

## Risks
| Risk | How we reduce it |
|---|---|
| The sticky header takes height or hides a focused field | At least 64 px but no more than needed, scroll margins, focus tests |
| Equal columns cut off long words or 200% text | Columns drop to fewer per row; layout tests |
| Two header styles confuse | Same height and title position in both |

## Release notes
- Release flags, schema, and export changes: none.
- Goes live only with 013, or after it, through `/release` and the owner's approval.

## Changes to this plan
- 2026-12-23: First draft
- 2026-12-23, while building:
  - The phases were built together, because the shared list and card styles changed every screen at once. They are one
    commit, so undoing means reverting that commit.
  - `ProfileMenu` and the theme button are one component, `HeaderTools`. The header is `ScreenHeading`.
  - On Today, "2 notes to look at [View]" is now a "2 notes" link beside "Entries", as in the mockup. Screen readers
    still get "2 notes to look at". The drawn sun replaces the "☀" character.
  - Edit on a meal or food is on the first line under the header. In the header it left too little room for the title.
  - The selected food filter and food tags now also show ✓. Before, only color and bold marked them.
  - Tests changed for wording or layout:
    - `TodayCheckIn.test.tsx` (2 tests): no "☀" character in the text
    - `AlertsInbox.test.tsx` (1 test): one "2 notes" link in place of the card and its View link
    - `FoodsList.test.tsx` (1 test): "✓All" for the selected filter
  - Review fixes: the menu now covers the bottom tabs, the Fluids sheet no longer takes the tile styles, focus outlines on
    Today are drawn inside the cards, the header wraps at 200% text, and Back on a journal day goes to the Journal.
  - The full-check boxes for phases 1 to 3 were checked on the finished work, not after each phase.
  - 2026-12-24: The owner accepted the look on the test copy ("Looks good").
