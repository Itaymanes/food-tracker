# Food Tracker

Log what you eat in free text (Hebrew or English); see your calories per day.
An installable web app (PWA) for Android. See [`docs/SPEC.md`](docs/SPEC.md) and [`docs/issues/`](docs/issues/).

**Status:** issue 01 (walking skeleton) is done. Meals are parsed by a **stub**
(100 kcal per item, water = 0) until the OpenAI parser lands in issue 02.

## Stack
Next.js 16 (App Router, TypeScript, Tailwind) · Auth.js (Google, email allowlist) ·
Postgres + Drizzle · deployed on Vercel.

## Deploy (one time)

### 1. Vercel project + database
1. In Vercel: **Add New → Project → Import** `Itaymanes/food-tracker`. Keep the defaults.
2. In the project: **Storage → Create Database → Neon (Postgres)** and connect it to the project. This sets `DATABASE_URL` automatically.
3. Note the production URL, e.g. `https://food-tracker-xxxx.vercel.app`.

### 2. Google sign-in
1. https://console.cloud.google.com → create a project (e.g. "food-tracker").
2. **APIs & Services → OAuth consent screen**: External, app name "Food Tracker", your email. Under **Test users** add every email in the allowlist.
3. **Credentials → Create credentials → OAuth client ID → Web application**:
   - Authorized JavaScript origins: `https://<your-vercel-url>`
   - Authorized redirect URIs: `https://<your-vercel-url>/api/auth/callback/google`
4. Copy the client ID and secret.

### 3. Environment variables (Vercel → Settings → Environment Variables)
| Name | Value |
|---|---|
| `AUTH_SECRET` | output of `npx auth secret` (or any random 32+ char string) |
| `AUTH_GOOGLE_ID` | from step 2 |
| `AUTH_GOOGLE_SECRET` | from step 2 |
| `ALLOWED_EMAILS` | `itaymanes@gmail.com` (comma-separated for more) |
| `DATABASE_URL` | set by the Neon integration |

Then **Deployments → Redeploy**. The build applies database migrations itself.

### 4. Install on Android
Open the URL in Chrome → sign in → menu ⋮ → **Install app** (or "Add to Home screen").

## Local development
```bash
cp .env.example .env.local   # fill in values; DATABASE_URL can be a local Postgres
npm install
npm run db:migrate
npm run dev
```
For local Google sign-in, also add `http://localhost:3000` and
`http://localhost:3000/api/auth/callback/google` to the OAuth client.

## Scripts
`npm test` (Vitest) · `npm run typecheck` · `npm run lint` · `npm run db:generate` (after schema changes)
