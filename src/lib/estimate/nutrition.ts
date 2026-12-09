import type { Food } from "@/lib/foods/score";
import { SOURCE_LABELS, type Estimate, type FoodRef } from "@/lib/meal";

/**
 * Nutrition for `grams` of a food, from the database entries that matched it.
 * When both databases matched, each value is the average of the two.
 */
export function nutritionFor(
  grams: number,
  foods: Food[],
  note: string,
  language: "he" | "en" = "en",
  inIngredients = false,
): Estimate {
  const g = Math.round(grams * 10) / 10;
  if (foods.length === 0) {
    // 0 only for a dish whose ingredients are listed separately; anything else is "not found".
    const zero = inIngredients ? 0 : null;
    return {
      gramsEstimate: g,
      kcal: zero,
      proteinG: zero,
      carbsG: zero,
      fatG: zero,
      basis: inIngredients ? (language === "he" ? "נספר ברכיבים" : "counted in its ingredients") : notFound(language),
      foodRefs: [],
    };
  }
  const avg = (k: "kcal" | "protein" | "carbs" | "fat") => {
    const vals = foods.map((f) => f[k]).filter((v): v is number => v !== null);
    return vals.length ? vals.reduce((a, b) => a + b, 0) / vals.length : null;
  };
  const per = (v: number | null, digits = 1) =>
    v === null ? null : Math.round(((v * grams) / 100) * 10 ** digits) / 10 ** digits;

  const refs: FoodRef[] = foods.map((f) => ({
    source: f.source,
    id: f.id,
    name: language === "he" && f.nameHe ? f.nameHe : f.nameEn,
    kcal100: f.kcal,
  }));
  const kcal100 = avg("kcal")!;
  return {
    gramsEstimate: g,
    kcal: Math.round((kcal100 * grams) / 100),
    proteinG: per(avg("protein")),
    carbsG: per(avg("carbs")),
    fatG: per(avg("fat")),
    basis: [note || `≈ ${g} g`, ...refs.map((r) => `${SOURCE_LABELS[r.source]}: ${r.name} (${Math.round(r.kcal100)} kcal/100 g)`)].join(" · "),
    foodRefs: refs,
  };
}

function notFound(language: "he" | "en"): string {
  return language === "he"
    ? "לא נמצא במאגרים. שנו את השם או הקלידו קלוריות."
    : "Not found in the databases. Rename the item or type the calories.";
}
