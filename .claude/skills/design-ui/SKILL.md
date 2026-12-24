---
name: design-ui
description: Designs screens and components, or audits existing ones for visual consistency and accessibility. Use for layout, new components, interaction choices, or a UI review.
---

# Design UI

Start with `docs/ux/000-app-ui.md`, which is this project's design system, and
`.claude/rules/ux-accessibility.md`. The person using the app may be tired, in
pain, lying down, and using one hand. Every extra tap costs them.

## Design something new

1. Name the user's goal and where this appears.
2. Search for existing components that could do the job, alone or combined.
3. Offer two or three directions, with layout, behavior, and trade-offs. Skip
   this if an existing pattern clearly fits.
4. For the chosen one, write a short brief: the steps with a tap count for the
   main path, structure, exact wording, sensible defaults, every state,
   small and large screen behavior, keyboard and screen reader behavior, and the
   design tokens used.
5. Put the brief in the feature's spec. For a large one, write
   `docs/ux/NNN-<slug>.md` and link to it from the spec.
6. If it adds a new pattern, propose the exact wording for the design system and
   wait for a yes.

## Audit what exists

1. Agree on the screens, then compare the code with the design system. Look at
   the running screens if you can, and say if you couldn't.
2. Sort the findings:
   - **Violation:** breaks a written rule
   - **Drift:** works, but differs from the usual pattern
   - **Gap:** the design system has no rule for it
   - **Accessibility:** fails WCAG 2.2 AA
3. Give the file, the rule, and the fix for each. Don't change code during the
   audit.
