import { describe, expect, it } from "vitest";
import type { Food } from "@/lib/foods/score";
import { nutritionFor } from "./nutrition";

const usdaOil: Food = { id: "usda:1", source: "usda", nameEn: "Oil, olive, salad or cooking", nameHe: null, kcal: 884, protein: 0, carbs: 0, fat: 100, fiber: 0 };
const mohOil: Food = { id: "moh:2", source: "moh", nameEn: "Oil, olive", nameHe: "שמן זית", kcal: 900, protein: 0, carbs: 0, fat: 100, fiber: 0 };

describe("nutritionFor", () => {
  it("computes from one database entry", () => {
    expect(nutritionFor(13.5, [usdaOil], "1 tbsp olive oil ≈ 13.5 g")).toMatchObject({ kcal: 119, fatG: 13.5, proteinG: 0 });
  });
  it("averages the two databases", () => {
    const e = nutritionFor(100, [usdaOil, mohOil], "");
    expect(e.kcal).toBe(892);
    expect(e.foodRefs.map((r) => r.source)).toEqual(["usda", "moh"]);
    expect(e.basis).toContain("USDA FoodData Central: Oil, olive, salad or cooking (884 kcal/100 g)");
  });
  it("uses the Hebrew name for Hebrew meals", () => {
    expect(nutritionFor(10, [mohOil], "", "he").foodRefs[0].name).toBe("שמן זית");
  });
  it("leaves calories empty when nothing matched", () => {
    expect(nutritionFor(50, [], "")).toMatchObject({ kcal: null, foodRefs: [] });
  });
  it("a dish already counted in its ingredients is 0, any other empty match is not found", () => {
    expect(nutritionFor(0, [], "", "en", true)).toMatchObject({ kcal: 0 });
    expect(nutritionFor(0, [], "")).toMatchObject({ kcal: null });
  });
});
