import "server-only";
import type { Estimate, EstimateItem } from "@/lib/meal";
import { placeholderKcal } from "@/lib/parse/stub";
import { describeItem, llmEstimate } from "./llm";
import { isZeroKcal, zeroEstimate } from "./zero";

export type EstimateOutcome = {
  estimates: Estimate[];
  source: "llm" | "stub" | "rules";
  log?: { model: string; latencyMs: number; inputTokens: number; outputTokens: number; sent: number };
};

/**
 * Calories for each item, in the same order. Zero-calorie drinks are answered in
 * code; the rest go to the LLM in one call (or get placeholders without a key).
 */
export async function estimateItems(items: EstimateItem[], context: string[] = []): Promise<EstimateOutcome> {
  const estimates: (Estimate | null)[] = items.map((i) => (isZeroKcal(i) ? zeroEstimate(i) : null));
  const pending = items.map((item, index) => ({ item, index })).filter((_, i) => !estimates[i]);

  if (pending.length === 0) return { estimates: estimates as Estimate[], source: "rules" };

  if (!process.env.OPENAI_API_KEY) {
    for (const { item, index } of pending)
      estimates[index] = { gramsEstimate: null, kcal: placeholderKcal(item.name), basis: "placeholder (no OpenAI key)" };
    return { estimates: estimates as Estimate[], source: "stub" };
  }

  // Items answered in code still tell the model what else is in the meal.
  const known = items.filter((_, i) => estimates[i]).map((i) => describeItem(i));
  const res = await llmEstimate(pending.map((p) => p.item), [...context, ...known]);
  pending.forEach(({ index }, i) => (estimates[index] = res.estimates[i]));
  return {
    estimates: estimates as Estimate[],
    source: "llm",
    log: { model: res.model, latencyMs: res.latencyMs, inputTokens: res.inputTokens, outputTokens: res.outputTokens, sent: pending.length },
  };
}
