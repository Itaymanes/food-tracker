export const DEFAULT_TIME_ZONE = "Asia/Jerusalem";

/** The calendar date (YYYY-MM-DD) of `at` in the given time zone. */
export function localDate(at: Date = new Date(), timeZone = DEFAULT_TIME_ZONE): string {
  // en-CA formats as YYYY-MM-DD.
  return new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(at);
}

export function localTime(at: Date, timeZone = DEFAULT_TIME_ZONE): string {
  return new Intl.DateTimeFormat("en-GB", {
    timeZone,
    hour: "2-digit",
    minute: "2-digit",
  }).format(at);
}

/** YYYY-MM-DD plus `days` (negative for earlier), as calendar days. */
export function addDays(date: string, days: number): string {
  const d = new Date(`${date}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

export function isIsoDate(s: string | null | undefined): s is string {
  return Boolean(s && /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(`${s}T12:00:00Z`)));
}

/** The instant when the clock in `timeZone` shows `date` at `time` (HH:MM). */
export function zonedTime(date: string, time: string, timeZone = DEFAULT_TIME_ZONE): Date {
  const guess = new Date(`${date}T${time}:00Z`);
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("en-CA", {
      timeZone,
      hourCycle: "h23",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
    })
      .formatToParts(guess)
      .map((p) => [p.type, p.value]),
  );
  const shown = Date.parse(`${parts.year}-${parts.month}-${parts.day}T${parts.hour}:${parts.minute}:00Z`);
  return new Date(guess.getTime() - (shown - guess.getTime()));
}

/** Usual time of day for a meal added to a past day afterwards. */
const MEAL_TIMES: Record<string, string> = { breakfast: "08:00", lunch: "13:00", dinner: "19:30", snack: "16:00" };

export function pastMealTime(date: string, mealType: string | null | undefined, timeZone = DEFAULT_TIME_ZONE): Date {
  return zonedTime(date, MEAL_TIMES[mealType ?? ""] ?? "12:00", timeZone);
}
