import "server-only";
import { z } from "zod";
import { chatJson, LlmError } from "@/lib/llm/openai";
import type { Estimate, EstimateItem } from "@/lib/meal";
import { detectLanguage } from "@/lib/parse/llm";

/** The model gives grams and energy density; the app does the multiplication. */
export const ESTIMATE_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["items"],
  properties: {
    items: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["id", "grams", "kcal_per_100g", "note"],
        properties: {
          id: { type: "integer", description: "The id of the input item" },
          grams: { type: "number", description: "Estimated weight of this item as eaten, in grams" },
          kcal_per_100g: { type: "number", description: "kcal per 100 g of this item as prepared" },
          note: { type: "string", description: "Very short: the amount and its weight, e.g. \"1 tbsp olive oil ≈ 13.5 g\"" },
        },
      },
    },
  },
} as const;

const responseSchema = z.object({
  items: z.array(
    z.object({
      id: z.number().int(),
      grams: z.number().nonnegative(),
      kcal_per_100g: z.number().nonnegative().max(900),
      note: z.string(),
    }),
  ),
});

export const ESTIMATE_SYSTEM_PROMPT = `You estimate the calories of each item in a meal, like a careful dietitian.

For each input item return:
- grams: the weight as eaten. Use the quantity and unit; for a count of whole items use a typical medium size (medium tomato ≈ 120 g, cucumber ≈ 200 g, onion ≈ 110 g, egg ≈ 50 g, slice of bread ≈ 30 g). Standard measures: cup ≈ 240 ml, tbsp ≈ 15 ml (oil ≈ 13.5 g), tsp ≈ 5 ml. With no quantity, use one typical portion (milk in coffee or tea ≈ 60 ml, sugar ≈ 1 tsp, a plate of hummus ≈ 200 g).
- kcal_per_100g: energy density of the item as prepared, from standard food composition tables (USDA style). Use the variant (olive oil, whole milk, cherry tomato) and the preparation.
  - fried / deep_fried: include the oil the food absorbs, unless the same meal lists the frying oil or fat as its own item; then use the plain food so the oil is not counted twice.
  - cooked rice, pasta, legumes: values for the cooked food.
- Never count the same food twice. When an item is a dish and other items are listed as part of it (e.g. "omelette" plus "2 eggs, part of omelette"), the dish item stands only for what is not listed separately: usually the cooking fat (about 1 tsp oil ≈ 4.5 g), or 0 g if nothing is missing.
- note: a very short phrase in the requested language: the amount and its weight ("1 tbsp olive oil ≈ 13.5 g", "5 medium tomatoes ≈ 600 g"). No calorie numbers.

Return exactly one result per item to estimate, with the same id. Other items of the meal may be listed for context (e.g. the frying oil, or the dish an ingredient belongs to); use them to avoid double counting but do not return them.`;

export type EstimateResult = {
  estimates: Estimate[];
  model: string;
  latencyMs: number;
  inputTokens: number;
  outputTokens: number;
};

export function estimateModel(): string {
  return process.env.LLM_MODEL_ESTIMATE || "gpt-5.4-mini";
}

/** One line per item, e.g. "1 tbsp olive oil [preparation: fresh] [part of: salad]". */
export function describeItem(item: EstimateItem): string {
  const parts = [
    item.quantity ?? "",
    item.unit ?? "",
    item.name,
    item.nameEn && item.nameEn !== item.name ? `(${item.nameEn})` : "",
    item.variant ? `[kind: ${item.variant}]` : "",
    item.preparation ? `[preparation: ${item.preparation}]` : "",
    item.partOf ? `[part of: ${item.partOf}]` : "",
  ];
  return parts.filter((p) => p !== "").join(" ");
}

/** Builds the line shown under an item, e.g. "1 tbsp olive oil ≈ 13.5 g · 884 kcal/100 g". */
export function basisText(note: string, grams: number, kcalPer100g: number, language: "he" | "en" = "en"): string {
  const g = grams >= 10 ? Math.round(grams) : Math.round(grams * 10) / 10;
  const he = language === "he";
  const trimmed = note.trim();
  const amount = trimmed && /\d/.test(trimmed) ? trimmed : `${trimmed ? trimmed + " " : ""}≈ ${g} ${he ? "גרם" : "g"}`;
  const density = Math.round(kcalPer100g);
  // Hebrew text stays all-Hebrew so the line reads right-to-left in one direction.
  return `${amount} · ${he ? `${density} קק״ל ל־100 גרם` : `${density} kcal/100 g`}`;
}

export async function llmEstimate(items: EstimateItem[], context: string[] = []): Promise<EstimateResult> {
  const sample = items.map((i) => i.name).join(" ");
  const lang = detectLanguage(sample);
  const language = lang === "he" ? "Hebrew" : "English";
  const res = await chatJson<unknown>({
    model: estimateModel(),
    system: ESTIMATE_SYSTEM_PROMPT,
    user:
      `Write the notes in ${language}.\n\nItems to estimate:\n${items.map((item, id) => `id ${id}: ${describeItem(item)}`).join("\n")}` +
      (context.length ? `\n\nOther items in the same meal (context only, do not estimate):\n${context.join("\n")}` : ""),
    schemaName: "calorie_estimates",
    schema: ESTIMATE_SCHEMA,
    reasoningEffort: process.env.LLM_REASONING_ESTIMATE || "low",
  });
  const parsed = responseSchema.safeParse(res.data);
  if (!parsed.success) throw new LlmError("OpenAI estimate did not match the schema");

  const byId = new Map(parsed.data.items.map((e) => [e.id, e]));
  const estimates = items.map((_, id) => {
    const e = byId.get(id);
    if (!e) throw new LlmError(`OpenAI estimate is missing item ${id}`);
    const kcal = Math.round((e.grams * e.kcal_per_100g) / 100);
    return {
      gramsEstimate: Math.round(e.grams * 10) / 10,
      kcal,
      basis: basisText(e.note, e.grams, e.kcal_per_100g, lang),
    };
  });
  return { ...res, estimates };
}
