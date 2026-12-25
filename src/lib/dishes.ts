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
