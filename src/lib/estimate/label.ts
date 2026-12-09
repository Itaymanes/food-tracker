import { SOURCE_LABELS, type Estimate, type EstimateItem, type ProductLabel } from "@/lib/meal";

const GRAMS = /^(g|gr|gram|grams|ml|גרם|גר|ג'|מ"ל|מ״ל|מל)$/i;
const SERVINGS = /^(serving|servings|portion|portions|מנה|מנות)$/i;
/** Household measures, in grams (≈ ml). */
const MEASURES: [RegExp, number][] = [
  [/^(tsp|teaspoons?|כפית|כפיות)$/i, 5],
  [/^(tbsp|tablespoons?|כף|כפות)$/i, 15],
  [/^(cups?|כוס|כוסות)$/i, 240],
];

/**
 * Grams eaten of a labelled product: "150 g" / "200 ml" as written, "2 servings" (or a
 * count with no unit) times the serving size. null when the amount can't be converted.
 */
export function labelGrams(item: Pick<EstimateItem, "quantity" | "unit">, label: ProductLabel): number | null {
  const q = item.quantity ?? 1;
  const unit = item.unit?.trim() ?? "";
  if (GRAMS.test(unit)) return q;
  if ((SERVINGS.test(unit) || unit === "") && label.servingG) return q * label.servingG;
  const measure = MEASURES.find(([re]) => re.test(unit));
  return measure ? q * measure[1] : null;
}

/** Nutrition of a labelled product from its own numbers, no database or model needed. */
export function labelEstimate(item: EstimateItem, label: ProductLabel): Estimate {
  // With no usable amount, assume one serving (or 100 g) and say so.
  const grams = labelGrams(item, label) ?? label.servingG ?? 100;
  const per = (v: number | null) => (v === null ? null : Math.round(((v * grams) / 100) * 10) / 10);
  return {
    gramsEstimate: grams,
    kcal: Math.round((label.kcal100 * grams) / 100),
    proteinG: per(label.protein100),
    carbsG: per(label.carbs100),
    fatG: per(label.fat100),
    basis: `${grams} g · ${SOURCE_LABELS[label.source]}: ${label.product} (${Math.round(label.kcal100)} kcal/100 g)`,
    foodRefs: [{ source: label.source, id: label.barcode ?? "label", name: label.product, kcal100: label.kcal100 }],
  };
}
