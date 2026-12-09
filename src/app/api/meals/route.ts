import { NextResponse } from "next/server";
import { requireEmail } from "@/lib/auth/server";
import { saveMealSchema } from "@/lib/meal";
import { recordFeedback } from "@/lib/feedback-repo";
import { getDay, saveMeal } from "@/lib/meals-repo";

export async function POST(req: Request) {
  const email = await requireEmail();
  if (!email) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  const parsed = saveMealSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: "invalid input" }, { status: 400 });
  }
  const meal = await saveMeal(email, parsed.data);
  const { feedback, rawText, items } = parsed.data;
  if (feedback) await recordFeedback(email, meal.id, "create", rawText, items, feedback);
  return NextResponse.json({ id: meal.id, totalKcal: meal.totalKcal }, { status: 201 });
}

export async function GET(req: Request) {
  const email = await requireEmail();
  if (!email) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const date = new URL(req.url).searchParams.get("date") ?? undefined;
  if (date && !/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    return NextResponse.json({ error: "invalid date" }, { status: 400 });
  }
  return NextResponse.json(await getDay(email, date));
}
