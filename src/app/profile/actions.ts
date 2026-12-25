"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { requireEmail } from "@/lib/auth/server";
import { profileSchema } from "@/lib/profile";
import { saveProfile } from "@/lib/profile-repo";
import { GarminError } from "@/lib/garmin";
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
  let result = "connected";
  try {
    await connectGarmin(email, apiKey);
  } catch (e) {
    console.error("[garmin] connect failed:", e instanceof Error ? e.message : e);
    // Only 401/403 mean the key itself was refused; anything else is on Garmin's side or ours.
    result = e instanceof GarminError && (e.status === 401 || e.status === 403) ? "rejected" : "failed";
  }
  redirect(`/profile?garmin=${result}`);
}

export async function disconnectGarminAction() {
  const email = await requireEmail();
  if (!email) redirect("/login");
  await disconnectGarmin(email);
  redirect("/profile?garmin=disconnected");
}

/** Light or dark for this browser, kept in a cookie for a year. */
export async function setThemeAction(form: FormData) {
  const theme = form.get("theme") === "dark" ? "dark" : "light";
  (await cookies()).set("theme", theme, { path: "/", maxAge: 365 * 24 * 3600, sameSite: "lax" });
  redirect("/profile");
}
