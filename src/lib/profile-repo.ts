import "server-only";
import { desc, eq } from "drizzle-orm";
import { getDb } from "@/db";
import { profileMetrics, users } from "@/db/schema";
import { localDate } from "@/lib/dates";
import { getOrCreateUser } from "@/lib/meals-repo";
import type { ProfileInput } from "@/lib/profile";

/** The daily target (null until set) and the latest weights, newest first. */
export async function getProfile(email: string) {
  const user = await getOrCreateUser(email);
  const weights = await getDb()
    .select({ date: profileMetrics.date, weightKg: profileMetrics.weightKg })
    .from(profileMetrics)
    .where(eq(profileMetrics.userId, user.id))
    .orderBy(desc(profileMetrics.date))
    .limit(10);
  return { target: user.dailyTargetKcal, weights };
}

/** Saves the target; a weight, if given, is recorded for today (entering it again today replaces it). */
export async function saveProfile(email: string, input: ProfileInput) {
  const user = await getOrCreateUser(email);
  await getDb().update(users).set({ dailyTargetKcal: input.dailyTargetKcal }).where(eq(users.id, user.id));
  if (input.weightKg === undefined) return;
  const weightKg = input.weightKg;
  await getDb()
    .insert(profileMetrics)
    .values({ userId: user.id, date: localDate(new Date(), user.timeZone), weightKg })
    .onConflictDoUpdate({ target: [profileMetrics.userId, profileMetrics.date], set: { weightKg } });
}
