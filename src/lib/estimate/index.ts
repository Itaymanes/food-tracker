import "server-only";
import type { Estimate, EstimateItem } from "@/lib/meal";
import { detectLanguage } from "@/lib/parse/llm";
import { placeholderKcal } from "@/lib/parse/stub";
import { describeItem, llmMatch } from "./llm";
import { estimateFromMatch } from "./confirm";
import { isZeroKcal, zeroEstimate } from "./zero";

export type EstimateOutcome = {
  estimates: Estimate[];
  source: "databases" | "stub" | "rules";
  log?: { model: string; latencyMs: number; inputTokens: number; outputTokens: number; sent: number; matched: number; asked: number };
};

/**
 * Nutrition for each item, in the same order. Water and the like are answered in code;
 * the rest are matched to the official databases (the model picks the entries and the
 * grams, the numbers come from the databases).
 */
export async function estimateItems(items: EstimateItem[], context: string[] = []): Promise<EstimateOutcome> {
  const estimates: (Estimate | null)[] = items.map((i) => (isZeroKcal(i) ? zeroEstimate(i) : null));
  const pending = items.map((item, index) => ({ item, index })).filter((_, i) => !estimates[i]);

  if (pending.length === 0) return { estimates: estimates as Estimate[], source: "rules" };

  if (!process.env.OPENAI_API_KEY) {
    for (const { item, index } of pending)
      estimates[index] = {
        gramsEstimate: null,
        kcal: placeholderKcal(item.name),
        proteinG: null,
        carbsG: null,
        fatG: null,
        basis: "placeholder (no OpenAI key)",
        foodRefs: [],
      };
    return { estimates: estimates as Estimate[], source: "stub" };
  }

  // Items answered in code still tell the model what else is in the meal.
  const known = items.filter((_, i) => estimates[i]).map(describeItem);
  const res = await llmMatch(pending.map((p) => p.item), [...context, ...known]);
  const lang = detectLanguage(items.map((i) => i.name).join(" "));
  let matched = 0;
  let asked = 0;
  pending.forEach(({ index }, i) => {
    const e = estimateFromMatch(res.matches[i], lang);
    if (e.foodRefs.length) matched++;
    if (e.confirm) asked++;
    estimates[index] = e;
  });
  return {
    estimates: estimates as Estimate[],
    source: "databases",
    log: { model: res.model, latencyMs: res.latencyMs, inputTokens: res.inputTokens, outputTokens: res.outputTokens, sent: pending.length, matched, asked },
  };
}
