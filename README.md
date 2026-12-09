# Food Tracker

Log what you eat in free text (Hebrew or English); see your calories per day.
An installable web app (PWA) for Android. See [`docs/SPEC.md`](docs/SPEC.md) and [`docs/issues/`](docs/issues/).

**Status:** issues 01–06 done, plus nutrition from official databases. Meals are split into ingredients by OpenAI (`gpt-5.4-mini`,
Hebrew or English). The list shows at once; calories, protein, carbs and fat fill in a few
seconds later. The numbers come from two official databases, never from the model: USDA
FoodData Central and the Israeli Ministry of Health nutrition database (see below). Tap an item
to edit it or to see where its numbers came from. Without `OPENAI_API_KEY` the app falls back to a
simple comma splitter and placeholder calories (100 kcal per item, water = 0).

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

## Where the numbers come from
`data/foods.tsv.gz` (12,676 foods, per 100 g: kcal, protein, carbs, fat, fiber) is built by
`scripts/build-foods.py` from:
- **USDA FoodData Central**: SR Legacy (2018-04) and Foundation Foods (2026-10), public domain.
- **Israeli Ministry of Health nutrition database** ("Tzameret", data.gov.il), with Hebrew names.

For each item, OpenAI converts the amount to grams and picks the matching entry in each database
from a list of candidates found by name search (it can only choose ids from that list). The app
computes the numbers; when both databases match, it uses their average.

An imperfect match is fine, but a guess that is off by 50 kcal or more for that item (its own
amount, not the whole meal) is not: then the app asks what you meant. The possible meanings are the
food each database matched (when they matched different foods, your words fit both) and any
alternatives the model offers when it isn't sure; options closer than 50 kcal count as one. Your answer sticks to the item, so changing the
amount afterwards doesn't ask again. A food in neither database is marked "not found"; rename it
or type its calories.

## Scripts
`npm test` (Vitest) · `npm run test:e2e` (Playwright smoke test; needs DATABASE_URL, login is mocked) · `npm run typecheck` · `npm run lint` · `npm run db:generate` (after schema changes)

`npm run eval:parse` runs the parser on 12 Hebrew/English sample meals
(`scripts/fixtures/parse-cases.json`) against the real OpenAI API and checks the results.
Set `LLM_MODEL_PARSE` to compare models.

`npm run eval:estimate` parses and matches 15 sample meals (`scripts/fixtures/estimate-cases.json`)
and checks each calorie total is in a sensible range. Set `LLM_MODEL_ESTIMATE` to compare models.
