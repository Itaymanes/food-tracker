import "server-only";
import { desc, eq } from "drizzle-orm";
import { getDb } from "@/db";
import { profileMetrics, users } from "@/db/schema";
import { localDate } from "@/lib/dates";
import { getOrCreateUser } from "@/lib/meals-repo";
import { calorieTarget, profileSchema, type ProfileInput } from "@/lib/profile";

/** The profile as entered, the latest weights (newest first), and the daily target once everything is filled in. */
export async function getProfile(email: string) {
  const user = await getOrCreateUser(email);
  const weights = await getDb()
    .select({ date: profileMetrics.date, weightKg: profileMetrics.weightKg })
    .from(profileMetrics)
    .where(eq(profileMetrics.userId, user.id))
    .orderBy(desc(profileMetrics.date))
    .limit(10);
  const parsed = profileSchema.safeParse({
    heightCm: user.heightCm ?? undefined,
    weightKg: weights[0]?.weightKg,
    birthYear: user.birthYear ?? undefined,
    sex: user.sex ?? undefined,
    activityLevel: user.activityLevel ?? undefined,
    goal: user.goal ?? undefined,
  });
  const today = localDate(new Date(), user.timeZone);
  const target = parsed.success
    ? calorieTarget({ ...parsed.data, age: Number(today.slice(0, 4)) - parsed.data.birthYear })
    : null;
  return {
    profile: {
      heightCm: user.heightCm,
      birthYear: user.birthYear,
      sex: user.sex,
      activityLevel: user.activityLevel,
      goal: user.goal,
      weightKg: weights[0]?.weightKg ?? null,
    },
    weights,
    target,
  };
}

/** Saves the profile; the weight is recorded for today (entering it again today replaces it). */
export async function saveProfile(email: string, input: ProfileInput) {
  const user = await getOrCreateUser(email);
  const { weightKg, ...rest } = input;
  await getDb().update(users).set(rest).where(eq(users.id, user.id));
  await getDb()
    .insert(profileMetrics)
    .values({ userId: user.id, date: localDate(new Date(), user.timeZone), weightKg })
    .onConflictDoUpdate({ target: [profileMetrics.userId, profileMetrics.date], set: { weightKg } });
}
