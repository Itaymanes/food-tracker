import "server-only";
import { and, eq } from "drizzle-orm";
import { getDb } from "@/db";
import { dailySteps, garminConnections } from "@/db/schema";
import { localDate } from "@/lib/dates";
import { GarminError, garminDay, garminDaySteps, garminToken, type GarminDay } from "@/lib/garmin";
import { getOrCreateUser } from "@/lib/meals-repo";
import { open, seal } from "@/lib/secret-box";

/** Today's steps are asked again after this long; earlier days once they are stored. */
const TODAY_FRESH_MS = 10 * 60_000;
/** Asking for fresh numbers (a tap) still waits this long between calls to Garmin. */
const FORCED_FRESH_MS = 60_000;

export async function garminConnected(email: string): Promise<boolean> {
  const user = await getOrCreateUser(email);
  const [row] = await getDb().select({ id: garminConnections.userId }).from(garminConnections).where(eq(garminConnections.userId, user.id));
  return Boolean(row);
}

/** Checks the key with Garmin (by getting a token), then stores both, encrypted, for this person only. */
export async function connectGarmin(email: string, apiKey: string): Promise<void> {
  const user = await getOrCreateUser(email);
  const { token, expiresAt } = await garminToken(apiKey);
  const values = { keyEnc: seal(apiKey), tokenEnc: seal(token), tokenExpiresAt: expiresAt };
  await getDb()
    .insert(garminConnections)
    .values({ userId: user.id, ...values })
    .onConflictDoUpdate({ target: garminConnections.userId, set: values });
}

export async function disconnectGarmin(email: string): Promise<void> {
  const user = await getOrCreateUser(email);
  await getDb().delete(garminConnections).where(eq(garminConnections.userId, user.id));
  await getDb().delete(dailySteps).where(eq(dailySteps.userId, user.id));
}

const EMPTY: GarminDay = { steps: null, stepGoal: null, totalKcal: null, activeKcal: null };

export type StepsResult = { connected: false } | ({ connected: true; error?: "key" | "unavailable"; updatedAt?: string } & GarminDay);

const fromRow = (r?: typeof dailySteps.$inferSelect): GarminDay =>
  r ? { steps: r.steps, stepGoal: r.stepGoal, totalKcal: r.totalKcal, activeKcal: r.activeKcal } : EMPTY;

/** Steps and calories burned for one of the person's days: stored if fresh enough, otherwise from Garmin. */
export async function stepsForDay(email: string, date: string, fresh = false): Promise<StepsResult> {
  const user = await getOrCreateUser(email);
  const db = getDb();
  const [conn] = await db.select().from(garminConnections).where(eq(garminConnections.userId, user.id));
  if (!conn) return { connected: false };

  const [stored] = await db
    .select()
    .from(dailySteps)
    .where(and(eq(dailySteps.userId, user.id), eq(dailySteps.date, date)));
  const isToday = date === localDate(new Date(), user.timeZone);
  // Rows saved before calories were fetched (totalKcal null) are asked again.
  const maxAge = fresh ? FORCED_FRESH_MS : TODAY_FRESH_MS;
  if (stored && stored.totalKcal !== null && (!isToday || Date.now() - stored.fetchedAt.getTime() < maxAge))
    return { connected: true, ...fromRow(stored), updatedAt: stored.fetchedAt.toISOString() };

  try {
    let token = conn.tokenEnc && conn.tokenExpiresAt && conn.tokenExpiresAt > new Date() ? open(conn.tokenEnc) : null;
    if (!token) {
      const fresh = await garminToken(open(conn.keyEnc));
      token = fresh.token;
      await db
        .update(garminConnections)
        .set({ tokenEnc: seal(fresh.token), tokenExpiresAt: fresh.expiresAt })
        .where(eq(garminConnections.userId, user.id));
    }
    let day = await garminDay(token, date);
    // The daily summary can lag or be empty; Garmin's steps statistics are a second source.
    if (!day || day.steps === null) {
      const extra = await garminDaySteps(token, date).catch((e) => {
        console.error("[garmin] steps stats failed:", e instanceof Error ? e.message : e);
        return null;
      });
      if (extra?.steps !== null && extra?.steps !== undefined)
        day = { ...(day ?? EMPTY), steps: extra.steps, stepGoal: day?.stepGoal ?? extra.stepGoal };
    }
    console.log(`[garmin] user=${user.id} date=${date} steps=${day?.steps ?? "none"} kcal=${day?.totalKcal ?? "none"} active=${day?.activeKcal ?? "none"}`);
    if (!day) return { connected: true, ...fromRow(stored), updatedAt: stored?.fetchedAt.toISOString() };
    const values = { steps: day.steps ?? 0, stepGoal: day.stepGoal, totalKcal: day.totalKcal, activeKcal: day.activeKcal };
    await db
      .insert(dailySteps)
      .values({ userId: user.id, date, ...values })
      .onConflictDoUpdate({ target: [dailySteps.userId, dailySteps.date], set: { ...values, fetchedAt: new Date() } });
    return { connected: true, ...day, updatedAt: new Date().toISOString() };
  } catch (e) {
    console.error("[garmin] steps failed:", e instanceof Error ? e.message : e);
    const keyProblem = e instanceof GarminError && (e.status === 401 || e.status === 403);
    // A rejected token may just be old: forget it, so the next try makes a new one from the key.
    if (keyProblem) await db.update(garminConnections).set({ tokenEnc: null, tokenExpiresAt: null }).where(eq(garminConnections.userId, user.id));
    return { connected: true, ...fromRow(stored), updatedAt: stored?.fetchedAt.toISOString(), error: keyProblem ? "key" : "unavailable" };
  }
}
