# Runbook 02 — Deploy to Vercel (Next.js + external Postgres)

**Critical:** Vercel functions are short-lived. Do **not** attempt to run the Docker worker or a permanent `setInterval()` in a Vercel serverless function.

## 1. Prepare the repository

Push the `axiom-monorepo` directory to GitHub (only the source; ignore `.env`, `.env.local`, `node_modules` and `.next`). No Lovable tooling is needed.

## 2. Provision production PostgreSQL

Create an independent managed Postgres database (Neon, Supabase Postgres, or equivalent). Select a pooled connection string appropriate to Vercel; prefer SSL/TLS (`sslmode=require`) and a least-privileged application account for runtime. Back up the database. The schema is in `packages/db/migrations/001_init.sql`.

Run migrations from your trusted local machine, pointed at the production DB:

~~~bash
npm install
cp apps/web/.env.example apps/web/.env.local
# Fill DATABASE_URL with the production connection string.
npm run db:migrate
~~

**Double-check the URL before applying migrations.** The script creates tables but does not delete positions or trades.

## 3. Create the Vercel project

- Import the GitHub repository into Vercel.
- Set **Root Directory = `apps/web`**.
- Framework Preset: **Next.js**.
- npm workspaces: Vercel should detect the parent `package.json`. If workspace installation is not detected, set Install Command to `npm install --prefix ../..` and Build Command to `npm run build --workspace=@axiom/web` from the repository root, adjusting Vercel's working directory settings accordingly. Prefer the default workspace-aware build.
- Include **all** workspace folders in the Git repository.
- Production domain: HTTPS.

## 4. Environment variables (server side only)

| Key | Example / note |
|---|---|
| `DATABASE_URL` | `postgresql://...?...sslmode=require` |
| `AXIOM_PASSWORD` | 16–32+ character unique password |
| `SESSION_SECRET` | 64-character random hex string |
| `CRON_SECRET` | Different 64-character random hex string |

Configure them for Production and Preview if using previews. Keep previews on a separate DB to avoid corrupting production paper-state. **Do not prefix secrets with `NEXT_PUBLIC_`** and do not store them in source control.

Polymarket read-only Gamma and CLOB API calls require no authentication keys. Do not add Polymarket wallet keys or private trading credentials to this app.

## 5. Cron scheduling on Vercel

`apps/web/vercel.json` configures `/api/cron/scan` at `0 12 * * *` (12:00 UTC once daily). This is intentionally compatible with **Vercel Hobby** limits (as documented January 2026). Exact Hobby execution time can vary within the hour. Vercel automatically sends `Authorization: Bearer <CRON_SECRET>` when `CRON_SECRET` is set.

To scan more frequently:

- Use Vercel Pro and change the schedule in `vercel.json` within the plan limits; or
- Run `scripts/worker.mjs` on your own Linux box or long-lived Docker host with `AXIOM_BASE_URL=https://your-domain.com` and `CRON_SECRET` configured; or
- Use another reliable trusted scheduler that sets the authorization bearer header.

Never expose `CRON_SECRET` to the browser. The UI's **Scan now** button uses a protected authenticated route and does not depend on Vercel cron.

## 6. Deploy and verify

1. Visit `https://your-domain/api/health`, confirm `mode: PAPER_ONLY`.
2. Sign in with `AXIOM_PASSWORD` and confirm authenticated cookies work over HTTPS.
3. Click **Sync** in Market scanner; confirm listings have real Gamma IDs and timestamps.
4. Open a market and confirm CLOB bid, ask, spread, timestamp and depth.
5. Save a forecast and preview a virtual buy, observing risk checks.
6. Check cash, orders, activity and marks after a paper trade.
7. Test emergency stop; confirm BUY is rejected and CLOSE still works when sufficient book depth is available.
8. Review Vercel function logs if market APIs timeout; increase function duration appropriately for your plan, or reduce the market sync batch.

## Failure/rollback

Redeploy previous Git commit for application rollback. Database schema rollback is manual; do not drop a live paper ledger without backup. See runbook 05.
