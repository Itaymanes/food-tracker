import { describe, expect, it } from "vitest";
import { totalKcal } from "@/lib/meal";
import { stubParse } from "./stub";

describe("stubParse", () => {
  it("splits the English example into items with quantities and units", () => {
    const items = stubParse("1 cup of water, salad of 5 tomatoes, 3 cucumber, 1 onion, 1 tbsp oil");
    expect(items.map((i) => [i.quantity, i.unit, i.name])).toEqual([
      [1, "cup", "water"],
      [1, null, "salad of 5 tomatoes"],
      [3, null, "cucumber"],
      [1, null, "onion"],
      [1, "tbsp", "oil"],
    ]);
    expect(items[0].kcal).toBe(0);
    expect(totalKcal(items)).toBe(400);
  });
  it("handles Hebrew input", () => {
    const items = stubParse("כוס מים, 3 מלפפונים, כף שמן");
    expect(items.map((i) => [i.unit, i.name])).toEqual([
      ["כוס", "מים"],
      [null, "מלפפונים"],
      ["כף", "שמן"],
    ]);
    expect(items[0].kcal).toBe(0);
  });
  it("ignores empty parts", () => {
    expect(stubParse(" , ,apple,\n")).toHaveLength(1);
  });
});
