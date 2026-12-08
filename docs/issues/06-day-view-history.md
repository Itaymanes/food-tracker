# 06 – Day view and history

**Depends on:** 03 (can run in parallel with 04/05)

## Tasks
- [ ] Home = today: total kcal + list of meals (time, short text, kcal).
- [ ] Previous/next day navigation; a simple list of the last 14 days with totals.
- [ ] Open a saved meal → edit (reuses the 04 UI) or delete.
- [ ] Local-date grouping in Asia/Jerusalem.
- [ ] Optional meal-type tag (breakfast/lunch/dinner/snack) on save and edit; untagged meals are fine.

## Acceptance criteria
- A meal saved at 23:30 local time counts toward that day, not the next one (UTC).
- Editing a saved meal updates the day's total.
