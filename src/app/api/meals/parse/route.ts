import { NextResponse } from "next/server";
import { requireEmail } from "@/lib/auth/server";
import { parseRequestSchema, totalKcal } from "@/lib/meal";
import { stubParse } from "@/lib/parse/stub";

export async function POST(req: Request) {
  if (!(await requireEmail())) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  const parsed = parseRequestSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: "invalid input" }, { status: 400 });
  }
  // Issue 02 replaces this with the LLM parser.
  const items = stubParse(parsed.data.text);
  return NextResponse.json({ items, totalKcal: totalKcal(items), source: "stub" });
}
