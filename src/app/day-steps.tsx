"use client";

import { useEffect, useState } from "react";

type Steps =
  | { connected: false }
  | { connected: true; steps: number | null; stepGoal: number | null; totalKcal: number | null; activeKcal: number | null; error?: "key" | "unavailable" };

/** The day's steps and calories burned, from the person's own Garmin, loaded after the page so it never slows it down. */
export function DaySteps({ date }: { date: string }) {
  const [data, setData] = useState<Steps | null>(null);
  useEffect(() => {
    let live = true;
    fetch(`/api/steps?date=${date}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d: Steps | null) => live && setData(d))
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [date]);

  if (!data?.connected) return null;
  if (data.error === "key" && data.steps === null && data.totalKcal === null)
    return (
      <a href="/profile" className="text-sm text-orange-700 underline dark:text-orange-400" data-testid="day-steps">
        Garmin key needs renewing
      </a>
    );
  if (data.steps === null && data.totalKcal === null) return null;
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
    </>
  );
}
