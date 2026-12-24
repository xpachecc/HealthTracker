# 013 — Restyle the app with the shadcn preset

| Status | Approved by | Approved on | Size |
|---|---|---|---|
| Approved | User | 2026-12-23 | Large |

Large because it adds dependencies, changes shared `src/ui/` components, and
touches every screen. It does not change stored data.

Mockup: [013-shadcn-restyle-mockup.html](../ux/013-shadcn-restyle-mockup.html)
(Today and Log meal, light and dark, made-up data).

## Problem and outcome
- Problem, and who has it: the app's owner wants the look of shadcn preset
  `bMBtakqna` instead of the current hand-made style.
- Result we want: every screen uses the preset's look, and everything the app does
  today still works the same way.
- How we'll measure it: the owner accepts the restyled screens, all existing
  checks pass, and no main task takes more taps than before.

## Decisions already made
- 2026-12-23, user: restyle the current app. Do not move to the generated
  monorepo template.

## Scenarios
**Main success**
- Given a person with existing entries
- When they open the updated app
- Then all their entries are there, in the new style, and the steps to log a meal
  are the same

**Variations**
- V1: No entries yet. The empty screens use the new style and the same wording.
- V2: Dark mode, from the system or chosen in Settings, gives the new dark style.
- V3: A backdated, edited, or deleted entry behaves as before, including undo.
- V4: The phone is offline. Every screen still loads fully styled, with icons.

**Failures and edge cases**
- E1: Saving fails -> the same calm message shows and the draft is kept.
- E2: The update arrives while a form is half filled -> the draft is still there
  after the update.
- E3: Text is enlarged to 200% -> content wraps, and nothing is cut off.
- E4: The new version has a serious problem -> the previous version can be
  published again and reads the same data.

## Requirements
- FR-1: Every screen, sheet, and message must use the preset's look: its green,
  neutral surfaces, rounded shapes, soft card shadows, and icon set.
- FR-2: Screens, page addresses, wording, field order, and defaults must not change.
- FR-3: Light, Dark, and System themes must keep working.
- FR-4: Stage notes keep their blue style and care notices keep their plum style.
  Red is used only for destructive actions, never for a health value.
- FR-5: Where the preset breaks an accessibility rule, the rule wins (see
  "Changes to the preset").
- FR-6: Selected options must be recognizable without color.
- FR-7: Styles, icons, and components must be bundled with the app. Nothing loads
  from another site.
- FR-8: When the work is finished, no screen mixes the old and new styles, and
  unused old styles are removed.

## Changes to the preset
Contrast ratios were calculated from the preset's color values on 2026-12-23.

| Preset default | Problem | Change |
|---|---|---|
| Buttons 36 px high | Project minimum is 44 px, design system 48 px | 48 px minimum, 56 px for main actions |
| 14 px text in most components | Project minimum is 16 px | 16 px. Navigation labels stay at 14 px, as today |
| Input borders 1.26:1 (light), 1.57:1 (dark) | WCAG needs 3:1 | Darker border, 3.95:1 on white. Dark mode to match |
| Focus ring 2.59:1 before transparency (light) | WCAG needs 3:1 | Solid 3 px ring that passes |
| Dark-mode green as text, 2.36:1 on cards | WCAG needs 4.5:1 | Preset's brighter green, 7.27:1 on cards |
| Gray text on gray, 4.34:1 | WCAG needs 4.5:1 | Darker gray, 5.50:1 |
| Outfit, Roboto, and Inter fonts | Design system and an automated check require system fonts | Keep system fonts |

The `--pointer` setting is kept. The `--rtl` setting is kept, so spacing can
support right-to-left languages later. The app stays in English.

## UX brief
- Navigation, layout order, and tap counts are unchanged. Main tap targets from
  `docs/ux/000-app-ui.md` still apply: at most 3 taps to repeat a known food, 5 to
  log a symptom, and 7 for a minimal check-in.
- States to restyle on each screen: default, focus, disabled, loading, empty,
  error, and offline.
- Keyboard and screen reader behavior stays the same: sheets hold focus, Esc closes
  them, and focus returns to the control that opened them.
- Once this spec is approved, `docs/ux/000-app-ui.md` sections 3.1, 3.3, and 3.5
  need new colors, shapes, and component notes. The exact wording will be proposed
  with the plan.

## Data
- Entities and fields added or changed: none.
- Indexes, schema version, and migration: none.
- Effect on export and import: none.

## Privacy and medical safety
- Data that leaves the device: none. No new network use, and the content security
  policy is not loosened.
- Wording that needs care: none changes.

## Quality needs
- WCAG 2.2 AA in light and dark.
- Works at 360 px wide and at 200% text size.
- Logging a meal still takes under 30 seconds on a phone.
- Download size will grow. The plan must measure it and set a limit.

## Acceptance criteria
- AC-1: Every route in the app, plus every sheet, matches the approved style in
  light and dark, checked by screenshot (covers FR-1, FR-3, FR-8)
- AC-2: Existing behavior tests pass. A test changes only if it checks a style name,
  and each change is listed in the review (covers FR-2)
- AC-3: Tap counts for repeating a meal, logging a symptom, and a minimal check-in
  are no higher than before (covers FR-2)
- AC-4: The automated accessibility tests pass in light and dark, and every
  control is at least 48 by 48 px (covers FR-5)
- AC-5: Control borders and focus rings measure at least 3:1, and text at least
  4.5:1, in both themes (covers FR-5)
- AC-6: Stage notes and care notices keep their own styles, and no health value is
  shown in red (covers FR-4)
- AC-7: Each selected chip, scale value, and tab has a check mark, weight change, or
  marker as well as color (covers FR-6)
- AC-8: The network, offline, content security, bundled URL, and system font checks
  pass without being weakened (covers FR-7)
- AC-9: A backup made in the current version restores in the new version, and
  existing entries still show after updating (covers FR-2)
- AC-10: At 360 px wide and at 200% text size, no screen scrolls sideways or cuts
  off text (covers FR-5)

## Out of scope
- The monorepo, server rendering, and pnpm
- React and React Router upgrades
- New screens, features, wording, or layout order
- Translating the app or testing right-to-left languages
- Publishing. That goes through `/release` with its own approval

## Dependencies and limits
- Needs new packages for styling, components, and icons. Checked on 2026-12-23: the
  preset's component and icon packages list React 18 as supported.
- Adding a styling system is costly to reverse, so it needs a decision record
  (`/design-architecture`) before the plan.
- Some component libraries add styles while running, which the app's content
  security policy can block. Development mode turns that policy off, so this must be
  tested in the built app.

## Open questions
- Is keeping system fonts right, or do you want the preset's fonts? Bundling them
  would mean changing a design rule and an automated check. (Not blocking. This spec
  assumes system fonts)

## Change log
- 2026-12-23: First draft
