export { auth as proxy } from "@/auth";

export const config = {
  // Everything except auth endpoints, Next internals and public PWA assets.
  matcher: [
    "/((?!api/auth|_next/static|_next/image|favicon.ico|manifest.webmanifest|sw.js|icons/).*)",
  ],
};
