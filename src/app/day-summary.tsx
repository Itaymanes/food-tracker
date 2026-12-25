import { DaySteps } from "./day-steps";

/** The day at a glance: kcal left in a ring, eaten / burned / steps beside it, and the macros. */
export function DaySummary({
  date,
  name,
  totalKcal,
  target,
  macros,
}: {
  date: string;
  name: string | null;
  totalKcal: number;
  target: number | null;
  macros: { protein: number; carbs: number; fat: number };
}) {
  const over = target !== null && totalKcal > target;
  const share = target ? Math.min(totalKcal / target, 1) : 0;
  const r = 42;
  const circumference = 2 * Math.PI * r;
  const boxes = [
    { label: "Protein", grams: macros.protein, color: "bg-sky-100 dark:bg-sky-950" },
    { label: "Carbs", grams: macros.carbs, color: "bg-yellow-100 dark:bg-yellow-950" },
    { label: "Fat", grams: macros.fat, color: "bg-rose-100 dark:bg-rose-950" },
  ];

  return (
    <section className="rounded-[28px] bg-white p-5 dark:bg-stone-900">
      <h1 className="text-2xl font-bold" dir="auto" data-testid="greeting">
        Hello{name ? ` ${name}` : ""} ☀️
      </h1>
      <div className="mt-3 flex items-center gap-5">
        <div className="relative h-28 w-28 shrink-0">
          <svg viewBox="0 0 100 100" className="h-full w-full -rotate-90" aria-hidden>
            <circle cx="50" cy="50" r={r} fill="none" strokeWidth="11" className="stroke-orange-100 dark:stroke-orange-950" />
            {target && (
              <circle
                cx="50"
                cy="50"
                r={r}
                fill="none"
                strokeWidth="11"
                strokeLinecap="round"
                strokeDasharray={circumference}
                strokeDashoffset={circumference * (1 - share)}
                className={over ? "stroke-rose-500" : "stroke-orange-500"}
              />
            )}
          </svg>
          <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
            {target ? (
              <>
                <span
                  className={`text-2xl font-bold leading-none ${over ? "text-rose-600 dark:text-rose-400" : "text-orange-700 dark:text-orange-400"}`}
                  data-testid="day-left"
                >
                  {Math.abs(target - totalKcal).toLocaleString()}
                </span>
                <span className="text-xs text-stone-500 dark:text-stone-400">{over ? "kcal over" : "kcal left"}</span>
              </>
            ) : (
              <span className="text-xs text-stone-500 dark:text-stone-400">no target</span>
            )}
          </div>
        </div>
        <div className="flex min-w-0 flex-col gap-1.5 text-[15px]">
          <p>
            🍽️ <b data-testid="day-total">{totalKcal.toLocaleString()}</b> eaten
            {target ? <span className="text-stone-500 dark:text-stone-400"> of {target.toLocaleString()}</span> : null}
          </p>
          <DaySteps date={date} />
        </div>
      </div>
      <div className="mt-4 grid grid-cols-3 gap-2" data-testid="day-macros">
        {boxes.map((b) => (
          <div key={b.label} className={`flex flex-col items-center rounded-2xl py-2 ${b.color}`}>
            <span className="text-xs text-stone-600 dark:text-stone-300">{b.label}</span>
            <span className="text-lg font-semibold">{b.grams} g</span>
          </div>
        ))}
      </div>
    </section>
  );
}
