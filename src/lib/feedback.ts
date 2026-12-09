import { z } from "zod";

/**
 * What the app suggested for a meal vs what the person saved: the raw material for improving
 * the parser and the estimates. `draft` is the parse result with the first estimates (or, when
 * a saved meal is edited, its items before the edit); `origin[i]` is the draft index the i-th
 * saved item came from, or -1 for an item the person added.
 */
const draftItemSchema = z.looseObject({
  name: z.string().max(200),
  quantity: z.number().nullable().optional(),
  unit: z.string().max(50).nullable().optional(),
  kcal: z.number().nullable().optional(),
  question: z.object({ text: z.string().max(300) }).loose().nullable().optional(),
});
export type DraftItem = z.infer<typeof draftItemSchema>;

export const feedbackSchema = z.object({
  /** Groups the parse and estimate calls of one meal (the Langfuse session). */
  draftId: z.string().max(64).nullable().optional(),
  /** The Langfuse trace of the parse call. */
  traceId: z.string().regex(/^[0-9a-f]{32}$/).nullable().optional(),
  draft: z.array(draftItemSchema).max(50),
  origin: z.array(z.number().int().min(-1).max(49)).max(50),
  photo: z.boolean().optional(),
});
export type Feedback = z.infer<typeof feedbackSchema>;

type SavedLike = DraftItem & {
  answer?: { question: string; choice: string } | null;
  source?: string | null;
  foodRefs?: unknown[] | null;
  label?: unknown;
};

export type ItemChange =
  | { kind: "added"; to: Summary }
  | { kind: "deleted"; from: Summary }
  | { kind: "changed"; from: Summary; to: Summary; fields: string[]; answer?: string };

type Summary = { name: string; quantity: number | null; unit: string | null; kcal: number | null };

export type FeedbackDiff = {
  changes: ItemChange[];
  /** Items the person corrected: renamed, re-amounted without a question, calories typed, added or deleted. */
  corrections: number;
  questionsAsked: number;
  questionsAnswered: number;
  draftItems: number;
  savedItems: number;
};

function summary(i: DraftItem): Summary {
  return { name: i.name, quantity: i.quantity ?? null, unit: i.unit ?? null, kcal: i.kcal ?? null };
}

/** Compares the draft with the saved items. Pure, so it can be tested. */
export function diffFeedback(draft: DraftItem[], saved: SavedLike[], origin: number[]): FeedbackDiff {
  const changes: ItemChange[] = [];
  let corrections = 0;
  let answered = 0;
  const used = new Set<number>();
  saved.forEach((item, i) => {
    const o = origin[i] ?? -1;
    const from = o >= 0 ? draft[o] : undefined;
    if (!from) {
      changes.push({ kind: "added", to: summary(item) });
      corrections++;
      return;
    }
    used.add(o);
    const amountChanged = (item.quantity ?? null) !== (from.quantity ?? null) || (item.unit ?? null) !== (from.unit ?? null);
    // An amount answer ("1 tbsp") only sets the amount; other answers are kept on the item.
    const newAnswer = from.question
      ? (item.answer?.choice ?? (amountChanged && item.name.trim() === from.name.trim() ? "amount" : undefined))
      : undefined;
    if (newAnswer) answered++;
    // The person typed the calories: a user edit with no database or label behind it.
    const kcalTyped = item.source === "user_edit" && !item.foodRefs?.length && !item.label && item.kcal !== from.kcal;
    const fields = [
      item.name.trim() !== from.name.trim() && "name",
      (item.quantity ?? null) !== (from.quantity ?? null) && "quantity",
      (item.unit ?? null) !== (from.unit ?? null) && "unit",
      kcalTyped ? "kcal_typed" : (item.kcal ?? null) !== (from.kcal ?? null) && "kcal",
    ].filter((f): f is string => Boolean(f));
    if (!fields.length) return;
    changes.push({ kind: "changed", from: summary(from), to: summary(item), fields, ...(newAnswer ? { answer: newAnswer } : {}) });
    // Amount and calories following an answered question are the expected flow, not a correction.
    const corrected = fields.some((f) => f === "name" || f === "kcal_typed" || (!newAnswer && f !== "kcal"));
    if (corrected) corrections++;
  });
  draft.forEach((d, i) => {
    if (used.has(i)) return;
    changes.push({ kind: "deleted", from: summary(d) });
    corrections++;
  });
  return {
    changes,
    corrections,
    questionsAsked: draft.filter((d) => d.question).length,
    questionsAnswered: answered,
    draftItems: draft.length,
    savedItems: saved.length,
  };
}
