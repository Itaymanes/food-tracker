import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";
import { devAuthEmail, getAuth } from "@/lib/auth/server";

let middleware: ((req: NextRequest) => Promise<Response>) | undefined;

// Sends signed-out visitors to /login and keeps the session fresh.
// The email allowlist is enforced in the pages and API routes themselves.
export function proxy(request: NextRequest) {
  if (devAuthEmail()) return NextResponse.next();
  middleware ??= getAuth().middleware({ loginUrl: "/login", publicRoutes: ["/login"] });
  return middleware(request);
}

export const config = {
  // API routes check the session themselves (and answer 401, not a redirect).
  matcher: [
    "/((?!api/|_next/static|_next/image|icon.png|apple-icon.png|manifest.webmanifest|sw.js|icons/).*)",
  ],
};
