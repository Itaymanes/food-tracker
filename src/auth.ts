import NextAuth from "next-auth";
import Google from "next-auth/providers/google";
import { isEmailAllowed } from "@/lib/allowlist";

export const { handlers, auth, signIn, signOut } = NextAuth({
  providers: [Google],
  session: { strategy: "jwt" },
  pages: { signIn: "/login", error: "/login" },
  callbacks: {
    signIn({ account, profile }) {
      if (account?.provider !== "google") return false;
      if (!profile?.email_verified) return false;
      return isEmailAllowed(profile.email);
    },
    // Used by the proxy: re-checks the allowlist on every request, so
    // removing an email from ALLOWED_EMAILS locks that user out at once.
    authorized({ auth, request }) {
      const { pathname } = request.nextUrl;
      if (pathname.startsWith("/login")) return true;
      if (isEmailAllowed(auth?.user?.email)) return true;
      // API callers get a plain 401; pages redirect to /login.
      if (pathname.startsWith("/api/")) {
        return Response.json({ error: "unauthorized" }, { status: 401 });
      }
      return false;
    },
  },
});

/** Returns the signed-in, allowlisted email, or null. Use in every API route. */
export async function requireEmail(): Promise<string | null> {
  const session = await auth();
  const email = session?.user?.email;
  return isEmailAllowed(email) ? email!.toLowerCase() : null;
}
