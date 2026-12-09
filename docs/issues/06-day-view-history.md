# 06 – Day view and history

**Status:** done

**Depends on:** 03 (can run in parallel with 04/05)

## Tasks
- [x] Home = today: total kcal + list of meals (time, short text, kcal).
- [x] Previous/next day navigation; a simple list of the last 14 days with totals.
- [x] Open a saved meal → edit (reuses the 04 UI) or delete.
- [x] Local-date grouping in Asia/Jerusalem.
- [x] Optional meal-type tag (breakfast/lunch/dinner/snack) on save and edit; untagged meals are fine.

## Acceptance criteria
- A meal saved at 23:30 local time counts toward that day, not the next one (UTC).
- Editing a saved meal updates the day's total.

## Notes (done)
- Home shows one day (`/?date=YYYY-MM-DD`, today by default) with ‹ › navigation; the meal entry box only on today.
- `/history`: the last 14 days with kcal and protein/carbs/fat (days saved before macros existed show kcal only).
- Tap a saved meal → `/meals/[id]`: the same editor as a new meal, opened with the saved items and numbers
  (nothing is recalculated until you change something; chosen foods are kept). "Save changes" or "Delete meal".
  The meal keeps its day and time.
- Checked in a Pixel 7 browser: editing the hummus 1076 → 1614 kcal raised the day by 538; deleting a meal
  lowered it by that meal's kcal; a meal at 23:30 Israel time shows under that day.
