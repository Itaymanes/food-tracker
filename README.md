# Food Tracker

Log what you eat in free text (Hebrew or English); see your calories per day.
An installable web app (PWA) for Android. See [`docs/SPEC.md`](docs/SPEC.md) and [`docs/issues/`](docs/issues/).

**Status:** issues 01–02 done. Meals are split into ingredients by OpenAI (`gpt-5.4-mini`,
Hebrew or English). Calories are still a placeholder (100 kcal per item, water = 0) until issue 03.
Without `OPENAI_API_KEY` the app falls back to a simple comma splitter.

## Stack
Next.js 16 (App Router, TypeScript, Tailwind) · Neon Auth (Google sign-in) + email allowlist ·
Neon Postgres + Drizzle · deployed on Vercel.

Live: https://food-tracker-tan.vercel.app

## How it's set up
- **Vercel** project `food-tracker` (region fra1). Env vars: `DATABASE_URL`, `NEON_AUTH_BASE_URL`,
  `NEON_AUTH_COOKIE_SECRET`, `ALLOWED_EMAILS`, `OPENAI_API_KEY` (optional: `LLM_MODEL_PARSE`,
  default `gpt-5.4-mini`). The build applies DB migrations itself.
- **Neon** project `food-tracker` (Frankfurt), database `food_tracker`, with Neon Auth
  (Managed Better Auth). Google sign-in uses Neon's shared Google credentials; email/password
  sign-in is off. `https://food-tracker-tan.vercel.app` is a trusted domain.
- **Access** is limited to `ALLOWED_EMAILS`, checked on every page and API call.
- Neon's shared Google credentials are meant for development. To use your own Google OAuth
  client later, follow Neon's "OAuth providers" guide and set it on the Neon Auth Google provider.

## Install on Android
Open the URL in Chrome → sign in → menu ⋮ → **Install app** (or "Add to Home screen").

## Local development
```bash
cp .env.example .env.local   # fill in values; DATABASE_URL can be a local Postgres
npm install
npm run db:migrate
npm run dev
```
Neon Auth allows `localhost` by default, so Google sign-in works locally too.

## Scripts
`npm test` (Vitest) · `npm run typecheck` · `npm run lint` · `npm run db:generate` (after schema changes)

`npm run eval:parse` runs the parser on 12 Hebrew/English sample meals
(`scripts/fixtures/parse-cases.json`) against the real OpenAI API and checks the results.
Set `LLM_MODEL_PARSE` to compare models.
