"use client";

import { useEffect, useState } from "react";
import type { FrequentFood } from "@/lib/dishes";

/**
 * "My usual": a toggle that opens this person's 20 most eaten foods and dishes. Tapping one
 * adds it to the meal text, with the usual amounts (a saved dish just by name).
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
    <div className="flex flex-wrap gap-2" data-testid="frequent-list">
      {foods.map((f) => (
        <button
          key={f.name}
          type="button"
          title={f.text}
          onClick={() => {
            onPick(f.text);
            setPicked((p) => new Set(p).add(f.name));
          }}
          className={`flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-sm transition active:scale-[0.97] ${
            picked.has(f.name)
              ? "border-orange-400 bg-orange-50 text-orange-800 dark:border-orange-700 dark:bg-orange-950 dark:text-orange-300"
              : "border-stone-200 bg-white text-stone-700 dark:border-stone-700 dark:bg-stone-900 dark:text-stone-200"
          }`}
        >
          <span dir="auto">{picked.has(f.name) ? "✓ " : ""}{f.name}</span>
          <span className="text-xs text-stone-400">×{f.count}</span>
        </button>
      ))}
    </div>
  );
}
