"use client";

import { CameraSheet } from "./camera-sheet";
import { FrequentFoodsList, FrequentFoodsToggle } from "./frequent-foods";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { MEAL_TYPES, totalKcal, totalMacros, type Estimate, type MealItem } from "@/lib/meal";
import {
  applyEstimates,
  chooseOption,
  contextLine,
  editRow,
  emptyRow,
  fromSaved,
  needsEstimate,
  overrideKcal,
  readyToSave,
  toEstimateItem,
  toRows,
  toSavedItems,
  type Row,
  type RowPatch,
  feedbackOrigins,
} from "@/lib/rows";
import { photoToDataUrl, readBarcode } from "@/lib/photo";
import { ItemRow } from "./item-row";
import { groupByDish } from "@/lib/dish-groups";

type Stage = "idle" | "parsing" | "review" | "saving";

/** Wait this long after the last edit before recalculating. */
const DEBOUNCE_MS = 600;

/** A saved meal opened for editing. */
export type SavedMeal = { id: number; rawText: string; mealType: string | null; localDate: string; items: MealItem[] };

/** `date`: an earlier day to add the meal to (omit for today). */
export function MealEntry({ meal, date }: { meal?: SavedMeal; date?: string }) {
  const router = useRouter();
  const [text, setText] = useState(meal?.rawText ?? "");
  /** A photo of the meal (shrunk data URL), sent to the parser with the text. Not stored. */
  const [photo, setPhoto] = useState<string | null>(null);
  /** A barcode the phone read from the photo (Android Chrome), sent along to be looked up. */
  const [barcode, setBarcode] = useState<string | null>(null);
  const [photoMenu, setPhotoMenu] = useState(false);
  const [frequentOpen, setFrequentOpen] = useState(false);
  const [initialRows] = useState<Row[]>(() => (meal ? fromSaved(meal.items) : []));
  const [rows, setRows] = useState<Row[]>(initialRows);
  const [openKey, setOpenKey] = useState<string | null>(null);
  const [mealType, setMealType] = useState<string>(meal?.mealType ?? "");
  const [stage, setStage] = useState<Stage>(meal ? "review" : "idle");
  const [error, setError] = useState<string | null>(null);
  const [notes, setNotes] = useState<string | null>(null);
  const [inFlight, setInFlight] = useState(0);
  const [estimateError, setEstimateError] = useState<string | null>(null);

  // The latest rows, for the debounced estimate (state may not have re-rendered yet).
  const rowsRef = useRef<Row[]>(initialRows);
  const commit = useCallback((next: Row[]) => {
    rowsRef.current = next;
    setRows(next);
  }, []);
  // "key@version" of rows whose estimate is on its way.
  const sentRef = useRef(new Set<string>());
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  // Bumped when the list is replaced, so answers for an old list are dropped.
  const listId = useRef(0);
  // What the app suggested (parse result plus first estimates), to record what the person changed.
  const draftRef = useRef<MealItem[] | null>(meal ? meal.items : null);
  const draftIdRef = useRef<string | null>(null);
  const traceIdRef = useRef<string | null>(null);

  /** Estimates one row, with the rest of the meal as context. */
  const estimateRow = useCallback(
    async (row: Row) => {
      const id = `${row.key}@${row.version}`;
      sentRef.current.add(id);
      const context = rowsRef.current.filter((r) => r.key !== row.key && r.name.trim()).map(contextLine);
      const list = listId.current;
      setInFlight((n) => n + 1);
      try {
        const res = await fetch("/api/meals/estimate", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ items: [toEstimateItem(row)], context, draftId: draftIdRef.current ?? undefined }),
        });
        const data = (await res.json().catch(() => ({}))) as { estimates?: Estimate[]; error?: string };
        if (!res.ok || !data.estimates) throw new Error(data.error);
        if (list === listId.current) {
          commit(applyEstimates(rowsRef.current, [{ key: row.key, version: row.version }], data.estimates));
          // The first estimate of an untouched row is part of what the app suggested.
          const fresh = rowsRef.current.find((r) => r.key === row.key);
          const draft = draftRef.current;
          if (fresh && fresh.version === 0 && fresh.origin !== undefined && draft?.[fresh.origin])
            draft[fresh.origin] = { ...draft[fresh.origin], kcal: fresh.kcal, gramsEstimate: fresh.gramsEstimate, foodRefs: fresh.foodRefs };
        }
      } catch (e) {
        if (list === listId.current)
          setEstimateError((e instanceof Error && e.message) || "Couldn't work out the calories. Try again.");
      } finally {
        sentRef.current.delete(id);
        setInFlight((n) => n - 1);
      }
    },
    [commit],
  );

  /** Estimates every row that has no calories yet, each in its own request, all at once. */
  const flush = useCallback(() => {
    setEstimateError(null);
    rowsRef.current
      .filter((r) => needsEstimate(r) && !sentRef.current.has(`${r.key}@${r.version}`))
      .forEach((r) => void estimateRow(r));
  }, [estimateRow]);

  const schedule = useCallback(
    (delay = DEBOUNCE_MS) => {
      if (timerRef.current) clearTimeout(timerRef.current);
      timerRef.current = setTimeout(flush, delay);
    },
    [flush],
  );

  useEffect(() => () => void (timerRef.current && clearTimeout(timerRef.current)), []);

  function resetList(next: Row[]) {
    listId.current++;
    sentRef.current.clear();
    commit(next);
    setOpenKey(null);
    setEstimateError(null);
  }

  async function analyze() {
    setError(null);
    draftIdRef.current = crypto.randomUUID();
    traceIdRef.current = null;
    resetList([]);
    setStage("parsing");
    try {
      const res = await fetch("/api/meals/parse", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text, image: photo ?? undefined, barcode: (photo && barcode) || undefined, draftId: draftIdRef.current }),
      });
      const data = (await res.json().catch(() => ({}))) as { items?: MealItem[]; notes?: string | null; traceId?: string | null; error?: string };
      if (!res.ok || !data.items) throw new Error(data.error);
      if (data.items.length === 0) {
        // Nothing to eat in it (e.g. a photo of a street): the model's notes say why.
        setError(data.notes || "Couldn't find any food or drink in this. Try a clearer photo, or type what you ate.");
        setStage("idle");
        return;
      }
      draftRef.current = data.items.map((i) => ({ ...i }));
      traceIdRef.current = data.traceId ?? null;
      // Show what was understood now; calories fill in when the estimate returns.
      resetList(toRows(data.items));
      setNotes(data.notes ?? null);
      setStage("review");
      schedule(0);
    } catch (e) {
      setError((e instanceof Error && e.message) || "Couldn't analyze the meal. Try again.");
      setStage("idle");
    }
  }

  function update(key: string, change: (row: Row) => Row) {
    commit(rowsRef.current.map((r) => (r.key === key ? change(r) : r)));
    schedule();
  }

  /** When analyzing fails: go straight to the list with one empty item to fill in by hand. */
  function enterManually() {
    setError(null);
    if (!meal) draftRef.current = [];
    resetList([emptyRow()]);
    setNotes(null);
    setStage("review");
    setOpenKey(rowsRef.current[0].key);
  }

  function addItem() {
    const row = emptyRow();
    commit([...rowsRef.current, row]);
    setOpenKey(row.key);
  }

  async function save() {
    setError(null);
    setStage("saving");
    try {
      const res = await fetch(meal ? `/api/meals/${meal.id}` : "/api/meals", {
        method: meal ? "PUT" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          rawText: text.trim() || describeRows(rows),
          items: toSavedItems(rows),
          mealType: mealType || null,
          localDate: date,
          feedback: draftRef.current
            ? {
                draftId: draftIdRef.current,
                traceId: traceIdRef.current,
                draft: draftRef.current,
                origin: feedbackOrigins(rows),
                photo: Boolean(photo),
              }
            : undefined,
        }),
      });
      if (!res.ok) throw new Error();
      if (meal) {
        router.push(`/?date=${meal.localDate}`);
        router.refresh();
        return;
      }
      setText("");
      setPhoto(null);
      draftRef.current = draftIdRef.current = traceIdRef.current = null;
      resetList([]);
      setNotes(null);
      setMealType("");
      setStage("idle");
      router.refresh();
    } catch {
      setError("Couldn't save the meal. Try again.");
      setStage("review");
    }
  }

  async function remove() {
    if (!meal || !window.confirm("Delete this meal?")) return;
    setError(null);
    setStage("saving");
    const res = await fetch(`/api/meals/${meal.id}`, { method: "DELETE" }).catch(() => null);
    if (!res?.ok) {
      setError("Couldn't delete the meal. Try again.");
      setStage("review");
      return;
    }
    router.push(`/?date=${meal.localDate}`);
    router.refresh();
  }

  /** Back to the text step when what's being analyzed changes. */
  function inputChanged() {
    if (stage === "review") {
      resetList([]);
      setStage("idle");
    }
  }

  async function pickPhoto(file: File | undefined) {
    if (!file) return;
    setError(null);
    try {
      const [url, code] = await Promise.all([photoToDataUrl(file), readBarcode(file)]);
      setPhoto(url);
      setBarcode(code);
      inputChanged();
    } catch {
      setError("Couldn't read this photo. Try another one.");
    }
  }

  const busy = stage === "parsing" || stage === "saving";
  const ready = readyToSave(rows);

  return (
    <section className="flex flex-col gap-3 rounded-3xl bg-white p-4 shadow-sm ring-1 ring-black/5 dark:bg-stone-900 dark:ring-white/10">
      <label htmlFor="meal-text" className="text-base font-semibold">
        {date && !meal ? `Add a meal to ${date}` : "What did you eat?"}
      </label>
      <textarea
        id="meal-text"
        dir="auto"
        rows={3}
        value={text}
        onChange={(e) => {
          setText(e.target.value);
          inputChanged();
        }}
        placeholder={photo ? "Anything the photo doesn't show (optional)" : "1 cup of water, salad of 5 tomatoes, 3 cucumbers, 1 onion, 1 tbsp oil"}
        className="w-full rounded-2xl border border-stone-200 bg-stone-50 p-3 text-base outline-none transition placeholder:text-stone-400 focus:border-orange-400 focus:bg-white focus:ring-4 focus:ring-orange-500/15 dark:border-stone-700 dark:bg-stone-950"
      />
      {!meal &&
        (photo ? (
          <div className="flex items-center gap-3">
            {/* eslint-disable-next-line @next/next/no-img-element -- a local data URL */}
            <img src={photo} alt="Meal photo" className="h-20 w-20 rounded-xl object-cover" data-testid="photo-preview" />
            <div className="flex flex-col items-start gap-1">
              <p className="text-xs text-stone-500 dark:text-stone-400">
                Food, a nutrition label or a barcode. Photos take longer to analyze, usually 5–15 seconds.
                {barcode && <span data-testid="photo-barcode"> Barcode {barcode} found.</span>}
              </p>
              <button
                type="button"
                disabled={busy}
                onClick={() => {
                  setPhoto(null);
                  setBarcode(null);
                  inputChanged();
                }}
                className="text-sm text-stone-500 dark:text-stone-400"
              >
                Remove photo
              </button>
            </div>
          </div>
        ) : (
          <div className="flex flex-col gap-2">
            <div className="flex flex-wrap items-center gap-2">
              {/* One button: the in-app camera opens at once, with the gallery next to the shutter. */}
              <button
                type="button"
                onClick={() => setPhotoMenu(true)}
                className="cursor-pointer rounded-full border border-orange-200 bg-orange-100 px-3 py-1.5 text-sm font-medium text-orange-700 transition active:scale-[0.98] dark:border-orange-900 dark:bg-orange-950 dark:text-orange-400"
              >
                📷 Add a photo
              </button>
              <FrequentFoodsToggle open={frequentOpen} onToggle={() => setFrequentOpen((v) => !v)} />
            </div>
            {frequentOpen && (
              <FrequentFoodsList
                onPick={(add) => {
                  setText((t) => (t.trim() ? `${t.trim().replace(/[,،]$/, "")}, ${add}` : add));
                  inputChanged();
                }}
              />
            )}
          </div>
        ))}
      {photoMenu && (
        <CameraSheet
          onClose={() => setPhotoMenu(false)}
          onPhoto={(file) => {
            setPhotoMenu(false);
            void pickPhoto(file);
          }}
        />
      )}
      {stage !== "review" && stage !== "saving" && (
        <button
          onClick={analyze}
          disabled={busy || (!text.trim() && !photo)}
          className="rounded-2xl bg-orange-500 py-3 font-semibold text-white transition active:scale-[0.98] disabled:opacity-50 disabled:opacity-50"
        >
          {stage === "parsing" ? (photo ? "Analyzing the photo…" : "Analyzing…") : "Analyze"}
        </button>
      )}

      {(stage === "review" || stage === "saving") && (
        <>
          <p className="text-xs text-stone-400">Tap an item to change it.</p>
          <ItemList
            rows={rows}
            openKey={openKey}
            onToggle={(key) => setOpenKey((k) => (k === key ? null : key))}
            onEdit={(key, patch) => update(key, (r) => editRow(r, patch))}
            onKcal={(key, kcal) => update(key, (r) => overrideKcal(r, kcal))}
            onDelete={(key) => commit(rowsRef.current.filter((r) => r.key !== key))}
            onChoose={(key, i) => commit(rowsRef.current.map((r) => (r.key === key ? chooseOption(r, i) : r)))}
          />
          <button
            type="button"
            onClick={addItem}
            className="self-start rounded-full px-1 text-sm font-medium text-orange-700 dark:text-orange-400"
          >
            + Add item
          </button>
          {notes && (
            <p dir="auto" className="text-sm text-stone-500 dark:text-stone-400">
              {notes}
            </p>
          )}
          {estimateError && (
            <div role="alert" className="flex items-center justify-between gap-3 text-sm text-red-600 dark:text-red-400">
              <span>{estimateError}</span>
              <button onClick={flush} className="rounded-lg border border-red-200 px-3 py-1">
                Retry
              </button>
            </div>
          )}
          {rows.some((r) => r.notFound) && (
            <p className="text-sm text-red-700 dark:text-red-400">
              Some items aren&apos;t in the nutrition databases. Rename them or type their calories to save.
            </p>
          )}
          <div className="flex items-center justify-between border-t border-stone-100 pt-3 text-lg font-semibold dark:border-stone-800">
            <span>Total</span>
            <span data-testid="meal-total">
              {ready ? `${totalKcal(rows)} kcal` : inFlight > 0 || rows.some(needsEstimate) ? "calculating…" : "—"}
            </span>
          </div>
          {ready && (
            <p className="-mt-2 text-end text-xs text-stone-500 dark:text-stone-400" data-testid="meal-macros">
              {(({ protein, carbs, fat }) => `Protein ${protein} g · Carbs ${carbs} g · Fat ${fat} g`)(totalMacros(rows))}
            </p>
          )}
          <select
            aria-label="Meal type (optional)"
            value={mealType}
            onChange={(e) => setMealType(e.target.value)}
            className="rounded-2xl border border-stone-200 bg-stone-50 p-2.5 dark:border-stone-700 dark:bg-stone-950"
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
            className="rounded-2xl bg-orange-500 py-3 font-semibold text-white transition active:scale-[0.98] disabled:opacity-50 disabled:opacity-50"
          >
            {stage === "saving" ? "Saving…" : meal ? "Save changes" : "Save"}
          </button>
          {meal && (
            <button
              type="button"
              onClick={remove}
              disabled={busy}
              className="rounded-xl border border-red-200 py-2 text-sm text-red-600 disabled:opacity-50 dark:border-red-900 dark:text-red-400"
            >
              Delete meal
            </button>
          )}
        </>
      )}

      {error && (
        <div role="alert" className="flex flex-col gap-2 text-sm text-red-600 dark:text-red-400">
          <p>{error}</p>
          {stage === "idle" && (
            <div className="flex gap-2">
              <button onClick={analyze} disabled={!text.trim() && !photo} className="rounded-lg border border-red-200 px-3 py-1">
                Retry
              </button>
              <button onClick={enterManually} className="rounded-lg border border-stone-200 px-3 py-1 text-stone-600">
                Enter kcal manually
              </button>
            </div>
          )}
        </div>
      )}
    </section>
  );
}

