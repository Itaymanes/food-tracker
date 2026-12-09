import "server-only";
import { readFileSync } from "node:fs";
import path from "node:path";
import { gunzipSync } from "node:zlib";
import { nameScore, words, type Food } from "./score";

export type { Food };

type Indexed = Food & { wordsEn: string[]; wordsHe: string[] };

let cache: Indexed[] | undefined;

/**
 * The official nutrition tables (USDA FoodData Central and the Israeli Ministry of
 * Health), built by scripts/build-foods.py. Read once per server instance.
 */
export function allFoods(): Indexed[] {
  if (cache) return cache;
  const file = readFileSync(path.join(process.cwd(), "data", "foods.tsv.gz"));
  const num = (v: string) => (v === "" ? null : Number(v));
  cache = gunzipSync(file)
    .toString("utf8")
    .split("\n")
    .filter(Boolean)
    .map((line) => {
      const [source, sourceId, nameEn, nameHe, kcal, protein, carbs, fat, fiber] = line.split("\t");
      return {
        id: `${source}:${sourceId}`,
        source: source as Food["source"],
        nameEn,
        nameHe: nameHe || null,
        kcal: Number(kcal),
        protein: num(protein),
        carbs: num(carbs),
        fat: num(fat),
        fiber: num(fiber),
        wordsEn: words(nameEn),
        wordsHe: words(nameHe ?? ""),
      };
    });
  return cache;
}

export function foodById(id: string): Food | undefined {
  const f = allFoods().find((x) => x.id === id);
  return f && strip(f);
}

function strip({ wordsEn: _e, wordsHe: _h, ...food }: Indexed): Food {
  return food;
}

export type Lookup = { en?: string | null; he?: string | null };

/** The best matches in one database for one or more English and/or Hebrew lookup phrases. */
export function searchFoods(lookups: Lookup | Lookup[], source: Food["source"], limit = 10): Food[] {
  const qs = ([] as Lookup[]).concat(lookups).map((l) => ({ en: words(l.en ?? ""), he: words(l.he ?? "") }));
  return allFoods()
    .filter((f) => f.source === source)
    .map((f) => ({ f, s: Math.max(...qs.map((q) => Math.max(nameScore(q.en, f.wordsEn), nameScore(q.he, f.wordsHe)))) }))
    .filter((x) => x.s >= 0.5)
    .sort((a, b) => b.s - a.s)
    .slice(0, limit)
    .map((x) => strip(x.f));
}
