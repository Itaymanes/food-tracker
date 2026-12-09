# 05 – Clarifying questions ("validate with the user")

**Status:** done

**Depends on:** 04

## Tasks
- [x] Render `question` from step A as chips under the item (options + "other").
- [x] Tapping an answer updates the item (variant/preparation/quantity) and triggers a recalc of that row.
- [x] Unanswered questions don't block saving; the default assumption is shown in grey.
- [x] Tune the prompt: at most about 3 questions, only for answers that change calories a lot (oil, fried vs fresh, portion, sugar).

## Acceptance criteria
- "fried eggs and toast" → asks about the frying fat/amount; answering updates the calories.
- "1 cup water" → no questions.

## Notes (done)
Most of this came with the nutrition-database change (questions when meanings differ by 50+ kcal).
Only these were added for this issue:
- A tapped answer is kept as the answer to that question (not as the item's type) and sent to the
  matcher, so "how much hummus? → half a plate" changes the grams, and "which oil? → olive" the food.
  The answer shows as a chip on the item.
- An "other…" chip opens the item editor.
- Parser rule: a fried food whose fat isn't named asks what it was fried in.
  `npm run eval:parse` covers "fried eggs and toast" (asks) and "1 cup of water" (doesn't): 13/13.
