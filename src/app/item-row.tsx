"use client";

import { useState } from "react";
import { PREPARATIONS, SOURCE_LABELS } from "@/lib/meal";
import type { Row, RowPatch } from "@/lib/rows";

const PREP_LABELS: Record<string, string> = {
  fresh: "fresh / raw",
  fried: "fried",
  deep_fried: "deep-fried",
  cooked: "cooked",
  baked: "baked",
  grilled: "grilled",
  unknown: "?",
};

const UNITS = ["g", "ml", "cup", "tbsp", "tsp", "slice", "piece", "bowl", "plate", "glass", "can",
  "גרם", "מ\"ל", "כוס", "כף", "כפית", "פרוסה", "יחידה", "קערה", "צלחת", "פחית"];

const input =
  "w-full min-w-0 rounded-lg border border-neutral-200 px-2 py-1.5 text-base dark:border-neutral-700 dark:bg-neutral-950";

/** Steps of 1, or of ¼ below 1 (½ cup, ¼ avocado). */
function stepUp(q: number): number {
  return q < 1 ? +(q + 0.25).toFixed(2) : q + 1;
}
function stepDown(q: number): number {
  return q > 1 ? q - 1 : Math.max(0, +(q - 0.25).toFixed(2));
}

/** One item: a summary line; tap it to edit. */
export function ItemRow({
  row,
  open,
  onToggle,
  onEdit,
  onKcal,
  onDelete,
  onChoose,
}: {
  row: Row;
  open: boolean;
  onToggle: () => void;
  onEdit: (patch: RowPatch) => void;
  onKcal: (kcal: number | null) => void;
  onDelete: () => void;
  /** Answer the confirmation question with option `index`. */
  onChoose: (index: number) => void;
}) {
  const unnamed = row.name.trim() === "";
  return (
    <li className="flex flex-col gap-2 py-2" data-testid="item-row">
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={open}
        className="flex items-center justify-between gap-3 text-start"
      >
        <span dir="auto" className="flex min-w-0 flex-wrap items-center gap-x-2">
          <span className={unnamed ? "text-neutral-400" : ""}>
            {unnamed ? "New item" : `${row.quantity ?? ""} ${row.unit ?? ""} ${row.name}`}
          </span>
          {row.variant && !row.name.toLowerCase().includes(row.variant.trim().toLowerCase()) && (
            <span className="text-sm text-neutral-500">({row.variant})</span>
          )}
          {row.answer && (
            <span className="rounded-full bg-blue-50 px-2 text-xs text-blue-800" data-testid="item-answer">
              {row.answer.choice}
            </span>
          )}
          {row.preparation && row.preparation !== "fresh" && (
            <span className="rounded-full bg-amber-50 px-2 text-xs text-amber-700">
              {PREP_LABELS[row.preparation]}
            </span>
          )}
          {row.source === "user_edit" && (
            <span className="text-xs text-neutral-400" title="Edited by you">
              ✎
            </span>
          )}
        </span>
        {unnamed ? null : row.notFound ? (
          <span className="shrink-0 rounded-full bg-red-50 px-2 text-xs text-red-700" data-testid="item-not-found">
            not found
          </span>
        ) : row.kcal === null && row.confirm ? (
          <span className="shrink-0 rounded-full bg-amber-50 px-2 text-xs text-amber-800">choose below</span>
        ) : row.kcal === null ? (
          <span
            aria-label="calculating"
            className="h-4 w-14 shrink-0 animate-pulse rounded bg-neutral-200 dark:bg-neutral-700"
          />
        ) : (
          <span
            className={`shrink-0 ${row.confirm ? "text-amber-700" : "text-neutral-500"}`}
            data-testid="item-kcal"
            title={row.confirm ? "Average until you choose" : undefined}
          >
            {row.confirm ? "≈ " : ""}
            {row.kcal} kcal
          </span>
        )}
      </button>

      {row.proteinG != null && row.kcal !== null && (
        <p className="-mt-1 text-xs text-neutral-400" data-testid="item-macros">
          P {fmt(row.proteinG)} g · C {fmt(row.carbsG)} g · F {fmt(row.fatG)} g
          {row.gramsEstimate ? ` · ${fmt(row.gramsEstimate)} g` : ""}
        </p>
      )}
      {row.notFound && !open && (
        <p className="-mt-1 text-xs text-red-700">Not in the nutrition databases: tap to rename it or type the calories.</p>
      )}

      {row.confirm && (
        <div className="flex flex-col gap-1.5 rounded-xl bg-amber-50 p-2 dark:bg-amber-950/30" data-testid="item-confirm">
          <p dir="auto" className="text-sm text-amber-900 dark:text-amber-200">
            {row.confirm.question}
          </p>
          {row.confirm.options.map((o, i) => (
            <button
              key={i}
              type="button"
              onClick={() => onChoose(i)}
              className="flex items-center justify-between gap-3 rounded-lg border border-amber-200 bg-white px-3 py-2 text-start text-sm dark:border-amber-900 dark:bg-neutral-900"
            >
              <bdi className="min-w-0 truncate">{o.label}</bdi>
              <span className="shrink-0 font-medium">{o.kcal} kcal</span>
            </button>
          ))}
        </div>
      )}

      {row.question && (
        <div className="flex flex-col gap-1.5" data-testid="item-question">
          <p dir="auto" className="text-sm text-blue-700">
            {row.question.text}
          </p>
          {row.question.options.length > 0 && (
            <div className="flex flex-wrap gap-1.5" dir="auto">
              {row.question.options.map((o) => (
                <button
                  key={o}
                  type="button"
                  onClick={() => onEdit({ answer: { question: row.question!.text, choice: o } })}
                  className="rounded-full border border-blue-200 px-3 py-1 text-sm text-blue-800 dark:border-blue-900 dark:text-blue-300"
                >
                  {o}
                </button>
              ))}
              {!open && (
                <button
                  type="button"
                  onClick={onToggle}
                  className="rounded-full border border-neutral-200 px-3 py-1 text-sm text-neutral-600 dark:border-neutral-700 dark:text-neutral-300"
                >
                  other…
                </button>
              )}
            </div>
          )}
        </div>
      )}

      {open && <Editor key={row.name} row={row} onEdit={onEdit} onKcal={onKcal} onDelete={onDelete} />}
    </li>
  );
}

