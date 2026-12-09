import { z } from "zod";

export const PREPARATIONS = [
  "fresh",
  "fried",
  "deep_fried",
  "cooked",
  "baked",
  "grilled",
  "unknown",
] as const;

export const MEAL_TYPES = ["breakfast", "lunch", "dinner", "snack"] as const;

export const mealItemSchema = z.object({
  name: z.string().trim().min(1).max(200),
  nameEn: z.string().max(200).nullable().optional(),
  variant: z.string().max(200).nullable().optional(),
  quantity: z.number().nonnegative().max(100000).nullable().optional(),
  unit: z.string().max(50).nullable().optional(),
  preparation: z.enum(PREPARATIONS).nullable().optional(),
  gramsEstimate: z.number().nonnegative().max(100000).nullable().optional(),
  kcal: z.number().int().nonnegative().max(20000),
  basis: z.string().max(500).nullable().optional(),
  /** Dish the item belongs to, e.g. "salad". */
  partOf: z.string().max(200).nullable().optional(),
  /** Only in parse results (not saved yet): how sure the parser is, and what it wants to ask. */
  confidence: z.number().min(0).max(1).nullable().optional(),
  question: z
    .object({ text: z.string().max(300), options: z.array(z.string().max(100)).max(8) })
    .nullable()
    .optional(),
});
export type MealItem = z.infer<typeof mealItemSchema>;

export const parseRequestSchema = z.object({
  text: z.string().trim().min(1).max(2000),
});

export const saveMealSchema = z.object({
  rawText: z.string().trim().min(1).max(2000),
  mealType: z.enum(MEAL_TYPES).nullable().optional(),
  items: z.array(mealItemSchema).min(1).max(50),
});
export type SaveMealInput = z.infer<typeof saveMealSchema>;

export function totalKcal(items: Pick<MealItem, "kcal">[]): number {
  return items.reduce((sum, i) => sum + i.kcal, 0);
}
