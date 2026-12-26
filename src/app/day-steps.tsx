"use client";

import { useCallback, useEffect, useState } from "react";

type Steps =
  | { connected: false }
  | { connected: true; steps: number | null; stepGoal: number | null; totalKcal: number | null; activeKcal: number | null; error?: "key" | "unavailable"; updatedAt?: string };

/** The day's steps and calories burned, from the person's own Garmin, loaded after the page so it never slows it down. */
export function DaySteps({ date }: { date: string }) {
  const [data, setData] = useState<Steps | null>(null);
  const [loading, setLoading] = useState(false);
  const load = useCallback(
    (fresh: boolean) =>
      fetch(`/api/steps?date=${date}${fresh ? "&fresh=1" : ""}`, { cache: "no-store" })
        .then((r) => (r.ok ? r.json() : null))
        .then((d: Steps | null) => d && setData(d))
        .catch(() => {})
        .finally(() => setLoading(false)),
    [date],
  );
  // On open, when the app comes back to the screen, and every 10 minutes while it is open:
  // an installed app can stay open for days without reloading the page.
  useEffect(() => {
    void load(false);
    const onShow = () => document.visibilityState === "visible" && void load(false);
    document.addEventListener("visibilitychange", onShow);
    const timer = setInterval(() => document.visibilityState === "visible" && void load(false), 10 * 60_000);
    return () => {
      document.removeEventListener("visibilitychange", onShow);
      clearInterval(timer);
    };
  }, [load]);

  if (!data?.connected) return null;
  if (data.error === "key" && data.steps === null && data.totalKcal === null)
    return (
      <a href="/profile" className="text-sm text-orange-700 underline dark:text-orange-400" data-testid="day-steps">
        Garmin key needs renewing
      </a>
    );
  const empty = data.steps === null && data.totalKcal === null;
  const time = data.updatedAt
    ? new Date(data.updatedAt).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", timeZone: "Asia/Jerusalem" })
    : null;
  return (
    <>
      {data.totalKcal !== null && (
        <p data-testid="day-burned">
          🔥 <b>{data.totalKcal.toLocaleString()}</b> burned
          {data.activeKcal ? <span className="text-xs text-stone-500 dark:text-stone-400"> · {data.activeKcal.toLocaleString()} active</span> : null}
        </p>
      )}
      {data.steps !== null && (
        <p data-testid="day-steps">
          👟 <b>{data.steps.toLocaleString()}</b> steps
        </p>
      )}
      {/* Tap to ask Garmin now. Garmin only has new steps after the watch syncs with Garmin Connect. */}
      <button
        type="button"
        onClick={() => {
          setLoading(true);
          void load(true);
        }}
        disabled={loading}
        className="self-start text-xs text-stone-500 underline decoration-dotted disabled:no-underline dark:text-stone-400"
        data-testid="steps-refresh"
      >
        {loading ? "Updating from Garmin…" : empty ? "No Garmin data for this day yet ↻" : `Garmin · updated ${time ?? "—"} ↻`}
      </button>
    </>
  );
}
