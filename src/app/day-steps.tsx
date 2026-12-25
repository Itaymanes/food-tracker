"use client";

import { useEffect, useState } from "react";

type Steps = { connected: false } | { connected: true; steps: number | null; stepGoal: number | null; error?: "key" | "unavailable" };

/** The day's steps from the person's own Garmin, loaded after the page so it never slows it down. */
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
  if (data.error === "key" && data.steps === null)
    return (
      <a href="/profile" className="text-sm text-white/90 underline" data-testid="day-steps">
        👟 Garmin key needs renewing
      </a>
    );
  if (data.steps === null) return null;
  return (
    <p className="text-sm text-white/90" data-testid="day-steps">
      👟 {data.steps.toLocaleString()} steps{data.stepGoal ? ` of ${data.stepGoal.toLocaleString()}` : ""}
    </p>
  );
}
