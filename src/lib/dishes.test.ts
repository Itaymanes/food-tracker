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
