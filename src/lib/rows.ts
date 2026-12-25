import type { Confirm, Estimate, EstimateItem, MealItem } from "@/lib/meal";

/**
 * An item on the review screen. `version` goes up on every change, so a late
 * estimate for an older version of the row is ignored.
 */
export type Row = MealItem & {
  key: string;
  version: number;
  /** The user typed the calories; don't estimate this row. */
  kcalOverride?: boolean;
  /** Neither database has this food; waits for the user to rename it or type calories. */
  notFound?: boolean;
  /** A question for the user about which food this is (see estimate/confirm.ts). */
  confirm?: Confirm | null;
  /** Index of the suggested item this row started as (for feedback); unset for added rows. */
  origin?: number;
};

/** Fields that change the calories when edited. */
const ESTIMATE_FIELDS = ["name", "variant", "quantity", "unit", "preparation", "partOf", "answer"] as const;
export type RowPatch = Partial<Pick<MealItem, (typeof ESTIMATE_FIELDS)[number] | "nameEn">>;

let counter = 0;
export function newKey(): string {
  return `r${Date.now().toString(36)}${(counter++).toString(36)}`;
}

export function toRows(items: MealItem[]): Row[] {
  return items.map((item, origin) => ({ ...item, key: newKey(), version: 0, origin, kcal: null, basis: null, gramsEstimate: null }));
}

/** Rows for a saved meal: its numbers are kept, so nothing is recalculated until edited. */
export function fromSaved(items: MealItem[]): Row[] {
  return items.map((item, origin) => ({ ...item, key: newKey(), version: 0, origin, kcalOverride: item.source === "user_edit" && !item.foodRefs?.length }));
}

export function emptyRow(): Row {
  return { key: newKey(), version: 0, name: "", quantity: 1, unit: null, preparation: null, kcal: null, source: "user_edit" };
}

/** Applies an edit. If it can change the calories, the row needs a new estimate. */
export function editRow(row: Row, patch: RowPatch): Row {
  patch = renameForVariant(row, patch);
  const changed = ESTIMATE_FIELDS.some((f) => f in patch && (patch[f] ?? null) !== (row[f] ?? null));
  if (!changed) return row;
  return {
    ...row,
    ...patch,
    version: row.version + 1,
    source: "user_edit",
    kcal: null,
    basis: null,
    gramsEstimate: null,
    kcalOverride: false,
    notFound: false,
    proteinG: null,
    carbsG: null,
    fatG: null,
    foodRefs: null,
    // An answered assumption is no longer a question.
    question: null,
    confirm: null,
    // The search terms and the chosen food describe the old food; amount changes keep them.
    ...(["name", "variant", "preparation", "answer"].some((f) => f in patch && patch[f as keyof RowPatch] !== row[f as keyof Row])
      ? { lookupEn: null, lookupHe: null, foodIds: null, ...("name" in patch ? { label: null } : {}) }
      : {}),
  };
}

/**
 * "sunflower oil" with type "sunflower oil" changed to "olive oil" becomes
 * "olive oil", so the name doesn't contradict the type.
 */
function renameForVariant(row: Row, patch: RowPatch): RowPatch {
  const before = row.variant?.trim();
  const after = patch.variant?.trim();
  if (!("variant" in patch) || patch.name !== undefined || !before || !after || before === after) return patch;
  const name = row.name;
  const at = name.toLowerCase().indexOf(before.toLowerCase());
  if (at >= 0) return { ...patch, name: name.slice(0, at) + after + name.slice(at + before.length), nameEn: null };
  // "oil" with type "sunflower" (no overlap): keep the name.
  return patch;
}

/** The user sets the calories directly. `null` goes back to the estimate. */
export function overrideKcal(row: Row, kcal: number | null): Row {
  const cleared = { proteinG: null, carbsG: null, fatG: null, foodRefs: null, basis: null, notFound: false, confirm: null };
  if (kcal === null) return { ...row, ...cleared, version: row.version + 1, kcal: null, kcalOverride: false };
  return {
    ...row,
    ...cleared,
    version: row.version + 1,
    kcal: Math.max(0, Math.round(kcal)),
    source: "user_edit",
    kcalOverride: true,
  };
}

/**
 * The user answered a confirmation question: use that option's numbers, and keep its
 * food for this row, so a later amount change recalculates without asking again.
 */
