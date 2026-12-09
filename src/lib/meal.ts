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
  /** null while the calorie estimate (step B) is still running. */
  kcal: z.number().int().nonnegative().max(20000).nullable(),
  basis: z.string().max(500).nullable().optional(),
  /** llm: as estimated; user_edit: the user changed the item or set its calories. */
  source: z.enum(["llm", "user_edit"]).optional(),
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

/** A saved item must have its calories. */
export const savedItemSchema = mealItemSchema.extend({
  kcal: z.number().int().nonnegative().max(20000),
});

export const saveMealSchema = z.object({
  rawText: z.string().trim().min(1).max(2000),
  mealType: z.enum(MEAL_TYPES).nullable().optional(),
  items: z.array(savedItemSchema).min(1).max(50),
});
export type SaveMealInput = z.infer<typeof saveMealSchema>;

/** What the estimate step needs to know about each item. */
export const estimateItemSchema = mealItemSchema.pick({
  name: true,
  nameEn: true,
  variant: true,
  quantity: true,
  unit: true,
  preparation: true,
  partOf: true,
});
export type EstimateItem = z.infer<typeof estimateItemSchema>;

export const estimateRequestSchema = z.object({
  items: z.array(estimateItemSchema).min(1).max(50),
  /** The meal's other items, e.g. "2 eggs (part of omelette)". Context only, not estimated. */
  context: z.array(z.string().max(300)).max(50).optional(),
});

export type Estimate = { gramsEstimate: number | null; kcal: number; basis: string };

/** Sum of the known calories; items still being estimated count as 0. */
export function totalKcal(items: Pick<MealItem, "kcal">[]): number {
  return items.reduce((sum, i) => sum + (i.kcal ?? 0), 0);
}
