import "server-only";
import { z } from "zod";
import { foodById, searchFoods, type Food, type Lookup } from "@/lib/foods";
import { chatJson, LlmError } from "@/lib/llm/openai";
import type { EstimateItem } from "@/lib/meal";
import { detectLanguage } from "@/lib/parse/llm";

/**
 * Step B. The model does two things only: it converts the amount to grams, and it picks
 * which database entries describe the food. It never produces nutrition numbers; those
 * come from USDA FoodData Central and the Israeli Ministry of Health tables.
 */

export const MATCH_SYSTEM_PROMPT = `You link each item of a meal to entries in two official nutrition databases, and convert its amount to grams. You never state calories or nutrients: they come from the databases.

For each item return:
- grams: the weight as eaten. Use the quantity and unit; for a count of whole items use a typical medium size (medium tomato ≈ 120 g, cucumber ≈ 200 g, onion ≈ 110 g, egg ≈ 50 g, slice of bread ≈ 30 g, pita ≈ 90 g). Measures: cup ≈ 240 ml, tbsp ≈ 15 ml (oil ≈ 13.5 g), tsp ≈ 5 ml. With no quantity, one typical portion (milk in coffee ≈ 60 ml, a plate of hummus ≈ 200 g).
- usda / moh: the id of the candidate from that database that is the same food in the same state as eaten, or null.
  - Same state: raw vs cooked vs fried, whole vs juice, dry vs cooked rice and pasta, with or without skin.
  - Prefer a plain, generic entry over brands, restaurant items or mixed dishes, unless the item names them.
  - Fried food: if the frying oil is listed as its own item in the meal, prefer an entry without added fat; otherwise one that includes it.
  - null when no candidate is that food. A wrong match is worse than none.
- note: a very short phrase in the requested language with the amount and its weight ("1 tbsp olive oil ≈ 13.5 g", "5 medium tomatoes ≈ 600 g"). No calorie numbers.

An item marked [dish: its ingredients are listed as separate items] stands only for what is not listed: usually the cooking fat (≈ 4.5 g of oil, link an oil entry), or 0 grams with null links if nothing is missing. Set in_ingredients to true only in that last case. Every other item, including an ingredient that is part of a dish, is linked to its own food (2 eggs part of an omelette -> fried egg entries, never oil).

- sure: false when the words could mean foods that differ by 50 kcal or more for this amount and the item doesn't say which (a "plate of hummus": plain hummus or hummus salad with tahini and oil; "cheese": white 5% or yellow 28%; "schnitzel": fried or baked). true when it is clear.
- alternatives: when sure is false, up to 3 other candidate ids that could be what the person meant; otherwise an empty list.
- When the user answered a question about an item, follow the answer (the kind of food, how it was made, or the amount).
- An item marked [chosen by the user] has its food fixed: link the given entries, only work out the grams, and set sure to true.`;

const PREP_WORDS: Record<string, string> = {
  fried: "fried",
  deep_fried: "fried",
  cooked: "cooked",
  baked: "baked",
  grilled: "grilled",
};
const HEBREW = /[֐-׿]/;

/**
 * Search phrases for one item: the parser's database-style terms when it has them
 * (they are dropped when the user renames the item), and the item's own words.
 */
export function lookupPhrases(item: EstimateItem): Lookup[] {
  const parts = [item.nameEn, item.name, item.variant, item.answer?.choice].filter((p): p is string => Boolean(p && p.trim()));
  const en = [...new Set(parts.filter((p) => !HEBREW.test(p)))].join(" ");
  const he = [...new Set(parts.filter((p) => HEBREW.test(p)))].join(" ");
  const prep = item.preparation ? PREP_WORDS[item.preparation] : undefined;
  const own = { en: prep ? `${en} ${prep}`.trim() : en, he };
  return item.lookupEn || item.lookupHe ? [{ en: item.lookupEn, he: item.lookupHe }, own] : [own];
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
    item.answer ? `[asked "${item.answer.question}", the user answered "${item.answer.choice}"]` : "",
  ];
  return parts.filter((p) => p !== "").join(" ");
}

export type Match = {
  grams: number;
  usda: Food | null;
  moh: Food | null;
  note: string;
  sure: boolean;
  alternatives: Food[];
  /** A dish counted through its listed ingredients (0 g on purpose). */
  inIngredients: boolean;
};

export type MatchResult = {
  matches: Match[];
  model: string;
  latencyMs: number;
  inputTokens: number;
  outputTokens: number;
};

export function matchModel(): string {
  return process.env.LLM_MODEL_ESTIMATE || "gpt-5.4-mini";
}

const CANDIDATES = 8;
const OIL_LOOKUPS: Lookup[] = [
  { en: "Oil, canola", he: "שמן קנולה" },
  { en: "Oil, olive", he: "שמן זית" },
  { en: "Oil, soybean", he: "שמן סויה" },
];

type Candidates = { usda: Food[]; moh: Food[] };

function isDish(item: EstimateItem, others: string): boolean {
  return !item.partOf && others.includes(`[part of: ${item.name}]`);
}

