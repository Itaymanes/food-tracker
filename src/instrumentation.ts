/** Sends LLM traces to Langfuse when its keys are set; otherwise tracing stays off. */
export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  if (!process.env.LANGFUSE_PUBLIC_KEY || !process.env.LANGFUSE_SECRET_KEY) return;
  const { startTracing } = await import("./lib/tracing-setup");
  startTracing();
}
