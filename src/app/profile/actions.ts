"use server";

import { redirect } from "next/navigation";
import { requireEmail } from "@/lib/auth/server";
import { profileSchema } from "@/lib/profile";
import { saveProfile } from "@/lib/profile-repo";
import { connectGarmin, disconnectGarmin } from "@/lib/garmin-repo";

export async function saveProfileAction(form: FormData) {
  const email = await requireEmail();
  if (!email) redirect("/login");
  const parsed = profileSchema.safeParse(Object.fromEntries(form));
  if (!parsed.success) redirect("/profile?error=1");
  await saveProfile(email, parsed.data);
  redirect("/profile?saved=1");
}

/** Saves the person's own Garmin personal API key, after Garmin accepts it. */
export async function connectGarminAction(form: FormData) {
  const email = await requireEmail();
  if (!email) redirect("/login");
  const apiKey = String(form.get("garminKey") ?? "").trim();
  if (apiKey.length < 10 || apiKey.length > 2000) redirect("/profile?garmin=invalid");
  let ok = false;
  try {
    await connectGarmin(email, apiKey);
    ok = true;
  } catch (e) {
    console.error("[garmin] connect failed:", e instanceof Error ? e.message : e);
  }
  redirect(ok ? "/profile?garmin=connected" : "/profile?garmin=rejected");
}

export async function disconnectGarminAction() {
  const email = await requireEmail();
  if (!email) redirect("/login");
  await disconnectGarmin(email);
  redirect("/profile?garmin=disconnected");
}
