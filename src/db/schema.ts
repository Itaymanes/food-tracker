import {
  boolean,
  date,
  index,
  integer,
  jsonb,
  pgTable,
  real,
  serial,
  text,
  timestamp,
  uniqueIndex,
} from "drizzle-orm/pg-core";

export const users = pgTable("users", {
  id: serial("id").primaryKey(),
  email: text("email").notNull().unique(),
  name: text("name"),
  timeZone: text("time_zone").notNull().default("Asia/Jerusalem"),
  /** Daily calorie target, set by the user. */
  dailyTargetKcal: integer("daily_target_kcal"),
  // No longer used (the target was calculated from these before); kept so nothing entered is lost.
  heightCm: real("height_cm"),
  birthYear: integer("birth_year"),
  /** male | female */
  sex: text("sex"),
  /** sedentary | light | moderate | active | very_active */
  activityLevel: text("activity_level"),
  /** lose | maintain | gain */
  goal: text("goal"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const meals = pgTable("meals", {
  id: serial("id").primaryKey(),
  userId: integer("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  eatenAt: timestamp("eaten_at", { withTimezone: true }).notNull().defaultNow(),
  /** Calendar day in the user's time zone; daily totals group on this. */
  localDate: date("local_date").notNull(),
  /** Optional: breakfast | lunch | dinner | snack */
  mealType: text("meal_type"),
  rawText: text("raw_text").notNull(),
  status: text("status").notNull().default("saved"),
  totalKcal: integer("total_kcal").notNull().default(0),
  totalProtein: real("total_protein"),
  totalCarbs: real("total_carbs"),
  totalFat: real("total_fat"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [index("meals_user_day_idx").on(t.userId, t.localDate)]);

export const mealItems = pgTable("meal_items", {
  id: serial("id").primaryKey(),
  mealId: integer("meal_id")
    .notNull()
    .references(() => meals.id, { onDelete: "cascade" }),
  position: integer("position").notNull(),
  name: text("name").notNull(),
  nameEn: text("name_en"),
  variant: text("variant"),
  quantity: real("quantity"),
  unit: text("unit"),
  preparation: text("preparation"),
  partOf: text("part_of"),
  gramsEstimate: real("grams_estimate"),
  kcal: integer("kcal").notNull().default(0),
  proteinG: real("protein_g"),
  carbsG: real("carbs_g"),
  fatG: real("fat_g"),
  /** The database entries the numbers came from: [{ source: "usda" | "moh", id, name }]. */
  foodRefs: jsonb("food_refs"),
  basis: text("basis"),
  /** A packaged product's own nutrition (from its label or barcode), when the item has one. */
  label: jsonb("label"),
  source: text("source").notNull().default("llm"),
}, (t) => [index("meal_items_meal_idx").on(t.mealId)]);


/** One row per OpenAI call: for the usage page and the per-user rate limit. */
export const llmCalls = pgTable("llm_calls", {
  id: serial("id").primaryKey(),
  userId: integer("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  /** parse | estimate | summary */
  step: text("step").notNull(),
  model: text("model"),
  inputTokens: integer("input_tokens").notNull().default(0),
  outputTokens: integer("output_tokens").notNull().default(0),
  latencyMs: integer("latency_ms").notNull().default(0),
  ok: boolean("ok").notNull().default(true),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [index("llm_calls_user_time_idx").on(t.userId, t.createdAt)]);

/** The model-written summary of one week (Sunday to Saturday); regenerating replaces it. */
export const weeklySummaries = pgTable("weekly_summaries", {
  id: serial("id").primaryKey(),
  userId: integer("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  weekStart: date("week_start").notNull(),
  narrative: text("narrative").notNull(),
  suggestions: jsonb("suggestions").$type<string[]>().notNull(),
  model: text("model"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [uniqueIndex("weekly_summaries_user_week_idx").on(t.userId, t.weekStart)]);

/** Weight over time: one row per day it was entered. */
export const profileMetrics = pgTable("profile_metrics", {
  id: serial("id").primaryKey(),
  userId: integer("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  date: date("date").notNull(),
  weightKg: real("weight_kg").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [uniqueIndex("profile_metrics_user_date_idx").on(t.userId, t.date)]);

/**
 * What the app suggested for a meal vs what the person saved, one row per save
 * (see lib/feedback.ts). Kept when the meal is deleted: it is data for improving the app.
 */
export const mealFeedback = pgTable("meal_feedback", {
  id: serial("id").primaryKey(),
  userId: integer("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  mealId: integer("meal_id").references(() => meals.id, { onDelete: "set null" }),
  /** create: a new meal from a parse; update: a saved meal edited. */
  kind: text("kind").notNull(),
  draftId: text("draft_id"),
  traceId: text("trace_id"),
  rawText: text("raw_text").notNull(),
  hadPhoto: boolean("had_photo").notNull().default(false),
  draft: jsonb("draft").notNull(),
  saved: jsonb("saved").notNull(),
  changes: jsonb("changes").notNull(),
  corrections: integer("corrections").notNull(),
  questionsAsked: integer("questions_asked").notNull(),
  questionsAnswered: integer("questions_answered").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [index("meal_feedback_user_time_idx").on(t.userId, t.createdAt)]);

/**
 * A person's Garmin Connect personal API key (theirs alone), encrypted (lib/secret-box.ts),
 * and the latest access token made from it (valid 24 hours).
 */
export const garminConnections = pgTable("garmin_connections", {
  userId: integer("user_id")
    .primaryKey()
    .references(() => users.id, { onDelete: "cascade" }),
  keyEnc: text("key_enc").notNull(),
  tokenEnc: text("token_enc"),
  tokenExpiresAt: timestamp("token_expires_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

/** Steps and calories burned per day from Garmin, kept so the day page doesn't ask Garmin every time. */
export const dailySteps = pgTable("daily_steps", {
  id: serial("id").primaryKey(),
  userId: integer("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  date: date("date").notNull(),
  steps: integer("steps").notNull(),
  stepGoal: integer("step_goal"),
  /** Calories burned so far that day (resting + active), and the active part, from Garmin. */
  totalKcal: integer("total_kcal"),
  activeKcal: integer("active_kcal"),
  fetchedAt: timestamp("fetched_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [uniqueIndex("daily_steps_user_date_idx").on(t.userId, t.date)]);

/**
 * Each person's own version of the dishes they log, as last saved: the ingredients and
 * amounts they confirmed (their answers included). The parser starts from it next time.
 */
export type DishIngredient = {
  name: string;
  nameEn: string | null;
  quantity: number | null;
  unit: string | null;
  variant: string | null;
  preparation: string | null;
};
export const userDishes = pgTable("user_dishes", {
  id: serial("id").primaryKey(),
  userId: integer("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  /** The dish name, trimmed and lower-cased, for matching. */
  nameKey: text("name_key").notNull(),
  name: text("name").notNull(),
  ingredients: jsonb("ingredients").$type<DishIngredient[]>().notNull(),
  timesEaten: integer("times_eaten").notNull().default(1),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [uniqueIndex("user_dishes_user_name_idx").on(t.userId, t.nameKey)]);
