import "server-only";
import { LangfuseClient } from "@langfuse/client";
import { getActiveTraceId, propagateAttributes, startActiveObservation } from "@langfuse/tracing";
import type { LangfuseSpanProcessor } from "@langfuse/otel";
import { after } from "next/server";

/** Whether Langfuse keys are set. Without them every function here does nothing. */
export function tracingEnabled(): boolean {
  return Boolean(process.env.LANGFUSE_PUBLIC_KEY && process.env.LANGFUSE_SECRET_KEY);
}

function processor(): LangfuseSpanProcessor | undefined {
  return (globalThis as { __langfuseProcessor?: LangfuseSpanProcessor }).__langfuseProcessor;
}

/**
 * Runs one request as a Langfuse trace: `name` is the root span, the user is our internal
 * id (never the email), and `sessionId` groups the parse and estimate calls of one meal.
 * The OpenAI calls inside become its generations (see llm/openai.ts).
 */
export async function traced<T>(
  name: string,
  attrs: { userId: number; sessionId?: string | null; input: unknown; tags?: string[] },
  fn: () => Promise<T>,
  output: (result: T) => unknown = (r) => r,
): Promise<{ result: T; traceId: string | null }> {
  if (!tracingEnabled()) return { result: await fn(), traceId: null };
  // Serverless: send the spans once the response is out.
  after(async () => {
    await processor()?.forceFlush();
  });
  return propagateAttributes(
    { userId: `user-${attrs.userId}`, sessionId: attrs.sessionId ?? undefined, tags: attrs.tags, traceName: name },
    () =>
      startActiveObservation(name, async (span) => {
        span.update({ input: attrs.input });
        try {
          const result = await fn();
          span.update({ output: output(result) });
          return { result, traceId: getActiveTraceId() ?? null };
        } catch (e) {
          span.update({ level: "ERROR", statusMessage: e instanceof Error ? e.message : String(e) });
          throw e;
        }
      }),
  );
}

let client: LangfuseClient | undefined;

/** Scores a trace (e.g. how much the user changed a parsed meal). Never throws. */
export function scoreTrace(
  traceId: string,
  scores: { name: string; value: number; dataType: "NUMERIC" | "BOOLEAN"; comment?: string }[],
) {
  if (!tracingEnabled()) return;
  try {
    client ??= new LangfuseClient();
    const c = client;
    const environment = process.env.VERCEL_ENV ?? "development";
    for (const s of scores) c.score.create({ id: `${traceId}-${s.name}`, traceId, environment, ...s });
    after(async () => {
      await c.score.flush().catch((e) => console.error("[langfuse] score flush failed:", e));
    });
  } catch (e) {
    console.error("[langfuse] score failed:", e);
  }
}
