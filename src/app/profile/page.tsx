import Link from "next/link";
import { connection } from "next/server";
import { redirect } from "next/navigation";
import { requireEmail } from "@/lib/auth/server";
import { getProfile } from "@/lib/profile-repo";
import { saveProfileAction } from "./actions";

const field = "w-full rounded-xl border border-neutral-200 p-2 text-base dark:border-neutral-700 dark:bg-neutral-950";

export default async function Profile({ searchParams }: { searchParams: Promise<{ saved?: string; error?: string }> }) {
  await connection();
  const email = await requireEmail();
  if (!email) redirect("/login");
  const { target, weights } = await getProfile(email);
  const { saved, error } = await searchParams;

  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col gap-4 p-4">
      <header className="flex items-center justify-between">
        <h1 className="text-xl font-semibold">Profile</h1>
        <div className="flex items-center gap-3 text-sm">
          <Link href="/usage" className="text-neutral-500">
            Usage
          </Link>
          <Link href="/" className="rounded-full bg-white px-3 py-1.5 text-sm font-medium text-green-700 shadow-sm dark:bg-neutral-900 dark:text-green-400">
            Today
          </Link>
        </div>
      </header>

      {saved && <p className="text-sm text-green-700">Saved.</p>}
      {error && (
        <p role="alert" className="text-sm text-red-600">
          Check the values (target 800–6,000 kcal, weight 30–300 kg) and save again.
        </p>
      )}

      <form action={saveProfileAction} className="flex flex-col gap-3 rounded-2xl bg-white p-4 shadow-sm dark:bg-neutral-900">
        <label className="flex flex-col gap-1 text-sm text-neutral-500">
          Daily target (kcal)
          <input name="dailyTargetKcal" type="number" inputMode="numeric" required defaultValue={target ?? ""} placeholder="e.g. 2000" className={field} />
        </label>
        <label className="flex flex-col gap-1 text-sm text-neutral-500">
          Today&apos;s weight (kg, optional)
          <input name="weightKg" type="number" step="0.1" inputMode="decimal" placeholder={weights[0] ? String(weights[0].weightKg) : ""} className={field} />
        </label>
        <button className="rounded-2xl bg-gradient-to-r from-emerald-500 to-green-600 py-3 font-semibold text-white shadow-md shadow-green-600/25 transition active:scale-[0.98] disabled:opacity-50 disabled:shadow-none">Save</button>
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
