# ADR-0015 — Styling with Tailwind and copied shadcn styles
Status: Accepted · Date: 2026-12-23 · Decided by: user ·
Related: spec 013, ADR-0001, ADR-0002, ADR-0011

## Context
Spec 013 moves the app to the look of shadcn preset `bMBtakqna`. The app has four hand-written style files (about
1,390 lines) and its own accessible components in `src/ui/`. A styling system touches every screen, so it is costly
to change later.

What the choice must satisfy:

| Need | Measure |
|---|---|
| Same behavior | Existing behavior tests pass unchanged (AC-2) |
| Strict content security policy | No violations in the built app, and the policy is not loosened (AC-8) |
| Works offline, nothing from other sites | Everything bundled (FR-7) |
| React 18 | No React upgrade (spec 013, out of scope) |
| Small download | Measured, with a limit |

## What was tested (2026-12-23, scratch copy of the app)
Sizes are compressed (gzip) totals of the built files. "Added" is against today's 4.5 KB of styles and 239.1 KB of
scripts.

| Built app | Styles added | Scripts added |
|---|---|---|
| Tailwind only, old styles kept beside it | 2.1 KB | none |
| Plus the preset's button, input, badge, and card, using Base UI | 7.5 KB | 16.3 KB |
| Plus the preset's drawer (sheet) | 7.5 KB | 43.0 KB |

- No content security policy violations on the test page in either component version. The drawer opened, closed with
  Esc, and returned focus to its button.
- **The preset's components ignore `ref` on React 18.** They are written for React 19. The app needs button references
  to return focus and to move between options with arrow keys, so copying them as they are would break that.
- The preset's default button measured 36 px high. The app needs at least 48 px.
- With Tailwind added and the old styles kept, 78 of 80 browser tests passed. The 2 failures were export tests that
  also failed on the unchanged app in the same setup (regular Google Chrome, because Playwright's own browser is not
  installed on this Mac).

## Options
| Option | Meets the needs | Cost | How it fails | To undo |
|---|---|---|---|---|
| A. Keep hand-written CSS and change its values | All | Smallest. No new packages except icons | It only imitates shadcn. Each new shadcn piece must be translated by hand | Easy |
| B. Tailwind, with shadcn styles copied into the app's own components | All | 2 packages, plus icons. Restyles each screen | Old and new styles can clash during the change | Moderate: revert the branch |
| C. Tailwind plus the full shadcn and Base UI components | Not on React 18 without edits | B, plus up to 43 KB of scripts | Lost references break focus. Replaces tested behavior | Hard |

## Decision
Option B.
- Use Tailwind 4 through its Vite plugin.
- Copy the preset's **styles** into the components in `src/ui/`. Keep those components' own behavior: focus, arrow
  keys, sheets, and snackbar timing.
- Do not add Base UI, `radix-ui`, the `shadcn` package, or the animation package.
- Take icons from Hugeicons' free set as SVG files, shown by the existing `Icon` component.
- Keep the app's token names (`--surface`, `--primary`) as the one source of color, and map Tailwind's names to them.

**Strongest argument against it:** option A gives nearly the same look with fewer parts. B is recommended because the
user asked for shadcn itself, and later shadcn pieces can then be added with small edits instead of being rewritten.

## Consequences
- + No new code runs in the browser for styling.
- + Focus and keyboard behavior stay as tested.
- − Copied shadcn pieces need edits before use: `ref` support, 48 px height, 16 px text, and a solid focus ring.
- − Tailwind 4 needs Safari 16.4 or later (March 2023). An older iPhone could show broken styles.
- − The licenses screen must list Tailwind, Hugeicons, and shadcn. All three use the MIT license.

## When to revisit
- The app moves to React 19.
- A screen needs a complex control, such as a searchable list, that `src/ui/` does not have.

## Sources
Checked on 2026-12-23: package versions and licenses from the npm registry (`tailwindcss` 4.3.5,
`@tailwindcss/vite` 4.3.5, `@hugeicons/core-free-icons` 4.5.1), and the generated preset template. The Safari 16.4
minimum is from Tailwind's [compatibility page](https://tailwindcss.com/docs/compatibility).
