import "server-only";
import { getDb } from "@/db";
import { mealFeedback } from "@/db/schema";
import { diffFeedback, type Feedback } from "@/lib/feedback";
import type { MealItem } from "@/lib/meal";
import { getOrCreateUser } from "@/lib/meals-repo";
import { scoreTrace } from "@/lib/tracing";

/**
 * Records how the person changed what the app suggested, and scores the parse trace in
 * Langfuse. Never throws: saving the meal matters more.
 */
export async function recordFeedback(
  email: string,
  mealId: number,
  kind: "create" | "update",
  rawText: string,
  items: MealItem[],
  feedback: Feedback,
): Promise<void> {
  try {
    const diff = diffFeedback(feedback.draft, items, feedback.origin);
    const user = await getOrCreateUser(email);
    await getDb().insert(mealFeedback).values({
      userId: user.id,
      mealId,
      kind,
      draftId: feedback.draftId ?? null,
      traceId: feedback.traceId ?? null,
      rawText,
      hadPhoto: feedback.photo ?? false,
      draft: feedback.draft,
      saved: items,
      changes: diff.changes,
      corrections: diff.corrections,
      questionsAsked: diff.questionsAsked,
      questionsAnswered: diff.questionsAnswered,
    });
    if (kind === "create" && feedback.traceId) {
      const comment = diff.changes
        .map((c) => (c.kind === "changed" ? `${c.from.name}: ${c.fields.join(", ")}` : `${c.kind}: ${(c.kind === "added" ? c.to : c.from).name}`))
        .join("; ");
      scoreTrace(feedback.traceId, [
        { name: "accepted_as_is", value: diff.corrections === 0 ? 1 : 0, dataType: "BOOLEAN", comment: comment || undefined },
        { name: "corrections", value: diff.corrections, dataType: "NUMERIC" },
        { name: "questions_answered", value: diff.questionsAnswered, dataType: "NUMERIC" },
      ]);
    }
  } catch (e) {
    console.error("[feedback] record failed:", e);
  }
}
