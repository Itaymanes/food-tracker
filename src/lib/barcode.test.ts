import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
const { fromOpenFoodFacts } = await import("./barcode");

describe("fromOpenFoodFacts", () => {
  it("reads name, brand, nutrition per 100 g and serving size", () => {
    const label = fromOpenFoodFacts(
      "7290000066318",
      {
        product_name: "Bamba",
        product_name_he: "במבה",
        brands: "Osem, Nestlé",
        serving_quantity: "25",
        nutriments: { "energy-kcal_100g": 534, proteins_100g: 15.6, carbohydrates_100g: "49.5", fat_100g: 31.5 },
      },
      "he",
    );
    expect(label).toEqual({
      source: "off", product: "במבה · Osem", barcode: "7290000066318", kcal100: 534,
      protein100: 15.6, carbs100: 49.5, fat100: 31.5, servingG: 25,
    });
  });

  it("converts kJ when kcal is missing, and gives up without energy", () => {
    expect(fromOpenFoodFacts("1", { product_name: "X", nutriments: { energy_100g: 418.4 } }, "en")?.kcal100).toBe(100);
    expect(fromOpenFoodFacts("1", { product_name: "X", nutriments: {} }, "en")).toBeNull();
  });
});