/** A name for a meal entered by photo only: "espresso, milk, banana". */
function describeRows(rows: Row[]): string {
  return rows
    .map((r) => r.name.trim())
    .filter(Boolean)
    .join(", ")
    .slice(0, 2000);
}

/** The meal's items, in order. */
function ItemList({
  rows,
  openKey,
  onToggle,
  onEdit,
  onKcal,
  onDelete,
  onChoose,
}: {
  rows: Row[];
  openKey: string | null;
  onToggle: (key: string) => void;
  onEdit: (key: string, patch: RowPatch) => void;
  onKcal: (key: string, kcal: number | null) => void;
  onDelete: (key: string) => void;
  onChoose: (key: string, index: number) => void;
}) {
  return (
    <ul className="flex flex-col divide-y divide-stone-100 dark:divide-stone-800" data-testid="parsed-items">
      {groupByDish(rows).map((group) => {
        const items = group.items.map((row) => (
          <ItemRow
            key={row.key}
            row={row}
            open={openKey === row.key}
            onToggle={() => onToggle(row.key)}
            onEdit={(patch) => onEdit(row.key, patch)}
            onKcal={(kcal) => onKcal(row.key, kcal)}
            onDelete={() => onDelete(row.key)}
            onChoose={(i) => onChoose(row.key, i)}
          />
        ));
        if (!group.dish) return items;
        // A dish broken into its ingredients: its name and total, then the ingredients.
        return (
          <li key={`dish-${group.dish}`} className="flex flex-col py-2" data-testid="dish-group">
            <div className="flex items-baseline justify-between gap-3 rounded-xl bg-orange-50 px-3 py-2 dark:bg-orange-950/40">
              <span className="font-semibold" dir="auto">
                {group.dish}
              </span>
              <span className="shrink-0 text-sm font-semibold text-orange-700 dark:text-orange-400" data-testid="dish-kcal">
                {group.kcal === null ? "…" : `${group.kcal.toLocaleString()} kcal`}
              </span>
            </div>
            <ul className="flex flex-col divide-y divide-stone-100 border-s-2 border-orange-100 ps-3 dark:divide-stone-800 dark:border-orange-950">
              {items}
            </ul>
          </li>
        );
      })}
    </ul>
  );
}
