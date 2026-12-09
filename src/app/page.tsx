import Link from "next/link";
import { connection } from "next/server";
import { redirect } from "next/navigation";
import { requireEmail } from "@/lib/auth/server";
import { SignOutButton } from "./login/buttons";
import { addDays, isIsoDate, localDate, localTime } from "@/lib/dates";
import { getDay } from "@/lib/meals-repo";
import { getProfile } from "@/lib/profile-repo";
import { MealEntry } from "./meal-entry";

/** "Today", "Yesterday" or e.g. "Sun, 7 Dec". */
function dayLabel(date: string, today: string): string {
  if (date === today) return "Today";
  if (date === addDays(today, -1)) return "Yesterday";
  return new Intl.DateTimeFormat("en-GB", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" }).format(
    new Date(`${date}T12:00:00Z`),
  );
}

export default async function Home({ searchParams }: { searchParams: Promise<{ date?: string }> }) {
  await connection(); // per-request: reads the session cookie
  const email = await requireEmail();
  if (!email) redirect("/login");

  const today = localDate();
  const asked = (await searchParams).date;
  const date = isIsoDate(asked) && asked < today ? asked : today;
  const [day, { target }] = await Promise.all([getDay(email, date), getProfile(email)]);
  const isToday = date === today;

  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col gap-6 p-4">
      <header className="flex flex-col gap-2">
        <div className="flex items-center justify-between">
          <nav className="flex items-center gap-1 text-sm text-neutral-500" aria-label="Days">
            <Link href={`/?date=${addDays(date, -1)}`} className="rounded-lg px-2 py-1 text-lg" aria-label="Previous day">
              ‹
            </Link>
            <span data-testid="day-label">
              {dayLabel(date, today)} · {date}
            </span>
            {!isToday && (
              <Link
                href={addDays(date, 1) === today ? "/" : `/?date=${addDays(date, 1)}`}
                className="rounded-lg px-2 py-1 text-lg"
                aria-label="Next day"
              >
                ›
              </Link>
            )}
          </nav>
          <div className="flex items-center gap-3 text-sm">
            <Link href="/week" className="text-green-700">
              Week
            </Link>
            <Link href="/history" className="text-green-700">
              History
            </Link>
            <Link href="/profile" className="text-green-700">
              Profile
            </Link>
            <SignOutButton />
          </div>
        </div>
        <p className="text-4xl font-semibold" data-testid="day-total">
          {day.totalKcal.toLocaleString()} <span className="text-lg font-normal">kcal</span>
        </p>
        {target && (
          <p className="text-sm font-medium" data-testid="day-left">
            {day.totalKcal <= target.target ? (
              <span className="text-green-700">{(target.target - day.totalKcal).toLocaleString()} kcal left</span>
            ) : (
              <span className="text-amber-700">{(day.totalKcal - target.target).toLocaleString()} kcal over</span>
            )}
            <span className="font-normal text-neutral-500"> of {target.target.toLocaleString()}</span>
          </p>
        )}
        {!target && (
          <Link href="/profile" className="text-sm text-green-700">
            Set a daily target
          </Link>
        )}
        <p className="text-sm text-neutral-500" data-testid="day-macros">
          Protein {day.macros.protein} g · Carbs {day.macros.carbs} g · Fat {day.macros.fat} g
        </p>
        {!isToday && (
          <Link href="/" className="text-sm text-green-700">
            Back to today
          </Link>
        )}
      </header>

      <MealEntry key={date} date={isToday ? undefined : date} />

      <section className="flex flex-col gap-2">
        <h2 className="text-sm font-medium text-neutral-500">{isToday ? "Today's meals" : "Meals"}</h2>
        {day.meals.length === 0 && <p className="text-neutral-400">Nothing logged.</p>}
        <ul className="flex flex-col gap-2">
          {day.meals.map((m) => (
            <li key={m.id}>
              <Link
                href={`/meals/${m.id}`}
                className="block rounded-xl bg-white p-3 shadow-sm dark:bg-neutral-900"
                data-testid="saved-meal"
              >
                <div className="flex justify-between gap-3 text-sm text-neutral-500">
                  <span>
                    {localTime(m.eatenAt, day.timeZone)}
                    {m.mealType ? ` · ${m.mealType}` : ""}
                  </span>
                  <span className="font-medium text-neutral-800 dark:text-neutral-200">{m.totalKcal} kcal</span>
                </div>
                <p dir="auto" className="mt-1 line-clamp-2">
                  {m.rawText}
                </p>
                {m.totalProtein !== null && (
                  <p className="mt-1 text-xs text-neutral-400">
                    P {Math.round(m.totalProtein)} g · C {Math.round(m.totalCarbs ?? 0)} g · F {Math.round(m.totalFat ?? 0)} g
                  </p>
                )}
              </Link>
            </li>
          ))}
        </ul>
      </section>
    </main>
  );
}
