/**
 * Parses and then estimates each meal in scripts/fixtures/estimate-cases.json,
 * and checks the total is in the expected range. Calls the real OpenAI API.
 * Usage: npm run eval:estimate
 */
import { readFileSync } from "node:fs";
import { estimateItems } from "../src/lib/estimate";
import { llmParse } from "../src/lib/parse/llm";

type Case = { text: string; total: [number, number] };
const cases = JSON.parse(readFileSync(new URL("./fixtures/estimate-cases.json", import.meta.url), "utf8")) as Case[];

let failed = 0;
const latencies: number[] = [];
for (const c of cases) {
  try {
    const parsed = await llmParse(c.text);
    const { estimates, log } = await estimateItems(parsed.items);
    if (log) latencies.push(log.latencyMs);
    const total = estimates.reduce((s, e) => s + (e.kcal ?? 0), 0);
    const unmatched = estimates.filter((e) => e.kcal === null).length;
    const ok = total >= c.total[0] && total <= c.total[1] && unmatched === 0;
    if (!ok) failed++;
    console.log(`${ok ? "ok  " : "FAIL"} ${String(total).padStart(4)} kcal (want ${c.total[0]}-${c.total[1]})${unmatched ? ` ${unmatched} not found` : ""} ${log ? log.latencyMs + "ms" : "no LLM"}  ${c.text}`);
    parsed.items.forEach((item, i) => {
      const e = estimates[i];
      const refs = e.foodRefs.map((r) => `${r.source}:${r.name}(${Math.round(r.kcal100)})`).join(" + ") || "—";
      console.log(`      ${String(e.kcal ?? "?").padStart(4)}  ${item.quantity ?? ""} ${item.unit ?? ""} ${item.name}  ${e.gramsEstimate}g  P${e.proteinG ?? "?"} C${e.carbsG ?? "?"} F${e.fatG ?? "?"}  ${refs}`);
      if (e.confirm) console.log(`            ? ${e.confirm.reason}: ${e.confirm.options.map((o) => `${o.label} ${o.kcal}`).join(" / ")}`);
    });
  } catch (e) {
    failed++;
    console.log(`FAIL ${c.text}: ${e}`);
  }
}
latencies.sort((a, b) => a - b);
console.log(`\n${cases.length - failed}/${cases.length} passed · estimate p50 ${latencies[Math.floor(latencies.length / 2)]}ms · max ${latencies.at(-1)}ms`);
process.exit(failed ? 1 : 0);
