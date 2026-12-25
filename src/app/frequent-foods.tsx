"use client";

import { useEffect, useState } from "react";
import type { FrequentFood } from "@/lib/dishes";

/**
 * "My usual": a toggle that opens this person's 20 most eaten foods and dishes, as a list that
 * is rebuilt from their meals each time it opens (recent meals count more). Tapping one adds it
 * to the meal text, with the usual amounts (a saved dish just by name).
 */
export function FrequentFoodsToggle({ open, onToggle }: { open: boolean; onToggle: () => void }) {
  return (
    <button
      type="button"
      onClick={onToggle}
      aria-expanded={open}
      data-testid="frequent-toggle"
      className={`cursor-pointer rounded-full border px-3 py-1.5 text-sm font-medium transition active:scale-[0.98] ${
        open
          ? "border-orange-500 bg-orange-500 text-white"
          : "border-orange-200 bg-orange-100 text-orange-700 dark:border-orange-900 dark:bg-orange-950 dark:text-orange-400"
      }`}
    >
      ⭐ My usual
    </button>
  );
}

export function FrequentFoodsList({ onPick }: { onPick: (text: string) => void }) {
  const [foods, setFoods] = useState<FrequentFood[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [picked, setPicked] = useState<Set<string>>(new Set());
  useEffect(() => {
    let live = true;
    fetch("/api/frequent")
      .then((r) => (r.ok ? r.json() : Promise.reject(r.status)))
      .then((d: { foods: FrequentFood[] }) => live && setFoods(d.foods))
      .catch(() => live && setFailed(true));
    return () => {
      live = false;
    };
  }, []);

  if (failed) return <p className="text-sm text-stone-500 dark:text-stone-400">Couldn&apos;t load your usual foods. Try again.</p>;
  if (!foods) return <p className="text-sm text-stone-500 dark:text-stone-400">Loading…</p>;
  if (!foods.length)
    return <p className="text-sm text-stone-500 dark:text-stone-400">Foods and dishes you log will show up here, most eaten first.</p>;
  return (
    <ul
      className="flex max-h-80 flex-col divide-y divide-stone-100 overflow-y-auto rounded-2xl border border-stone-200 dark:divide-stone-800 dark:border-stone-700"
      data-testid="frequent-list"
    >
      {foods.map((f) => {
        const added = picked.has(f.name);
        return (
          <li key={f.name}>
            <button
              type="button"
              onClick={() => {
                onPick(f.text);
                setPicked((p) => new Set(p).add(f.name));
              }}
              className="flex w-full items-center gap-3 px-3 py-2.5 text-start transition active:bg-orange-50 dark:active:bg-orange-950"
            >
              <span className="flex min-w-0 flex-1 flex-col">
                <span className="truncate font-medium" dir="auto">
                  {f.name}
                </span>
                {f.text !== f.name && (
                  <span className="truncate text-xs text-stone-500 dark:text-stone-400" dir="auto">
                    {f.text}
                  </span>
                )}
              </span>
              <span className="shrink-0 text-xs text-stone-400">×{f.count}</span>
              <span
                className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-sm font-semibold ${
                  added ? "bg-orange-500 text-white" : "bg-orange-100 text-orange-700 dark:bg-orange-950 dark:text-orange-400"
                }`}
                aria-hidden
              >
                {added ? "✓" : "+"}
              </span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}
