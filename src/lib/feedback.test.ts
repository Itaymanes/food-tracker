import { describe, expect, it } from "vitest";
import { diffFeedback } from "./feedback";

const oil = { name: "olive oil", quantity: null, unit: null, kcal: 120, question: { text: "How much oil?", options: [] } };
const tomato = { name: "tomato", quantity: 3, unit: null, kcal: 66 };

describe("diffFeedback", () => {
  it("accepted as is", () => {
    const d = diffFeedback([tomato], [{ ...tomato, source: "llm" }], [0]);
    expect(d.changes).toEqual([]);
    expect(d.corrections).toBe(0);
  });

  it("an answered question is not a correction", () => {
    const saved = { ...oil, quantity: 1, unit: "tbsp", kcal: 119, answer: { question: "How much oil?", choice: "1 tbsp" }, source: "user_edit", foodRefs: [{}] };
    const d = diffFeedback([oil], [saved], [0]);
    expect(d.corrections).toBe(0);
    expect(d.questionsAsked).toBe(1);
    expect(d.questionsAnswered).toBe(1);
    expect(d.changes[0]).toMatchObject({ kind: "changed", fields: ["quantity", "unit", "kcal"], answer: "1 tbsp" });
  });

  it("an amount answer (no answer kept on the item) is not a correction", () => {
    const d = diffFeedback([oil], [{ ...oil, quantity: 1, unit: "tbsp", kcal: 119, source: "user_edit", foodRefs: [{}] }], [0]);
    expect(d.corrections).toBe(0);
    expect(d.questionsAnswered).toBe(1);
  });

  it("renames, typed calories, added and deleted items are corrections", () => {
    const saved = [
      { ...tomato, name: "cherry tomatoes", source: "user_edit", foodRefs: [{}] },
      { name: "bread", quantity: 1, unit: "slice", kcal: 80, source: "user_edit" },
    ];
    const d = diffFeedback([tomato, oil], saved, [0, -1]);
    expect(d.corrections).toBe(3);
    expect(d.changes.map((c) => c.kind)).toEqual(["changed", "added", "deleted"]);
  });

  it("typed calories", () => {
    const d = diffFeedback([tomato], [{ ...tomato, kcal: 40, source: "user_edit", foodRefs: null }], [0]);
    expect(d.changes[0]).toMatchObject({ fields: ["kcal_typed"] });
    expect(d.corrections).toBe(1);
  });
});
