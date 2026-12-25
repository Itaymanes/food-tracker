import { NextResponse } from "next/server";
import { requireEmail } from "@/lib/auth/server";
import { getFrequentFoods } from "@/lib/dishes-repo";
import { getOrCreateUser } from "@/lib/meals-repo";

/** The signed-in person's most eaten foods and dishes, for quick adding. */
export async function GET() {
  const email = await requireEmail();
  if (!email) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const user = await getOrCreateUser(email);
  return NextResponse.json({ foods: await getFrequentFoods(user.id) });
}