function Editor({
  row,
  onEdit,
  onKcal,
  onDelete,
}: {
  row: Row;
  onEdit: (patch: RowPatch) => void;
  onKcal: (kcal: number | null) => void;
  onDelete: () => void;
}) {
  const q = row.quantity ?? 1;
  // Text fields are edited locally and sent on blur, so each keystroke isn't a recalculation.
  const [name, setName] = useState(row.name);
  const [variant, setVariant] = useState(row.variant ?? "");
  const [kcal, setKcal] = useState(row.kcalOverride ? String(row.kcal ?? "") : "");

  return (
    <div className="flex flex-col gap-3 rounded-xl bg-neutral-50 p-3 dark:bg-neutral-800/50" data-testid="item-editor">
      <label className="flex flex-col gap-1 text-xs text-neutral-500">
        Item
        <input
          dir="auto"
          className={input}
          value={name}
          autoFocus={row.name === ""}
          placeholder="e.g. olive oil"
          onChange={(e) => setName(e.target.value)}
          onBlur={() => name.trim() && name !== row.name && onEdit({ name: name.trim(), nameEn: null })}
          onKeyDown={(e) => e.key === "Enter" && (e.target as HTMLInputElement).blur()}
        />
      </label>

      <div className="grid grid-cols-2 gap-2">
        <div className="flex flex-col gap-1 text-xs text-neutral-500">
          Amount
          <div className="flex items-center gap-1">
            <button
              type="button"
              aria-label="less"
              className="h-9 w-9 shrink-0 rounded-lg border border-neutral-200 text-lg dark:border-neutral-700"
              onClick={() => onEdit({ quantity: stepDown(q) })}
            >
              −
            </button>
            <input
              aria-label="quantity"
              inputMode="decimal"
              className={`${input} text-center`}
              key={`${row.key}-${row.quantity}`}
              defaultValue={row.quantity ?? ""}
              onBlur={(e) => {
                const v = Number(e.target.value.replace(",", "."));
                if (e.target.value.trim() !== "" && Number.isFinite(v) && v >= 0) onEdit({ quantity: v });
              }}
              onKeyDown={(e) => e.key === "Enter" && (e.target as HTMLInputElement).blur()}
            />
            <button
              type="button"
              aria-label="more"
              className="h-9 w-9 shrink-0 rounded-lg border border-neutral-200 text-lg dark:border-neutral-700"
              onClick={() => onEdit({ quantity: stepUp(q) })}
            >
              +
            </button>
          </div>
        </div>
        <label className="flex flex-col gap-1 text-xs text-neutral-500">
          Unit
          <input
            dir="auto"
            aria-label="unit"
            list="units"
            className={input}
            key={`${row.key}-${row.unit}`}
            defaultValue={row.unit ?? ""}
            placeholder="pieces"
            onBlur={(e) => onEdit({ unit: e.target.value.trim() || null })}
            onKeyDown={(e) => e.key === "Enter" && (e.target as HTMLInputElement).blur()}
          />
          <datalist id="units">
            {UNITS.map((u) => (
              <option key={u} value={u} />
            ))}
          </datalist>
        </label>
      </div>

      <div className="grid grid-cols-2 gap-2">
        <label className="flex flex-col gap-1 text-xs text-neutral-500">
          Type
          <input
            dir="auto"
            aria-label="type"
            className={input}
            value={variant}
            placeholder="e.g. olive oil"
            onChange={(e) => setVariant(e.target.value)}
            onBlur={() => onEdit({ variant: variant.trim() || null })}
            onKeyDown={(e) => e.key === "Enter" && (e.target as HTMLInputElement).blur()}
          />
        </label>
        <label className="flex flex-col gap-1 text-xs text-neutral-500">
          Preparation
          <select
            aria-label="preparation"
            className={input}
            value={row.preparation ?? ""}
            onChange={(e) => onEdit({ preparation: (e.target.value || null) as Row["preparation"] })}
          >
            <option value="">—</option>
            {PREPARATIONS.filter((p) => p !== "unknown").map((p) => (
              <option key={p} value={p}>
                {PREP_LABELS[p]}
              </option>
            ))}
          </select>
        </label>
      </div>

      <div className="grid grid-cols-2 items-end gap-2">
        <label className="flex flex-col gap-1 text-xs text-neutral-500">
          Calories (optional)
          <input
            aria-label="calories"
            inputMode="numeric"
            className={input}
            value={kcal}
            placeholder={row.kcal !== null && !row.kcalOverride ? `${row.kcal} (estimated)` : "kcal"}
            onChange={(e) => setKcal(e.target.value.replace(/[^\d]/g, ""))}
            onBlur={() => {
              if (kcal === "" && row.kcalOverride) onKcal(null);
              else if (kcal !== "" && Number(kcal) !== row.kcal) onKcal(Number(kcal));
            }}
            onKeyDown={(e) => e.key === "Enter" && (e.target as HTMLInputElement).blur()}
          />
        </label>
        <button
          type="button"
          onClick={onDelete}
          className="h-9 rounded-lg border border-red-200 text-sm text-red-600 dark:border-red-900"
        >
          Delete item
        </button>
      </div>

      {row.foodRefs && row.foodRefs.length > 0 ? (
        <div className="flex flex-col gap-0.5 text-xs text-neutral-500" data-testid="item-basis">
          <p dir="auto">{row.basis?.split(" · ")[0]}</p>
          {row.foodRefs.map((r) => (
            <p key={r.id}>
              {SOURCE_LABELS[r.source]}: <bdi>{r.name}</bdi> · {Math.round(r.kcal100)} kcal/100 g
            </p>
          ))}
          {row.foodRefs.length === 2 && <p>Calories, protein, carbs and fat are the average of the two.</p>}
        </div>
      ) : (
        row.basis && (
          <p dir="auto" className="text-xs text-neutral-500" data-testid="item-basis">
            {row.basis}
          </p>
        )
      )}
      {row.kcalOverride && <p className="text-xs text-neutral-500">Calories set by you. Clear the field to estimate again.</p>}
    </div>
  );
}

function fmt(v: number | null | undefined): string {
  if (v === null || v === undefined) return "?";
  return v >= 10 ? String(Math.round(v)) : String(Math.round(v * 10) / 10);
}
