import Link from "next/link";
import { connection } from "next/server";
import { redirect } from "next/navigation";
import { requireEmail } from "@/lib/auth/server";
import { getHistory } from "@/lib/meals-repo";

export default async function History() {
  await connection();
  const email = await requireEmail();
  if (!email) redirect("/login");
  const days = await getHistory(email, 14);
  const fmt = new Intl.DateTimeFormat("en-GB", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" });

  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col gap-4 p-4">
      <header className="flex items-center justify-between">
        <h1 className="text-xl font-semibold">Last 14 days</h1>
        <div className="flex items-center gap-3 text-sm">
          <Link href="/usage" className="text-neutral-500">
            Usage
          </Link>
          <Link href="/" className="text-green-700">
            Today
          </Link>
        </div>
      </header>
      <ul className="flex flex-col divide-y divide-neutral-100 rounded-2xl bg-white shadow-sm dark:divide-neutral-800 dark:bg-neutral-900">
        {days.map((d, i) => (
          <li key={d.date}>
            <Link href={i === 0 ? "/" : `/?date=${d.date}`} className="flex items-center justify-between gap-3 p-3" data-testid="history-day">
              <span className="flex flex-col">
                <span>{i === 0 ? "Today" : fmt.format(new Date(`${d.date}T12:00:00Z`))}</span>
                {d.protein + d.carbs + d.fat > 0 && (
                  <span className="text-xs text-neutral-400">
                    P {d.protein} g · C {d.carbs} g · F {d.fat} g
                  </span>
                )}
              </span>
              <span className={d.meals ? "font-medium" : "text-neutral-400"}>{d.meals ? `${d.kcal.toLocaleString()} kcal` : "—"}</span>
            </Link>
          </li>
        ))}
      </ul>
    </main>
  );
}
