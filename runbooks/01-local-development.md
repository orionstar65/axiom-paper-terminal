# Runbook 01 — Local development

**Objective:** run the full web app with PostgreSQL and real public read-only Gamma/CLOB data.

## Prerequisites

- Node.js **22 or later**, npm 10+, modern browser.
- PostgreSQL 16+ or Docker Engine/Compose.
- Network access to `registry.npmjs.org`, `gamma-api.polymarket.com`, and `clob.polymarket.com`.

## Install

~~~bash
npm install
cp .env.example .env
cp apps/web/.env.example apps/web/.env.local
~~

Generate two independent random secrets, for example:

~~~bash
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
~~

Set `SESSION_SECRET` and `CRON_SECRET` to *different* values; set an unrelated strong `AXIOM_PASSWORD` (at least 12 characters). Never use template defaults in public deployments.

## Start the DB

~~~bash
docker compose up -d db
~~

If you used the example Docker DB credentials, use:

~~~env
DATABASE_URL=postgresql://axiom:axiom_local_dev_only@127.0.0.1:5432/axiom
~~

In `apps/web/.env.local`, match the password that `compose.yaml` uses (`POSTGRES_PASSWORD` in root `.env`).

## Initialize and run

~~~bash
npm run db:migrate
npm run dev
~~

Browse http://localhost:3000, sign in, open Market scanner and click Sync. Public Polymarket data is read from the internet; no exchange API key is needed for these endpoints.

## Validate

~~~bash
npm test
npm run check
npm run build
npm run test:db
npm run smoke
~~

If your ISP or provider cannot reach Polymarket, scanner sync shows a provider error rather than generating fictional prices.

## Optional frequent scanning while your computer is on

In a second terminal, with your web server running:

~~~bash
npm run worker
~~

The worker uses `CRON_SECRET` from `apps/web/.env.local`. Scans default to every five minutes, *but only if you armed the bot in the UI and saved forecasts*.
