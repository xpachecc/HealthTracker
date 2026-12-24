---
name: grill-me
description: Questions the user until a decision, idea, or plan is clear and both sides agree. Use at any stage when details are missing.
disable-model-invocation: true
---

# Grill me

Interview the user until you share the same understanding.

1. Start from what exists: an idea, a chat, a spec, or a bug. Read the code or
   files first, and don't ask what they already answer.
2. Settle the decisions that others depend on first.
3. Ask one small group of related questions at a time, three at most. For each,
   give your recommended answer and the reason, so the user can just agree.
4. Challenge weak spots: assumptions without evidence, missing failure cases,
   conflicts with earlier answers, and scope that doesn't serve the goal.
5. Cover the ones that matter here:
   - **Data:** what if an entry is logged twice, backdated, edited later, or
     deleted? Does it survive a new phone or a cleared browser?
   - **Time:** a meal at 11:50 pm and a symptom at 1 am, travel, clock changes
   - **Patterns:** several foods in one meal, too few entries, wording that
     implies a cause
   - **Safety:** could any text read as medical advice?
   - **Use:** can it be done one-handed, tired, and offline?
6. After each group, repeat back what was decided in one or two lines.
7. Stop when no open question would change what gets built.
8. Finish with the decisions, the assumptions, and anything left open. Offer to
   put them in a spec or a decision record.
