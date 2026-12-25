"use client";

import { useState } from "react";
import { SOURCE_LABELS } from "@/lib/meal";
import { amountFromAnswer, isNoneAnswer, type Row, type RowPatch } from "@/lib/rows";

const UNITS = ["g", "ml", "cup", "tbsp", "tsp", "slice", "piece", "bowl", "plate", "glass", "can",
  "גרם", "מ\"ל", "כוס", "כף", "כפית", "פרוסה", "יחידה", "קערה", "צלחת", "פחית"];

const input =
  "w-full min-w-0 rounded-lg border border-stone-200 px-2 py-1.5 text-base dark:border-stone-700 dark:bg-stone-950";

/** Steps of 1, or of ¼ below 1 (½ cup, ¼ avocado). */
function stepUp(q: number): number {
  return q < 1 ? +(q + 0.25).toFixed(2) : q + 1;
}
function stepDown(q: number): number {
  return q > 1 ? q - 1 : Math.max(0, +(q - 0.25).toFixed(2));
}

/** One item: a line with its calories, an optional question, and an editor on tap. */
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
  // One kind of question on screen: which food it was (with calories), or what the parser wants to know.
  const question = row.confirm
    ? {
        text: row.confirm.question,
        options: row.confirm.options.map((o, i) => ({ label: o.label, kcal: o.kcal, pick: () => onChoose(i) })),
      }
    : row.question
      ? {
          text: row.question.text,
          options: row.question.options.map((o) => ({
            label: o,
            kcal: null,
            // "No" (it wasn't in the dish) removes the ingredient; "1 tbsp" sets the amount;
            // other answers ("olive oil") go to the estimate as an answer.
            pick: () =>
              isNoneAnswer(o) ? onDelete() : onEdit(amountFromAnswer(o, row.name) ?? { answer: { question: row.question!.text, choice: o } }),
          })),
        }
      : null;

  return (
    <li className="flex flex-col gap-1.5 py-2.5" data-testid="item-row">
      <button type="button" onClick={onToggle} aria-expanded={open} className="flex items-center justify-between gap-3 text-start">
        <span dir="auto" className={`min-w-0 ${unnamed ? "text-stone-400" : ""}`}>
          {unnamed ? "New item" : [row.quantity, row.unit, row.name].filter((p) => p !== null && p !== undefined && p !== "").join(" ")}
          {row.answer && <span className="text-stone-500 dark:text-stone-400" data-testid="item-answer"> · {row.answer.choice}</span>}
        </span>
        {unnamed ? null : row.notFound ? (
          <span className="shrink-0 rounded-full bg-red-50 px-2 text-xs text-red-700 dark:text-red-400 dark:bg-red-950" data-testid="item-not-found">
            not found
          </span>
        ) : row.kcal === null ? (
          <span aria-label="calculating" className="h-4 w-14 shrink-0 animate-pulse rounded bg-stone-200 dark:bg-stone-700" />
        ) : (
          <span className={`shrink-0 ${row.confirm ? "text-amber-700" : "text-stone-500"}`} data-testid="item-kcal">
            {row.confirm ? "≈ " : ""}
            {row.kcal} kcal
          </span>
        )}
      </button>

      {row.proteinG != null && row.kcal !== null && (
        <p className="-mt-1 text-xs text-stone-400" data-testid="item-macros">
          P {fmt(row.proteinG)} g · C {fmt(row.carbsG)} g · F {fmt(row.fatG)} g
        </p>
      )}
      {row.notFound && !open && (
        <p className="text-xs text-red-700 dark:text-red-400">Not in the nutrition databases: tap to rename it or type the calories.</p>
      )}

      {question && (
        <div className="flex flex-col gap-1.5" data-testid="item-question">
          <p dir="auto" className="text-sm text-amber-800 dark:text-amber-300">
            {question.text}
          </p>
          <div className="flex flex-wrap gap-1.5" dir="auto">
            {question.options.map((o, i) => (
              <button
                key={i}
                type="button"
                onClick={o.pick}
                className="rounded-full border border-amber-200 px-3 py-1 text-sm dark:border-amber-900"
              >
                <bdi>{o.label}</bdi>
                {o.kcal !== null && <span className="text-stone-500 dark:text-stone-400"> · {o.kcal} kcal</span>}
              </button>
            ))}
            {!open && (
              <button
                type="button"
                onClick={onToggle}
                className="rounded-full border border-stone-200 px-3 py-1 text-sm text-stone-500 dark:border-stone-700 dark:text-stone-400"
              >
                other…
              </button>
            )}
          </div>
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
  const [kcal, setKcal] = useState(row.kcalOverride ? String(row.kcal ?? "") : "");

  return (
    <div className="flex flex-col gap-3 rounded-xl bg-stone-50 p-3 dark:bg-stone-800/50" data-testid="item-editor">
      <label className="flex flex-col gap-1 text-xs text-stone-500 dark:text-stone-400">
        Item
        <input
          dir="auto"
          className={input}
          value={name}
          autoFocus={row.name === ""}
          placeholder="e.g. olive oil, fried egg"
          onChange={(e) => setName(e.target.value)}
          onBlur={() => name.trim() && name !== row.name && onEdit({ name: name.trim(), nameEn: null, variant: null, preparation: null })}
          onKeyDown={(e) => e.key === "Enter" && (e.target as HTMLInputElement).blur()}
        />
      </label>

      <div className="grid grid-cols-2 gap-2">
        <div className="flex flex-col gap-1 text-xs text-stone-500 dark:text-stone-400">
          Amount
          <div className="flex items-center gap-1">
            <button
              type="button"
              aria-label="less"
              className="h-9 w-9 shrink-0 rounded-lg border border-stone-200 text-lg dark:border-stone-700"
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
              className="h-9 w-9 shrink-0 rounded-lg border border-stone-200 text-lg dark:border-stone-700"
              onClick={() => onEdit({ quantity: stepUp(q) })}
            >
              +
            </button>
          </div>
        </div>
        <label className="flex flex-col gap-1 text-xs text-stone-500 dark:text-stone-400">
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

      <div className="grid grid-cols-2 items-end gap-2">
        <label className="flex flex-col gap-1 text-xs text-stone-500 dark:text-stone-400">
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
          className="h-9 rounded-lg border border-red-200 text-sm text-red-600 dark:border-red-900 dark:text-red-400"
        >
          Delete item
        </button>
      </div>

      {row.foodRefs && row.foodRefs.length > 0 ? (
        <div className="flex flex-col gap-0.5 text-xs text-stone-500 dark:text-stone-400" data-testid="item-basis">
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
          <p dir="auto" className="text-xs text-stone-500 dark:text-stone-400" data-testid="item-basis">
            {row.basis}
          </p>
        )
      )}
      {row.kcalOverride && <p className="text-xs text-stone-500 dark:text-stone-400">Calories set by you. Clear the field to estimate again.</p>}
    </div>
  );
}

function fmt(v: number | null | undefined): string {
  if (v === null || v === undefined) return "?";
  return v >= 10 ? String(Math.round(v)) : String(Math.round(v * 10) / 10);
}
