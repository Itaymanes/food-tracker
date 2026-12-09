import { NextResponse } from "next/server";
import { requireEmail } from "@/lib/auth/server";
import { saveMealSchema } from "@/lib/meal";
import { recordFeedback } from "@/lib/feedback-repo";
import { deleteMeal, updateMeal } from "@/lib/meals-repo";

type Ctx = { params: Promise<{ id: string }> };

async function mealId(ctx: Ctx): Promise<number | null> {
  const id = Number((await ctx.params).id);
  return Number.isInteger(id) && id > 0 ? id : null;
}

/** Replace a saved meal's items and type. */
export async function PUT(req: Request, ctx: Ctx) {
  const email = await requireEmail();
  if (!email) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const id = await mealId(ctx);
  const parsed = saveMealSchema.safeParse(await req.json().catch(() => null));
  if (!id || !parsed.success) return NextResponse.json({ error: "invalid input" }, { status: 400 });
  const meal = await updateMeal(email, id, parsed.data);
  if (!meal) return NextResponse.json({ error: "not found" }, { status: 404 });
  const { feedback, rawText, items } = parsed.data;
  if (feedback) await recordFeedback(email, meal.id, "update", rawText, items, feedback);
  return NextResponse.json({ id: meal.id, totalKcal: meal.totalKcal, localDate: meal.localDate });
}

export async function DELETE(_req: Request, ctx: Ctx) {
  const email = await requireEmail();
  if (!email) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const id = await mealId(ctx);
  if (!id) return NextResponse.json({ error: "invalid input" }, { status: 400 });
  const meal = await deleteMeal(email, id);
  if (!meal) return NextResponse.json({ error: "not found" }, { status: 404 });
  return NextResponse.json({ id: meal.id, localDate: meal.localDate });
}
