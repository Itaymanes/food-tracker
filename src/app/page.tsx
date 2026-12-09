import Link from "next/link";
import { connection } from "next/server";
import { redirect } from "next/navigation";
import { firstName, requireEmail } from "@/lib/auth/server";
import { SignOutButton } from "./login/buttons";
import { addDays, isIsoDate, localDate, localTime } from "@/lib/dates";
import { getDay } from "@/lib/meals-repo";
import { getProfile } from "@/lib/profile-repo";
import { DaySummary } from "./day-summary";
import { MealEntry } from "./meal-entry";

/** "Today", "Yesterday" or e.g. "Sun, 7 Dec". */
function dayLabel(date: string, today: string): string {
  if (date === today) return "Today";
  if (date === addDays(today, -1)) return "Yesterday";
  return new Intl.DateTimeFormat("en-GB", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" }).format(
    new Date(`${date}T12:00:00Z`),
  );
}

const MEAL_ICONS: Record<string, string> = { breakfast: "🍳", lunch: "🥗", dinner: "🍽️", snack: "🍎" };

export default async function Home({ searchParams }: { searchParams: Promise<{ date?: string }> }) {
  await connection(); // per-request: reads the session cookie
  const email = await requireEmail();
  if (!email) redirect("/login");

  const today = localDate();
  const asked = (await searchParams).date;
  const date = isIsoDate(asked) && asked < today ? asked : today;
  const [day, { target }, name] = await Promise.all([getDay(email, date), getProfile(email), firstName()]);
  const isToday = date === today;

  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col gap-5 p-4">
      <header className="flex flex-col gap-4">
        <div className="flex items-center justify-between">
          <nav className="flex items-center gap-1 text-sm font-medium" aria-label="Days">
            <Link
              href={`/?date=${addDays(date, -1)}`}
              className="flex h-8 w-8 items-center justify-center rounded-full bg-neutral-200/60 text-lg text-neutral-600 dark:bg-neutral-800 dark:text-neutral-300"
              aria-label="Previous day"
            >
              ‹
            </Link>
            <span data-testid="day-label" className="px-2">
              {dayLabel(date, today)}
              <span className="ms-1.5 font-normal text-neutral-400">{date.slice(5).split("-").reverse().join("/")}</span>
            </span>
            {!isToday && (
              <Link
                href={addDays(date, 1) === today ? "/" : `/?date=${addDays(date, 1)}`}
                className="flex h-8 w-8 items-center justify-center rounded-full bg-neutral-200/60 text-lg text-neutral-600 dark:bg-neutral-800 dark:text-neutral-300"
                aria-label="Next day"
              >
                ›
              </Link>
            )}
          </nav>
          <div className="flex items-center gap-1 text-sm font-medium">
            <Link href="/week" className="rounded-full bg-green-50 px-3 py-1.5 text-green-700 dark:bg-green-950 dark:text-green-400">
              Week
            </Link>
            <Link href="/profile" className="rounded-full bg-green-50 px-3 py-1.5 text-green-700 dark:bg-green-950 dark:text-green-400">
              Profile
            </Link>
            <SignOutButton className="px-2 py-1.5 text-neutral-400" />
          </div>
        </div>
        <h1 className="px-1 text-2xl font-semibold" dir="auto" data-testid="greeting">
          Hello{name ? ` ${name}` : ""}
        </h1>
        <DaySummary totalKcal={day.totalKcal} target={target} macros={day.macros} />
        {!isToday && (
          <Link href="/" className="self-center text-sm font-medium text-green-700 dark:text-green-400">
            Back to today
          </Link>
        )}
      </header>

      <MealEntry key={date} date={isToday ? undefined : date} />

      <section className="flex flex-col gap-3">
        <h2 className="px-1 text-sm font-semibold text-neutral-500">{isToday ? "Today's meals" : "Meals"}</h2>
        {day.meals.length === 0 && (
          <p className="rounded-2xl border border-dashed border-neutral-300 p-6 text-center text-sm text-neutral-400 dark:border-neutral-700">
            Nothing logged yet.
          </p>
        )}
        <ul className="flex flex-col gap-3">
          {day.meals.map((m) => (
            <li key={m.id}>
              <Link
                href={`/meals/${m.id}`}
                className="block rounded-2xl bg-white p-4 shadow-sm ring-1 ring-black/5 transition active:scale-[0.99] dark:bg-neutral-900 dark:ring-white/10"
                data-testid="saved-meal"
              >
                <div className="flex items-center justify-between gap-3">
                  <span className="flex items-center gap-2 text-xs text-neutral-500">
                    <span className="flex h-8 w-8 items-center justify-center rounded-full bg-green-50 text-base dark:bg-green-950" aria-hidden>
                      {MEAL_ICONS[m.mealType ?? ""] ?? "🍴"}
                    </span>
                    <span>
                      <span className="font-medium capitalize text-neutral-700 dark:text-neutral-300">{m.mealType ?? "Meal"}</span>
                      {" · "}
                      {localTime(m.eatenAt, day.timeZone)}
                    </span>
                  </span>
                  <span className="font-semibold text-green-700 dark:text-green-400">{m.totalKcal} kcal</span>
                </div>
                <ul className="mt-3 flex flex-col gap-1 border-t border-neutral-100 pt-3 text-sm dark:border-neutral-800" data-testid="saved-meal-items">
                  {m.items.map((it) => (
                    <li key={it.id} className="flex justify-between gap-3">
                      <span dir="auto" className="min-w-0">
                        {[it.quantity, it.unit, it.name].filter((p) => p !== null && p !== "").join(" ")}
                      </span>
                      <span className="shrink-0 text-neutral-400">{it.kcal}</span>
                    </li>
                  ))}
                </ul>
              </Link>
            </li>
          ))}
        </ul>
      </section>
    </main>
  );
}
