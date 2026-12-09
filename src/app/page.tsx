import { connection } from "next/server";
import { redirect } from "next/navigation";
import { requireEmail } from "@/lib/auth/server";
import { SignOutButton } from "./login/buttons";
import { localTime } from "@/lib/dates";
import { getDay } from "@/lib/meals-repo";
import { MealEntry } from "./meal-entry";

export default async function Home() {
  await connection(); // per-request: reads the session cookie
  const email = await requireEmail();
  if (!email) redirect("/login");
  const day = await getDay(email);

  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col gap-6 p-4">
      <header className="flex items-center justify-between">
        <div>
          <p className="text-sm text-neutral-500">Today · {day.date}</p>
          <p className="text-4xl font-semibold" data-testid="day-total">
            {day.totalKcal.toLocaleString()} <span className="text-lg font-normal">kcal</span>
          </p>
          <p className="text-sm text-neutral-500" data-testid="day-macros">
            Protein {day.macros.protein} g · Carbs {day.macros.carbs} g · Fat {day.macros.fat} g
          </p>
        </div>
        <SignOutButton />
      </header>

      <MealEntry />

      <section className="flex flex-col gap-2">
        <h2 className="text-sm font-medium text-neutral-500">Today&apos;s meals</h2>
        {day.meals.length === 0 && <p className="text-neutral-400">Nothing logged yet.</p>}
        <ul className="flex flex-col gap-2">
          {day.meals.map((m) => (
            <li key={m.id} className="rounded-xl bg-white p-3 shadow-sm dark:bg-neutral-900">
              <div className="flex justify-between gap-3 text-sm text-neutral-500">
                <span>
                  {localTime(m.eatenAt, day.timeZone)}
                  {m.mealType ? ` · ${m.mealType}` : ""}
                </span>
                <span className="font-medium text-neutral-800 dark:text-neutral-200">
                  {m.totalKcal} kcal
                </span>
              </div>
              <p dir="auto" className="mt-1 line-clamp-2">
                {m.rawText}
              </p>
              {m.totalProtein !== null && (
                <p className="mt-1 text-xs text-neutral-400">
                  P {Math.round(m.totalProtein)} g · C {Math.round(m.totalCarbs ?? 0)} g · F {Math.round(m.totalFat ?? 0)} g
                </p>
              )}
            </li>
          ))}
        </ul>
      </section>
    </main>
  );
}
