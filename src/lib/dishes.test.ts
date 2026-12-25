import { describe, expect, it } from "vitest";
import { describeDish, dishesFromItems, dishesInText, dishKey } from "./dishes";

describe("dishes", () => {
  it("takes the dishes out of a meal, not single items", () => {
    const d = dishesFromItems([
      { name: "rice noodles", quantity: 200, unit: "g", partOf: "Pad Thai" },
      { name: "oil", quantity: 3, unit: "tbsp", variant: "peanut", partOf: "Pad Thai" },
      { name: "coffee", partOf: null },
      { name: "milk", partOf: "coffee" },
    ]);
    expect(d.map((x) => [x.name, x.ingredients.length])).toEqual([["Pad Thai", 2]]);
    expect(describeDish(d[0])).toBe("Pad Thai: 200 g rice noodles, 3 tbsp oil (peanut)");
  });

  it("finds saved dishes named in the text, as whole words", () => {
    const saved = ["pad thai", "פד תאי", "salad", "pasta"].map((n) => ({ nameKey: dishKey(n) }));
    const names = (t: string) => dishesInText(saved, t).map((d) => d.nameKey);
    expect(names("Pad  Thai with chicken")).toEqual(["pad thai"]);
    expect(names("פד תאי עם עוף, וסלט")).toEqual(["פד תאי"]);
    expect(names("a salad and pasta.")).toEqual(["salad", "pasta"]);
    expect(names("pastasciutta")).toEqual([]);
  });
});

describe("frequentFoods", () => {
  const it_ = (mealId: number, name: string, quantity: number | null, unit: string | null, partOf: string | null = null) => ({ mealId, name, quantity, unit, partOf });
  it("ranks by meals eaten in, newest version first, dishes by name", async () => {
    const { frequentFoods } = await import("./dishes");
    const f = frequentFoods(
      [
        it_(3, "coffee", 1, "cup"), it_(3, "milk", 2, "tbsp", "coffee"),
        it_(3, "rice noodles", 200, "g", "Pad Thai"), it_(3, "oil", 3, "tbsp", "Pad Thai"),
        it_(2, "coffee", 1, "cup"), it_(2, "milk", 4, "tbsp", "coffee"),
        it_(2, "apple", 1, null),
        it_(1, "coffee", 1, "cup"),
      ],
      new Set(["pad thai"]),
    );
    expect(f).toEqual([
      { name: "coffee", count: 3, text: "1 cup coffee, 2 tbsp milk" },
      { name: "Pad Thai", count: 1, text: "Pad Thai" },
      { name: "apple", count: 1, text: "1 apple" },
    ]);
  });
});

describe("frequentFoods ranking", () => {
  it("lets recent habits outrank old ones", async () => {
    const { frequentFoods } = await import("./dishes");
    const now = new Date("2026-12-25T12:00:00Z");
    const day = (d: number) => new Date(now.getTime() - d * 86_400_000);
    const items = [
      // granola: 3 times this week; toast: 5 times, four months ago
      ...[1, 2, 3].map((d) => ({ mealId: d, name: "granola", quantity: 50, unit: "g", partOf: null, eatenAt: day(d) })),
      ...[120, 121, 122, 123, 124].map((d) => ({ mealId: d, name: "toast", quantity: 1, unit: "slice", partOf: null, eatenAt: day(d) })),
    ];
    expect(frequentFoods(items, new Set(), 20, now).map((f) => [f.name, f.count])).toEqual([["granola", 3], ["toast", 5]]);
  });
});
