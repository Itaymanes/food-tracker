import { describe, expect, it } from "vitest";
import { applyEstimates, isNoneAnswer, chooseOption, editRow, emptyRow, needsEstimate, overrideKcal, readyToSave, toRows, toSavedItems } from "./rows";

const [oil] = toRows([{ name: "oil", quantity: 1, unit: "tbsp", variant: "sunflower oil", kcal: null, question: { text: "Which oil?", options: ["olive", "sunflower"] } }]);
const estimated = applyEstimates([oil], [{ key: oil.key, version: 0 }], [{ gramsEstimate: 13.5, kcal: 119, proteinG: 0, carbsG: 0, fatG: 13.5, basis: "1 tbsp ≈ 13.5 g", foodRefs: [] }])[0];

describe("rows", () => {
  it("fills in an estimate for the version that was sent", () => {
    expect(estimated).toMatchObject({ kcal: 119, gramsEstimate: 13.5 });
  });

  it("an edit that changes calories clears them and marks the row as edited", () => {
    const edited = editRow(estimated, { quantity: 2 });
    expect(edited).toMatchObject({ quantity: 2, kcal: null, source: "user_edit", version: 1, question: null });
    expect(needsEstimate(edited)).toBe(true);
  });

  it("keeps the search terms for amount changes and drops them for a new food", () => {
    const [r] = toRows([{ name: "milk", lookupEn: "Milk, whole", lookupHe: "חלב", kcal: null }]);
    expect(editRow(r, { quantity: 2 }).lookupEn).toBe("Milk, whole");
    expect(editRow(r, { variant: "oat milk" }).lookupEn).toBeNull();
  });

  it("answering the parser's question recalculates the row with the answer", () => {
    const [r] = toRows([{ name: "hummus", quantity: 1, unit: "plate", lookupEn: "Hummus", kcal: null, question: { text: "How much?", options: ["Half a plate", "A full plate"] } }]);
    const answered = editRow(r, { answer: { question: "How much?", choice: "Half a plate" } });
    expect(answered).toMatchObject({ question: null, kcal: null, lookupEn: null, answer: { choice: "Half a plate" } });
    expect(needsEstimate(answered)).toBe(true);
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
    const late = applyEstimates([edited], [{ key: oil.key, version: 0 }], [{ gramsEstimate: 13.5, kcal: 119, proteinG: 0, carbsG: 0, fatG: 13.5, basis: "", foodRefs: [] }]);
    expect(late[0].kcal).toBeNull();
  });

  it("a manual kcal is kept and not estimated", () => {
    const manual = overrideKcal(estimated, 150);
    expect(manual).toMatchObject({ kcal: 150, kcalOverride: true, source: "user_edit" });
    expect(needsEstimate(manual)).toBe(false);
    const back = overrideKcal(manual, null);
    expect(needsEstimate(back)).toBe(true);
  });

  it("a food that isn't in the databases waits for the user", () => {
    const [r] = toRows([{ name: "mystery stew", kcal: null }]);
    const nf = applyEstimates([r], [{ key: r.key, version: 0 }], [{ gramsEstimate: 300, kcal: null, proteinG: null, carbsG: null, fatG: null, basis: "", foodRefs: [] }])[0];
    expect(nf.notFound).toBe(true);
    expect(needsEstimate(nf)).toBe(false);
    expect(readyToSave([nf])).toBe(false);
    expect(needsEstimate(editRow(nf, { name: "beef stew" }))).toBe(true);
    expect(readyToSave([overrideKcal(nf, 400)])).toBe(true);
  });

  it("answering a question uses that option and keeps its food when the amount changes", () => {
    const [r] = toRows([{ name: "hummus", quantity: 1, unit: "plate", kcal: null }]);
    const ref = (id: string, kcal100: number) => ({ source: "moh" as const, id, name: id, kcal100 });
    const opt = (id: string, kcal: number) => ({ label: id, kcal, proteinG: 1, carbsG: 1, fatG: 1, basis: "", foodRefs: [ref(id, kcal / 2)] });
    const asked = applyEstimates([r], [{ key: r.key, version: 0 }], [
      { gramsEstimate: 200, kcal: 446, proteinG: 1, carbsG: 1, fatG: 1, basis: "", foodRefs: [], confirm: { reason: "ambiguous", question: "?", options: [opt("moh:a", 354), opt("moh:b", 538)] } },
    ])[0];
    expect(asked.confirm?.options).toHaveLength(2);
    const chosen = chooseOption(asked, 1);
    expect(chosen).toMatchObject({ kcal: 538, foodIds: ["moh:b"], confirm: null });
    const more = editRow(chosen, { quantity: 2 });
    expect(more.foodIds).toEqual(["moh:b"]);
    expect(editRow(chosen, { name: "falafel" }).foodIds).toBeNull();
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

describe("amountFromAnswer", () => {
  it("reads amounts", async () => {
    const { amountFromAnswer } = await import("./rows");
    expect(amountFromAnswer("1 tbsp")).toEqual({ quantity: 1, unit: "tbsp" });
    expect(amountFromAnswer("½ cup")).toEqual({ quantity: 0.5, unit: "cup" });
    expect(amountFromAnswer("2 כפות")).toEqual({ quantity: 2, unit: "כפות" });
    expect(amountFromAnswer("3")).toEqual({ quantity: 3, unit: null });
    expect(amountFromAnswer("1/2 cup")).toEqual({ quantity: 0.5, unit: "cup" });
    expect(amountFromAnswer("2 מנות (50 גרם)")).toEqual({ quantity: 2, unit: "מנות" });
    expect(amountFromAnswer("2 בננות", "בננה")).toEqual({ quantity: 2, unit: null });
    expect(amountFromAnswer("2 croissants", "croissant")).toEqual({ quantity: 2, unit: null });
    expect(amountFromAnswer("2 slices", "bread")).toEqual({ quantity: 2, unit: "slices" });
  });
  it("leaves other answers alone", async () => {
    const { amountFromAnswer } = await import("./rows");
    expect(amountFromAnswer("olive oil")).toBeNull();
    expect(amountFromAnswer("No more than a drizzle")).toBeNull();
    expect(amountFromAnswer("2 tbsp or more")).toBeNull();
  });
});

describe("isNoneAnswer", () => {
  it("knows an answer meaning it wasn't in the dish", () => {
    for (const a of ["No", "none", "לא", "בלי", "ללא.", " No "]) expect(isNoneAnswer(a)).toBe(true);
    for (const a of ["No sugar", "2 tbsp", "Not sure", "olive oil", "לא יודע"]) expect(isNoneAnswer(a)).toBe(false);
  });
});
