# Plan: Restyle the app with the shadcn preset

| Status | Approved by | Approved on | Spec |
|---|---|---|---|
| Approved | User | 2026-12-23 | `docs/specs/013-shadcn-restyle.md` |

Needs [ADR-0015](../adr/0015-styling-with-tailwind-and-shadcn.md) accepted first.

## Approach
Add Tailwind beside the current styles, change the colors and shapes at their source, then convert the shared
components and each group of screens. The old styles go in a lower-priority layer, so the app keeps working after every
phase, and the last phase deletes them. Behavior code is not replaced. Nothing is published until every phase is done.

**Limits for the finished app** (compressed, against today's 4.5 KB of styles and 239.1 KB of scripts):
styles 15 KB at most, scripts 5 KB more at most.

## Phase 1: Foundation and colors
**Delivers:** the new colors, shapes, and focus ring everywhere, with today's layout.
**Files:** `package.json`, `vite.config.ts`, `src/app/main.tsx`, `src/ui/theme.css` (new), `src/ui/tokens.css`,
`src/ui/tokens.test.ts` (new), `scripts/check-size.test.ts` (new), `scripts/check.sh`, `.github/workflows/ci.yml`,
`playwright.config.ts`

- [x] **1.1** Install Playwright's Chromium and WebKit on this Mac (a download, so ask first). Run
      `bash scripts/check.sh all` on the unchanged app and record the result, including the 2 export tests that fail
      in regular Chrome.
- [x] **1.2** Before changing any style, save screenshots of every route and sheet in light and dark, with made-up
      data, outside the repository.
- [x] **1.3** Add `tailwindcss` and `@hugeicons/core-free-icons` to `dependencies`, so the licenses screen lists them,
      and `@tailwindcss/vite` to `devDependencies`. Use exact versions. Confirm with the user that their iPhone runs iOS 16.4 or later.
- [x] **1.4** Create `src/ui/theme.css` with layers in this order: theme, base, legacy, components, utilities. Import
      the four old files into `legacy`. Without the layer, old rules such as `p { margin: 0 }` beat every new class.
      Limit Tailwind's scan to `src/`, so text in `docs/` and `inputs/` adds no styles.
- [x] **1.5** Map Tailwind's color, radius, and shadow names to the app's tokens. Define `dark:` to follow both the
      system setting and `data-theme`, as `tokens.css` does. Don't define `--font-heading` in the theme, because
      `typography.css` already uses that name.
- [x] **1.6** Change the values in `tokens.css` to the table in "Design system changes" below. Add `--on-danger` and
      `--shadow-card`.
- [x] **1.7** Change `theme_color` and `background_color` in `vite.config.ts` to match.
- [x] **1.8** Test: `tokens.test.ts` reads both themes and calculates contrast: text at least 4.5:1, control borders
      and focus ring at least 3:1. It also fails if the two dark blocks differ.
- [x] **1.9** Test: `check-size.test.ts` fails when the built styles or scripts pass the limits above. Add it to the
      build step in `scripts/check.sh` and `ci.yml` together.

**Checks**
- [x] Changing `--border-strong` to `#e5e5e5` makes the contrast test fail (then undo it)
- [x] Light, Dark, and System each show the right colors, including after a reload
- [x] The security policy, bundled URL, and offline checks pass, and their files are unchanged
- [x] No font file is in `dist/`
- [x] `bash scripts/check.sh all` passes

**To undo:** revert the phase's commits. No stored data is involved.

## Phase 2: Shared components and icons
**Delivers:** every shared control in the new style.
**Files:** `src/ui/*.tsx`, `src/ui/button.ts`, `field.ts`, and `card.ts` (new), `src/ui/icons/*`, `src/ui/Icon.tsx`,
`scripts/gen-licenses.mjs`

- [x] **2.1** Create small functions that return the class names for buttons (primary, secondary, text, danger), chips,
      fields, and cards, copied from the preset. Use 48 px minimum height, 56 px for main actions, 16 px text, a solid
      3 px focus ring, and logical spacing (`ps-`, `pe-`) for later right-to-left support. They return names only, so
      existing buttons keep their `ref`.
- [x] **2.2** Restyle `Sheet`, `Snackbar`, `StickySaveBar`, `Disclosure`, `EmptyState`, `ListRow`, `SaveErrorBanner`, and
      `DateTimeField`. Change class names only, not behavior.
- [x] **2.3** Restyle `ScalePicker`, `SegmentedControl`, `UnitPicker`, `PrepPicker`, `PercentEatenPicker`, and
      `QuantityInput`. Keep the check mark and bold text on the selected option.
- [x] **2.4** Restyle `BottomNav` and `AddButton`. Keep the 3 px marker on the current tab and 14 px labels.
- [x] **2.5** Restyle `AlertCard`. Stage notes stay blue and care notices stay plum, with their left rules.
- [x] **2.6** Replace the 8 icon files with Hugeicons versions. Add icons for the decorative symbols `✕ ⋯ ▾ ▴ ⓘ ♡` in
      components. Leave symbols that are part of the wording in `strings.ts`, such as "Favorites ★" (FR-2).
- [x] **2.7** Add shadcn's MIT notice to the licenses list, because its styles are copied and not installed.
- [x] **2.8** Test: each selected chip, scale value, and segment has a check mark, and the current tab has its marker.

**Checks**
- [x] The existing tests in `src/ui/` pass with no edits
- [x] Closing a sheet returns focus to the button that opened it, and arrow keys still move through a scale
- [x] No red appears in `ScalePicker` at any value
- [x] `bash scripts/check.sh all` passes

**To undo:** revert the phase's commits.

## Phase 3: App frame, first use, and settings
**Delivers:** Welcome and setup, Today, Journal, Progress, More, Profile, Care team, and Settings in the new style.
**Files:** `src/app/shell/`, `src/app/pwa/`, `src/features/onboarding/`, `profile/`, `settings/`

- [x] **3.1** Convert the app frame, screen headings, Quick-add sheet, update row, stale-tab notice, and the recovery,
      error, and storage-unavailable screens.
- [x] **3.2** Convert Welcome and the five setup steps.
- [x] **3.3** Convert Profile, Care team, Preferences, and About.
- [x] **3.4** Test: `test/e2e/layout.spec.ts` (new) opens these routes and sheets at 360 px and at 200% text size. It
      fails on sideways scrolling, cut-off text, or a control under 48 by 48 px. Later phases add their routes.
- [x] **3.5** Test: run the existing accessibility tests in dark mode as well as light.

**Checks**
- [x] First use can be completed at 360 px wide and 200% text
- [x] An update that arrives while a form is half filled keeps the draft (E2)
- [x] `bash scripts/check.sh all` passes

**To undo:** revert the phase's commits.

## Phase 4: Meals and foods
**Delivers:** Log meal, meal detail, foods list, and food screens in the new style.
**Files:** `src/features/meals/`, `src/features/foods/`

- [x] **4.1** Convert the meal form, item rows, food search, and recent chips.
- [x] **4.2** Convert the timeline rows, meal detail, and daily totals.
- [x] **4.3** Convert the foods list, detail, evidence, and edit screens. Keep an icon and a word on every status.
- [x] **4.4** Test: add these routes and sheets to `layout.spec.ts`.

**Checks**
- [x] The existing test for repeating a known food passes at 3 taps or fewer
- [x] A failed save shows the same calm message and keeps the draft (E1)
- [x] `bash scripts/check.sh all` passes

**To undo:** revert the phase's commits.

## Phase 5: Symptoms, check-in, diet stages, and your data
**Delivers:** all remaining screens in the new style.
**Files:** `src/features/reactions/`, `daily-health/`, `ostomy/`, `diet-stages/`, `alerts/`, `data-transfer/`

- [x] **5.1** Convert the symptom form and timeline row.
- [x] **5.2** Convert the check-in sections, including bowel, fluids, and ostomy.
- [x] **5.3** Convert the stage picker, badge, history, and edit screens.
- [x] **5.4** Convert Notes & prompts and the care notice.
- [x] **5.5** Convert Your data. Red stays on delete actions only.
- [x] **5.6** Test: add these routes and sheets to `layout.spec.ts`. The existing tap-count
      tests for a symptom (5 taps) and a minimal check-in (6 taps) must pass unchanged.

**Checks**
- [x] A care notice does not block the screen, has no call link, and is not red
- [x] The stage-change test still takes 4 taps
- [x] `bash scripts/check.sh all` passes

**To undo:** revert the phase's commits.

## Phase 6: Remove the old styles and check everything
**Delivers:** one style system, updated documents, and a build ready for review.
**Files:** `src/app/app.css`, `src/ui/ui.css`, `src/ui/typography.css`, `src/ui/theme.css`, tests that look up old class
names, `docs/ux/000-app-ui.md`, `docs/platform/`, `docs/USER_GUIDE.md`

- [x] **6.1** Change tests that find elements by old class names to use roles, text, or test ids. The known files are
      `QuickAddSheet`, `ReactionTimelineRow`, `FoodsList`, `StageEntryEdit`, `StageBadge`, `RedFlagNotice`, and
      `CareTeamList` tests, plus `reaction-offline` and `checkin-offline`. Keep what each test proves, and list each
      change for the review.
- [x] **6.2** Delete the old style rules and the `legacy` layer.
- [x] **6.3** Test: a script fails if a class from the old files is still used in `src/`.
- [x] **6.4** Take the screenshots from 1.2 again and compare each pair by eye. Show them to the user for acceptance.
- [x] **6.5** Update old data safely: open the old build, add made-up entries, serve the new build at the same address,
      and confirm they still show. Restore a backup made in the old build. Then serve the old build again and confirm
      it reads the same entries (E4).
- [x] **6.6** Run the browser tests in WebKit too, at 390 and 360 px. No failures beyond the 8 found before the restyle
      (listed in `docs/reviews/013-shadcn-restyle-impact.md`).
- [x] **6.7** Apply the design system changes below, and update the architecture, development, and user guides.
- [ ] **6.8** The user tries the build on their iPhone with made-up data: log a meal, a symptom, and a check-in, in
      light, dark, and Airplane Mode.

**Checks**
- [ ] The meal form is usable in under 30 seconds on the phone, timed by the user
- [x] Sizes are within the limits
- [x] `bash scripts/check.sh all` passes

**To undo:** revert the phase's commits. After release, publish the previous version again. It reads the same data.

## Coverage
| Criterion | Phase | Test or manual check |
|---|---|---|
| AC-1 | 1, 6 | Screenshots before (1.2) and after (6.4), reviewed by the user |
| AC-2 | All, 6 | Existing tests. Changed tests listed in 6.1 |
| AC-3 | 4, 5 | Tap-count browser tests (existing, unchanged) |
| AC-4 | 3, 4, 5 | Accessibility tests in both themes (3.5), and control size in `layout.spec.ts` |
| AC-5 | 1 | `tokens.test.ts` |
| AC-6 | 2, 5 | 2.5, 5.4, 5.5, and the `ScalePicker` check |
| AC-7 | 2 | 2.8 |
| AC-8 | 1, 6 | Existing network, offline, policy, and URL checks, unchanged. No font file in `dist/` |
| AC-9 | 6 | 6.5 |
| AC-10 | 3, 4, 5 | `layout.spec.ts` |

## Risks
| Risk | How we reduce it |
|---|---|
| Old and new styles clash partway through | Old styles sit in a lower layer. Each phase runs every check |
| A restyle breaks focus or arrow keys | Behavior code and its tests stay. Class names are the only change |
| iPhone looks different from Chrome | WebKit tests, and the user's own phone check (6.8) |
| An older iPhone cannot show Tailwind 4 | Tailwind 4 needs Safari 16.4. Check the user's iPhone in 1.3, and stop if it is older |
| The download grows | A size test with limits, from phase 1 |
| Login work changes the same screens | Finish and review this plan before the login build starts |

## Release notes
- Release flags to turn on: none.
- Schema and export version changes, and how existing data stays safe: none. Phase 6.5 checks it.
- Order of release steps: review, then `/release` with the user's approval. A push to `main` publishes the live app.
- How we'll know it works live: the update prompt appears, entries are still there, and the app opens offline.
- The Home Screen icon does not change. Its picture still uses the old color.

## Design system changes
Proposed wording for `docs/ux/000-app-ui.md`, applied in 6.7.

**3.1 Color tokens.** First sentence becomes: "Calm palette: neutral white and gray surfaces, a green primary, soft
blue for stage notes, and a soft plum 'care' style for red-flag prompts, deliberately not red, orange, or flashing."
"Muted brick" becomes "red". These values change, and the info and care values stay the same:

| Token | Light | Dark | Lowest contrast (light / dark) |
|---|---|---|---|
| `--bg` | `#F5F5F5` | `#0A0A0A` | |
| `--surface` | `#FFFFFF` | `#171717` | |
| `--surface-2` | `#F5F5F5` | `#262626` | |
| `--text` | `#0A0A0A` | `#FAFAFA` | 17.43 / 9.22 |
| `--text-muted`, `--neutral-status` | `#636363` | `#A1A1A1` | 5.51 / 5.86 |
| `--border` (decorative) | `#E5E5E5` | `#2E2E2E` | not required |
| `--border-strong` | `#808080` | `#808080` | 3.62 / 3.83 |
| `--primary`, `--met` | `#007A55` | `#00BC7D` | 4.92 / 6.12 |
| `--on-primary` | `#ECFDF5` | `#002C22` | 5.09 / 6.14 |
| `--primary-soft` | `#D0FAE5` | `#004F3B` | see `--text` |
| `--danger` | `#C10007` | `#FF6467` | 5.89 / 5.24 |
| `--on-danger` (new) | `#FFFFFF` | `#0A0A0A` | 6.42 / 6.85 |
| `--focus` | `#007A55` | `#00BC7D` | 4.67 / 6.12 |

The preset's light red is `#E7000B`. The plan uses a darker one so that red text is easier to read.

**3.3 Shape and elevation.** "Radius: 19 px for cards, buttons, and sheets (top corners), 16 px for inputs and chips, 14 px
for notes, and pill for badges. Cards have a soft shadow in light mode and a thin edge in dark mode." These match the
approved mockup. The sheet value is taken from the preset, because the mockup has no sheet.

**3.5 Core components.** Add: "Components use Tailwind classes copied from shadcn preset `bMBtakqna`. Keep the app's
own focus, keyboard, and size rules when adding a new piece. Icons come from Hugeicons' free set." The behavior notes
for each component stay as they are.

## Changes to this plan
- 2026-12-23: First draft
- 2026-12-23: From the readiness check: compare screenshots after every phase, and measure WebKit against the 8
  failures found on the unchanged app (6.6).
- 2026-12-23, during phase 1:
  - 1.1: with Playwright's own Chromium, all 80 tests pass. The 2 export failures came from using regular Chrome.
  - 1.4: Tailwind's reset removed link underlines, list bullets, and borders on unstyled text boxes. `theme.css` and
    `app.css` restore them, and `theme.spec.ts` checks that links are underlined.
  - 1.6: the stage badge, stage card, and meal note now use `--surface`, because `--surface-2` matches the new light
    background.
  - Tailwind's comment banner holds a web address, which the URL check refuses. The build removes the address and the
    check is unchanged. The licenses screen lists Tailwind.
  - Added `test/e2e/theme.spec.ts` for the Light, Dark, and System check.
  - `router.test.tsx` ("remembers the choice") failed once when three suites ran together, then passed 3 times alone and
    in a full run. It checks a saved value right after the page changes, without waiting. Not caused by the restyle.
- 2026-12-23: The user confirmed their iPhone runs iOS 16.4 or later (1.3).
- 2026-12-23, during phase 2:
  - 2.1: the class functions are in one file, `src/ui/classes.ts`, instead of three. They leave out the preset's color
    fade, because half-faded labels failed the contrast check.
  - 2.6: `scripts/gen-icons.mjs` writes the icon files (12 icons). Symbols inside feature screens are replaced when
    phases 3 to 5 restyle each screen.
  - `MealForm.tsx` found the Save button by its old class name, so focus missed it. `StickySaveBar` now has `saveRef`.
  - 2.8: the new tests are in `src/ui/selected-state.test.tsx`. No existing test was edited.
  - `privacy-urls.spec.ts` ("stage change, note") can fail by timing: once the "saved" message shows, two elements match
    its "status" lookup. With a 0.4 s wait it also fails on the old build, so the restyle didn't cause it.
- 2026-12-23, during phase 3:
  - The scripts went 52 bytes over their limit. Shared styles moved from `classes.ts` to `src/ui/controls.css`, and icon
    coordinates are rounded to two decimals. The limit is unchanged.
  - Tab labels now stop growing at about 17 px. At 200% text the old app's labels ran into each other and off the screen,
    because five labels need about 400 px and the phone has 360 px.
  - Dropdowns draw their own arrow. Safari ignored the 48 px minimum height on the built-in look.
  - 3.5: `a11y.spec.ts` runs every check in both themes. Its checks are unchanged.
- 2026-12-23, during phases 4 and 5 (built together, because they share the same styles):
  - Several check-in class names had no styles behind them. Those screens now have proper spacing.
  - Selected symptom chips were marked only by a check mark. They now also get the filled style, like other chips.
  - The 0 to 10 scale keeps two rows on a 360 px phone. It was three rows before.
  - The Save button on the meal form now stays at the bottom of the screen, as in the approved mockup.
  - 6.1 was done here, because the names changed here. Tests now find elements by `data-slot`: `QuickAddSheet`,
    `RedFlagNotice`, `CheckInForm`, `FoodsList`, `ItemRow`, `CareTeamList`, `ReactionTimelineRow`, `SymptomSection`,
    `checkin-offline`, and `reaction-offline`. `StageBadge` and `StageEntryEdit` check the new class names.
    `FoodPicker` skips menu buttons by their empty text, because they now show an icon and not `⋯`. `StageBadge` no
    longer checks for the `▸` symbol, and now also checks that two stages look the same.
  - 6.3 is `src/ui/class-names.test.ts`.
- 2026-12-23, during phase 6:
  - 6.2: the pictures of all 45 screens in both themes are pixel for pixel the same before and after the old styles were
    deleted. The first try was not: the build reordered a rule and cancelled the equal-width digits. That is fixed, and
    `theme.spec.ts` now checks it.
  - `typography.css` stays, with page defaults only. Its text styles are in `theme.css`.
  - 6.5: checked in Chromium with made-up entries. The new build showed the same rows with the same database version, and
    restored an old backup. The old build then read everything, including a meal added in the new build.
  - Results: 2,042 unit tests and 162 Chromium tests pass. WebKit passes 153 and fails the same 8 as before the restyle.
    Styles are 6.2 KB and scripts 243.7 KB (limits 15 and 244.1).
  - From the before and after pictures: entry cards on Today no longer touch, and group labels have space below them.
- 2026-12-23, from the review (`docs/reviews/013-shadcn-restyle-review.md`): it failed on AC-5 and AC-7. Steps 4.4 and 5.6
  are open again, because the layout test misses some screens. WebKit was also run in full at 360 px: the same 8 failures.
- 2026-12-23, fixes from the review:
  - The Undo message has a focus ring in its own inverted color. Focus rings in search results and the More list are drawn
    inside the row. The chosen quick amount, duration, and pain location have the check mark, bold text, and fill.
  - Moving to a field now leaves room for the Save bar, on every form that has one.
  - `focus.spec.ts` is new. Its 4 tests fail on the build from before these fixes, in both Chromium and WebKit.
  - `layout.spec.ts` now opens the missing screens and sheets, and also checks for text cut off at the bottom.
  - `ItemRow.test.tsx`: the default amount is now expected to read "✓ 1" instead of "1" (FR-6).
- 2026-12-23, second review: PASS. Two side effects around the Save bar were fixed after it, with tests: Log again opened
  partly scrolled down, and at 200% text the bar could still cover a field in WebKit.
- 2026-12-23, from the iPhone trial (6.8): the user could not save a meal with a new food, because no preparation was
  chosen. New foods now start as "As is" (spec 004 AC12, Q-004-1). `item-defaults.test.ts` expects the new default,
  `FoodPicker.test.tsx` has a new test, and `focus.spec.ts` now uses "Other" to get a refused Save.
- 2026-12-24: The owner accepted the look on the test copy, with spec 015 applied ("Looks good"). They did not report
  results for 6.8 step by step or a timed meal, so those boxes stay open.
