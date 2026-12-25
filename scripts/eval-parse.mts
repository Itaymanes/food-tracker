/**
 * Runs the LLM parser on scripts/fixtures/parse-cases.json and checks the results.
 * Calls the real OpenAI API (needs OPENAI_API_KEY). Usage: npm run eval:parse
 */
import { readFileSync } from "node:fs";
import { llmParse } from "../src/lib/parse/llm";

type Case = {
  text: string;
  expect: { count: number | number[]; names_en: string[]; questionOn?: string[]; noQuestions?: boolean; anyQuestion?: boolean; hebrew?: boolean; english?: boolean };
};
const cases = JSON.parse(readFileSync(new URL("./fixtures/parse-cases.json", import.meta.url), "utf8")) as Case[];
const HEBREW = /[֐-׿]/;

let failed = 0;
const latencies: number[] = [];
for (const c of cases) {
  const problems: string[] = [];
  try {
    const r = await llmParse(c.text);
    latencies.push(r.latencyMs);
    const en = r.items.map((i) => (i.nameEn ?? "").toLowerCase());
    const counts = ([] as number[]).concat(c.expect.count);
    if (!counts.includes(r.items.length)) problems.push(`count ${r.items.length} not in ${counts}`);
    // "a|b" accepts either name.
    for (const n of c.expect.names_en)
      if (!en.some((e) => n.split("|").some((alt) => e.includes(alt)))) problems.push(`missing "${n}"`);
    for (const n of c.expect.questionOn ?? [])
      if (!r.items.some((i) => (i.nameEn ?? "").toLowerCase().includes(n) && i.question)) problems.push(`no question on "${n}"`);
    if (c.expect.anyQuestion && !r.items.some((i) => i.question)) problems.push("no question");
    if (c.expect.noQuestions && r.items.some((i) => i.question)) problems.push("unexpected question");
    if (c.expect.hebrew && !r.items.every((i) => HEBREW.test(i.name))) problems.push("names not in Hebrew");
    if (c.expect.english && [...r.items.flatMap((i) => [i.name, i.question?.text ?? ""]), r.notes ?? ""].some((t) => HEBREW.test(t)))
      problems.push("Hebrew text for English input");
    const summary = r.items
      .map((i) => `${i.quantity ?? ""} ${i.unit ?? ""} ${i.name} [${i.nameEn}|${i.preparation}${i.variant ? "|" + i.variant : ""}${i.partOf ? "|in " + i.partOf : ""}]${i.question ? " ?" + i.question.text + " " + JSON.stringify(i.question.options) : ""}`)
      .join("; ");
    console.log(`${problems.length ? "FAIL" : "ok  "} ${r.latencyMs}ms  ${c.text}\n      ${summary}${r.notes ? `\n      notes: ${r.notes}` : ""}`);
  } catch (e) {
    problems.push(String(e));
    console.log(`FAIL ${c.text}: ${e}`);
  }
  if (problems.length) {
    failed++;
    console.log(`      -> ${problems.join(", ")}`);
  }
}
latencies.sort((a, b) => a - b);
console.log(`\n${cases.length - failed}/${cases.length} passed · p50 ${latencies[Math.floor(latencies.length / 2)]}ms · max ${latencies.at(-1)}ms`);
process.exit(failed ? 1 : 0);
