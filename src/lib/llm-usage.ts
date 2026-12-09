import "server-only";
import { and, count, eq, gte, sql } from "drizzle-orm";
import { getDb } from "@/db";
import { llmCalls } from "@/db/schema";
import { getOrCreateUser } from "@/lib/meals-repo";

/** At most this many OpenAI calls per user in RATE_WINDOW_MS (a meal is 1 + one per item, plus edits). */
export const RATE_LIMIT = 150;
const RATE_WINDOW_MS = 10 * 60_000;

export type LlmStep = "parse" | "estimate" | "summary";
export type LlmCallLog = { model: string | null; inputTokens: number; outputTokens: number; latencyMs: number; ok: boolean };

/** Whether the user still has calls left in the current window. */
export async function underRateLimit(email: string, now = new Date()): Promise<boolean> {
  const user = await getOrCreateUser(email);
  const [row] = await getDb()
    .select({ n: count() })
    .from(llmCalls)
    .where(and(eq(llmCalls.userId, user.id), gte(llmCalls.createdAt, new Date(now.getTime() - RATE_WINDOW_MS))));
  return (row?.n ?? 0) < RATE_LIMIT;
}

/** Records one call. Never throws: logging must not break the meal flow. */
export async function logLlmCall(email: string, step: LlmStep, call: LlmCallLog): Promise<void> {
  try {
    const user = await getOrCreateUser(email);
    const { model, inputTokens, outputTokens, latencyMs, ok } = call;
    await getDb().insert(llmCalls).values({ userId: user.id, step, model, inputTokens, outputTokens, latencyMs, ok });
  } catch (e) {
    console.error("[llm_calls] log failed:", e);
  }
}

/** Calls per day and step for the last `days` days, newest first. */
export async function getUsage(email: string, days = 14, timeZone = "Asia/Jerusalem") {
  const user = await getOrCreateUser(email);
  const day = sql<string>`to_char(${llmCalls.createdAt} at time zone ${timeZone}, 'YYYY-MM-DD')`;
  const since = new Date(Date.now() - days * 86_400_000);
  return getDb()
    .select({
      day,
      step: llmCalls.step,
      calls: count(),
      failed: sql<number>`count(*) filter (where not ${llmCalls.ok})`.mapWith(Number),
      inputTokens: sql<number>`coalesce(sum(${llmCalls.inputTokens}), 0)`.mapWith(Number),
      outputTokens: sql<number>`coalesce(sum(${llmCalls.outputTokens}), 0)`.mapWith(Number),
      avgMs: sql<number>`coalesce(round(avg(${llmCalls.latencyMs}) filter (where ${llmCalls.ok})), 0)`.mapWith(Number),
    })
    .from(llmCalls)
    .where(and(eq(llmCalls.userId, user.id), gte(llmCalls.createdAt, since)))
    // By position: the time zone is a parameter, so repeating the expression wouldn't match.
    .groupBy(sql`1`, sql`2`)
    .orderBy(sql`1 desc`, sql`2`);
}
