import "server-only";
import { and, asc, desc, eq, gte, sql } from "drizzle-orm";
import { getDb } from "@/db";
import { mealItems, meals, userDishes } from "@/db/schema";
import { dishKey, dishesFromItems, dishesInText, frequentFoods } from "@/lib/dishes";

type Db = ReturnType<typeof getDb>;
type Tx = Parameters<Parameters<Db["transaction"]>[0]>[0];

/**
 * Keeps each dish in a saved meal as this person's version of it. A new meal counts as
 * eating it once more; editing a saved meal only updates the recipe.
 */
export async function rememberDishes(db: Db | Tx, userId: number, items: Parameters<typeof dishesFromItems>[0], newMeal: boolean) {
  for (const d of dishesFromItems(items)) {
    await db
      .insert(userDishes)
      .values({ userId, nameKey: dishKey(d.name), name: d.name, ingredients: d.ingredients })
      .onConflictDoUpdate({
        target: [userDishes.userId, userDishes.nameKey],
        set: {
          name: d.name,
          ingredients: d.ingredients,
          updatedAt: new Date(),
          ...(newMeal ? { timesEaten: sql`${userDishes.timesEaten} + 1` } : {}),
        },
      });
  }
}

/** This person's saved versions of the dishes named in the text. */
export async function findDishesInText(userId: number, text: string) {
  if (!text.trim()) return [];
  const dishes = await getDb()
    .select({ nameKey: userDishes.nameKey, name: userDishes.name, ingredients: userDishes.ingredients })
    .from(userDishes)
    .where(and(eq(userDishes.userId, userId)))
    .orderBy(desc(userDishes.updatedAt))
    .limit(300);
  return dishesInText(dishes, text);
}

/** The person's 20 most eaten foods and dishes over the last six months, recent meals weighing more. */
export async function getFrequentFoods(userId: number) {
  const since = new Date(Date.now() - 183 * 24 * 3600 * 1000);
  const [items, saved] = await Promise.all([
    getDb()
      .select({ mealId: mealItems.mealId, name: mealItems.name, quantity: mealItems.quantity, unit: mealItems.unit, partOf: mealItems.partOf, eatenAt: meals.eatenAt })
      .from(mealItems)
      .innerJoin(meals, eq(meals.id, mealItems.mealId))
      .where(and(eq(meals.userId, userId), eq(meals.status, "saved"), gte(meals.eatenAt, since)))
      .orderBy(desc(meals.eatenAt), asc(mealItems.position))
      .limit(5000),
    getDb().select({ nameKey: userDishes.nameKey }).from(userDishes).where(eq(userDishes.userId, userId)),
  ]);
  return frequentFoods(items, new Set(saved.map((d) => d.nameKey)));
}
