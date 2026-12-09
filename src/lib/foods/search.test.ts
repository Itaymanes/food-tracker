import { describe, expect, it, vi } from "vitest";
import { wordSimilarity, words } from "./score";

vi.mock("server-only", () => ({}));
const { searchFoods } = await import("./index");

const top = (en: string, he: string | null, source: "usda" | "moh", n = 3) =>
  searchFoods({ en, he }, source, n).map((f) => (source === "moh" ? `${f.nameEn} | ${f.nameHe}` : f.nameEn));

describe("word matching", () => {
  it("stems English plurals and matches Hebrew plurals", () => {
    expect(words("Tomatoes, red, ripe")).toEqual(["tomato", "red", "ripe"]);
    expect(wordSimilarity("עגבניה", "עגבניות")).toBeGreaterThan(0.7);
    expect(wordSimilarity("oil", "olive")).toBe(0);
    expect(words("פיתות")).toEqual(words("פיתה"));
    expect(wordSimilarity("schnitzel", "shnitzel")).toBeGreaterThan(0.6);
  });
});

describe("searchFoods (real data)", () => {
  it("finds plain foods first", () => {
    expect(top("oil olive", "שמן זית", "usda")[0]).toBe("Oil, olive, salad or cooking");
    expect(top("oil olive", "שמן זית", "moh")[0]).toMatch(/^Oil, olive \|/);
    expect(top("tomatoes raw", "עגבניה", "moh")[0]).toMatch(/^Tomatoes, raw/);
    expect(top("egg whole fried", null, "usda")[0]).toBe("Egg, whole, cooked, fried");
  });
  it("finds plain cow's milk from a database-style phrase", () => {
    expect(top("Milk, whole, 3.25%", null, "usda", 5).some((n) => /^Milk, whole, 3.25%/.test(n))).toBe(true);
    expect(top("", "חלב פרה 3% שומן", "moh", 5).some((n) => n.startsWith("Milk, cow, 3% fat"))).toBe(true);
  });
  it("finds Hebrew-only phrasing in the Ministry of Health data", () => {
    expect(top("", "פיתות", "moh", 5).some((n) => n.includes("פיתה"))).toBe(true);
    expect(top("schnitzel", null, "moh", 5).some((n) => /shnitzel/i.test(n))).toBe(true);
  });
  it("is fast enough for a whole meal", () => {
    const t = performance.now();
    for (let i = 0; i < 10; i++) searchFoods({ en: "chicken schnitzel breaded fried", he: "שניצל עוף" }, "moh");
    expect((performance.now() - t) / 10).toBeLessThan(50);
  });
});
