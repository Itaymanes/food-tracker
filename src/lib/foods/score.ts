/** Word-level matching between a lookup phrase and a food name (English or Hebrew). */

export type Food = {
  /** "usda:171413" or "moh:1234" */
  id: string;
  source: "usda" | "moh";
  nameEn: string;
  nameHe: string | null;
  /** per 100 g */
  kcal: number;
  protein: number | null;
  carbs: number | null;
  fat: number | null;
  fiber: number | null;
};

export function words(text: string): string[] {
  return text
    .toLowerCase()
    .split(/[^a-z0-9%֐-׿]+/)
    .filter((w) => w.length > 1 || /\d/.test(w))
    .map(stem);
}

/**
 * Light stemming. English: tomatoes -> tomato, eggs -> egg, berries -> berry.
 * Hebrew: drops plural and feminine endings, so פיתות / פיתה and עגבניות / עגבניה meet.
 */
function stem(w: string): string {
  if (/^[\u0590-\u05ff]+$/.test(w)) {
    if (w.length > 4 && /(ות|ים|יות)$/.test(w)) return w.replace(/(יות|ות|ים)$/, "");
    if (w.length > 3 && /[הת]$/.test(w)) return w.slice(0, -1);
    return w;
  }
  if (!/^[a-z]+$/.test(w) || w.length <= 3) return w;
  if (w.endsWith("ies")) return w.slice(0, -3) + "y";
  if (w.endsWith("oes") || w.endsWith("ches") || w.endsWith("shes")) return w.slice(0, -2);
  if (w.endsWith("s") && !w.endsWith("ss")) return w.slice(0, -1);
  return w;
}

function commonPrefix(a: string, b: string): number {
  let i = 0;
  while (i < a.length && i < b.length && a[i] === b[i]) i++;
  return i;
}

function bigrams(w: string): string[] {
  const out: string[] = [];
  for (let i = 0; i < w.length - 1; i++) out.push(w.slice(i, i + 2));
  return out;
}

/** Dice coefficient on letter pairs: catches spellings like schnitzel / shnitzel. */
function dice(a: string, b: string): number {
  const x = bigrams(a);
  const y = bigrams(b);
  let hits = 0;
  const pool = [...y];
  for (const g of x) {
    const i = pool.indexOf(g);
    if (i >= 0) {
      hits++;
      pool.splice(i, 1);
    }
  }
  return (2 * hits) / (x.length + y.length);
}

/** 1 for the same word, less for prefixes, plurals and near spellings, 0 otherwise. */
export function wordSimilarity(a: string, b: string): number {
  if (a === b) return 1;
  const short = Math.min(a.length, b.length);
  if (short < 3) return 0;
  const cp = commonPrefix(a, b);
  if (cp === short) return 0.85;
  if (cp / Math.max(a.length, b.length) >= 0.7) return 0.75;
  if (short >= 5 && a[0] === b[0] && dice(a, b) >= 0.7) return 0.7;
  return 0;
}

/**
 * How well a food name fits the query: the average best match of each query word,
 * a bonus when the name's first words (the head noun in both databases) match, and a
 * small penalty for each extra word in the name, so "Oil, olive" beats "Lamb fried in olive oil".
 */
export function nameScore(query: string[], name: string[]): number {
  if (query.length === 0 || name.length === 0) return 0;
  const used = new Set<number>();
  let sum = 0;
  for (const q of query) {
    let best = 0;
    let at = -1;
    name.forEach((n, i) => {
      const s = wordSimilarity(q, n);
      if (s > best) [best, at] = [s, i];
    });
    sum += best;
    if (at >= 0) used.add(at);
  }
  const extra = name.length - used.size;
  const head = (used.has(0) ? 0.1 : 0) + (used.has(1) ? 0.03 : 0);
  return sum / query.length + head - Math.min(0.3, 0.025 * extra);
}
