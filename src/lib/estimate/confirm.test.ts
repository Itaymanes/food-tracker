import { describe, expect, it } from "vitest";
import type { Food } from "@/lib/foods/score";
import { estimateFromMatch } from "./confirm";
import type { Match } from "./llm";

const food = (id: string, source: "usda" | "moh", nameEn: string, kcal: number): Food => ({
  id, source, nameEn, nameHe: null, kcal, protein: 1, carbs: 1, fat: 1, fiber: 0,
});
const usdaHummus = food("usda:1", "usda", "Hummus, home prepared", 177);
const mohHummus = food("moh:1", "moh", "Salad, humus, homemade", 269);
const match = (m: Partial<Match>): Match => ({
  grams: 100, usda: null, moh: null, note: "", sure: true, alternatives: [], inIngredients: false, ...m,
});

describe("estimateFromMatch", () => {
  it("asks what was meant when unsure and the matched foods are 50+ kcal apart for this item's amount", () => {
    const e = estimateFromMatch(match({ grams: 200, usda: usdaHummus, moh: mohHummus, sure: false }), "en");
    expect(e.kcal).toBe(446); // the average until the user chooses
    expect(e.confirm?.reason).toBe("ambiguous");
    expect(e.confirm?.options.map((o) => [o.label, o.kcal])).toEqual([
      ["Hummus, home prepared", 354],
      ["Salad, humus, homemade", 538],
    ]);
  });

  it("accepts an imperfect match under 50 kcal for this item's amount", () => {
    // 92 kcal/100 g apart, but only 46 kcal for 50 g.
    expect(estimateFromMatch(match({ grams: 50, usda: usdaHummus, moh: mohHummus, sure: false }), "en").confirm).toBeNull();
  });

  it("doesn't ask about a difference between the databases when the food is clear", () => {
    const usda = food("usda:10", "usda", "Croissants, butter", 406);
    const moh = food("moh:10", "moh", "Croissant, butter", 513);
    const e = estimateFromMatch(match({ grams: 60, usda, moh, sure: true }), "en");
    expect(e.confirm).toBeNull();
    expect(e.kcal).toBe(276); // the average of 244 and 308
  });

  it("asks when unsure and another meaning is 50+ kcal away", () => {
    const white = food("moh:2", "moh", "Cheese, white, 5%", 95);
    const yellow = food("moh:3", "moh", "Cheese, yellow, 28%", 350);
    const e = estimateFromMatch(match({ grams: 60, moh: white, sure: false, alternatives: [yellow] }), "en");
    expect(e.confirm?.options.map((o) => o.label)).toEqual(["Cheese, white, 5%", "Cheese, yellow, 28%"]);
  });

  it("doesn't ask when every meaning is within 50 kcal", () => {
    const a = food("moh:4", "moh", "Milk, 3%", 60);
    const b = food("moh:5", "moh", "Milk, 1%", 42);
    expect(estimateFromMatch(match({ grams: 60, moh: a, sure: false, alternatives: [b] }), "en").confirm).toBeNull();
  });

  it("drops options that are within 50 kcal of one already offered", () => {
    const a = food("moh:6", "moh", "Pizza, cheese", 270);
    const b = food("usda:7", "usda", "Pizza, cheese, frozen", 268);
    const c = food("moh:8", "moh", "Pizza, cheese, homemade", 314);
    const d = food("moh:9", "moh", "Pizza, pan, extra cheese", 330);
    const e = estimateFromMatch(match({ grams: 200, usda: b, moh: a, sure: false, alternatives: [c, d] }), "en");
    expect(e.confirm?.options.map((o) => o.kcal)).toEqual([536, 628]);
  });
});
