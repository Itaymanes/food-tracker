import { LangfuseSpanProcessor } from "@langfuse/otel";
import { NodeSDK } from "@opentelemetry/sdk-node";

/** Started once per server process, from instrumentation.ts. */
export function startTracing() {
  const processor = new LangfuseSpanProcessor({
    environment: process.env.VERCEL_ENV ?? "development",
    release: process.env.VERCEL_GIT_COMMIT_SHA?.slice(0, 7),
  });
  (globalThis as { __langfuseProcessor?: LangfuseSpanProcessor }).__langfuseProcessor = processor;
  new NodeSDK({ spanProcessors: [processor] }).start();
}
