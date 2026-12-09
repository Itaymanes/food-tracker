import { z } from "zod";

export const SEXES = ["male", "female"] as const;
export const ACTIVITY_LEVELS = {
  sedentary: { label: "Sedentary (desk job, little exercise)", factor: 1.2 },
  light: { label: "Light (exercise 1–3 days a week)", factor: 1.375 },
  moderate: { label: "Moderate (exercise 3–5 days a week)", factor: 1.55 },
  active: { label: "Active (exercise 6–7 days a week)", factor: 1.725 },
  very_active: { label: "Very active (physical job or training twice a day)", factor: 1.9 },
} as const;
export const GOALS = {
  lose: { label: "Lose weight (about 0.5 kg a week)", delta: -500 },
  maintain: { label: "Keep my weight", delta: 0 },
  gain: { label: "Gain weight (slowly)", delta: 300 },
} as const;

export type ActivityLevel = keyof typeof ACTIVITY_LEVELS;
export type Goal = keyof typeof GOALS;

export const profileSchema = z.object({
  heightCm: z.coerce.number().min(100).max(250),
  weightKg: z.coerce.number().min(30).max(300),
  birthYear: z.coerce.number().int().min(1900).max(new Date().getFullYear() - 10),
  sex: z.enum(SEXES),
  activityLevel: z.enum(Object.keys(ACTIVITY_LEVELS) as [ActivityLevel, ...ActivityLevel[]]),
  goal: z.enum(Object.keys(GOALS) as [Goal, ...Goal[]]),
});
export type ProfileInput = z.infer<typeof profileSchema>;

/** Never suggest less than this per day. */
export const MIN_TARGET = 1200;

/**
 * Daily calorie target: BMR (Mifflin–St Jeor) × activity factor (= TDEE), plus the goal's
 * adjustment, rounded to 10 kcal and never below MIN_TARGET.
 */
export function calorieTarget(p: Omit<ProfileInput, "birthYear"> & { age: number }) {
  const bmr = 10 * p.weightKg + 6.25 * p.heightCm - 5 * p.age + (p.sex === "male" ? 5 : -161);
  const tdee = bmr * ACTIVITY_LEVELS[p.activityLevel].factor;
  const target = Math.max(MIN_TARGET, Math.round((tdee + GOALS[p.goal].delta) / 10) * 10);
  return { bmr: Math.round(bmr), tdee: Math.round(tdee), target };
}
