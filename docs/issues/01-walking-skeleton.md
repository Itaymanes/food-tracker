# 01 – Walking skeleton (end-to-end dry run, no LLM)

**Goal:** prove the whole pipeline works: deploy → install on Android → log in → submit a meal → saved → today's total. The LLM is replaced by a stub.

## Tasks
- [ ] Create a Next.js + TypeScript + Tailwind repo; push to GitHub.
- [ ] Deploy to Vercel (production + preview deploys).
- [ ] Postgres (Neon) + Drizzle; migrations for `users`, `meals`, `meal_items`.
- [ ] Auth.js with Google provider; `ALLOWED_EMAILS` check in the `signIn` callback; middleware protects all routes.
- [ ] PWA: `manifest.webmanifest` (name, icons 192/512, `display: standalone`, theme color) and a minimal service worker.
- [ ] `<html>` and inputs ready for Hebrew: `dir="auto"` on text fields, a font that supports Hebrew.
- [ ] Page with a textarea + "Analyze" button → `POST /api/meals/parse` returns a **stub** result (split on commas, 100 kcal per item).
- [ ] Show the stub list → "Save" → `POST /api/meals` → today's total at the top.

## Acceptance criteria
- An allowlisted Google account can log in; any other account sees "access denied".
- On an Android phone, Chrome offers "Install app"; the installed app opens full-screen.
- Submitting "1 cup water, 5 tomatoes" saves a meal, and today's total goes up by the stub value.
- API routes return 401 without a valid allowlisted session.

## Manual setup needed from the owner
- Google Cloud OAuth client (redirect URI = the Vercel URL `/api/auth/callback/google`).
- Vercel + Neon accounts (or give access to set them up).
