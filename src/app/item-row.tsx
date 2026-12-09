"use client";

import { useState } from "react";
import { PREPARATIONS } from "@/lib/meal";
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
}: {
  row: Row;
  open: boolean;
  onToggle: () => void;
  onEdit: (patch: RowPatch) => void;
  onKcal: (kcal: number | null) => void;
  onDelete: () => void;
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
        {unnamed ? null : row.kcal === null ? (
          <span
            aria-label="calculating"
            className="h-4 w-14 shrink-0 animate-pulse rounded bg-neutral-200 dark:bg-neutral-700"
          />
        ) : (
          <span className="shrink-0 text-neutral-500" data-testid="item-kcal">
            {row.kcal} kcal
          </span>
        )}
      </button>

      {row.question && (
        <p dir="auto" className="text-sm text-blue-700">
          {row.question.text}
          {row.question.options.length > 0 && (
            <span className="text-neutral-500"> · {row.question.options.join(" / ")}</span>
          )}
        </p>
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

      {row.basis && (
        <p dir="auto" className="text-xs text-neutral-500" data-testid="item-basis">
          {row.basis}
        </p>
      )}
      {row.kcalOverride && <p className="text-xs text-neutral-500">Calories set by you. Clear the field to estimate again.</p>}
    </div>
  );
}
