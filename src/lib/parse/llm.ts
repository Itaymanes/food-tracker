import "server-only";
import { z } from "zod";
import { chatJson, LlmError } from "@/lib/llm/openai";
import { PREPARATIONS, type MealItem, type ProductLabel } from "@/lib/meal";
import { amountFromAnswer, isNoneAnswer } from "@/lib/rows";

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
const ITEM_SCHEMA = PARSE_SCHEMA.properties.items.items;
const PHOTO_SCHEMA = {
  ...PARSE_SCHEMA,
  required: ["photo_foods", ...PARSE_SCHEMA.required],
  properties: {
    photo_foods: {
      type: "array",
      items: { type: "string" },
      description: "Everything visible in the photo (foods, drinks, packages, nutrition tables, barcodes), before reading the note",
    },
    items: {
      ...PARSE_SCHEMA.properties.items,
      items: {
        ...ITEM_SCHEMA,
        required: [...ITEM_SCHEMA.required, "label", "barcode"],
        properties: {
          ...ITEM_SCHEMA.properties,
          label: {
            anyOf: [
              { type: "null" },
              {
                type: "object",
                additionalProperties: false,
                required: ["product", "kcal_100g", "protein_100g", "carbs_100g", "fat_100g", "serving_g"],
                properties: {
                  product: { type: "string", description: "Product name and brand as printed" },
                  kcal_100g: { type: "number" },
                  protein_100g: nullable("number"),
                  carbs_100g: nullable("number"),
                  fat_100g: nullable("number"),
                  serving_g: { ...nullable("number"), description: "Grams or ml in one serving, if printed" },
                },
              },
            ],
          },
          barcode: { ...nullable("string"), description: "All digits printed under the barcode, or null" },
        },
      },
    },
    notes: PARSE_SCHEMA.properties.notes,
  },
};

/** Added to the system prompt when a photo is sent. */
export const PHOTO_RULES = `
A photo is attached. The photo and the person's note (if any) describe the same meal: use both, and assume the note is about the photo.
First fill photo_foods with everything you see. Then decide what the photo shows:
1. Food or drinks: list every food and drink, with amounts estimated from the portion (plate and cutlery size, slices, cups). A dish you recognize is broken into its ingredients by the rules above, using what you see (sauce color and shine, cheese, fried pieces, nuts) to choose the recipe and amounts. Unless the note gives the amount, ask about it so the person can confirm: "About how much <food>?" with your estimate first and 2-3 nearby amounts. These amount questions don't count toward the 3-question limit. Each option is only an amount with its unit ("1 slice", "2 slices", "150 g", "1 cup").
   With a note as well: change the amounts or kinds it mentions, add foods it mentions that the photo doesn't show, and remove only foods it says were not eaten. Every other food in the photo stays.
2. A nutrition facts table (on a package or alone): one item for the product. Fill label with the values per 100 g (or 100 ml) as printed; if only per serving is printed, convert to per 100 g with the serving size; if only kJ is printed, kcal = kJ / 4.184. serving_g when a serving size is printed. Name the item after the product (from the package or the note; otherwise a short description). Amount: from the note when it says how much was eaten, in g, ml or servings; otherwise 1 serving (unit "serving") if a serving is printed, else 100 g, and ask "How much did you eat?" with options like "1 serving", "2 servings", "50 g", "100 g". In notes, say in one or two sentences what the label shows: kcal, protein, carbs and fat per 100 g, and the serving size.
3. A barcode, even alone with no product in view: always one item for the product, with all the digits printed under the bars in barcode (null if you can't read every digit). The product will be looked up by it; the note says how much was eaten. Name the item after the product if the package shows it. Amount as in 2.
4. Nothing to eat or drink and no barcode or nutrition table (a street, an animal, a person, a document) or too unclear to tell: return no items, and in notes say briefly that the photo couldn't be understood as food or drink, and suggest a clearer photo or typing what was eaten.
Only items with a nutrition table in the photo get a label; for all others label is null. barcode is null unless a barcode is visible.`;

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
      label: z
        .object({
          product: z.string(),
          kcal_100g: z.number(),
          protein_100g: z.number().nullable(),
          carbs_100g: z.number().nullable(),
          fat_100g: z.number().nullable(),
          serving_g: z.number().nullable(),
        })
        .nullable()
        .optional(),
      barcode: z.string().nullable().optional(),
    }),
  ),
  notes: z.string().nullable(),
  photo_foods: z.array(z.string()).optional(),
});

