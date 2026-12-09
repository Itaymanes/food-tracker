import "server-only";
import { and, asc, desc, eq, gte, inArray, lte, sql } from "drizzle-orm";
import { getDb } from "@/db";
import { mealItems, meals, users } from "@/db/schema";
import { addDays, localDate, pastMealTime } from "@/lib/dates";
import { totalKcal, totalMacros, type FoodRef, type MealItem, type SaveMealInput } from "@/lib/meal";

export async function getOrCreateUser(email: string, name?: string | null) {
  const [user] = await getDb()
    .insert(users)
    .values({ email, name: name ?? null })
    .onConflictDoUpdate({ target: users.email, set: { email } })
    .returning();
  return user;
}

export async function saveMeal(email: string, input: SaveMealInput, now = new Date()) {
  const user = await getOrCreateUser(email);
  const today = localDate(now, user.timeZone);
  // A meal added to an earlier day gets that day's usual time for its type.
  const past = input.localDate && input.localDate < today ? input.localDate : null;
  return getDb().transaction(async (tx) => {
    const [meal] = await tx
      .insert(meals)
      .values({
        userId: user.id,
        eatenAt: past ? pastMealTime(past, input.mealType, user.timeZone) : now,
        localDate: past ?? today,
        mealType: input.mealType ?? null,
        rawText: input.rawText,
        ...mealTotals(input.items),
      })
      .returning();
    await tx.insert(mealItems).values(itemValues(meal.id, input.items));
    return meal;
  });
}

function itemValues(mealId: number, items: SaveMealInput["items"]) {
  return items.map((item, position) => ({
    mealId,
    position,
    name: item.name,
    nameEn: item.nameEn ?? null,
    variant: item.variant ?? null,
    quantity: item.quantity ?? null,
    unit: item.unit ?? null,
    preparation: item.preparation ?? null,
    partOf: item.partOf ?? null,
    gramsEstimate: item.gramsEstimate ?? null,
    kcal: item.kcal,
    proteinG: item.proteinG ?? null,
    carbsG: item.carbsG ?? null,
    fatG: item.fatG ?? null,
    foodRefs: item.foodRefs ?? null,
    basis: item.basis ?? null,
    source: item.source ?? "llm",
  }));
}

function mealTotals(items: SaveMealInput["items"]) {
  const macros = totalMacros(items);
  return { totalKcal: totalKcal(items), totalProtein: macros.protein, totalCarbs: macros.carbs, totalFat: macros.fat };
}

/** One saved meal of this user, with its items in the shape the edit screen uses. */
export async function getMeal(email: string, id: number) {
  const user = await getOrCreateUser(email);
  const [meal] = await getDb()
    .select()
    .from(meals)
    .where(and(eq(meals.id, id), eq(meals.userId, user.id), eq(meals.status, "saved")));
  if (!meal) return null;
  const rows = await getDb().select().from(mealItems).where(eq(mealItems.mealId, id)).orderBy(asc(mealItems.position));
  const items: MealItem[] = rows.map((r) => {
    const refs = (r.foodRefs as FoodRef[] | null) ?? null;
    return {
      name: r.name,
      nameEn: r.nameEn,
      variant: r.variant,
      quantity: r.quantity,
      unit: r.unit,
      preparation: r.preparation as MealItem["preparation"],
      partOf: r.partOf,
      gramsEstimate: r.gramsEstimate,
      kcal: r.kcal,
      proteinG: r.proteinG,
      carbsG: r.carbsG,
      fatG: r.fatG,
      foodRefs: refs,
      // Keep the same foods if the amount is changed later.
      foodIds: refs?.map((f) => f.id) ?? null,
      basis: r.basis,
      source: r.source as MealItem["source"],
    };
  });
  return { id: meal.id, rawText: meal.rawText, mealType: meal.mealType, localDate: meal.localDate, eatenAt: meal.eatenAt, items };
}

