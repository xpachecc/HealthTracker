# 015 — Polish the UI and add a header

| Status | Approved by | Approved on | Size |
|---|---|---|---|
| Approved | User | 2026-12-23 | Medium |

Medium: it touches shared `src/ui/` styles and most screens, but no stored data, dependency, or network use changes.
014 is the login and sync spec, on its own branch.

Mockup: [015-ui-polish-mockup.html](../ux/015-ui-polish-mockup.html) (six screens, light and dark, made-up data).

## Problem and outcome
- Problem, and who has it: the app's owner finds that controls don't line up and the app looks unfinished. There is no
  header, no quick way to reach their profile and preferences, and no quick light/dark switch.
- Result we want: every screen follows one layout, and looks finished.
- How we'll measure it: the owner accepts the new screens, and main tasks take no more taps than today.

## Review of the current screens
Done on 2026-12-23 with `design-ui`, from 88 pictures (44 screens and sheets, light and dark) and measured positions at
390 px. "Rule" is a section of `docs/ux/000-app-ui.md`.

| # | Type | What is wrong | Where | Fix |
|---|---|---|---|---|
| 1 | Drift | Left edges differ on one screen: 16, 17, 28, 29, 32 and 33 px | Text buttons (`c-button-text`), radio and checkbox rows (`c-choice-row`), top bars | Two edges only: 16 px on the page, 32 px in a card |
| 2 | Drift | Options have the width of their text, so rows are ragged and wrap one leftover button | Time, preparation, units, filters, procedure | Equal columns |
| 3 | Drift | Two-option settings change width with the ✓ | `SegmentedControl` (`flex-auto`) | One track with equal parts |
| 4 | Drift | The ⋯ button sits outside its card, so entry cards end short of the others | Today entries | One list card, ⋯ inside |
| 5 | Drift | The large scale value pushes its label and row down once chosen | `ScalePicker` | Value and word on the label line |
| 6 | Violation (3.3) | Space between sections varies; the rule is 24 px, and 16 px between fields | Your profile, Preferences, Foods, Check-in | One section and one field gap |
| 7 | Violation (3.5) | Entry cards, Add tiles and the search box have no icon | Today, Add sheet, Log meal | Add the icons the rule asks for |
| 8 | Drift | Sub-screens have no Back, only the bottom tabs | More and its sub-screens, Notes, Care note, Edit stage period | Back arrow in the header |
| 9 | Drift | Plain screens put fields and lists straight on the background | Preferences, Your profile, Your symptoms list, Your data | Group them in cards |
| 10 | Drift | "Hide Nausea", "Hide Vomiting" repeats the name on every row | Your symptoms list | Show "Hide"; screen readers still get the full name |
| 11 | Drift | A focus outline can box the page title, which isn't a control | `ScreenHeading` | No outline on titles. Controls keep theirs |
| 12 | Gap | No header pattern | Every screen | FR-1 to FR-4 |

## Scenarios
**Main success**
- Given the person is on Today
- When they tap the moon icon
- Then the app turns dark at once, the icon becomes a sun, and the choice is kept after closing the app

**Variations**
- V1: They tap the avatar, then Preferences, and arrive there in 2 taps.
- V2: No profile details or entries yet: the header and menu look the same, and empty screens keep their wording.
- V3: Theme is System and the phone is dark: the icon is a sun, and tapping it chooses Light.
- V4: Offline: everything works, icons included.

**Failures and edge cases**
- E1: Text at 200% -> the title wraps, and both header buttons stay visible and usable.
- E2: Leaving a half-filled form -> same draft behavior as today.
- E3: The theme can't be saved -> the app keeps the current theme and nothing else changes.

## Requirements
- FR-1: Tab screens and their sub-screens must show a header with the title, a light/dark button, and the avatar. It
  stays at the top while scrolling. Sub-screens also have Back.
- FR-2: Full-screen forms must show Cancel or Back and the title in the same place, without the avatar or theme button.
- FR-3: The light/dark button must switch to the opposite of what is showing and save it as the Theme preference.
  "System" stays in Preferences.
- FR-4: The avatar must open a menu with Your profile, Preferences, Care team, and Your data. It is a person icon,
  because the app stores no name or photo.
- FR-5: Page content must start at 16 px, and card content at 32 px.
- FR-6: Options in one group must have equal widths and line up in columns.
- FR-7: Related fields and rows must be grouped in cards, with the design system's spacing.
- FR-8: Selected options must stay recognizable without color.
- FR-9: Field order, defaults, page addresses, stored data, and medical wording must not change.

Small wording changes: "30 min ago" and "1 h ago" show as "30 min" and "1 h" (screen readers get the full text), a scale
with no answer shows "Not set", and Today's list gets the title "Entries".

## Data
- Entities and fields added or changed: none. The light/dark button writes the existing Theme setting.
- Indexes, schema version, and migration: none. Effect on export and import: none.

## Privacy and medical safety
- Data that leaves the device: none.
- Wording that needs care: none changes. Care notices keep their full text and plum style.

## Quality needs
- WCAG 2.2 AA in light and dark, 48 px targets, 360 px wide, and 200% text.
- Logging a meal still takes under 30 seconds.
- Download size: scripts have about 0.1 KB left under the 244.1 KB limit set in plan 013, so the header can't fit. This
  spec raises that limit to 248 KB (1.6% more). The 15 KB limit for styles stays.

## Acceptance criteria
- AC-1: Every tab screen and sub-screen shows the header, which stays visible while scrolling (FR-1)
- AC-2: Every full-screen form shows the form header without avatar or theme button (FR-2)
- AC-3: One tap switches light and dark from each of the three Theme settings, and it is kept after a reload (FR-3)
- AC-4: The menu opens from the avatar, reaches its four screens, closes with Esc, and returns focus (FR-4)
- AC-5: Measured in the browser, content starts only at 16 px, or 32 px in cards (FR-5)
- AC-6: Measured in the browser, options in a group differ in width by 1 px at most (FR-6)
- AC-7: Each finding 1 to 11 is fixed, checked in new pictures of all 44 screens and sheets in both themes (FR-5 to FR-7)
- AC-8: Accessibility, 360 px, 200% text, and focus tests pass, and selected options keep the ✓ (FR-8)
- AC-9: Existing behavior tests pass. Tests change only for the wording and layout in this spec, and each is listed (FR-9)
- AC-10: Tap counts for a meal, a symptom, and a check-in are no higher than today (FR-9)

## Out of scope
- A name or photo for the avatar: that changes stored data and backups, so it needs its own spec
- Login and sync (014), new features, and the empty Journal list
- Publishing the live app, which goes through `/release`

## Open questions
- None blocking.

## Change log
- 2026-12-23: First draft
