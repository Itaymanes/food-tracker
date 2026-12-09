import type { MealItem } from "@/lib/meal";

/**
 * Placeholder for the LLM parser (issue 02). Splits on commas, newlines,
 * " and " / " ו" and reads a leading number + unit. Every item is 100 kcal,
 * except water (0). Good enough to prove the pipeline end to end.
 */
const UNITS = [
  "cups", "cup", "tbsp", "tsp", "g", "gr", "grams", "ml", "slices", "slice", "pieces", "piece",
  "כוסות", "כוס", "כפות", "כף", "כפיות", "כפית", "גרם", "מ\"ל", "פרוסות", "פרוסה", "יחידות",
];
const WATER = /^(water|מים)$/i;

/** 0 for water, 100 for anything else. Used until real calorie estimates exist (issue 03). */
export function placeholderKcal(name: string): number {
  return WATER.test(name.trim()) ? 0 : 100;
}

export function stubParse(text: string): MealItem[] {
  return text
    .split(/[,\n،;]|\s+and\s+|\s+ו(?=\S)/u)
    .map((s) => s.trim())
    .filter(Boolean)
    .map((part) => {
      let rest = part;
      let quantity: number | null = null;
      let unit: string | null = null;

      const num = rest.match(/^(\d+(?:[.,]\d+)?)\s*/);
      if (num) {
        quantity = Number(num[1].replace(",", "."));
        rest = rest.slice(num[0].length);
      }
      const unitMatch = UNITS.find(
        (u) => rest.toLowerCase().startsWith(u + " ") || rest.toLowerCase() === u,
      );
      if (unitMatch) {
        unit = unitMatch;
        rest = rest.slice(unitMatch.length).trim().replace(/^(of|של)\s+/i, "");
      }
      const name = rest || part;
      return {
        name,
        quantity: quantity ?? 1,
        unit,
        preparation: "unknown" as const,
        kcal: placeholderKcal(name),
        basis: "stub estimate (no LLM yet)",
      };
    });
}
