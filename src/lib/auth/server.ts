import "server-only";
import { createNeonAuth } from "@neon/auth/next/server";
import { isEmailAllowed } from "@/lib/allowlist";

type NeonAuth = ReturnType<typeof createNeonAuth>;
let instance: NeonAuth | undefined;

/** Created on first use, so builds don't need the auth env vars. */
export function getAuth(): NeonAuth {
  instance ??= createNeonAuth({
    baseUrl: process.env.NEON_AUTH_BASE_URL!,
    cookies: {
      secret: process.env.NEON_AUTH_COOKIE_SECRET!,
      // "lax" so the session cookie survives the redirect back from Google
      // and opening the installed app from the home screen.
      sameSite: "lax",
    },
  });
  return instance;
}

/**
 * Local testing only: under `next dev`, DEV_AUTH_EMAIL acts as the signed-in user.
 * Never active in a production build (NODE_ENV is "production" there).
 */
export function devAuthEmail(): string | null {
  return process.env.NODE_ENV === "development" ? (process.env.DEV_AUTH_EMAIL ?? null) : null;
}

/** The signed-in email, if it is on ALLOWED_EMAILS; otherwise null. */
export async function requireEmail(): Promise<string | null> {
  const dev = devAuthEmail();
  if (dev) return isEmailAllowed(dev) ? dev.toLowerCase() : null;
  const { data: session } = await getAuth().getSession();
  const email = session?.user?.email;
  return isEmailAllowed(email) ? email!.toLowerCase() : null;
}

/** The signed-in person's first name (from Google), for the greeting; null if unknown. */
export async function firstName(): Promise<string | null> {
  if (devAuthEmail()) return process.env.DEV_AUTH_NAME ?? null;
  const { data: session } = await getAuth().getSession();
  return session?.user?.name?.trim().split(/\s+/)[0] || null;
}

/** Whether someone is signed in at all (allowed or not). */
export async function isSignedIn(): Promise<boolean> {
  if (devAuthEmail()) return true;
  const { data: session } = await getAuth().getSession();
  return Boolean(session?.user);
}
