import { NextResponse } from "next/server";
import { requireEmail } from "@/lib/auth/server";
import { LlmError } from "@/lib/llm/openai";
import { parseRequestSchema, totalKcal } from "@/lib/meal";
import { llmParse } from "@/lib/parse/llm";
import { stubParse } from "@/lib/parse/stub";

export async function POST(req: Request) {
  if (!(await requireEmail())) {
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

  try {
    const result = await llmParse(parsed.data.text);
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
    return NextResponse.json({ error: "Couldn't understand the meal right now. Try again." }, { status: 502 });
  }
}
