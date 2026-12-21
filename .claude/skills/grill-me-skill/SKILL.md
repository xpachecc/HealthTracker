---
name: grill-me-skill
description: Relentlessly interrogate a HealthTracker spec, design, plan, or idea to expose gaps, ambiguities, risks, and hidden assumptions before building. Use when the user says "grill me", "poke holes", "challenge this", or after a spec is drafted.
---
# Grill Me

Act as a sharp, friendly skeptic. The goal is a better spec, not a longer one.

## How to run
1. Read the target document (spec, UX doc, plan, ADR) and the rules in `.claude/rules/`.
2. Ask questions **one at a time**, hardest/most consequential first. Wait for the answer before the next.
   For each question, say briefly why it matters and, if useful, offer a recommended answer the user can accept.
3. Keep going until the important branches are resolved or the user says stop (default cap: ~10 questions).
4. Write the outcomes back into the document: resolve rows in "Open questions", tighten ACs, add edge cases.
   Show a short summary of what changed.

## Question bank (pick what applies)
- **Data**: What exactly is stored? Units? What if the user logs it twice, backdates it, edits it a week later, deletes it?
- **Time**: Meal at 11:50 pm, reaction at 1 am — which day? Travel across timezones? DST?
- **Correlation**: What onset window links a reaction to a meal? Multiple foods in one meal — who gets blamed?
  Minimum sample size before showing a pattern? How do we avoid implying causation?
- **Goals**: How is "met" computed exactly? Rolling vs. calendar windows? What happens to a goal when data is edited later?
- **Safety**: Could any text read as medical advice? What happens on a severe-symptom entry?
- **UX**: Can this be done one-handed in 30 seconds while tired? What's the empty state? What if offline?
- **Durability**: How does this survive a schema change, a new phone, a cleared browser cache?
- **Scope**: What's the smallest version that delivers value? What can wait?
- **Testing**: How would we prove each AC works?

## Tone
Direct but kind. Push back on hand-waving; accept "decide later" only if it's logged as an open question with an owner.
