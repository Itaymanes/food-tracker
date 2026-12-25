import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
const { detectLanguage } = await import("./llm");

describe("detectLanguage", () => {
  it("detects Hebrew, English and mixed text", () => {
    expect(detectLanguage("כוס מים, 3 מלפפונים")).toBe("he");
    expect(detectLanguage("1 cup of water")).toBe("en");
    expect(detectLanguage("קפה עם oat milk וקרואסון")).toBe("he");
    expect(detectLanguage("latte with חלב")).toBe("en");
    expect(detectLanguage("123")).toBe("en");
  });
});

const { toMealItems } = await import("./llm");

describe("toMealItems", () => {
  const raw = {
    name: " ביצה ",
    name_en: "egg",
    quantity: 2,
    unit: null,
    preparation: "cooked",
    variant: null,
    part_of: null,
    lookup_en: "Egg, whole, cooked, hard-boiled",
    lookup_he: "  ",
    confidence: 1.4,
    question: { text: "", options: [] },
  } as Parameters<typeof toMealItems>[0][number];

  it("maps the model's fields, trims names and leaves calories empty", () => {
    const [item] = toMealItems([raw]);
    expect(item).toMatchObject({ name: "ביצה", nameEn: "egg", quantity: 2, preparation: "cooked", kcal: null });
    expect(item.lookupHe).toBeNull();
  });

  it("clamps confidence and drops an empty question", () => {
    const [item] = toMealItems([raw]);
    expect(item.confidence).toBe(1);
    expect(item.question).toBeNull();
  });
});

describe("consistentAmount", async () => {
  const { consistentAmount } = await import("./llm");
  const item = (quantity: number | null, unit: string | null, options: string[]) => ({ name: "pasta", quantity, unit, question: { options } });
  it("uses the most likely option when the amount is none of them", () => {
    expect(consistentAmount(item(1, "g", ["200 g", "150 g", "250 g"]))).toMatchObject({ quantity: 200, unit: "g" });
  });
  it("keeps an amount that is one of the options, and non-amount questions", () => {
    expect(consistentAmount(item(150, "g", ["200 g", "150 g"]))).toMatchObject({ quantity: 150 });
    expect(consistentAmount(item(1, "tbsp", ["olive oil", "butter"]))).toMatchObject({ quantity: 1, unit: "tbsp" });
    expect(consistentAmount(item(100, "ml", ["100 ml", "50 ml", "No"]))).toMatchObject({ quantity: 100 });
    expect(consistentAmount(item(0, "ml", ["100 ml", "50 ml", "No"]))).toMatchObject({ quantity: 100 });
  });
});
