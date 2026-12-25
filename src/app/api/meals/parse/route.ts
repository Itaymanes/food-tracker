import { NextResponse } from "next/server";
import { requireEmail } from "@/lib/auth/server";
import { LlmError } from "@/lib/llm/openai";
import { logLlmCall, underRateLimit } from "@/lib/llm-usage";
import { parseRequestSchema, totalKcal } from "@/lib/meal";
import { lookupBarcode } from "@/lib/barcode";
import type { MealItem } from "@/lib/meal";
import { detectLanguage, llmParse } from "@/lib/parse/llm";
import { stubParse } from "@/lib/parse/stub";
import { getOrCreateUser } from "@/lib/meals-repo";
import { traced } from "@/lib/tracing";
import { describeDish } from "@/lib/dishes";
import { findDishesInText } from "@/lib/dishes-repo";

export async function POST(req: Request) {
  const email = await requireEmail();
  if (!email) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  const parsed = parseRequestSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: "invalid input" }, { status: 400 });
  }

  // Without a key (local dev, tests) fall back to the simple splitter.
  if (!process.env.OPENAI_API_KEY) {
    const items = stubParse(parsed.data.text);
    return NextResponse.json({ items, notes: null, totalKcal: totalKcal(items), source: "stub" });
  }

  if (!(await underRateLimit(email))) {
    return NextResponse.json({ error: "Too many requests. Wait a few minutes, or enter the calories yourself." }, { status: 429 });
  }
  const started = Date.now();
  try {
    const { text, image, barcode, draftId } = parsed.data;
    const user = await getOrCreateUser(email);
    // This person's own versions of the dishes they named, so the recipe and answers carry over.
    const myDishes = (await findDishesInText(user.id, text).catch(() => [])).map(describeDish);
    const { result, traceId } = await traced(
      "meal-parse",
      {
        userId: user.id,
        sessionId: draftId,
        // The photo itself is in the generation's input.
        input: { text, photo: Boolean(image), barcode: barcode ?? null, myDishes },
        tags: [image ? "photo" : "text"],
      },
      async () => {
        const result = await llmParse(text, image, barcode, myDishes);
        // If the model listed nothing but did see barcode digits, look those up anyway.
        const seenCode = result.items.length ? undefined : result.photoFoods.join(" ").match(/\b\d{8,14}\b/)?.[0];
        if (image) await addBarcodeProducts(result, barcode ?? seenCode, detectLanguage(text || result.items.map((i) => i.name).join(" ")), text !== "");
        return result;
      },
      (r) => ({ items: r.items, notes: r.notes }),
    );
    await logLlmCall(email, "parse", { ...result, ok: true });
    console.log(
      `[parse] model=${result.model} items=${result.items.length} ms=${result.latencyMs} in=${result.inputTokens} out=${result.outputTokens}`,
    );
    return NextResponse.json({
      items: result.items,
      notes: result.notes,
      totalKcal: totalKcal(result.items),
      source: "llm",
      traceId,
    });
  } catch (e) {
    console.error("[parse] failed:", e instanceof LlmError ? e.message : e);
    await logLlmCall(email, "parse", { model: null, inputTokens: 0, outputTokens: 0, latencyMs: Date.now() - started, ok: false });
    return NextResponse.json({ error: "Couldn't understand the meal right now. Try again." }, { status: 502 });
  }
}

/**
 * Products with a barcode (read by the phone or by the model) are looked up online. A found
 * product gives the item its nutrition, unless the photo's own label already did; the
 * outcome is added to the notes, so the person knows what the barcode turned out to be.
 */
async function addBarcodeProducts(
  result: { items: MealItem[]; notes: string | null },
  phoneBarcode: string | undefined,
  language: "he" | "en",
  /** The person wrote a note: the amount the model took from it stands, and isn't asked again. */
  hasNote: boolean,
) {
  // The phone's reading belongs to the only product in the photo, if the model didn't place it.
  if (phoneBarcode && !result.items.some((i) => i.barcode === phoneBarcode)) {
    const target = result.items.length === 1 ? result.items[0] : result.items.find((i) => i.label && !i.barcode);
    if (target) target.barcode = phoneBarcode;
    else if (result.items.length === 0)
      result.items.push({ name: phoneBarcode, quantity: 1, unit: null, kcal: null, barcode: phoneBarcode });
  }
  const said: string[] = [];
  let identified = 0;
  await Promise.all(
    result.items
      .filter((i) => i.barcode)
      .map(async (item) => {
        const found = await lookupBarcode(item.barcode!, language);
        if (!found) {
          said.push(language === "he" ? `הברקוד ${item.barcode} לא נמצא במאגר המוצרים.` : `Barcode ${item.barcode} wasn't found in the product database.`);
          // A barcode-only item with no name left to go on.
          if (item.name === item.barcode && !item.label) item.name = language === "he" ? "מוצר" : "product";
          return;
        }
        said.push(language === "he" ? `ברקוד ${item.barcode}: ${found.product}.` : `Barcode ${item.barcode}: ${found.product}.`);
        if (!item.label) {
          // The barcode says what the product is: its name and numbers replace the guess from the photo.
          identified++;
          item.label = found;
          item.name = found.product;
          item.lookupEn = item.lookupHe = null;
          const amountGiven = hasNote && item.quantity !== null && item.quantity !== undefined;
          if (!amountGiven) {
            // One serving when the product has one, otherwise 100 g; asked about below.
            item.quantity = found.servingG ? 1 : 100;
            item.unit = found.servingG ? (language === "he" ? "מנה" : "serving") : language === "he" ? "גרם" : "g";
          }
        }
        if (item.label === found && !(hasNote && item.unit)) {
          const he = language === "he";
          item.question = {
            text: he ? "כמה אכלת?" : "How much did you eat?",
            options: found.servingG
              ? he ? ["1 מנה", "2 מנות", "50 גרם", "100 גרם"] : ["1 serving", "2 servings", "50 g", "100 g"]
              : he ? ["30 גרם", "50 גרם", "100 גרם"] : ["30 g", "50 g", "100 g"],
          };
        }
      }),
  );
  // When the barcode identified everything, the model's guesses about the photo are moot.
  const keep = identified > 0 && identified === result.items.length ? null : result.notes;
  if (said.length) result.notes = [keep, ...said].filter(Boolean).join(" ");
}
