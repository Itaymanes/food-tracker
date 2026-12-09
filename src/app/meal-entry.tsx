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
  const [notes, setNotes] = useState<string | null>(null);

  async function analyze() {
    setError(null);
    setStage("parsing");
    try {
      const res = await fetch("/api/meals/parse", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text }),
      });
      const data = (await res.json().catch(() => ({}))) as { items?: MealItem[]; notes?: string | null; error?: string };
      if (!res.ok || !data.items) throw new Error(data.error);
      setItems(data.items);
      setNotes(data.notes ?? null);
      setStage("review");
    } catch (e) {
      setError((e instanceof Error && e.message) || "Couldn't analyze the meal. Try again.");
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
      setNotes(null);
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
          <ParsedItems items={items} />
          {notes && (
            <p dir="auto" className="text-sm text-neutral-500">
              {notes}
            </p>
          )}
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

const PREP_LABELS: Record<string, string> = {
  fried: "fried",
  deep_fried: "deep-fried",
  cooked: "cooked",
  baked: "baked",
  grilled: "grilled",
  unknown: "?",
};

/** Items grouped by dish (partOf), in the order they first appear. */
function ParsedItems({ items }: { items: MealItem[] }) {
  const groups: { dish: string | null; items: MealItem[] }[] = [];
  for (const item of items) {
    const dish = item.partOf ?? null;
    const group = groups.find((g) => g.dish === dish && dish !== null);
    if (group) group.items.push(item);
    else groups.push({ dish, items: [item] });
  }
  return (
    <div className="flex flex-col gap-3" data-testid="parsed-items">
      {groups.map((g, gi) => (
        <div key={gi} className="flex flex-col">
          {g.dish && (
            <p dir="auto" className="text-xs font-medium uppercase tracking-wide text-neutral-400">
              {g.dish}
            </p>
          )}
          <ul className="flex flex-col divide-y divide-neutral-100 dark:divide-neutral-800">
            {g.items.map((item, i) => (
              <li key={i} className="flex flex-col gap-1 py-2">
                <div className="flex items-center justify-between gap-3">
                  <span dir="auto" className="flex flex-wrap items-center gap-x-2">
                    <span>
                      {item.quantity ?? ""} {item.unit ?? ""} {item.name}
                    </span>
                    {item.variant && <span className="text-sm text-neutral-500">({item.variant})</span>}
                    {item.preparation && PREP_LABELS[item.preparation] && (
                      <span className="rounded-full bg-amber-50 px-2 text-xs text-amber-700">
                        {PREP_LABELS[item.preparation]}
                      </span>
                    )}
                  </span>
                  <span className="shrink-0 text-neutral-500">{item.kcal} kcal</span>
                </div>
                {item.question && (
                  <p dir="auto" className="text-sm text-blue-700">
                    {item.question.text}
                    {item.question.options.length > 0 && (
                      <span className="text-neutral-500"> · {item.question.options.join(" / ")}</span>
                    )}
                  </p>
                )}
              </li>
            ))}
          </ul>
        </div>
      ))}
    </div>
  );
}
