import { describe, expect, it } from "vitest";
import { totalKcal, totalMacros } from "./meal";

describe("totals", () => {
  it("adds calories, counting items still being estimated as 0", () => {
    expect(totalKcal([{ kcal: 120 }, { kcal: null }, { kcal: 35 }])).toBe(155);
    expect(totalKcal([])).toBe(0);
  });

  it("adds macros and rounds to whole grams", () => {
    expect(
      totalMacros([
        { proteinG: 6.3, carbsG: 0.6, fatG: 5.3 },
        { proteinG: null, carbsG: 14.4, fatG: null },
      ]),
    ).toEqual({ protein: 6, carbs: 15, fat: 5 });
  });
});
