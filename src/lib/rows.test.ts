import { describe, expect, it } from "vitest";
import { applyEstimates, editRow, emptyRow, needsEstimate, overrideKcal, readyToSave, toRows, toSavedItems } from "./rows";

const [oil] = toRows([{ name: "oil", quantity: 1, unit: "tbsp", variant: "sunflower oil", kcal: null, question: { text: "Which oil?", options: ["olive", "sunflower"] } }]);
const estimated = applyEstimates([oil], [{ key: oil.key, version: 0 }], [{ gramsEstimate: 13.5, kcal: 119, basis: "1 tbsp ≈ 13.5 g" }])[0];

describe("rows", () => {
  it("fills in an estimate for the version that was sent", () => {
    expect(estimated).toMatchObject({ kcal: 119, gramsEstimate: 13.5 });
  });

  it("an edit that changes calories clears them and marks the row as edited", () => {
    const edited = editRow(estimated, { quantity: 2 });
    expect(edited).toMatchObject({ quantity: 2, kcal: null, source: "user_edit", version: 1, question: null });
    expect(needsEstimate(edited)).toBe(true);
  });

  it("an edit to the same value changes nothing", () => {
    expect(editRow(estimated, { quantity: 1 })).toBe(estimated);
  });

  it("a new type replaces the old type in the name", () => {
    const [row] = toRows([{ name: "sunflower oil", variant: "sunflower oil", kcal: null }]);
    expect(editRow(row, { variant: "olive oil" })).toMatchObject({ name: "olive oil", variant: "olive oil" });
    const [heb] = toRows([{ name: "שמן חמניות", variant: "חמניות", kcal: null }]);
    expect(editRow(heb, { variant: "זית" }).name).toBe("שמן זית");
    expect(editRow(oil, { variant: "olive oil" }).name).toBe("oil");
  });

  it("ignores a late estimate for an older version of the row", () => {
    const edited = editRow(estimated, { variant: "olive oil" });
    const late = applyEstimates([edited], [{ key: oil.key, version: 0 }], [{ gramsEstimate: 13.5, kcal: 119, basis: "" }]);
    expect(late[0].kcal).toBeNull();
  });

  it("a manual kcal is kept and not estimated", () => {
    const manual = overrideKcal(estimated, 150);
    expect(manual).toMatchObject({ kcal: 150, kcalOverride: true, source: "user_edit" });
    expect(needsEstimate(manual)).toBe(false);
    const back = overrideKcal(manual, null);
    expect(needsEstimate(back)).toBe(true);
  });

  it("saves only named rows, and waits for their calories", () => {
    const blank = emptyRow();
    expect(readyToSave([estimated, blank])).toBe(true);
    expect(readyToSave([blank])).toBe(false);
    expect(readyToSave([editRow(estimated, { quantity: 3 })])).toBe(false);
    const saved = toSavedItems([estimated, blank]);
    expect(saved).toHaveLength(1);
    expect(saved[0]).not.toHaveProperty("key");
    expect(saved[0]).not.toHaveProperty("question");
  });
});
