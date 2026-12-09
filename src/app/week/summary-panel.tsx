"use client";

import { useState } from "react";

type Summary = { narrative: string; suggestions: string[] };

/** The model-written summary of the week, written on demand. */
export function SummaryPanel({ start, initial, canWrite }: { start: string; initial: Summary | null; canWrite: boolean }) {
  const [summary, setSummary] = useState<Summary | null>(initial);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function write() {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/week/summary", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ start }),
      });
      const data = (await res.json().catch(() => ({}))) as Partial<Summary> & { error?: string };
      if (!res.ok || !data.narrative) throw new Error(data.error);
      setSummary({ narrative: data.narrative, suggestions: data.suggestions ?? [] });
    } catch (e) {
      setError((e instanceof Error && e.message) || "Couldn't write the summary. Try again.");
    } finally {
      setBusy(false);
    }
  }

  if (!canWrite && !summary) return null;
  return (
    <section className="flex flex-col gap-2 rounded-2xl bg-white p-4 shadow-sm dark:bg-neutral-900" data-testid="week-summary">
      {summary && (
        <div dir="auto" className="flex flex-col gap-2">
          <p>{summary.narrative}</p>
          {summary.suggestions.length > 0 && (
            <ul className="list-disc ps-5 text-sm text-neutral-600 dark:text-neutral-300">
              {summary.suggestions.map((s, i) => (
                <li key={i}>{s}</li>
              ))}
            </ul>
          )}
        </div>
      )}
      {error && (
        <p role="alert" className="text-sm text-red-600">
          {error}
        </p>
      )}
      {canWrite && (
        <button
          onClick={write}
          disabled={busy}
          className={
            summary
              ? "self-start text-sm text-green-700 disabled:opacity-50"
              : "rounded-2xl bg-gradient-to-r from-emerald-500 to-green-600 py-3 font-semibold text-white shadow-md shadow-green-600/25 transition active:scale-[0.98] disabled:opacity-50 disabled:shadow-none disabled:opacity-50"
          }
        >
          {busy ? "Writing…" : summary ? "Rewrite summary" : "Write a summary of the week"}
        </button>
      )}
    </section>
  );
}
