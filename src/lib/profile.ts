import { z } from "zod";

/** The profile form: the daily calorie target the user chose, and optionally today's weight. */
export const profileSchema = z.object({
  dailyTargetKcal: z.coerce.number().int().min(800).max(6000),
  weightKg: z.preprocess((v) => (v === "" || v == null ? undefined : v), z.coerce.number().min(30).max(300).optional()),
});
export type ProfileInput = z.infer<typeof profileSchema>;