export const PARSE_SYSTEM_PROMPT = `You turn a person's free-text description of what they ate or drank into a list of separate ingredients.

Language: the user message says which language to use. Write every text field (name, unit, part_of, question, options, notes) in that language. name_en is always English.

Rules:
- One item per ingredient. When the text says what a dish is made of, list those ingredients with part_of set to the dish ("salad of 5 tomatoes, 3 cucumbers" -> tomato and cucumber, part_of "salad"; "omelette of 2 eggs" -> 2 eggs, preparation fried, part_of "omelette"). Never add a separate item for the dish itself when its ingredients are listed.
- Named dishes whose ingredients are not given: use what you know about how the dish is usually made and break it into its usual ingredients for the portion eaten, each with part_of set to the dish name and an amount in g, ml, tbsp or tsp. This matters most for dishes whose calories depend on hidden fat, sugar and sauce that change from kitchen to kitchen: noodle and pasta dishes, stir-fries, curries, stews, shakshuka, rice dishes, salads with dressing, sandwiches, wraps and bowls with fillings, home desserts. Include every calorie-dense ingredient the usual recipe has (cooking oil, butter, cream, coconut milk or cream, sugar, nuts, cheese, sauces), with realistic amounts for one portion (a restaurant portion when it says it was from a restaurant or takeaway, otherwise a home portion). Do not list seasonings with few calories: salt, pepper, spices, herbs, lime or lemon juice, garlic, ginger, curry paste, chili paste, vinegar, soy sauce under 1 tbsp. Every ingredient of a dish broken down, the main one too (pasta, rice, noodles), has its amount in g or ml (tbsp or tsp for small amounts), never "portion", "serving" or "cup". A sauce is not one item: list what it is made of (cream sauce -> cream, butter, parmesan; curry sauce -> coconut milk, oil, onion, curry paste; tomato sauce -> tomatoes, oil, onion). Restaurant and takeaway dishes use more oil, sugar and sauce than home cooking; use the amounts a typical restaurant uses.
  Examples: "pad thai" -> rice noodles 200 g cooked, oil 2 tbsp, egg 1, chicken 100 g, peanuts 15 g, sugar 1 tbsp, tamarind sauce 1 tbsp, fish sauce 1 tbsp, bean sprouts 50 g, all part_of "pad thai". "shakshuka" -> eggs 2, crushed tomatoes 200 g, onion 50 g, pepper 50 g, oil 2 tbsp, all part_of "shakshuka".
- Keep as one item: single foods (an apple, a slice of bread, rice, yogurt), baked goods and products (croissant, burekas, pizza slice, cookies, a packaged snack), and dishes that are standard in the nutrition tables and made about the same way everywhere (schnitzel, falafel, hummus, mashed potatoes).
- Additions are their own items: milk or sugar in coffee or tea, butter or spread on bread, dressing or oil on a salad. Use part_of for what they were added to. What they were added to is listed too when it is a food or drink of its own (coffee with milk -> coffee and milk; bread with butter -> bread and butter), but not when it is just the dish's name (salad).
- Never add foods the person did not eat. The usual ingredients of a dish they named are not new foods: list them as above.
- quantity: the number written; "a"/"an"/"one" or a unit word without a number means 1. Use null only when no amount is implied at all.
- unit: the measure as written (cup, tbsp, tsp, g, ml, slice, can, bowl). null when the quantity counts whole items (5 tomatoes).
- preparation: fresh for raw fruit, vegetables, salads, drinks, plain dairy, and oils or spreads used as they are; fried, deep_fried, cooked, baked or grilled when stated or obvious from the food (schnitzel is fried, toast and bread are baked, rice is cooked); unknown when it matters for calories but is not clear.
- variant: the specific kind when stated or needed to know the calories (olive oil, cherry tomato, whole milk, zero sugar); null otherwise. Do not repeat the name.
- Ask a question only when the answer changes calories a lot: how much oil or fat, fried or not, amount when none is given for a calorie-dense item (oil, butter, tahini, hummus, rice, pasta, meat), sugar in a drink, type of milk. At most 3 questions per meal, and never the same question on two items (ask it on the item it is about, e.g. on the milk, not on the coffee). A fried food whose fat isn't named (fried eggs, fried fish) gets a question on what it was fried in (e.g. oil / butter / no fat). Give 2-4 short options, most likely first. Never ask which kind of oil (olive, canola, sunflower, peanut...): all oils have about the same calories, so ask how much oil instead. No question for water, plain vegetables or fruit, or anything already specified.
- For a dish you broke down, spend the questions on what changes its calories the most and the person can easily know: whether a rich ingredient was in it at all (coconut cream in pad thai or curry, cream in a pasta sauce, cheese, mayonnaise), how oily or sweet it was, and the portion size. Ask on the ingredient the question is about. When the options are amounts, write each option as only an amount with its unit, most likely first ("2 tbsp", "1 tbsp", "4 tbsp"); when asking whether something was in the dish at all, give amounts plus a last option meaning none, written as a single word ("No" / "לא"). Ask about the portion on the dish's main ingredient (noodles, pasta, rice). The limit of 3 questions per meal still holds.
- When you ask, still fill the fields with the most likely answer. The quantity is never 0: when asking whether something was in a dish at all, put the usual amount, and the person can answer "No".
- confidence: 0.9 or more when written clearly; lower when you guessed the amount, kind or preparation, and 0.6 or less for ingredients assumed from a usual recipe.
- lookup_en: how the food as eaten is named in the USDA database: main food first, then kind and state, comma-separated. Meat and fish always with the cut, using the usual one for the dish when not said (chicken in a stir-fry or curry: "Chicken, breast, meat only, cooked"; ground beef: "Beef, ground, 85% lean, cooked"). Examples: "Tomatoes, red, raw", "Oil, olive", "Milk, whole, 3.25%", "Egg, whole, fried", "Chicken, breast, breaded, fried", "Bread, pita, white", "Rice, white, cooked", "Hummus".
- lookup_he: the same food as named in the Israeli Ministry of Health table, in Hebrew. Examples: "עגבניה טריה", "שמן זית", "חלב פרה 3% שומן", "ביצה מטוגנת", "שניצל עוף", "פיתה", "אורז לבן מבושל", "סלט חומוס". Use the most likely kind (regular milk, white pita) when none is given.
- notes: one short sentence about important assumptions (e.g. medium-size tomatoes; for a dish broken down, that a usual recipe and portion were assumed), or null.`;

