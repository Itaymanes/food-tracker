import type { Estimate, EstimateItem } from "@/lib/meal";

/** Drinks with no calories: answered in code, without an LLM call. */
const ZERO_KCAL = /^(water|sparkling water|mineral water|soda water|seltzer|ice|ice cubes?|מים|מים מוגזים|מים מינרליים|סודה|קרח)$/i;

/** Grams (= ml for water) for common drink units. */
const UNIT_ML: [RegExp, number][] = [
  [/^(cups?|glass(es)?|כוס|כוסות)$/i, 240],
  [/^(ml|מ"ל|מל)$/i, 1],
  [/^(l|liters?|litres?|ליטר)$/i, 1000],
  [/^(bottles?|בקבוק|בקבוקים)$/i, 500],
  [/^(cans?|פחית|פחיות)$/i, 330],
];

export function isZeroKcal(item: EstimateItem): boolean {
  const names = [item.nameEn, item.name].filter(Boolean).map((n) => n!.trim());
  return names.some((n) => ZERO_KCAL.test(n)) && (!item.variant || ZERO_KCAL.test(item.variant.trim()));
}

export function zeroEstimate(item: EstimateItem): Estimate {
  const qty = item.quantity ?? 1;
  const perUnit = item.unit ? UNIT_ML.find(([re]) => re.test(item.unit!.trim()))?.[1] : 250;
  return {
    gramsEstimate: perUnit ? Math.round(qty * perUnit) : null,
    kcal: 0,
    proteinG: 0,
    carbsG: 0,
    fatG: 0,
    basis: "0 kcal",
    foodRefs: [],
  };
}
