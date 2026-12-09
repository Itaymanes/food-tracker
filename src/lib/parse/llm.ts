import "server-only";
import { z } from "zod";
import { chatJson, LlmError } from "@/lib/llm/openai";
import { PREPARATIONS, type MealItem } from "@/lib/meal";

const nullable = (type: string | string[]) => ({ type: [...([] as string[]).concat(type), "null"] });

/** JSON schema sent to OpenAI (strict mode: every field required, nullable where optional). */
export const PARSE_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["items", "notes"],
  properties: {
    items: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: [
          "name", "name_en", "quantity", "unit", "preparation", "variant", "part_of", "lookup_en", "lookup_he", "confidence", "question",
        ],
        properties: {
          name: { type: "string", description: "Ingredient name in the language of the input" },
          name_en: { type: "string", description: "Short English name, singular" },
          quantity: nullable("number"),
          unit: { ...nullable("string"), description: "Unit in the input's language, or null for a count of whole items" },
          preparation: { type: "string", enum: [...PREPARATIONS] },
          variant: { ...nullable("string"), description: "Kind or type, e.g. olive oil, cherry tomato, whole milk" },
          part_of: { ...nullable("string"), description: "Dish this ingredient belongs to, in the input's language" },
          lookup_en: { type: "string", description: "USDA-style food name: main food first, then kind and state" },
          lookup_he: { type: "string", description: "Hebrew food name as in the Israeli Ministry of Health table" },
          confidence: { type: "number", description: "0..1, how sure you are about this item as written" },
          question: {
            anyOf: [
              { type: "null" },
              {
                type: "object",
                additionalProperties: false,
                required: ["text", "options"],
                properties: {
                  text: { type: "string", description: "Short question in the input's language" },
                  options: { type: "array", items: { type: "string" } },
                },
              },
            ],
          },
        },
      },
    },
    notes: { ...nullable("string"), description: "Assumptions, in the input's language; null if none" },
  },
} as const;

/**
 * With a photo: the same, plus photo_foods written first, so the model lists everything in
 * the photo before applying the note (without it, a note often made it drop foods it saw).
 */
const PHOTO_SCHEMA = {
  ...PARSE_SCHEMA,
  required: ["photo_foods", ...PARSE_SCHEMA.required],
  properties: {
    photo_foods: { type: "array", items: { type: "string" }, description: "Every food and drink visible in the photo, before reading the note" },
    ...PARSE_SCHEMA.properties,
  },
};

const responseSchema = z.object({
  items: z.array(
    z.object({
      name: z.string().min(1),
      name_en: z.string(),
      quantity: z.number().nullable(),
      unit: z.string().nullable(),
      preparation: z.enum(PREPARATIONS),
      variant: z.string().nullable(),
      part_of: z.string().nullable(),
      lookup_en: z.string(),
      lookup_he: z.string(),
      confidence: z.number(),
      question: z.object({ text: z.string(), options: z.array(z.string()) }).nullable(),
    }),
  ),
  notes: z.string().nullable(),
  photo_foods: z.array(z.string()).optional(),
});

