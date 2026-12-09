# 04 – Edit the list and recalculate

**Status:** done

**Depends on:** 03

## Tasks
- [x] Inline edit per row: quantity (stepper), unit (picker), variant/type (free text), preparation (picker).
- [x] Add an item manually; delete an item.
- [x] Recalculate **only the changed rows** (call estimate with just those items); debounce.
- [x] Mark edited rows `source = user_edit`.
- [x] Optional manual kcal override per row.

## Acceptance criteria
- Changing the oil from 1 to 2 tbsp roughly doubles the oil row, and the total updates.
- Changing "sunflower oil" to "olive oil" recalculates that row only.
- Works comfortably on a phone screen (no horizontal scroll).

## Notes (done)
- Tap a row to open its editor: name, amount (−/+ in steps of 1, or ¼ below 1; or type any number), unit (free text with suggestions in English and Hebrew), type, preparation, optional calories, delete. "+ Add item" adds a row.
- Edits that can change calories clear that row's calories and recalculate after a 0.6 s pause. Only the changed rows are sent; the rest of the meal goes along as context, so a dish and its ingredients aren't counted twice.
- A late answer for an older version of a row is ignored (`src/lib/rows.ts`, unit-tested).
- Changing the type also fixes the name when the old type is part of it ("sunflower oil" → "olive oil").
- Edited rows are saved with `source = user_edit`; rows show ✎.
- Typed calories are kept as they are, and clearing the field goes back to the estimate.
- Checked in a Pixel 7 browser: 1 → 2 tbsp oil gives 119 → 239 kcal with only that row sent; no sideways scrolling.
