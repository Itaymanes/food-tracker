---
name: ship
description: Check, commit, push and confirm the Vercel production deploy of food-tracker. Use when the user says "ship", "deploy", "push it live", or runs /ship after a change is done.
# A routine, mechanical job: a cheaper model at low effort, in its own sub-agent so that
# holds even when Claude starts it. Waits for the result instead of running in the background.
model: sonnet
effort: low
context: fork
background: false
---

# Ship

You start without the conversation: work out what changed from `git status` and `git diff`.
Keep it simple and follow the steps in order; don't refactor or improve code beyond fixing
what a check or the build reports.

Takes finished work in this repo from the working tree to a confirmed production deploy.
Vercel deploys `main` automatically; database migrations run in the build (`npm run build`
runs `scripts/migrate.mjs` first).

## 1. Check

Run these in order and fix what fails before going on. Never ship with a failing check.

```bash
npm run typecheck
npm run lint        # warnings are fine, errors are not
npm test            # vitest
```

Then the end-to-end smoke test, which needs the local Postgres and a dev login:

```bash
su postgres -c "/usr/lib/postgresql/16/bin/pg_ctl -D /var/tmp/ft-pg -o '-p 5433 -k /var/tmp' -l /var/tmp/ft-pg/log start" || true
pkill -f "next dev" || true   # playwright starts its own server on port 3100
set -a && . ./.env.local && set +a && export DEV_AUTH_EMAIL="${ALLOWED_EMAILS%%,*}"
npm run test:e2e -- --trace off
```

If the local database is not there (a fresh machine), skip the e2e step and say so in the report.
If the schema changed, make sure a migration was generated (`npm run db:generate`) and is staged.

## 2. Commit and push

- Look at `git status` and `git diff --stat`; commit only files that belong to this change.
  Never commit `.env*` files or secrets.
- One commit per logical change. Subject line says what changed for the user; a short body lists
  the main points.
- End the message with the attribution lines the session asks for, if any. Never put a model
  name or id in the message.
- Push: `git push origin main` (this repo ships straight from `main`). Retry network errors up to
  4 times with backoff.

## 3. Confirm the deploy

Vercel project `prj_cwmtX0yJaEMTKiBarqrLOhswqEs4`, team `team_CqscUDHatra4O8DaFdrJkHCi`.

1. `mcp__Vercel__list_deployments` with those ids and `since` = a few minutes before the push
   (ms timestamp). Pick the deployment whose `meta.githubCommitSha` equals `git rev-parse HEAD`.
   If it isn't listed yet, check again once more before concluding it didn't start.
2. `mcp__Vercel__get_deployment` on it until `readyState` is `READY` or `ERROR`. Builds take
   about a minute. Don't chain `sleep`s; check a few times, and if it is still building, report
   that it is building rather than waiting indefinitely.
3. On `ERROR`: read the build log with `mcp__Vercel__list_deployment_events`, fix the cause,
   go back to step 1 of this skill, and push again. At most 3 attempts, then stop and report.
4. On `READY`: if the change touched an API route or the LLM flow, look at
   `mcp__Vercel__get_runtime_errors` for the project over the last few minutes.

Note: this sandbox usually can't open `*.vercel.app` URLs directly; rely on the Vercel tools.

## 4. Report

Short, in plain words:

- What shipped (the commit subject, or one line per commit) and the commit hash.
- Checks: typecheck, lint, unit tests, e2e, each passed or skipped with the reason.
- Deploy: READY at https://food-tracker-tan.vercel.app, or still building, or failed and why.
- Anything the user has to do themselves (for example, set an environment variable in Vercel).
