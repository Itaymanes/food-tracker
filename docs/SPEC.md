# Calorie Log – Product & Technical Spec

_Status: draft v0.2 · 2026-12-08_

## 1. Goal

A private web app in which a few allowed users write what they ate in free text
(e.g. "1 cup of water, salad of 5 tomatoes, 3 cucumbers, 1 onion, 1 tbsp oil").
An LLM turns the text into a structured list of ingredients with calories. The
user checks and corrects the list, and the app adds up each day.

It must work well on **Android** and be **easy to install**. Other platforms are
not a priority.

## 2. Scope

### In scope (MVP)
1. **Google sign-in with an allowlist.** Only listed emails can get in. Initial list: one email (the owner's).
2. **Meal entry in free text, in Hebrew or English** (or a mix). The UI supports RTL and LTR; the LLM answers in the language of the input.
3. **Two-step LLM processing:**
   - **Step A, "understanding" (fast):** split the text into ingredients, with quantity, unit, preparation (fresh / fried / cooked / baked…), and **questions** where something is unclear (e.g. "Which oil?", "Was the onion fried or raw?").
   - **Step B, "calories" (runs right after A):** estimate calories (and later macros) for each ingredient.
   - The user sees the result of step A at once. Calories fill in when step B returns.
4. **Editable list:** change the quantity or unit, switch the type ("olive oil" instead of "sunflower oil"), change the preparation, delete or add an item, and answer the clarifying questions. Changed items are recalculated.
5. **Save the meal** and show a **daily total** (today, plus a list of past days).

### Later (not in the MVP; the design should leave room for them)
- Weekly summary (LLM-written narrative + numbers).
- User profile: weight, height, age, sex, goal; calorie target (BMR/TDEE).
- Activity data: steps, Garmin (Garmin Connect / Health Connect on Android).
- Macros (protein/carbs/fat), checks against a nutrition database (USDA FoodData Central), saved "favorite meals", photos of meals.

## 3. Platform & installation decision

**Progressive Web App (PWA)**, not a native Android app.
- Install on Android: open the URL in Chrome → "Install app" / "Add to Home screen". No Play Store, no APK, and updates arrive on their own.
- Full-screen, with an app icon and a splash screen. Feels native.
- One codebase; it also works on desktop browsers at no extra cost.
- If a native wrapper is needed later (e.g. for Health Connect/Garmin), the same PWA can be packaged as a TWA (Trusted Web Activity).

## 4. Architecture

```
Android Chrome (PWA)
   │  HTTPS
   ▼
Next.js app (TypeScript) on Vercel
   ├─ Neon Auth (Google sign-in) + email allowlist
   ├─ API routes / server actions
   │     ├─ POST /api/meals/parse      → LLM step A (understanding)
   │     ├─ POST /api/meals/estimate   → LLM step B (calories)
   │     ├─ POST /api/meals            → save confirmed meal
   │     └─ GET  /api/days/:date       → day totals
   ├─ LLM client (one module; provider/model set by env)
   └─ Postgres (Neon or Vercel Postgres) via Drizzle ORM
```

| Concern | Choice | Why |
|---|---|---|
| Framework | Next.js (App Router) + TypeScript | UI and API in one repo; deploys to Vercel with no setup |
| Hosting | Vercel (free tier) | HTTPS by default (a PWA requires it); preview deploys |
| Auth | Neon Auth (Managed Better Auth), Google sign-in | No Google Cloud setup needed; the allowlist is checked by the app |
| DB | Neon Postgres (free tier, Frankfurt) + Drizzle | Relational data (days → meals → items); simple migrations |
| UI | Tailwind + a small component set | Mobile first |
| PWA | `manifest.webmanifest` + a minimal service worker | Can be installed on Android |
| LLM | OpenAI API (key supplied later), **Structured Outputs (JSON schema)** | Model set in env; a fast model for step A and a stronger one for B if needed |

### Secrets / config (env vars)
- `AUTH_GOOGLE_ID`, `AUTH_GOOGLE_SECRET`, `AUTH_SECRET`
- `ALLOWED_EMAILS` (comma-separated; starts with the owner's email)
- `DATABASE_URL`
- `OPENAI_API_KEY` (supplied later; until then the app uses a **stub parser**)
- `LLM_MODEL_PARSE`, `LLM_MODEL_ESTIMATE`

## 5. Allowlist / access

- Sign-in is Google only (email/password is off in Neon Auth). The app rejects any signed-in email not in `ALLOWED_EMAILS`.
- Middleware protects every route except `/login` and the auth endpoints.
- Every API route checks the session again (defence in depth).
- Later: move the allowlist to a DB table with a small admin page.

## 6. LLM design

### Step A – Parse ("what I understood")
Input: the free text (Hebrew, English or mixed). Item names come back in the input's language, plus a normalized English name (`name_en`) for consistency.
Output (JSON schema, enforced with structured output / tool use):

```json
{
  "items": [
    {
      "id": "i1",
      "name": "עגבניה",
      "name_en": "tomato",
      "quantity": 5,
      "unit": "piece",
      "preparation": "fresh",          // fresh | fried | deep_fried | cooked | baked | grilled | unknown
      "variant": null,                  // e.g. "cherry", "olive oil"
      "part_of": "salad",               // optional grouping/dish
      "confidence": 0.9,
      "question": null                  // or { "text": "...", "options": ["olive","canola","sunflower"] }
    }
  ],
  "notes": "Assumed medium-size tomatoes."
}
```

Rules in the prompt:
- Never make up items that are not in the text.
- Use reasonable defaults (medium size, raw), but put a **question** on any assumption that changes calories a lot: oil type and amount, fried vs fresh, portion size, sugar in drinks.
- At most about 3 questions per meal, so the user is not overloaded.

### Step B – Nutrition from official databases (replaces the LLM estimate)
_Changed 2026-12-09:_ the LLM no longer produces calorie numbers. It converts each item to grams and
picks the matching entries in two databases bundled with the app: USDA FoodData Central and the
Israeli Ministry of Health table. The app computes kcal, protein, carbs and fat from those entries
(average of both when both match). An imperfect match is accepted, but when what the user wrote can
mean foods ≥ 50 kcal apart for that item's amount (the two databases matched different foods, or the
model is unsure), the user is asked what they meant.
See README "Where the numbers come from".

### Step B (original) – Estimate calories
Input: the confirmed or edited items from step A.
Output, per item: `grams_estimate`, `kcal`, `basis` (a short explanation, e.g. "1 tbsp olive oil ≈ 13.5 g ≈ 119 kcal"). Later also protein/carbs/fat.
- Step B starts as soon as step A returns, even before the user answers. Answering a question or editing an item recalculates **only the items that changed**.
- Water and zero-calorie items: 0 kcal, no LLM reasoning needed.

### UX flow
1. The user types the meal → **Analyze**.
2. The list appears (step A) with "calculating…" placeholders, and question chips on the unclear items.
3. Calories fill in (step B). A total is shown.
4. The user edits items or taps answers → those rows recalculate.
5. **Save** → the meal is added to today's total.

### Cost and latency
- Fast/cheap model for step A; for B, the same model or a stronger one (env setting).
- Log tokens and latency for each call (for later tuning).

## 7. Data model (MVP)

```
users        (id, email, name, created_at)
meals        (id, user_id, eaten_at, meal_type[nullable: breakfast|lunch|dinner|snack], raw_text, status[draft|saved], total_kcal, created_at)
meal_items   (id, meal_id, name, name_en, variant, quantity, unit, preparation,
              grams_estimate, kcal, basis, source[llm|user_edit], position)
llm_calls    (id, user_id, meal_id, step[parse|estimate], model, input_tokens,
              output_tokens, latency_ms, created_at)
```
Daily totals are computed with a `SUM` over saved meals, grouped by local date
(time zone: **Asia/Jerusalem**, stored on `users`).

Future tables: `weekly_summaries`, `profile_metrics` (weight/height over time), `activity_daily` (steps, Garmin).

## 8. Non-functional
- Mobile first; usable with one hand; loads quickly on 4G.
- Every API route requires an allowlisted session.
- The LLM key is used only on the server; it never reaches the client.
- Basic error states: LLM timeout → retry button; if the LLM is down, the user can still save a meal by entering kcal manually.

## 9. Decisions (resolved)
1. **Language:** Hebrew and English (and a mix), from issue 02. RTL-aware UI (`dir="auto"` on inputs and rows).
2. **Time zone:** Asia/Jerusalem.
3. **LLM provider:** OpenAI API, with Structured Outputs.
4. **Meal types:** not required. An optional breakfast/lunch/dinner/snack tag; meals are ordered by time.

## 9b. Still open
- **Domain:** is the default `*.vercel.app` URL fine?

## 10. Delivery plan (vertical slices)

Each issue delivers a thin slice that works end to end and is deployed.

| # | Issue | Result |
|---|---|---|
| 01 | Walking skeleton | Deployed PWA, installable on Android, Google login with allowlist, text → **stub** parser → saved → today's total. No LLM. |
| 02 | Real LLM parse (step A) | The free text becomes a real ingredient list |
| 03 | Calorie estimate (step B), progressive display | Understanding shown first, calories fill in |
| 04 | Edit list and recalculate | Change quantity/unit/type/preparation, add or delete items |
| 05 | Clarifying questions | Question chips; answers update the items |
| 06 | Day view and history | Today's total, past days, edit/delete saved meals |
| 07 | Hardening | Error states, manual-kcal fallback, LLM call logging, basic tests |
| 08 | _(Later)_ Weekly summary | |
| 09 | _(Later)_ Profile and calorie target | |
| 10 | _(Later)_ Activity: steps / Garmin | |

Details: see `issues/`.
