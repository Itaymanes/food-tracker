"use server";

import { redirect } from "next/navigation";
import { requireEmail } from "@/lib/auth/server";
import { profileSchema } from "@/lib/profile";
import { saveProfile } from "@/lib/profile-repo";

export async function saveProfileAction(form: FormData) {
  const email = await requireEmail();
  if (!email) redirect("/login");
  const parsed = profileSchema.safeParse(Object.fromEntries(form));
  if (!parsed.success) redirect("/profile?error=1");
  await saveProfile(email, parsed.data);
  redirect("/profile?saved=1");
}