/** Replaces a saved meal's items and type; its day and time stay the same. */
export async function updateMeal(email: string, id: number, input: SaveMealInput) {
  const user = await getOrCreateUser(email);
  return getDb().transaction(async (tx) => {
    const [meal] = await tx
      .update(meals)
      .set({ rawText: input.rawText, mealType: input.mealType ?? null, ...mealTotals(input.items) })
      .where(and(eq(meals.id, id), eq(meals.userId, user.id), eq(meals.status, "saved")))
      .returning();
    if (!meal) return null;
    await tx.delete(mealItems).where(eq(mealItems.mealId, id));
    await tx.insert(mealItems).values(itemValues(id, input.items));
    return meal;
  });
}

export async function deleteMeal(email: string, id: number) {
  const user = await getOrCreateUser(email);
  const [meal] = await getDb()
    .delete(meals)
    .where(and(eq(meals.id, id), eq(meals.userId, user.id)))
    .returning({ id: meals.id, localDate: meals.localDate });
  return meal ?? null;
}

/** Totals per day for the last `days` days (including today), newest first; days without meals show 0. */
export async function getHistory(email: string, days = 14) {
  const user = await getOrCreateUser(email);
  const today = localDate(new Date(), user.timeZone);
  return (await getDays(email, addDays(today, -(days - 1)), days)).reverse();
}

/** Totals per day for `days` days starting at `from`, oldest first; days without meals show 0. */
export async function getDays(email: string, from: string, days: number) {
  const user = await getOrCreateUser(email);
  const to = addDays(from, days - 1);
  const rows = await getDb()
    .select({
      date: meals.localDate,
      kcal: sql<number>`sum(${meals.totalKcal})::int`,
      protein: sql<number>`coalesce(sum(${meals.totalProtein}), 0)::int`,
      carbs: sql<number>`coalesce(sum(${meals.totalCarbs}), 0)::int`,
      fat: sql<number>`coalesce(sum(${meals.totalFat}), 0)::int`,
      meals: sql<number>`count(*)::int`,
    })
    .from(meals)
    .where(and(eq(meals.userId, user.id), eq(meals.status, "saved"), gte(meals.localDate, from), lte(meals.localDate, to)))
    .groupBy(meals.localDate);
  const byDate = new Map(rows.map((r) => [r.date, r]));
  return Array.from({ length: days }, (_, i) => {
    const date = addDays(from, i);
    return byDate.get(date) ?? { date, kcal: 0, protein: 0, carbs: 0, fat: 0, meals: 0 };
  });
}

/** What was eaten each day in the range, for the weekly summary: [{ date, mealType, rawText, totalKcal }]. */
export async function getMealTexts(email: string, from: string, to: string) {
  const user = await getOrCreateUser(email);
  return getDb()
    .select({ date: meals.localDate, mealType: meals.mealType, rawText: meals.rawText, totalKcal: meals.totalKcal })
    .from(meals)
    .where(and(eq(meals.userId, user.id), eq(meals.status, "saved"), gte(meals.localDate, from), lte(meals.localDate, to)))
    .orderBy(asc(meals.eatenAt));
}

export async function getDay(email: string, date?: string) {
  const user = await getOrCreateUser(email);
  const day = date ?? localDate(new Date(), user.timeZone);
  const rows = await getDb()
    .select()
    .from(meals)
    .where(and(eq(meals.userId, user.id), eq(meals.localDate, day), eq(meals.status, "saved")))
    .orderBy(desc(meals.eatenAt));
  const items = rows.length
    ? await getDb()
        .select()
        .from(mealItems)
        .where(inArray(mealItems.mealId, rows.map((m) => m.id)))
        .orderBy(asc(mealItems.position))
    : [];
  const byMeal = new Map<number, typeof items>();
  for (const it of items) byMeal.set(it.mealId, [...(byMeal.get(it.mealId) ?? []), it]);
  return {
    date: day,
    timeZone: user.timeZone,
    totalKcal: rows.reduce((s, m) => s + m.totalKcal, 0),
    // Meals saved before macros existed count as 0.
    macros: {
      protein: Math.round(rows.reduce((s, m) => s + (m.totalProtein ?? 0), 0)),
      carbs: Math.round(rows.reduce((s, m) => s + (m.totalCarbs ?? 0), 0)),
      fat: Math.round(rows.reduce((s, m) => s + (m.totalFat ?? 0), 0)),
    },
    meals: rows.map((m) => ({ ...m, items: byMeal.get(m.id) ?? [] })),
  };
}