function findCandidates(item: EstimateItem, others: string): Candidates {
  // The user picked the food: offer only that.
  if (item.foodIds?.length) {
    const pinned = item.foodIds.map(foodById).filter((f): f is Food => Boolean(f));
    if (pinned.length) return { usda: pinned.filter((f) => f.source === "usda"), moh: pinned.filter((f) => f.source === "moh") };
  }
  const q = lookupPhrases(item);
  const found = { usda: searchFoods(q, "usda", CANDIDATES), moh: searchFoods(q, "moh", CANDIDATES) };
  // A dish whose ingredients are listed separately stands for its cooking oil.
  if (isDish(item, others)) {
    for (const source of ["usda", "moh"] as const)
      for (const oil of searchFoods(OIL_LOOKUPS, source, 3))
        if (!found[source].some((f) => f.id === oil.id)) found[source].push(oil);
  }
  return found;
}

export async function llmMatch(items: EstimateItem[], context: string[] = []): Promise<MatchResult> {
  const others = [...items.map(describeItem), ...context].join("\n");
  const candidates = items.map((item) => findCandidates(item, others));
  const byId = new Map(candidates.flatMap((c) => [...c.usda, ...c.moh]).map((f) => [f.id, f]));
  const usdaIds = [...new Set(candidates.flatMap((c) => c.usda.map((f) => f.id)))];
  const mohIds = [...new Set(candidates.flatMap((c) => c.moh.map((f) => f.id)))];
  const allIds = [...usdaIds, ...mohIds];

  // Ids are enums, so the model can only pick a real candidate (or null).
  const idField = (ids: string[]) => (ids.length ? { anyOf: [{ type: "string", enum: ids }, { type: "null" }] } : { type: "null" });
  const schema = {
    type: "object",
    additionalProperties: false,
    required: ["items"],
    properties: {
      items: {
        type: "array",
        items: {
          type: "object",
          additionalProperties: false,
          required: ["id", "grams", "usda", "moh", "note", "sure", "alternatives", "in_ingredients"],
          properties: {
            id: { type: "integer" },
            grams: { type: "number" },
            usda: idField(usdaIds),
            moh: idField(mohIds),
            note: { type: "string" },
            sure: { type: "boolean" },
            alternatives: { type: "array", items: allIds.length ? { type: "string", enum: allIds } : { type: "string" } },
            in_ingredients: { type: "boolean" },
          },
        },
      },
    },
  };

  const lang = detectLanguage(items.map((i) => i.name).join(" "));
  const list = items
    .map((item, id) => {
      const c = candidates[id];
      const usda = c.usda.map((f) => `    ${f.id}  ${f.nameEn}`).join("\n") || "    (none)";
      const moh = c.moh.map((f) => `    ${f.id}  ${f.nameEn} / ${f.nameHe ?? ""}`).join("\n") || "    (none)";
      const chosen =
        (item.foodIds?.length ? " [chosen by the user]" : "") +
        (isDish(item, others) ? " [dish: its ingredients are listed as separate items]" : "");
      return `id ${id}: ${describeItem(item)}${chosen}\n  USDA candidates:\n${usda}\n  Ministry of Health candidates:\n${moh}`;
    })
    .join("\n\n");
  const user =
    `Write the notes in ${lang === "he" ? "Hebrew" : "English"}.\n\nItems:\n${list}` +
    (context.length ? `\n\nOther items in the same meal (context only, do not return them):\n${context.join("\n")}` : "");

  const res = await chatJson<unknown>({
    model: matchModel(),
    system: MATCH_SYSTEM_PROMPT,
    user,
    schemaName: "food_matches",
    schema,
    reasoningEffort: process.env.LLM_REASONING_ESTIMATE || "low",
  });

  const parsed = z
    .object({
      items: z.array(
        z.object({
          id: z.number().int(),
          grams: z.number().nonnegative().max(10000),
          usda: z.string().nullable(),
          moh: z.string().nullable(),
          note: z.string(),
          sure: z.boolean(),
          alternatives: z.array(z.string()),
          in_ingredients: z.boolean(),
        }),
      ),
    })
    .safeParse(res.data);
  if (!parsed.success) throw new LlmError("OpenAI match did not match the schema");

  const answers = new Map(parsed.data.items.map((m) => [m.id, m]));
  const matches = items.map((item, id) => {
    const m = answers.get(id);
    if (!m) throw new LlmError(`OpenAI match is missing item ${id}`);
    // Only accept entries that were offered for this item.
    const offered = (fid: string | null) => {
      const f = fid ? byId.get(fid) : undefined;
      return f && candidates[id][f.source].some((c) => c.id === f.id) ? f : null;
    };
    const usda = offered(m.usda);
    const moh = offered(m.moh);
    const pinned = Boolean(item.foodIds?.length);
    const alternatives = pinned
      ? []
      : m.alternatives
          .map(offered)
          .filter((f): f is Food => f !== null && f.id !== usda?.id && f.id !== moh?.id)
          .slice(0, 3);
    return {
      grams: m.grams,
      usda: usda?.source === "usda" ? usda : null,
      moh: moh?.source === "moh" ? moh : null,
      note: m.note.trim(),
      sure: pinned || m.sure,
      alternatives,
      inIngredients: m.in_ingredients && m.grams === 0,
    };
  });
  return { ...res, matches };
}