export type ParseResult = {
  items: MealItem[];
  notes: string | null;
  /** With a photo: everything the model saw in it. */
  photoFoods: string[];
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

/**
 * `image`: an optional photo (data URL) of food, a nutrition label or a barcode; the text is
 * a note about it. `barcode`: digits the phone already read from the photo, if any.
 * `myDishes`: this person's own versions of dishes named in the text (see dishes.ts).
 */
export async function llmParse(text: string, image?: string, barcode?: string, myDishes: string[] = []): Promise<ParseResult> {
  const language = text
    ? detectLanguage(text) === "he" ? "Hebrew" : "English"
    : image
      ? "the language of the text printed in the photo, or Hebrew if there is none; use that one language for every text field, including options and units"
      : "English";
  const what = image
    ? [
        "The photo shows what I ate.",
        barcode ? `The phone's barcode scanner read this barcode in the photo: ${barcode}.` : "",
        text ? `My note about it:\n${text}` : "",
      ].filter(Boolean).join("\n")
    : `What I ate:\n${text}`;
  const mine = myDishes.length
    ? `\n\nHow I made these dishes the last time I logged them (my own amounts and answers). Use this instead of a usual recipe, scaled if I ate a different amount now, and don't ask again what it already settles:\n${myDishes.map((d) => `- ${d}`).join("\n")}`
    : "";
  const res = await chatJson<unknown>({
    model: parseModel(),
    system: image ? PARSE_SYSTEM_PROMPT + PHOTO_RULES : PARSE_SYSTEM_PROMPT,
    user: { text: `Write all text fields in ${language}.\n\n${what}${mine}`, images: image ? [image] : [] },
    schemaName: "meal_items",
    schema: image ? PHOTO_SCHEMA : PARSE_SCHEMA,
    // "none" is about twice as fast and as accurate on the eval set (scripts/eval-parse.mts).
    // Photos need a little reasoning to combine what's seen with the note.
    reasoningEffort: image ? process.env.LLM_REASONING_PHOTO || "low" : process.env.LLM_REASONING_PARSE || "none",
    timeoutMs: image ? 40_000 : 20_000,
  });
  const parsed = responseSchema.safeParse(res.data);
  if (!parsed.success) throw new LlmError("OpenAI response did not match the schema");
  return { ...res, items: toMealItems(parsed.data.items), notes: parsed.data.notes, photoFoods: parsed.data.photo_foods ?? [] };
}

/** Maps the model's snake_case items to MealItem. Calories come later, from the estimate step. */
export function toMealItems(items: z.infer<typeof responseSchema>["items"]): MealItem[] {
  return items.map(consistentAmount).map((i) => ({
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
    label: toLabel(i.label, i.barcode),
    barcode: i.barcode && /^\d{8,14}$/.test(i.barcode.replace(/\D/g, "")) ? i.barcode.replace(/\D/g, "") : null,
    kcal: null,
    basis: null,
  }));
}

/**
 * An amount question's first option is the most likely amount. When the amount filled in is
 * none of the options (the model wrote "1 g" but asks "200 g / 150 g / 250 g"), use that one.
 */
export function consistentAmount<T extends { name: string; quantity: number | null; unit: string | null; question: { options: string[] } | null }>(i: T): T {
  // "No" (it wasn't in the dish) is not an amount; the others must all be.
  const amounts = i.question?.options.filter((o) => !isNoneAnswer(o)).map((o) => amountFromAnswer(o, i.name)) ?? [];
  if (!amounts.length || amounts.some((a) => !a)) return i;
  const same = (u: string | null) => (u ?? "").trim().toLowerCase();
  if (amounts.some((a) => a!.quantity === i.quantity && same(a!.unit) === same(i.unit))) return i;
  return { ...i, quantity: amounts[0]!.quantity, unit: amounts[0]!.unit };
}

/** The label the model read off the photo, if it is plausible (calories per 100 g between 0 and 900). */
function toLabel(l: z.infer<typeof responseSchema>["items"][number]["label"], barcode?: string | null): ProductLabel | null {
  if (!l || !(l.kcal_100g >= 0 && l.kcal_100g <= 900)) return null;
  const g = (v: number | null) => (v !== null && v >= 0 && v <= 100 ? v : null);
  return {
    source: "label",
    product: l.product.trim().slice(0, 300) || "product",
    barcode: barcode && /^\d{8,14}$/.test(barcode) ? barcode : null,
    kcal100: l.kcal_100g,
    protein100: g(l.protein_100g),
    carbs100: g(l.carbs_100g),
    fat100: g(l.fat_100g),
    servingG: l.serving_g && l.serving_g > 0 && l.serving_g <= 5000 ? l.serving_g : null,
  };
}
