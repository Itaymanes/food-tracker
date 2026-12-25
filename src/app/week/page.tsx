import Link from "next/link";
import { connection } from "next/server";
import { redirect } from "next/navigation";
import { requireEmail } from "@/lib/auth/server";
import { addDays, isIsoDate, localDate } from "@/lib/dates";
import { getDays } from "@/lib/meals-repo";
import { getProfile } from "@/lib/profile-repo";
import { weekStart, weekStats, type DayTotals } from "@/lib/week";
import { getWeeklySummary } from "@/lib/weekly-summary";
import { SummaryPanel } from "./summary-panel";

const dayFmt = new Intl.DateTimeFormat("en-GB", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" });
const fmt = (date: string) => dayFmt.format(new Date(`${date}T12:00:00Z`));

export default async function Week({ searchParams }: { searchParams: Promise<{ start?: string }> }) {
  await connection();
  const email = await requireEmail();
  if (!email) redirect("/login");

  const today = localDate();
  const current = weekStart(today);
  const asked = (await searchParams).start;
  const start = isIsoDate(asked) && weekStart(asked) === asked && asked < current ? asked : current;
  const [days, summary, { target }] = await Promise.all([getDays(email, start, 7), getWeeklySummary(email, start), getProfile(email)]);
  const stats = weekStats(days);
  const end = addDays(start, 6);

  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col gap-4 p-4">
      <header className="flex items-center justify-between">
        <nav className="flex items-center gap-1 text-sm text-neutral-500 dark:text-neutral-400" aria-label="Weeks">
          <Link href={`/week?start=${addDays(start, -7)}`} className="rounded-lg px-2 py-1 text-lg" aria-label="Previous week">
            ‹
          </Link>
          <span data-testid="week-label">
            {start === current ? "This week" : `${fmt(start)} – ${fmt(end)}`}
          </span>
          {start !== current && (
            <Link
              href={addDays(start, 7) === current ? "/week" : `/week?start=${addDays(start, 7)}`}
              className="rounded-lg px-2 py-1 text-lg"
              aria-label="Next week"
            >
              ›
            </Link>
          )}
        </nav>
        <Link href="/" className="rounded-full bg-green-50 px-3 py-1.5 text-sm font-medium text-green-700 dark:bg-green-950 dark:text-green-400">
          Today
        </Link>
      </header>

      <section className="grid grid-cols-2 gap-3">
        <Stat label="Average per day" value={stats.loggedDays ? `${stats.avgKcal.toLocaleString()} kcal` : "—"}
          sub={target ? `Target ${target.toLocaleString()} kcal` : undefined}
          testId="week-avg"
        />
        <Stat label="Week total" value={`${stats.total.toLocaleString()} kcal`} sub={`${stats.loggedDays} of 7 days logged`} />
        {stats.loggedDays > 0 && (
          <Stat
            label="Average macros"
            value={`P ${stats.avgMacros.protein} · C ${stats.avgMacros.carbs} · F ${stats.avgMacros.fat} g`}
            wide
          />
        )}
        {stats.highest && stats.lowest && (
          <>
            <Stat label="Highest day" value={`${stats.highest.kcal.toLocaleString()} kcal`} sub={fmt(stats.highest.date)} />
            <Stat label="Lowest day" value={`${stats.lowest.kcal.toLocaleString()} kcal`} sub={fmt(stats.lowest.date)} />
          </>
        )}
      </section>

      <Chart days={days} avg={stats.avgKcal} today={today} />

      <SummaryPanel key={start} start={start} initial={summary} canWrite={stats.loggedDays > 0} />

      <ul className="flex flex-col divide-y divide-neutral-100 rounded-2xl bg-white shadow-sm dark:divide-neutral-800 dark:bg-neutral-900">
        {days.map((d) => (
          <li key={d.date}>
            <Link href={d.date === today ? "/" : `/?date=${d.date}`} className="flex items-center justify-between gap-3 p-3">
              <span>{fmt(d.date)}</span>
              <span className={d.meals ? "font-medium" : "text-neutral-400"}>{d.meals ? `${d.kcal.toLocaleString()} kcal` : "—"}</span>
            </Link>
          </li>
        ))}
      </ul>
    </main>
  );
}

function Stat({ label, value, sub, wide, testId }: { label: string; value: string; sub?: string; wide?: boolean; testId?: string }) {
  return (
    <div className={`rounded-2xl bg-white p-3 shadow-sm dark:bg-neutral-900 ${wide ? "col-span-2" : ""}`}>
      <p className="text-xs text-neutral-500 dark:text-neutral-400">{label}</p>
      <p className="text-lg font-semibold" data-testid={testId}>
        {value}
      </p>
      {sub && <p className="text-xs text-neutral-500 dark:text-neutral-400">{sub}</p>}
    </div>
  );
}

/** Calories per day: one bar per day, the average as a dashed line. Days not logged have no bar. */
function Chart({ days, avg, today }: { days: DayTotals[]; avg: number; today: string }) {
  const max = Math.max(...days.map((d) => d.kcal), 1);
  const H = 120;
  const y = (kcal: number) => H - (kcal / max) * H;
  return (
    <figure className="rounded-2xl bg-white p-3 shadow-sm dark:bg-neutral-900" aria-label="Calories per day" data-testid="week-chart">
      <div className="relative" style={{ height: H }}>
        {avg > 0 && (
          <div className="absolute inset-x-0 border-t border-dashed border-neutral-400" style={{ top: y(avg) }}>
            <span className="absolute -top-4 right-0 bg-white px-1 text-[10px] text-neutral-500 dark:bg-neutral-900 dark:text-neutral-400">
              avg {avg.toLocaleString()}
            </span>
          </div>
        )}
        <div className="flex h-full items-end gap-2 border-b border-neutral-200 dark:border-neutral-700">
          {days.map((d) => (
            <div key={d.date} className="group relative flex h-full flex-1 items-end justify-center">
              {d.meals > 0 && (
                <div
                  className="w-full max-w-6 rounded-t bg-green-600 group-hover:bg-green-700"
                  style={{ height: Math.max(2, (d.kcal / max) * H) }}
                  title={`${fmt(d.date)}: ${d.kcal.toLocaleString()} kcal`}
                  aria-label={`${fmt(d.date)}: ${d.kcal} kcal`}
                />
              )}
            </div>
          ))}
        </div>
      </div>
      <div className="mt-1 flex gap-2 text-center text-[10px] text-neutral-500 dark:text-neutral-400">
        {days.map((d) => (
          <span key={d.date} className={`flex-1 ${d.date === today ? "font-semibold text-neutral-800 dark:text-neutral-200" : ""}`}>
            {fmt(d.date).slice(0, 2)}
          </span>
        ))}
      </div>
    </figure>
  );
}
