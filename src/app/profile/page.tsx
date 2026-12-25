import Link from "next/link";
import { connection } from "next/server";
import { redirect } from "next/navigation";
import { requireEmail } from "@/lib/auth/server";
import { getProfile } from "@/lib/profile-repo";
import { garminConnected } from "@/lib/garmin-repo";
import { secretBoxReady } from "@/lib/secret-box";
import { getTheme } from "@/lib/theme";
import { connectGarminAction, disconnectGarminAction, saveProfileAction, setThemeAction } from "./actions";

const field = "w-full rounded-xl border border-stone-200 p-2 text-base dark:border-stone-700 dark:bg-stone-950";

const GARMIN_MESSAGES: Record<string, string> = {
  connected: "Garmin connected.",
  disconnected: "Garmin disconnected; your key was deleted.",
  rejected: "Garmin didn't accept this key. Check it was copied whole and hasn't expired or been deleted.",
  invalid: "That doesn't look like a key. Paste the whole key.",
  failed: "Couldn't reach Garmin to check the key. Try again in a minute.",
};

export default async function Profile({ searchParams }: { searchParams: Promise<{ saved?: string; error?: string; garmin?: string }> }) {
  await connection();
  const email = await requireEmail();
  if (!email) redirect("/login");
  const [{ target, weights }, connected] = await Promise.all([getProfile(email), garminConnected(email)]);
  const { saved, error, garmin } = await searchParams;
  const theme = await getTheme();

  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col gap-4 p-4">
      <header className="flex items-center justify-between">
        <h1 className="text-xl font-semibold">Profile</h1>
        <div className="flex items-center gap-3 text-sm">
          <Link href="/" className="rounded-full bg-orange-100 px-3 py-1.5 text-sm font-medium text-orange-700 dark:bg-orange-950 dark:text-orange-400">
            Today
          </Link>
        </div>
      </header>

      {saved && <p className="text-sm text-orange-700 dark:text-orange-400">Saved.</p>}
      {error && (
        <p role="alert" className="text-sm text-red-600 dark:text-red-400">
          Check the values (target 800–6,000 kcal, weight 30–300 kg) and save again.
        </p>
      )}

      <form action={saveProfileAction} className="flex flex-col gap-3 rounded-2xl bg-white p-4 shadow-sm dark:bg-stone-900">
        <label className="flex flex-col gap-1 text-sm text-stone-500 dark:text-stone-400">
          Daily target (kcal)
          <input name="dailyTargetKcal" type="number" inputMode="numeric" required defaultValue={target ?? ""} placeholder="e.g. 2000" className={field} />
        </label>
        <label className="flex flex-col gap-1 text-sm text-stone-500 dark:text-stone-400">
          Today&apos;s weight (kg, optional)
          <input name="weightKg" type="number" step="0.1" inputMode="decimal" placeholder={weights[0] ? String(weights[0].weightKg) : ""} className={field} />
        </label>
        <button className="rounded-2xl bg-orange-500 py-3 font-semibold text-white transition active:scale-[0.98] disabled:opacity-50">Save</button>
      </form>

      {secretBoxReady() && (
        <section className="flex flex-col gap-3 rounded-2xl bg-white p-4 shadow-sm dark:bg-stone-900" data-testid="garmin">
          <h2 className="font-semibold">Garmin steps</h2>
          {garmin && (
            <p role={["rejected", "invalid", "failed"].includes(garmin) ? "alert" : undefined} className={`text-sm ${["rejected", "invalid", "failed"].includes(garmin) ? "text-red-600 dark:text-red-400" : "text-orange-700 dark:text-orange-400"}`}>
              {GARMIN_MESSAGES[garmin] ?? ""}
            </p>
          )}
          {connected ? (
            <form action={disconnectGarminAction} className="flex items-center justify-between gap-3">
              <span className="text-sm">✓ Connected. Your steps show on the home page.</span>
              <button className="shrink-0 rounded-full border border-stone-200 px-3 py-1.5 text-sm text-stone-600 dark:border-stone-700 dark:text-stone-300">Disconnect</button>
            </form>
          ) : (
            <form action={connectGarminAction} className="flex flex-col gap-3">
              <p className="text-sm text-stone-500 dark:text-stone-400">
                Paste your own personal API key from{" "}
                <a href="https://connect.garmin.com/app/settings/personalApiToken" target="_blank" rel="noreferrer" className="text-orange-700 underline dark:text-orange-400">
                  Garmin Connect → Personal API Key
                </a>
                . It is saved encrypted, used only for your account, and never shown again.
              </p>
              <input name="garminKey" type="password" autoComplete="off" required placeholder="Personal API key" className={field} />
              <button className="rounded-2xl bg-orange-500 py-3 font-semibold text-white transition active:scale-[0.98]">Connect Garmin</button>
            </form>
          )}
        </section>
      )}

      <form action={setThemeAction} className="flex items-center justify-between rounded-2xl bg-white p-4 shadow-sm dark:bg-stone-900" data-testid="theme">
        <h2 className="font-semibold">Appearance</h2>
        <div className="flex rounded-full bg-stone-100 p-1 dark:bg-stone-800">
          {(["light", "dark"] as const).map((t) => (
            <button
              key={t}
              name="theme"
              value={t}
              aria-pressed={theme === t}
              className={`rounded-full px-4 py-1.5 text-sm font-medium ${theme === t ? "bg-orange-500 text-white" : "text-stone-600 dark:text-stone-300"}`}
            >
              {t === "light" ? "☀️ Light" : "🌙 Dark"}
            </button>
          ))}
        </div>
      </form>

      {weights.length > 0 && (
        <section className="flex flex-col gap-2">
          <h2 className="text-sm font-medium text-stone-500 dark:text-stone-400">Weight</h2>
          <ul className="flex flex-col divide-y divide-stone-100 rounded-2xl bg-white shadow-sm dark:divide-stone-800 dark:bg-stone-900" data-testid="weights">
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
