import "server-only";
import type { ProductLabel } from "@/lib/meal";

type OffProduct = {
  product_name?: string;
  product_name_he?: string;
  product_name_en?: string;
  brands?: string;
  serving_quantity?: number | string;
  nutriments?: Record<string, number | string | undefined>;
};

const num = (v: unknown): number | null => {
  const n = typeof v === "string" ? Number(v) : v;
  return typeof n === "number" && Number.isFinite(n) && n >= 0 ? n : null;
};

/** A product's nutrition from an Open Food Facts record, or null when it has no calories. */
export function fromOpenFoodFacts(barcode: string, p: OffProduct, language: "he" | "en"): ProductLabel | null {
  const n = p.nutriments ?? {};
  const kcal100 = num(n["energy-kcal_100g"]) ?? (num(n["energy_100g"]) !== null ? num(n["energy_100g"])! / 4.184 : null);
  if (kcal100 === null) return null;
  const name = (language === "he" ? p.product_name_he : p.product_name_en) || p.product_name || p.product_name_he || "";
  const product = [name.trim(), p.brands?.split(",")[0]?.trim()].filter(Boolean).join(" · ") || barcode;
  const serving = num(p.serving_quantity);
  return {
    source: "off",
    product: product.slice(0, 300),
    barcode,
    kcal100: Math.round(kcal100 * 10) / 10,
    protein100: num(n["proteins_100g"]),
    carbs100: num(n["carbohydrates_100g"]),
    fat100: num(n["fat_100g"]),
    servingG: serving && serving > 0 ? serving : null,
  };
}

/**
 * Looks a barcode up in Open Food Facts (free, crowd-sourced, good coverage of Israeli
 * products). null when unknown, without calories, or when the service doesn't answer in time.
 */
export async function lookupBarcode(barcode: string, language: "he" | "en"): Promise<ProductLabel | null> {
  const fields = "product_name,product_name_he,product_name_en,brands,serving_quantity,nutriments";
  try {
    const res = await fetch(`https://world.openfoodfacts.org/api/v2/product/${barcode}.json?fields=${fields}`, {
      headers: { "User-Agent": "food-tracker/1.0 (private app)" },
      signal: AbortSignal.timeout(5_000),
    });
    if (!res.ok) return null;
    const data = (await res.json()) as { status?: number; product?: OffProduct };
    return data.status === 1 && data.product ? fromOpenFoodFacts(barcode, data.product, language) : null;
  } catch (e) {
    console.error(`[barcode] lookup failed for ${barcode}:`, e instanceof Error ? e.message : e);
    return null;
  }
}
