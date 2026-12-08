# 03 – Calorie estimate (step B) with progressive display

**Depends on:** 02

## Tasks
- [ ] `/api/meals/estimate`: input items → per item `grams_estimate`, `kcal`, `basis`.
- [ ] The client calls estimate as soon as parse returns; rows show a "calculating…" skeleton until kcal arrives.
- [ ] Total kcal for the meal; saved with the meal.
- [ ] Shortcut: water / zero-calorie items get 0 without an LLM call.
- [ ] Show `basis` on tap/expand ("1 tbsp olive oil ≈ 13.5 g ≈ 119 kcal").

## Acceptance criteria
- The list appears before the calories (two visible stages).
- The salad example total is within a reasonable range (about 250–350 kcal, depending on the oil).
- Saved meals store per-item kcal and the total.