export function chooseOption(row: Row, index: number): Row {
  const o = row.confirm?.options[index];
  if (!o) return row;
  return {
    ...row,
    version: row.version + 1,
    kcal: o.kcal,
    proteinG: o.proteinG,
    carbsG: o.carbsG,
    fatG: o.fatG,
    basis: o.basis,
    foodRefs: o.foodRefs,
    foodIds: o.foodRefs.map((r) => r.id),
    confirm: null,
    notFound: false,
    kcalOverride: false,
    source: "user_edit",
  };
}

/** Rows that have a name but no calories yet. */
export function needsEstimate(row: Row): boolean {
  return row.kcal === null && !row.kcalOverride && !row.notFound && !row.confirm && row.name.trim() !== "";
}

export function toEstimateItem(row: Row): EstimateItem {
  const { name, nameEn, variant, quantity, unit, preparation, partOf, lookupEn, lookupHe, foodIds, answer, label } = row;
  return { name: name.trim(), nameEn, variant, quantity, unit, preparation, partOf, lookupEn, lookupHe, foodIds, answer, label };
}

/** Short text for the other items of the meal, sent as context with a recalculation. */
export function contextLine(row: Row): string {
  return [row.quantity ?? "", row.unit ?? "", row.name, row.variant ? `(${row.variant})` : "", row.partOf ? `[part of: ${row.partOf}]` : ""]
    .filter((p) => p !== "")
    .join(" ");
}

/** Puts estimates in, but only into rows that haven't changed since they were sent. */
export function applyEstimates(rows: Row[], sent: { key: string; version: number }[], estimates: Estimate[]): Row[] {
  const byKey = new Map(sent.map((s, i) => [s.key, { version: s.version, estimate: estimates[i] }]));
  return rows.map((row) => {
    const hit = byKey.get(row.key);
    if (!hit || hit.version !== row.version || row.kcalOverride) return row;
    return { ...row, ...hit.estimate, confirm: hit.estimate.confirm ?? null, notFound: hit.estimate.kcal === null && !hit.estimate.confirm };
  });
}

/** Ready to save: at least one named row, and every named row has calories. */
export function readyToSave(rows: Row[]): boolean {
  const named = rows.filter((r) => r.name.trim() !== "");
  return named.length > 0 && named.every((r) => r.kcal !== null);
}

/** What the save API gets: named rows only, without the screen-only fields. */
export function toSavedItems(rows: Row[]): MealItem[] {
  return rows
    .filter((r) => r.name.trim() !== "")
    .map(({ key: _k, version: _v, origin: _g, kcalOverride: _o, notFound: _n, confirm: _f, confidence: _c, question: _q, ...item }) => ({
      ...item,
      name: item.name.trim(),
    }));
}

/** For each row that will be saved, the suggested item it came from, or -1 if added. */
export function feedbackOrigins(rows: Row[]): number[] {
  return rows.filter((r) => r.name.trim() !== "").map((r) => r.origin ?? -1);
}

/**
 * An answer that is just an amount ("1 tbsp", "2", "½ cup", "1.5 כוסות") becomes the
 * row's quantity and unit; anything else ("olive oil", "no sugar") is null.
 */
export function amountFromAnswer(choice: string, itemName = ""): { quantity: number; unit: string | null } | null {
  // "2 servings (50 g)": the part before the brackets.
  const m = choice.replace(/\s*\([^)]*\)\s*$/, "").trim().match(/^(\d+\/\d+|\d+(?:[.,]\d+)?|½|¼|¾)\s*([^\d\s]{1,15})?$/);
  if (!m) return null;
  const fractions: Record<string, number> = { "½": 0.5, "¼": 0.25, "¾": 0.75 };
  const [a, b] = m[1].split("/").map(Number);
  const quantity = fractions[m[1]] ?? (b ? Math.round((a / b) * 100) / 100 : Number(m[1].replace(",", ".")));
  const unit = m[2]?.trim() || null;
  // "2 bananas" for a banana: a count of the item itself, not a unit.
  return { quantity, unit: unit && sameWord(unit, itemName) ? null : unit };
}

/** "bananas" / "banana", "בננות" / "בננה": the same word, give or take its ending. */
function sameWord(a: string, b: string): boolean {
  const x = a.toLowerCase();
  const y = b.trim().toLowerCase();
  const n = Math.min(x.length, y.length) - 1;
  return n >= 3 && x.slice(0, n) === y.slice(0, n);
}

/** An answer meaning the ingredient wasn't in the dish at all ("No", "None", "לא", "בלי"). */
export function isNoneAnswer(choice: string): boolean {
  return /^(no|none|not at all|without|לא|בלי|ללא|אין|בכלל לא)$/i.test(choice.trim().replace(/[.!]+$/, ""));
}
