import Link from "next/link";
import { connection } from "next/server";
import { redirect } from "next/navigation";
import { requireEmail } from "@/lib/auth/server";
import { getUsage, RATE_LIMIT } from "@/lib/llm-usage";

export default async function Usage() {
  await connection();
  const email = await requireEmail();
  if (!email) redirect("/login");
  const rows = await getUsage(email, 14);
  const total = rows.reduce(
    (t, r) => ({ calls: t.calls + r.calls, in: t.in + r.inputTokens, out: t.out + r.outputTokens }),
    { calls: 0, in: 0, out: 0 },
  );

  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col gap-4 p-4">
      <header className="flex items-center justify-between">
        <h1 className="text-xl font-semibold">OpenAI usage</h1>
        <Link href="/profile" className="rounded-full bg-green-50 px-3 py-1.5 text-sm font-medium text-green-700 dark:bg-green-950 dark:text-green-400">
          Profile
        </Link>
      </header>
      <p className="text-sm text-neutral-500 dark:text-neutral-400" data-testid="usage-total">
        Last 14 days: {total.calls} calls · {total.in.toLocaleString()} tokens in · {total.out.toLocaleString()} tokens out.
        Limit: {RATE_LIMIT} calls per 10 minutes.
      </p>
      {rows.length === 0 ? (
        <p className="text-neutral-400">No calls yet.</p>
      ) : (
        <table className="w-full rounded-2xl bg-white text-sm shadow-sm dark:bg-neutral-900">
          <thead className="text-left text-xs text-neutral-400">
            <tr>
              <th className="p-2">Day</th>
              <th className="p-2">Step</th>
              <th className="p-2 text-end">Calls</th>
              <th className="p-2 text-end">Tokens in / out</th>
              <th className="p-2 text-end">Avg</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-neutral-100 dark:divide-neutral-800">
            {rows.map((r) => (
              <tr key={`${r.day}-${r.step}`}>
                <td className="p-2">{r.day.slice(5)}</td>
                <td className="p-2">{r.step}</td>
                <td className="p-2 text-end">
                  {r.calls}
                  {r.failed > 0 && <span className="text-red-600 dark:text-red-400"> ({r.failed} failed)</span>}
                </td>
                <td className="p-2 text-end">
                  {r.inputTokens.toLocaleString()} / {r.outputTokens.toLocaleString()}
                </td>
                <td className="p-2 text-end">{(r.avgMs / 1000).toFixed(1)} s</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </main>
  );
}
