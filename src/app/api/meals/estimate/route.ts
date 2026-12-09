import { NextResponse } from "next/server";
import { requireEmail } from "@/lib/auth/server";
import { estimateItems } from "@/lib/estimate";
import { LlmError } from "@/lib/llm/openai";
import { logLlmCall, underRateLimit } from "@/lib/llm-usage";
import { estimateRequestSchema } from "@/lib/meal";
import { getOrCreateUser } from "@/lib/meals-repo";
import { traced } from "@/lib/tracing";

export async function POST(req: Request) {
  const email = await requireEmail();
  if (!email) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  const parsed = estimateRequestSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: "invalid input" }, { status: 400 });
  }
  if (process.env.OPENAI_API_KEY && !(await underRateLimit(email))) {
    return NextResponse.json({ error: "Too many requests. Wait a few minutes, or type the calories yourself." }, { status: 429 });
  }
  const started = Date.now();
  try {
    const { items, context, draftId } = parsed.data;
    const user = await getOrCreateUser(email);
    const { result } = await traced(
      "meal-estimate",
      { userId: user.id, sessionId: draftId, input: { items, context } },
      () => estimateItems(items, context),
      (r) => r.estimates,
    );
    const { estimates, source, log } = result;
    if (log) await logLlmCall(email, "estimate", { ...log, ok: true });
    if (log)
      console.log(
        `[estimate] model=${log.model} items=${log.sent}/${parsed.data.items.length} matched=${log.matched} asked=${log.asked} ms=${log.latencyMs} in=${log.inputTokens} out=${log.outputTokens}`,
      );
    return NextResponse.json({ estimates, source });
  } catch (e) {
    console.error("[estimate] failed:", e instanceof LlmError ? e.message : e);
    await logLlmCall(email, "estimate", { model: null, inputTokens: 0, outputTokens: 0, latencyMs: Date.now() - started, ok: false });
    return NextResponse.json({ error: "Couldn't work out the calories right now. Try again, or type the calories yourself." }, { status: 502 });
  }
}
