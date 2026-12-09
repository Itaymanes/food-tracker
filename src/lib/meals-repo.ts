import "server-only";
import { and, asc, desc, eq, inArray } from "drizzle-orm";
import { getDb } from "@/db";
import { mealItems, meals, users } from "@/db/schema";
import { localDate } from "@/lib/dates";
import { totalKcal, totalMacros, type SaveMealInput } from "@/lib/meal";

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
  const total = totalKcal(input.items);
  const macros = totalMacros(input.items);
  return getDb().transaction(async (tx) => {
    const [meal] = await tx
      .insert(meals)
      .values({
        userId: user.id,
        eatenAt: now,
        localDate: localDate(now, user.timeZone),
        mealType: input.mealType ?? null,
        rawText: input.rawText,
        totalKcal: total,
        totalProtein: macros.protein,
        totalCarbs: macros.carbs,
        totalFat: macros.fat,
      })
      .returning();
    await tx.insert(mealItems).values(
      input.items.map((item, position) => ({
        mealId: meal.id,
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
      })),
    );
    return meal;
  });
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
