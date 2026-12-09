import { describe, expect, it } from "vitest";
import type { ProductLabel } from "@/lib/meal";
import { labelEstimate, labelGrams } from "./label";

const bamba: ProductLabel = {
  source: "label", product: "Bamba", barcode: null, kcal100: 534, protein100: 15.6, carbs100: 49.5, fat100: 31.5, servingG: 25,
};
const item = (quantity: number | null, unit: string | null) => ({ name: "במבה", quantity, unit });

describe("labelGrams", () => {
  it("takes grams as written and servings times the serving size", () => {
    expect(labelGrams(item(40, "g"), bamba)).toBe(40);
    expect(labelGrams(item(30, "גרם"), bamba)).toBe(30);
    expect(labelGrams(item(2, "servings"), bamba)).toBe(50);
    expect(labelGrams(item(1, null), bamba)).toBe(25);
    expect(labelGrams(item(2, "כפיות"), bamba)).toBe(10);
    expect(labelGrams(item(1, "tbsp"), bamba)).toBe(15);
    expect(labelGrams(item(1, "bag"), bamba)).toBeNull();
  });
});

describe("labelEstimate", () => {
  it("uses the label's numbers per 100 g", () => {
    const e = labelEstimate(item(2, "servings"), bamba);
    expect(e).toMatchObject({ gramsEstimate: 50, kcal: 267, proteinG: 7.8, carbsG: 24.8, fatG: 15.8 });
    expect(e.foodRefs[0]).toMatchObject({ source: "label", name: "Bamba", kcal100: 534 });
  });

  it("falls back to one serving when the amount can't be converted", () => {
    expect(labelEstimate(item(1, "bag"), bamba).gramsEstimate).toBe(25);
  });
});
