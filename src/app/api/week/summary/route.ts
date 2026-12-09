import { NextResponse } from "next/server";
import { requireEmail } from "@/lib/auth/server";
import { isIsoDate } from "@/lib/dates";
import { LlmError } from "@/lib/llm/openai";
import { logLlmCall, underRateLimit } from "@/lib/llm-usage";
import { weekStart } from "@/lib/week";
import { writeWeeklySummary } from "@/lib/weekly-summary";
import { getOrCreateUser } from "@/lib/meals-repo";
import { traced } from "@/lib/tracing";

/** Writes the summary of the week that starts on `start` (a Sunday). */
export async function POST(req: Request) {
  const email = await requireEmail();
  if (!email) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const body = (await req.json().catch(() => null)) as { start?: string } | null;
  const start = body?.start;
  if (!isIsoDate(start) || weekStart(start) !== start) {
    return NextResponse.json({ error: "invalid week" }, { status: 400 });
  }
  if (!process.env.OPENAI_API_KEY) {
    return NextResponse.json({ error: "Summaries need an OpenAI key." }, { status: 503 });
  }
  if (!(await underRateLimit(email))) {
    return NextResponse.json({ error: "Too many requests. Wait a few minutes." }, { status: 429 });
  }
  const started = Date.now();
  try {
    const user = await getOrCreateUser(email);
    const { result } = await traced(
      "weekly-summary",
      { userId: user.id, input: { weekStart: start } },
      () => writeWeeklySummary(email, start),
      (r) => r?.summary ?? null,
    );
    if (!result) return NextResponse.json({ error: "No meals logged this week." }, { status: 400 });
    await logLlmCall(email, "summary", { ...result.call, ok: true });
    return NextResponse.json(result.summary);
  } catch (e) {
    console.error("[summary] failed:", e instanceof LlmError ? e.message : e);
    await logLlmCall(email, "summary", { model: null, inputTokens: 0, outputTokens: 0, latencyMs: Date.now() - started, ok: false });
    return NextResponse.json({ error: "Couldn't write the summary right now. Try again." }, { status: 502 });
  }
}
