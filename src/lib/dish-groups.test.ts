import { describe, expect, it } from "vitest";
import { groupByDish } from "./dish-groups";

describe("groupByDish", () => {
  it("groups a dish's ingredients under it, with a total, keeping order", () => {
    const g = groupByDish([
      { name: "noodles", partOf: "pad thai", kcal: 300 },
      { name: "water", partOf: null, kcal: 0 },
      { name: "oil", partOf: "pad thai", kcal: 240 },
      { name: "coffee", partOf: null, kcal: 5 },
      { name: "milk", partOf: "coffee", kcal: 20 },
    ]);
    expect(g.map((x) => [x.dish, x.items.map((i) => i.name), x.kcal])).toEqual([
      ["pad thai", ["noodles", "oil"], 540],
      [null, ["water"], null],
      [null, ["coffee"], null],
      [null, ["milk"], null],
    ]);
  });
  it("has no total while an ingredient is still being estimated", () => {
    expect(groupByDish([{ partOf: "salad", kcal: 20 }, { partOf: "salad", kcal: null }])[0].kcal).toBeNull();
  });
});
