"use client";

import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { MEAL_TYPES, totalKcal, type Estimate, type MealItem } from "@/lib/meal";

type Stage = "idle" | "parsing" | "review" | "saving";

export function MealEntry() {
  const router = useRouter();
  const [text, setText] = useState("");
  const [items, setItems] = useState<MealItem[]>([]);
  const [mealType, setMealType] = useState<string>("");
  const [stage, setStage] = useState<Stage>("idle");
  const [error, setError] = useState<string | null>(null);
  const [notes, setNotes] = useState<string | null>(null);
  const [estimating, setEstimating] = useState(false);
  const [estimateError, setEstimateError] = useState<string | null>(null);
  // Ignores estimate answers for a list that has since been replaced.
  const runId = useRef(0);

  async function estimate(forItems: MealItem[]) {
    const id = ++runId.current;
    setEstimating(true);
    setEstimateError(null);
    try {
      const res = await fetch("/api/meals/estimate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          items: forItems.map(({ name, nameEn, variant, quantity, unit, preparation, partOf }) => ({
            name, nameEn, variant, quantity, unit, preparation, partOf,
          })),
        }),
      });
      const data = (await res.json().catch(() => ({}))) as { estimates?: Estimate[]; error?: string };
      if (!res.ok || !data.estimates) throw new Error(data.error);
      if (id !== runId.current) return;
      setItems(forItems.map((item, i) => ({ ...item, ...data.estimates![i] })));
    } catch (e) {
      if (id !== runId.current) return;
      setEstimateError((e instanceof Error && e.message) || "Couldn't work out the calories. Try again.");
    } finally {
      if (id === runId.current) setEstimating(false);
    }
  }

  async function analyze() {
    runId.current++;
    setError(null);
    setEstimateError(null);
    setStage("parsing");
    try {
      const res = await fetch("/api/meals/parse", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text }),
      });
      const data = (await res.json().catch(() => ({}))) as { items?: MealItem[]; notes?: string | null; error?: string };
      if (!res.ok || !data.items) throw new Error(data.error);
      // Show what was understood now; calories fill in when the estimate returns.
      const parsed = data.items.map((i) => ({ ...i, kcal: null }));
      setItems(parsed);
      setNotes(data.notes ?? null);
      setStage("review");
      void estimate(parsed);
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
  const ready = items.length > 0 && items.every((i) => i.kcal !== null);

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
          if (stage === "review") {
            runId.current++;
            setStage("idle");
          }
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
          {estimateError && (
            <div role="alert" className="flex items-center justify-between gap-3 text-sm text-red-600">
              <span>{estimateError}</span>
              <button onClick={() => estimate(items)} className="rounded-lg border border-red-200 px-3 py-1">
                Retry
              </button>
            </div>
          )}
          <div className="flex items-center justify-between font-medium">
            <span>Total</span>
            <span data-testid="meal-total">{ready ? `${totalKcal(items)} kcal` : estimating ? "calculating…" : "—"}</span>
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
            disabled={busy || !ready}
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
              <ItemRow key={i} item={item} />
            ))}
          </ul>
        </div>
      ))}
    </div>
  );
}

function ItemRow({ item }: { item: MealItem }) {
  const [open, setOpen] = useState(false);
  return (
    <li className="flex flex-col gap-1 py-2">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        disabled={!item.basis}
        aria-expanded={open}
        className="flex items-center justify-between gap-3 text-start"
      >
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
        {item.kcal === null ? (
          <span
            aria-label="calculating"
            className="h-4 w-14 shrink-0 animate-pulse rounded bg-neutral-200 dark:bg-neutral-700"
          />
        ) : (
          <span className="shrink-0 text-neutral-500">{item.kcal} kcal</span>
        )}
      </button>
      {open && item.basis && (
        <p dir="auto" className="text-xs text-neutral-500" data-testid="item-basis">
          {item.basis}
        </p>
      )}
      {item.question && (
        <p dir="auto" className="text-sm text-blue-700">
          {item.question.text}
          {item.question.options.length > 0 && (
            <span className="text-neutral-500"> · {item.question.options.join(" / ")}</span>
          )}
        </p>
      )}
    </li>
  );
}