export const PARSE_SYSTEM_PROMPT = `You turn a person's free-text description of what they ate or drank into a list of separate ingredients.

Language: the user message says which language to use. Write every text field (name, unit, part_of, question, options, notes) in that language. name_en is always English.

Rules:
- One item per ingredient. When the text says what a dish is made of, list those ingredients with part_of set to the dish ("salad of 5 tomatoes, 3 cucumbers" -> tomato and cucumber, part_of "salad"; "omelette of 2 eggs" -> 2 eggs, preparation fried, part_of "omelette"). Never add a separate item for the dish itself when its ingredients are listed. Keep a dish as one item when its ingredients are not given ("a slice of pizza", "schnitzel").
- From a photo: list the foods you can see, with amounts estimated from the portion size, and ask about what a photo can't show when it matters for calories (oil or butter used, sugar in a drink, type of milk). With a note as well: first list every food in the photo, then apply the note: change the amounts or kinds it mentions, add foods it mentions that the photo doesn't show, and remove only foods it says were not eaten. Every other food in the photo stays.
- Additions are their own items: milk or sugar in coffee or tea, butter or spread on bread, dressing or oil on a salad. Use part_of for what they were added to. What they were added to is listed too when it is a food or drink of its own (coffee with milk -> coffee and milk; bread with butter -> bread and butter), but not when it is just the dish's name (salad).
- Never add ingredients that are not in the text.
- quantity: the number written; "a"/"an"/"one" or a unit word without a number means 1. Use null only when no amount is implied at all.
- unit: the measure as written (cup, tbsp, tsp, g, ml, slice, can, bowl). null when the quantity counts whole items (5 tomatoes).
- preparation: fresh for raw fruit, vegetables, salads, drinks, plain dairy, and oils or spreads used as they are; fried, deep_fried, cooked, baked or grilled when stated or obvious from the food (schnitzel is fried, toast and bread are baked, rice is cooked); unknown when it matters for calories but is not clear.
- variant: the specific kind when stated or needed to know the calories (olive oil, cherry tomato, whole milk, zero sugar); null otherwise. Do not repeat the name.
- Ask a question only when the answer changes calories a lot: type of oil or fat, fried or not, amount when none is given for a calorie-dense item (oil, butter, tahini, hummus, rice, pasta, meat), sugar in a drink, type of milk. At most 3 questions per meal, and never the same question on two items (ask it on the item it is about, e.g. on the milk, not on the coffee). A fried food whose fat isn't named (fried eggs, fried fish) gets a question on what it was fried in (e.g. oil / butter / no fat). Give 2-4 short options, most likely first. No question for water, plain vegetables or fruit, or anything already specified.
- When you ask, still fill the fields with the most likely answer.
- confidence: 0.9 or more when written clearly; lower when you guessed the amount, kind or preparation.
- lookup_en: how the food as eaten is named in the USDA database: main food first, then kind and state, comma-separated. Examples: "Tomatoes, red, raw", "Oil, olive", "Milk, whole, 3.25%", "Egg, whole, fried", "Chicken, breast, breaded, fried", "Bread, pita, white", "Rice, white, cooked", "Hummus".
- lookup_he: the same food as named in the Israeli Ministry of Health table, in Hebrew. Examples: "עגבניה טריה", "שמן זית", "חלב פרה 3% שומן", "ביצה מטוגנת", "שניצל עוף", "פיתה", "אורז לבן מבושל", "סלט חומוס". Use the most likely kind (regular milk, white pita) when none is given.
- notes: one short sentence about important assumptions (e.g. medium-size tomatoes), or null.`;

export type ParseResult = {
  items: MealItem[];
  notes: string | null;
  model: string;
  latencyMs: number;
  inputTokens: number;
  outputTokens: number;
};

export function parseModel(): string {
  return process.env.LLM_MODEL_PARSE || "gpt-5.4-mini";
}

/** "he" when most letters are Hebrew, else "en". Decided in code so the model doesn't have to. */
export function detectLanguage(text: string): "he" | "en" {
  const hebrew = (text.match(/[\u0590-\u05FF]/g) ?? []).length;
  const latin = (text.match(/[A-Za-z]/g) ?? []).length;
  return hebrew >= latin && hebrew > 0 ? "he" : "en";
}

/** `image`: an optional photo of the meal (data URL); the text then adds to or corrects it. */
export async function llmParse(text: string, image?: string): Promise<ParseResult> {
  const language = detectLanguage(text) === "he" ? "Hebrew" : "English";
  const what = image
    ? `The photo shows what I ate.${text ? ` My note about it:\n${text}` : ""}`
    : `What I ate:\n${text}`;
  const res = await chatJson<unknown>({
    model: parseModel(),
    system: PARSE_SYSTEM_PROMPT,
    user: { text: `Write all text fields in ${language}.\n\n${what}`, images: image ? [image] : [] },
    schemaName: "meal_items",
    schema: image ? PHOTO_SCHEMA : PARSE_SCHEMA,
    // "none" is about twice as fast and as accurate on the eval set (scripts/eval-parse.mts).
    // Photos need a little reasoning to combine what's seen with the note.
    reasoningEffort: image ? process.env.LLM_REASONING_PHOTO || "low" : process.env.LLM_REASONING_PARSE || "none",
    timeoutMs: image ? 40_000 : 20_000,
  });
  const parsed = responseSchema.safeParse(res.data);
  if (!parsed.success) throw new LlmError("OpenAI response did not match the schema");
  return { ...res, items: toMealItems(parsed.data.items), notes: parsed.data.notes };
}

/** Maps the model's snake_case items to MealItem. Calories come later, from the estimate step. */
export function toMealItems(items: z.infer<typeof responseSchema>["items"]): MealItem[] {
  return items.map((i) => ({
    name: i.name.trim(),
    nameEn: i.name_en.trim() || null,
    quantity: i.quantity,
    unit: i.unit,
    preparation: i.preparation,
    variant: i.variant,
    partOf: i.part_of,
    lookupEn: i.lookup_en.trim() || null,
    lookupHe: i.lookup_he.trim() || null,
    confidence: Math.min(1, Math.max(0, i.confidence)),
    question: i.question && i.question.text.trim() ? { text: i.question.text, options: i.question.options.slice(0, 8) } : null,
    kcal: null,
    basis: null,
  }));
}
