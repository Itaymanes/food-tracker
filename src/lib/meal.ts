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

export const FOOD_SOURCES = ["usda", "moh"] as const;
export const SOURCE_LABELS: Record<(typeof FOOD_SOURCES)[number], string> = {
  usda: "USDA FoodData Central",
  moh: "Israeli Ministry of Health",
};

export const foodRefSchema = z.object({
  source: z.enum(FOOD_SOURCES),
  id: z.string().max(40),
  name: z.string().max(300),
  /** kcal per 100 g in that database */
  kcal100: z.number().nonnegative(),
});
export type FoodRef = z.infer<typeof foodRefSchema>;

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
  /** The user's answer to the parser's question, e.g. { question: "How much hummus?", choice: "Half a plate" }. */
  answer: z.object({ question: z.string().max(300), choice: z.string().max(200) }).nullable().optional(),
  /** Search terms for the nutrition databases, written by the parser (USDA style / MoH style). */
  lookupEn: z.string().max(200).nullable().optional(),
  lookupHe: z.string().max(200).nullable().optional(),
  proteinG: z.number().nonnegative().max(10000).nullable().optional(),
  carbsG: z.number().nonnegative().max(10000).nullable().optional(),
  fatG: z.number().nonnegative().max(10000).nullable().optional(),
  /** Database entries the user chose for this item ("usda:123"); kept when the amount changes. */
  foodIds: z.array(z.string().max(40)).max(4).nullable().optional(),
  /** The database entries the numbers came from. */
  foodRefs: z.array(foodRefSchema).max(4).nullable().optional(),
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

/** Photos are sent as data URLs (JPEG/PNG/WebP), resized on the phone first. */
export const imageSchema = z
  .string()
  .max(4_000_000)
  .regex(/^data:image\/(jpeg|png|webp);base64,/);

/** Text, a photo, or both. */
export const parseRequestSchema = z
  .object({
    text: z.string().trim().max(2000).default(""),
    image: imageSchema.optional(),
  })
  .refine((r) => r.text.length > 0 || r.image, { message: "text or image required" });

/** A saved item must have its calories. */
export const savedItemSchema = mealItemSchema.extend({
  kcal: z.number().int().nonnegative().max(20000),
});

export const saveMealSchema = z.object({
  rawText: z.string().trim().min(1).max(2000),
  mealType: z.enum(MEAL_TYPES).nullable().optional(),
  items: z.array(savedItemSchema).min(1).max(50),
  /** Set to log the meal on an earlier day; omitted means now. */
  localDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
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
  lookupEn: true,
  lookupHe: true,
  foodIds: true,
  answer: true,
});
export type EstimateItem = z.infer<typeof estimateItemSchema>;

export const estimateRequestSchema = z.object({
  items: z.array(estimateItemSchema).min(1).max(50),
  /** The meal's other items, e.g. "2 eggs (part of omelette)". Context only, not estimated. */
  context: z.array(z.string().max(300)).max(50).optional(),
});

/**
 * Step B result for one item. kcal is null when neither database has the food;
 * the user then renames the item or types the calories.
 */
export type Estimate = {
  gramsEstimate: number | null;
  kcal: number | null;
  proteinG: number | null;
  carbsG: number | null;
  fatG: number | null;
  basis: string;
  foodRefs: FoodRef[];
  /** Set when the user should confirm which food this is (see estimate/confirm.ts). */
  confirm?: Confirm | null;
};

/** One answer to a confirmation question, with the numbers for this item's amount. */
export type ConfirmOption = {
  label: string;
  kcal: number;
  proteinG: number | null;
  carbsG: number | null;
  fatG: number | null;
  basis: string;
  foodRefs: FoodRef[];
};

export type Confirm = {
  /** What the user wrote can mean foods 50+ kcal apart for this item. */
  reason: "ambiguous";
  question: string;
  options: ConfirmOption[];
};

export type Macros = { protein: number; carbs: number; fat: number };

/** Sum of protein, carbs and fat in grams, rounded to whole grams. */
export function totalMacros(items: Pick<MealItem, "proteinG" | "carbsG" | "fatG">[]): Macros {
  const sum = (k: "proteinG" | "carbsG" | "fatG") => Math.round(items.reduce((s, i) => s + (i[k] ?? 0), 0));
  return { protein: sum("proteinG"), carbs: sum("carbsG"), fat: sum("fatG") };
}

/** Sum of the known calories; items still being estimated count as 0. */
export function totalKcal(items: Pick<MealItem, "kcal">[]): number {
  return items.reduce((sum, i) => sum + (i.kcal ?? 0), 0);
}
