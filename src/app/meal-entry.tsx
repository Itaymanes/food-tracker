"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { MEAL_TYPES, totalKcal, type MealItem } from "@/lib/meal";

type Stage = "idle" | "parsing" | "review" | "saving";

export function MealEntry() {
  const router = useRouter();
  const [text, setText] = useState("");
  const [items, setItems] = useState<MealItem[]>([]);
  const [mealType, setMealType] = useState<string>("");
  const [stage, setStage] = useState<Stage>("idle");
  const [error, setError] = useState<string | null>(null);

  async function analyze() {
    setError(null);
    setStage("parsing");
    try {
      const res = await fetch("/api/meals/parse", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text }),
      });
      if (!res.ok) throw new Error();
      const data = (await res.json()) as { items: MealItem[] };
      setItems(data.items);
      setStage("review");
    } catch {
      setError("Couldn't analyze the meal. Try again.");
      setStage("idle");
    }
  }

  async function save() {
    setError(null);
    setStage("saving");
    try {
      const res = await fetch("/api/meals", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ rawText: text, items, mealType: mealType || null }),
      });
      if (!res.ok) throw new Error();
      setText("");
      setItems([]);
      setMealType("");
      setStage("idle");
      router.refresh();
    } catch {
      setError("Couldn't save the meal. Try again.");
      setStage("review");
    }
  }

  const busy = stage === "parsing" || stage === "saving";

  return (
    <section className="flex flex-col gap-3 rounded-2xl bg-white p-4 shadow-sm dark:bg-neutral-900">
      <label htmlFor="meal-text" className="text-sm font-medium text-neutral-500">
        What did you eat?
      </label>
      <textarea
        id="meal-text"
        dir="auto"
        rows={3}
        value={text}
        onChange={(e) => {
          setText(e.target.value);
          if (stage === "review") setStage("idle");
        }}
        placeholder="1 cup of water, salad of 5 tomatoes, 3 cucumbers, 1 onion, 1 tbsp oil"
        className="w-full rounded-xl border border-neutral-200 p-3 text-base dark:border-neutral-700 dark:bg-neutral-950"
      />
      {stage !== "review" && (
        <button
          onClick={analyze}
          disabled={busy || !text.trim()}
          className="rounded-xl bg-green-600 py-3 font-medium text-white disabled:opacity-50"
        >
          {stage === "parsing" ? "Analyzing…" : "Analyze"}
        </button>
      )}

      {(stage === "review" || stage === "saving") && (
        <>
          <ul className="flex flex-col divide-y divide-neutral-100 dark:divide-neutral-800" data-testid="parsed-items">
            {items.map((item, i) => (
              <li key={i} className="flex items-center justify-between gap-3 py-2">
                <span dir="auto">
                  {item.quantity ?? ""} {item.unit ?? ""} {item.name}
                </span>
                <span className="shrink-0 text-neutral-500">{item.kcal} kcal</span>
              </li>
            ))}
          </ul>
          <div className="flex items-center justify-between font-medium">
            <span>Total</span>
            <span>{totalKcal(items)} kcal</span>
          </div>
          <select
            aria-label="Meal type (optional)"
            value={mealType}
            onChange={(e) => setMealType(e.target.value)}
            className="rounded-xl border border-neutral-200 p-2 dark:border-neutral-700 dark:bg-neutral-950"
          >
            <option value="">Meal type (optional)</option>
            {MEAL_TYPES.map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </select>
          <button
            onClick={save}
            disabled={busy}
            className="rounded-xl bg-green-600 py-3 font-medium text-white disabled:opacity-50"
          >
            {stage === "saving" ? "Saving…" : "Save"}
          </button>
        </>
      )}

      {error && (
        <p role="alert" className="text-sm text-red-600">
          {error}
        </p>
      )}
    </section>
  );
}
