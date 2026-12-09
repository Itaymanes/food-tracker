import "server-only";
import type { Estimate, EstimateItem } from "@/lib/meal";
import { detectLanguage } from "@/lib/parse/llm";
import { placeholderKcal } from "@/lib/parse/stub";
import { describeItem, llmMatch } from "./llm";
import { estimateFromMatch } from "./confirm";
import { labelEstimate } from "./label";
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
  // Answered in code: zero-calorie drinks, and packaged products with their own label numbers.
  const estimates: (Estimate | null)[] = items.map((i) =>
    i.label ? labelEstimate(i, i.label) : isZeroKcal(i) ? zeroEstimate(i) : null,
  );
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
  // The matcher sometimes misses a food it has candidates for: ask once more for those.
  const missed = res.matches.map((m, i) => (!m.usda && !m.moh && !m.inIngredients ? i : -1)).filter((i) => i >= 0);
  if (missed.length) {
    const again = await llmMatch(missed.map((i) => pending[i].item), [...context, ...known]).catch(() => null);
    if (again) {
      missed.forEach((i, j) => (res.matches[i] = again.matches[j]));
      res.latencyMs += again.latencyMs;
      res.inputTokens += again.inputTokens;
      res.outputTokens += again.outputTokens;
    }
  }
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
