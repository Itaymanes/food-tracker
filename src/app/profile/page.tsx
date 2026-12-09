import Link from "next/link";
import { connection } from "next/server";
import { redirect } from "next/navigation";
import { requireEmail } from "@/lib/auth/server";
import { ACTIVITY_LEVELS, GOALS } from "@/lib/profile";
import { getProfile } from "@/lib/profile-repo";
import { saveProfileAction } from "./actions";

const field = "w-full rounded-xl border border-neutral-200 p-2 dark:border-neutral-700 dark:bg-neutral-950";

export default async function Profile({ searchParams }: { searchParams: Promise<{ saved?: string; error?: string }> }) {
  await connection();
  const email = await requireEmail();
  if (!email) redirect("/login");
  const { profile: p, weights, target } = await getProfile(email);
  const { saved, error } = await searchParams;

  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col gap-4 p-4">
      <header className="flex items-center justify-between">
        <h1 className="text-xl font-semibold">Profile</h1>
        <Link href="/" className="text-sm text-green-700">
          Today
        </Link>
      </header>

      <section className="rounded-2xl bg-white p-4 shadow-sm dark:bg-neutral-900" data-testid="target">
        {target ? (
          <>
            <p className="text-xs text-neutral-500">Daily target</p>
            <p className="text-3xl font-semibold">{target.target.toLocaleString()} kcal</p>
            <p className="mt-1 text-xs text-neutral-500">
              Resting burn (BMR) {target.bmr.toLocaleString()} kcal · with activity {target.tdee.toLocaleString()} kcal ·{" "}
              {GOALS[p.goal as keyof typeof GOALS].label.toLowerCase()}
            </p>
          </>
        ) : (
          <p className="text-sm text-neutral-500">Fill in the form to get a daily calorie target.</p>
        )}
      </section>

      {saved && <p className="text-sm text-green-700">Saved.</p>}
      {error && (
        <p role="alert" className="text-sm text-red-600">
          Some values look wrong. Check them and save again.
        </p>
      )}

      <form action={saveProfileAction} className="flex flex-col gap-3 rounded-2xl bg-white p-4 shadow-sm dark:bg-neutral-900">
        <div className="grid grid-cols-2 gap-3">
          <label className="flex flex-col gap-1 text-sm text-neutral-500">
            Weight (kg)
            <input name="weightKg" type="number" step="0.1" inputMode="decimal" required defaultValue={p.weightKg ?? ""} className={field} />
          </label>
          <label className="flex flex-col gap-1 text-sm text-neutral-500">
            Height (cm)
            <input name="heightCm" type="number" inputMode="numeric" required defaultValue={p.heightCm ?? ""} className={field} />
          </label>
          <label className="flex flex-col gap-1 text-sm text-neutral-500">
            Year of birth
            <input name="birthYear" type="number" inputMode="numeric" required defaultValue={p.birthYear ?? ""} className={field} />
          </label>
          <label className="flex flex-col gap-1 text-sm text-neutral-500">
            Sex
            <select name="sex" required defaultValue={p.sex ?? ""} className={field}>
              <option value="" disabled>
                Choose
              </option>
              <option value="male">Male</option>
              <option value="female">Female</option>
            </select>
          </label>
        </div>
        <label className="flex flex-col gap-1 text-sm text-neutral-500">
          Activity
          <select name="activityLevel" required defaultValue={p.activityLevel ?? ""} className={field}>
            <option value="" disabled>
              Choose
            </option>
            {Object.entries(ACTIVITY_LEVELS).map(([k, v]) => (
              <option key={k} value={k}>
                {v.label}
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1 text-sm text-neutral-500">
          Goal
          <select name="goal" required defaultValue={p.goal ?? ""} className={field}>
            <option value="" disabled>
              Choose
            </option>
            {Object.entries(GOALS).map(([k, v]) => (
              <option key={k} value={k}>
                {v.label}
              </option>
            ))}
          </select>
        </label>
        <button className="rounded-xl bg-green-600 py-3 font-medium text-white">Save</button>
        <p className="text-xs text-neutral-400">The weight is recorded for today; update it whenever you weigh yourself.</p>
      </form>

      {weights.length > 0 && (
        <section className="flex flex-col gap-2">
          <h2 className="text-sm font-medium text-neutral-500">Weight</h2>
          <ul className="flex flex-col divide-y divide-neutral-100 rounded-2xl bg-white shadow-sm dark:divide-neutral-800 dark:bg-neutral-900" data-testid="weights">
            {weights.map((w) => (
              <li key={w.date} className="flex justify-between p-3 text-sm">
                <span>{w.date}</span>
                <span className="font-medium">{w.weightKg} kg</span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </main>
  );
}
