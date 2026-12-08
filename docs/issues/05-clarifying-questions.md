# 05 – Clarifying questions ("validate with the user")

**Depends on:** 04

## Tasks
- [ ] Render `question` from step A as chips under the item (options + "other").
- [ ] Tapping an answer updates the item (variant/preparation/quantity) and triggers a recalc of that row.
- [ ] Unanswered questions don't block saving; the default assumption is shown in grey.
- [ ] Tune the prompt: at most about 3 questions, only for answers that change calories a lot (oil, fried vs fresh, portion, sugar).

## Acceptance criteria
- "fried eggs and toast" → asks about the frying fat/amount; answering updates the calories.
- "1 cup water" → no questions.
