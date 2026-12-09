import "server-only";
import { and, eq } from "drizzle-orm";
import { getDb } from "@/db";
import { weeklySummaries } from "@/db/schema";
import { addDays } from "@/lib/dates";
import { chatJson, LlmError, type ChatJsonResult } from "@/lib/llm/openai";
import { getDays, getMealTexts, getOrCreateUser } from "@/lib/meals-repo";
import { detectLanguage } from "@/lib/parse/llm";
import { getProfile } from "@/lib/profile-repo";
import { weekStats } from "@/lib/week";

const SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["narrative", "suggestions"],
  properties: {
    narrative: { type: "string", description: "2–4 sentences about the week" },
    suggestions: { type: "array", items: { type: "string" }, description: "2–3 short, concrete suggestions" },
  },
};

const SYSTEM = `You write a short weekly summary for someone tracking what they eat.
You get the week's numbers (already calculated: use them as given, never recalculate or invent numbers) and what they wrote for each meal.
- narrative: 2–4 friendly, factual sentences: how the week went, the pattern you see (e.g. high days, late snacks, little protein), what went well.
- suggestions: 2–3 short, concrete, food-based ideas for next week, tied to what they actually ate.
No medical advice, no diets, no judgement. Days with no meals were not logged: don't treat them as fasting. Refer to days by weekday name, not by date.`;

const weekday = (date: string) => new Date(`${date}T12:00:00Z`).toLocaleDateString("en-GB", { weekday: "long", timeZone: "UTC" });

export type WeeklySummary = { narrative: string; suggestions: string[]; createdAt: Date };

export async function getWeeklySummary(email: string, start: string): Promise<WeeklySummary | null> {
  const user = await getOrCreateUser(email);
  const [row] = await getDb()
    .select()
    .from(weeklySummaries)
    .where(and(eq(weeklySummaries.userId, user.id), eq(weeklySummaries.weekStart, start)));
  return row ? { narrative: row.narrative, suggestions: row.suggestions, createdAt: row.createdAt } : null;
}

/** Writes (or rewrites) the summary of the week starting `start` and stores it. */
export async function writeWeeklySummary(
  email: string,
  start: string,
): Promise<{ summary: WeeklySummary; call: Omit<ChatJsonResult<unknown>, "data"> } | null> {
  const days = await getDays(email, start, 7);
  const stats = weekStats(days);
  if (stats.loggedDays === 0) return null;
  const [mealTexts, { profile, target }] = await Promise.all([getMealTexts(email, start, addDays(start, 6)), getProfile(email)]);
  const language = detectLanguage(mealTexts.map((m) => m.rawText).join(" ")) === "he" ? "Hebrew" : "English";

  const lines = [
    `Week ${start} to ${addDays(start, 6)}. Logged ${stats.loggedDays} of 7 days.`,
    `Average per logged day: ${stats.avgKcal} kcal, protein ${stats.avgMacros.protein} g, carbs ${stats.avgMacros.carbs} g, fat ${stats.avgMacros.fat} g.`,
    ...(target ? [`Their daily target is ${target.target} kcal (goal: ${profile.goal} weight).`] : []),
    ...days.map((d) => `${weekday(d.date)} ${d.date}: ${d.meals ? `${d.kcal} kcal (P ${d.protein} g, C ${d.carbs} g, F ${d.fat} g)` : "not logged"}`),
    "Meals:",
    ...mealTexts.map((m) => `${weekday(m.date)}${m.mealType ? ` ${m.mealType}` : ""}: ${m.rawText} (${m.totalKcal} kcal)`),
  ];
  const res = await chatJson<{ narrative: string; suggestions: string[] }>({
    model: process.env.LLM_MODEL_SUMMARY || "gpt-5.4-mini",
    system: SYSTEM,
    user: `Write in ${language}.\n\n${lines.join("\n")}`,
    schemaName: "weekly_summary",
    schema: SCHEMA,
    reasoningEffort: "low",
    timeoutMs: 30_000,
  });
  const narrative = res.data.narrative?.trim();
  if (!narrative) throw new LlmError("OpenAI returned an empty summary");
  const suggestions = (res.data.suggestions ?? []).map((s) => s.trim()).filter(Boolean).slice(0, 3);

  const user = await getOrCreateUser(email);
  const [row] = await getDb()
    .insert(weeklySummaries)
    .values({ userId: user.id, weekStart: start, narrative, suggestions, model: res.model })
    .onConflictDoUpdate({
      target: [weeklySummaries.userId, weeklySummaries.weekStart],
      set: { narrative, suggestions, model: res.model, createdAt: new Date() },
    })
    .returning();
  const { data: _data, ...call } = res; // eslint-disable-line @typescript-eslint/no-unused-vars
  return { summary: { narrative: row.narrative, suggestions: row.suggestions, createdAt: row.createdAt }, call };
}
