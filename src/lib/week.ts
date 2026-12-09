import { addDays } from "./dates";

export type DayTotals = { date: string; kcal: number; protein: number; carbs: number; fat: number; meals: number };

/** The Sunday that starts the week containing `date` (weeks run Sunday to Saturday, as in Israel). */
export function weekStart(date: string): string {
  const weekday = new Date(`${date}T12:00:00Z`).getUTCDay(); // 0 = Sunday
  return addDays(date, -weekday);
}

export type WeekStats = {
  total: number;
  /** Days with at least one meal; averages are over these, so a day not logged doesn't pull them down. */
  loggedDays: number;
  avgKcal: number;
  avgMacros: { protein: number; carbs: number; fat: number };
  highest: DayTotals | null;
  lowest: DayTotals | null;
};

export function weekStats(days: DayTotals[]): WeekStats {
  const logged = days.filter((d) => d.meals > 0);
  const n = logged.length;
  const avg = (k: "kcal" | "protein" | "carbs" | "fat") => (n ? Math.round(logged.reduce((s, d) => s + d[k], 0) / n) : 0);
  const byKcal = [...logged].sort((a, b) => a.kcal - b.kcal);
  return {
    total: logged.reduce((s, d) => s + d.kcal, 0),
    loggedDays: n,
    avgKcal: avg("kcal"),
    avgMacros: { protein: avg("protein"), carbs: avg("carbs"), fat: avg("fat") },
    highest: n > 1 ? byKcal[n - 1] : null,
    lowest: n > 1 ? byKcal[0] : null,
  };
}
