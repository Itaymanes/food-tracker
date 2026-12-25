/**
 * Items grouped by the dish they are part of, in the order dishes first appear.
 * Only a dish with two or more ingredients gets a group (with its calorie total);
 * "coffee" + "milk [part of coffee]" stay as plain items.
 */
export type DishGroup<T> = { dish: string | null; items: T[]; kcal: number | null };

export function groupByDish<T extends { partOf?: string | null; kcal?: number | null }>(items: T[]): DishGroup<T>[] {
  const key = (i: T) => i.partOf?.trim() || null;
  const sizes = new Map<string, number>();
  for (const i of items) {
    const k = key(i);
    if (k) sizes.set(k, (sizes.get(k) ?? 0) + 1);
  }
  const groups: DishGroup<T>[] = [];
  const byDish = new Map<string, DishGroup<T>>();
  for (const i of items) {
    const k = key(i);
    if (k && (sizes.get(k) ?? 0) >= 2) {
      let g = byDish.get(k);
      if (!g) {
        g = { dish: k, items: [], kcal: 0 };
        byDish.set(k, g);
        groups.push(g);
      }
      g.items.push(i);
    } else groups.push({ dish: null, items: [i], kcal: null });
  }
  // A dish total only when every ingredient has its calories.
  for (const g of groups)
    if (g.dish) g.kcal = g.items.every((i) => typeof i.kcal === "number") ? g.items.reduce((s, i) => s + (i.kcal as number), 0) : null;
  return groups;
}
