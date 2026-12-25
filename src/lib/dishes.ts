import type { DishIngredient } from "@/db/schema";
import { groupByDish } from "@/lib/dish-groups";

/** "  Pad Thai " -> "pad thai": how dish names are matched. */
export function dishKey(name: string): string {
  return name.trim().toLowerCase().replace(/\s+/g, " ");
}

type ItemLike = {
  name: string;
  nameEn?: string | null;
  quantity?: number | null;
  unit?: string | null;
  variant?: string | null;
  preparation?: string | null;
  partOf?: string | null;
  kcal?: number | null;
};

/** The dishes in a saved meal (two or more ingredients under one name), with their ingredients. */
export function dishesFromItems(items: ItemLike[]): { name: string; ingredients: DishIngredient[] }[] {
  return groupByDish(items)
    .filter((g) => g.dish)
    .map((g) => ({
      name: g.dish!,
      ingredients: g.items.map((i) => ({
        name: i.name,
        nameEn: i.nameEn ?? null,
        quantity: i.quantity ?? null,
        unit: i.unit ?? null,
        variant: i.variant ?? null,
        preparation: i.preparation ?? null,
      })),
    }));
}

/** The person's saved dishes whose name appears in what they wrote, longest name first. */
export function dishesInText<T extends { nameKey: string }>(dishes: T[], text: string): T[] {
  const t = ` ${dishKey(text).replace(/[.,;:!?()"']/g, " ")} `;
  return dishes
    .filter((d) => d.nameKey.length >= 3 && t.includes(` ${d.nameKey} `))
    .sort((a, b) => b.nameKey.length - a.nameKey.length)
    .slice(0, 5);
}

/** One line for the parser: "pad thai: 200 g rice noodles, 3 tbsp oil (peanut), ...". */
export function describeDish(d: { name: string; ingredients: DishIngredient[] }): string {
  const parts = d.ingredients.map((i) =>
    [i.quantity ?? "", i.unit ?? "", i.name, i.variant ? `(${i.variant})` : "", i.preparation && i.preparation !== "fresh" && i.preparation !== "unknown" ? `[${i.preparation}]` : ""]
      .filter(Boolean)
      .join(" "),
  );
  return `${d.name}: ${parts.join(", ")}`;
}

export type FrequentFood = { name: string; text: string; count: number };

type HistoryItem = { mealId: number; name: string; quantity: number | null; unit: string | null; partOf: string | null; eatenAt?: Date };

/** A meal's weight in the ranking halves every 30 days, so the list follows current habits. */
const HALF_LIFE_DAYS = 30;

/**
 * The person's most eaten foods and dishes, from their meals newest first. A dish counts once
 * per meal, with its additions ("coffee" + "milk [part of coffee]" is one "coffee"); recent
 * meals count more than old ones. `text` is what goes into the box: the dish's name when
 * there is a saved version of it (the parser fills in the recipe), otherwise the latest
 * time's items with their amounts.
 */
export function frequentFoods(items: HistoryItem[], savedDishKeys: Set<string>, limit = 20, now = new Date()): FrequentFood[] {
  const byKey = new Map<string, { name: string; count: number; score: number; first: number; latest: HistoryItem[] }>();
  const byMeal = new Map<number, HistoryItem[]>();
  for (const i of items) byMeal.set(i.mealId, [...(byMeal.get(i.mealId) ?? []), i]);
  let order = 0;
  for (const meal of byMeal.values()) {
    const ageDays = meal[0].eatenAt ? Math.max(0, (now.getTime() - meal[0].eatenAt.getTime()) / 86_400_000) : 0;
    const weight = Math.pow(0.5, ageDays / HALF_LIFE_DAYS);
    const groups = new Map<string, HistoryItem[]>();
    for (const i of meal) {
      const k = dishKey(i.partOf || i.name);
      if (k) groups.set(k, [...(groups.get(k) ?? []), i]);
    }
    for (const [k, group] of groups) {
      const seen = byKey.get(k);
      if (seen) {
        seen.count++;
        seen.score += weight;
      } else byKey.set(k, { name: group[0].partOf || group[0].name, count: 1, score: weight, first: order++, latest: group });
    }
  }
  const amount = (i: HistoryItem) => [i.quantity ?? "", i.unit ?? "", i.name].filter((p) => p !== "").join(" ");
  return [...byKey.entries()]
    .sort(([, a], [, b]) => b.score - a.score || a.first - b.first)
    .slice(0, limit)
    .map(([k, f]) => ({
      name: f.name,
      count: f.count,
      text: f.latest.length > 1 && savedDishKeys.has(k) ? f.name : f.latest.map(amount).join(", "),
    }));
}
