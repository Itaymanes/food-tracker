# 03 – Calorie estimate (step B) with progressive display

**Status:** done

**Depends on:** 02

## Tasks
- [x] `/api/meals/estimate`: input items → per item `grams_estimate`, `kcal`, `basis`.
- [x] The client calls estimate as soon as parse returns; rows show a "calculating…" skeleton until kcal arrives.
- [x] Total kcal for the meal; saved with the meal.
- [x] Shortcut: water / zero-calorie items get 0 without an LLM call.
- [x] Show `basis` on tap/expand ("1 tbsp olive oil ≈ 13.5 g ≈ 119 kcal").

## Acceptance criteria
- The list appears before the calories (two visible stages).
- The salad example total is within a reasonable range (about 250–350 kcal, depending on the oil).
- Saved meals store per-item kcal and the total.

## Notes (done)
- The model returns grams and kcal per 100 g for each item; the app multiplies. The arithmetic stays exact and the basis line shows both numbers.
- Water, sparkling water, soda and ice get 0 kcal in code, with no LLM call (`src/lib/estimate/zero.ts`).
- A dish listed together with its ingredients ("omelette" plus "2 eggs") is counted only once: the dish row stands for the cooking fat.
- `npm run eval:estimate` parses and estimates 11 meals and checks each total against a range: 11/11 pass, and the estimate step takes about 1.2–2.5 s.
- Save is disabled until every item has calories. A failed estimate shows a Retry button.
- Known quirk: the parser sometimes writes the variant in English for a Hebrew meal ("olive oil").
