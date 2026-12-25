import { DaySteps } from "./day-steps";

/** The day's calories against the target (a ring) and where they came from (macro bars). */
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
  // Calories from each macro (4 / 4 / 9 kcal per gram), as a share of the three.
  const kcal = { protein: macros.protein * 4, carbs: macros.carbs * 4, fat: macros.fat * 9 };
  const sum = kcal.protein + kcal.carbs + kcal.fat;
  const bars = [
    { label: "Protein", grams: macros.protein, part: kcal.protein, color: "bg-sky-300" },
    { label: "Carbs", grams: macros.carbs, part: kcal.carbs, color: "bg-amber-300" },
    { label: "Fat", grams: macros.fat, part: kcal.fat, color: "bg-rose-300" },
  ];

  return (
    <section className="rounded-3xl bg-gradient-to-br from-emerald-500 to-green-700 p-5 text-white shadow-lg shadow-green-700/20">
      <div className="flex items-center gap-5">
        <div className="relative h-28 w-28 shrink-0">
          <svg viewBox="0 0 100 100" className="h-full w-full -rotate-90" aria-hidden>
            <circle cx="50" cy="50" r={r} fill="none" strokeWidth="9" className="stroke-white/20" />
            {target && (
              <circle
                cx="50"
                cy="50"
                r={r}
                fill="none"
                strokeWidth="9"
                strokeLinecap="round"
                strokeDasharray={circumference}
                strokeDashoffset={circumference * (1 - share)}
                className={over ? "stroke-amber-300" : "stroke-white"}
              />
            )}
          </svg>
          <div className="absolute inset-0 flex flex-col items-center justify-center">
            <span className="text-2xl font-bold leading-none" data-testid="day-total">
              {totalKcal.toLocaleString()}
            </span>
            <span className="text-xs text-white/80">kcal</span>
          </div>
        </div>
        <div className="flex min-w-0 flex-col gap-1">
          <h1 className="mb-2 text-2xl font-semibold" dir="auto" data-testid="greeting">
            Hello{name ? ` ${name}` : ""}
          </h1>
          {target ? (
            <>
              <p className="text-lg font-semibold leading-tight" data-testid="day-left">
                {over
                  ? `${(totalKcal - target).toLocaleString()} kcal over`
                  : `${(target - totalKcal).toLocaleString()} kcal left`}
              </p>
              <p className="text-sm text-white/80">of {target.toLocaleString()} kcal target</p>
            </>
          ) : (
            <p className="text-lg font-semibold leading-tight">eaten today</p>
          )}
          <DaySteps date={date} />
        </div>
      </div>
      <div className="mt-5 grid grid-cols-3 gap-3" data-testid="day-macros">
        {bars.map((b) => (
          <div key={b.label} className="flex flex-col gap-1">
            <span className="text-xs text-white/80">{b.label}</span>
            <div className="h-1.5 overflow-hidden rounded-full bg-white/20">
              <div className={`h-full rounded-full ${b.color}`} style={{ width: `${sum ? (b.part / sum) * 100 : 0}%` }} />
            </div>
            <span className="text-sm font-semibold">{b.grams} g</span>
          </div>
        ))}
      </div>
    </section>
  );
}
