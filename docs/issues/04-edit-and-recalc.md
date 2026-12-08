# 04 – Edit the list and recalculate

**Depends on:** 03

## Tasks
- [ ] Inline edit per row: quantity (stepper), unit (picker), variant/type (free text), preparation (picker).
- [ ] Add an item manually; delete an item.
- [ ] Recalculate **only the changed rows** (call estimate with just those items); debounce.
- [ ] Mark edited rows `source = user_edit`.
- [ ] Optional manual kcal override per row.

## Acceptance criteria
- Changing the oil from 1 to 2 tbsp roughly doubles the oil row, and the total updates.
- Changing "sunflower oil" to "olive oil" recalculates that row only.
- Works comfortably on a phone screen (no horizontal scroll).
