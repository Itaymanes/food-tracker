import { NextResponse } from "next/server";
import { requireEmail } from "@/lib/auth/server";
import { LlmError } from "@/lib/llm/openai";
import { logLlmCall, underRateLimit } from "@/lib/llm-usage";
import { parseRequestSchema, totalKcal } from "@/lib/meal";
import { llmParse } from "@/lib/parse/llm";
import { stubParse } from "@/lib/parse/stub";

export async function POST(req: Request) {
  const email = await requireEmail();
  if (!email) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  const parsed = parseRequestSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: "invalid input" }, { status: 400 });
  }

  // Without a key (local dev, tests) fall back to the simple splitter.
  if (!process.env.OPENAI_API_KEY) {
    const items = stubParse(parsed.data.text);
    return NextResponse.json({ items, notes: null, totalKcal: totalKcal(items), source: "stub" });
  }

  if (!(await underRateLimit(email))) {
    return NextResponse.json({ error: "Too many requests. Wait a few minutes, or enter the calories yourself." }, { status: 429 });
  }
  const started = Date.now();
  try {
    const result = await llmParse(parsed.data.text, parsed.data.image);
    await logLlmCall(email, "parse", { ...result, ok: true });
    console.log(
      `[parse] model=${result.model} items=${result.items.length} ms=${result.latencyMs} in=${result.inputTokens} out=${result.outputTokens}`,
    );
    return NextResponse.json({
      items: result.items,
      notes: result.notes,
      totalKcal: totalKcal(result.items),
      source: "llm",
    });
  } catch (e) {
    console.error("[parse] failed:", e instanceof LlmError ? e.message : e);
    await logLlmCall(email, "parse", { model: null, inputTokens: 0, outputTokens: 0, latencyMs: Date.now() - started, ok: false });
    return NextResponse.json({ error: "Couldn't understand the meal right now. Try again." }, { status: 502 });
  }
}
