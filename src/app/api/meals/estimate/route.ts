import { NextResponse } from "next/server";
import { requireEmail } from "@/lib/auth/server";
import { estimateItems } from "@/lib/estimate";
import { LlmError } from "@/lib/llm/openai";
import { estimateRequestSchema } from "@/lib/meal";

export async function POST(req: Request) {
  if (!(await requireEmail())) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  const parsed = estimateRequestSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: "invalid input" }, { status: 400 });
  }
  try {
    const { estimates, source, log } = await estimateItems(parsed.data.items, parsed.data.context);
    if (log)
      console.log(
        `[estimate] model=${log.model} items=${log.sent}/${parsed.data.items.length} matched=${log.matched} asked=${log.asked} ms=${log.latencyMs} in=${log.inputTokens} out=${log.outputTokens}`,
      );
    return NextResponse.json({ estimates, source });
  } catch (e) {
    console.error("[estimate] failed:", e instanceof LlmError ? e.message : e);
    return NextResponse.json({ error: "Couldn't work out the calories right now. Try again." }, { status: 502 });
  }
}
