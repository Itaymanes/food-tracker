import { NextResponse } from "next/server";
import { requireEmail } from "@/lib/auth/server";
import { isIsoDate } from "@/lib/dates";
import { stepsForDay } from "@/lib/garmin-repo";

/** The signed-in person's steps for ?date= (from their own Garmin key). */
export async function GET(req: Request) {
  const email = await requireEmail();
  if (!email) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const date = new URL(req.url).searchParams.get("date");
  if (!isIsoDate(date)) return NextResponse.json({ error: "invalid date" }, { status: 400 });
  const fresh = new URL(req.url).searchParams.get("fresh") === "1";
  return NextResponse.json(await stepsForDay(email, date, fresh), { headers: { "Cache-Control": "no-store" } });
}
