import type { Food } from "@/lib/foods/score";
import type { Confirm, ConfirmOption, Estimate } from "@/lib/meal";
import type { Match } from "./llm";
import { nutritionFor } from "./nutrition";

/**
 * An imperfect match is fine; a wrong guess of this many kcal or more (for this item's
 * amount) is not. Then the user is asked what they meant.
 */
export const CONFIRM_KCAL = 50;

const QUESTION = {
  en: "What did you mean? These differ by 50+ kcal.",
  he: "למה התכוונת? ההבדל בקלוריות הוא 50 או יותר.",
};

function option(grams: number, foods: Food[], note: string, lang: "he" | "en"): ConfirmOption {
  const e = nutritionFor(grams, foods, note, lang);
  return {
    label: e.foodRefs.map((r) => r.name).join(" + "),
    kcal: e.kcal ?? 0,
    proteinG: e.proteinG,
    carbsG: e.carbsG,
    fatG: e.fatG,
    basis: e.basis,
    foodRefs: e.foodRefs,
  };
}

/** Keeps options at least CONFIRM_KCAL apart: closer ones are the same answer, calorie-wise. */
function spread(options: ConfirmOption[]): ConfirmOption[] {
  const kept: ConfirmOption[] = [];
  for (const o of options) if (kept.every((k) => Math.abs(k.kcal - o.kcal) >= CONFIRM_KCAL)) kept.push(o);
  return kept;
}

/**
 * The estimate for one matched item, plus a question when what the user wrote can mean
 * foods 50+ kcal apart for this item's own amount (never the whole meal). Only when the
 * model isn't sure what was meant: the possible meanings are then the matched entries
 * and the alternatives it offered.
 */
export function estimateFromMatch(m: Match, lang: "he" | "en"): Estimate {
  const picked = [m.usda, m.moh].filter((f): f is Food => f !== null);
  const base = nutritionFor(m.grams, picked, m.note, lang, m.inIngredients);

  // When the model is sure what the food is, the two databases' entries are the same food
  // and are averaged: a difference between databases is not a question for the user.
  const meanings = m.sure
    ? []
    : [...picked, ...m.alternatives].map((f) => option(m.grams, [f], m.note, lang));
  const options = spread(meanings).slice(0, 4);
  const confirm: Confirm | null = options.length >= 2 ? { reason: "ambiguous", question: QUESTION[lang], options } : null;
  return { ...base, confirm };
}
