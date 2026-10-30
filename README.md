# AXIOM — Polymarket research & paper-trading monorepo

**Live market data. Real CLOB bid/ask books. PostgreSQL-based paper ledger. No real-money execution. No Lovable or other builder dependency.**

Axiom is a self-hosted single-operator dashboard for researching Polymarket binary YES/NO markets, entering *your own* fair-probability forecasts, and simulating buys, closes, and verified settlement against a live public order book. It is an executable software project, not a screenshot or synthetic-price demo.

> **Scope & honesty:** The paper engine is implemented and includes pure-domain unit tests. This package is source code; a full Vercel deployment, paid services and live upstream connectivity cannot be guaranteed from a ZIP. The CI/build requires downloading npm dependencies and access to PostgreSQL. The app is deliberately **not** a production-ready real-money trading platform and has no exchange order endpoint, signer, wallet, or Polymarket trading API key. Results may differ from actual exchange fills, fees and settlements.

## Features

- **Real public read-only data:** Gamma API discovery and CLOB per-outcome `/book`; timestamp checks; retries; bid/ask spreads; executable paper depth walks; refuses stale, crossed, empty and mismatched books.
- **Persistent accounting:** PostgreSQL starting account ($10,000 virtual), cash, positions, transactionally recorded paper orders, partial fills, fees, realized/unrealized P&L, mark freshness, sampled equity curve.
- **Paper bot:** Only scores markets with your saved fair YES probability. Enforces net forecast edge after book walking and fees; one bot entry per forecast version; scheduled scan endpoint; server-side pause and emergency stop.
- **Risk enforcement:** Row-locked account transactions, hourly buy cap, cooldown, daily realized-loss cap, cash reserve, stake/per-market/exposure/position limits, allowed categories, book depth, spread and closing buffer.
- **Market dashboard:** Market scanner and watchlist, forecasts, paper order ticket, positions, verified settlement, order-history and audit CSV exports, settings, performance and emergency stop.
- **Deployment:** Next.js App Router, npm workspaces, Postgres migrations, Docker Compose, optional local scan worker, and Vercel cron (daily-safe for Hobby).
- **Security:** Single-operator password login; signed HTTP-only SameSite=Strict cookie; database-backed throttling for failed logins; same-origin mutation checks; private data APIs; strong secrets via env.

## Monorepo structure

~~~text
apps/web/                   Next.js UI, private API routes, Vercel config
packages/core/              Pure accounting, book fill, edge and risk rules
packages/polymarket/        Public Gamma + CLOB adapters (no auth keys)
packages/db/                PostgreSQL schema, pool and data access
packages/engine/            Paper transactions, forecasts, bot and settlement
scripts/                    Migrate, scheduler, smoke and static checks
runbooks/                   Installation, Vercel, operations, emergency and recovery
compose.yaml                Local Postgres + web + independent scan worker
Dockerfile                  Self-hosted web/worker image
~~

## Quick start — local Node + PostgreSQL

Requires **Node.js 22+**, npm and PostgreSQL 16+ (or Docker).

~~~bash
npm install
cp apps/web/.env.example apps/web/.env.local
# Edit apps/web/.env.local: DATABASE_URL, AXIOM_PASSWORD, SESSION_SECRET, CRON_SECRET
# For a local database, first run: docker compose up -d db
npm run db:migrate
npm run dev
~~

Open http://localhost:3000 and sign in using `AXIOM_PASSWORD`.

**Before running migrations:** make sure the `DATABASE_URL` in `apps/web/.env.local` points to your own database, and the schema can be created. Docker's local DB defaults to username `axiom`, database `axiom`. If you set a custom `POSTGRES_PASSWORD` in root `.env`, use that same password in `apps/web/.env.local`.

## Docker Compose — complete local stack

~~~bash
cp .env.example .env
# Edit .env with strong POSTGRES_PASSWORD, AXIOM_PASSWORD, SESSION_SECRET, CRON_SECRET
# Requires Node for nothing; Docker builds the app

docker compose up --build -d
# Visit http://localhost:3000
docker compose logs -f web worker
~~

Persistent Postgres named volume is `axiom_pg`. The worker calls the authenticated scan route every five minutes while the container is running; it never submits real orders. To stop: `docker compose down`. **Never run `docker compose down -v` without a verified database backup.**

## Vercel deployment

See **[runbooks/02-vercel-deployment.md](runbooks/02-vercel-deployment.md)**. In brief:

1. Push the extracted repository to your own GitHub repository.
2. Provision external PostgreSQL (e.g. Neon, Supabase Postgres or managed Postgres); Vercel serverless functions cannot use Docker Compose's internal database or local disk for persistence.
3. Configure Vercel **Root Directory = `apps/web`** and Framework Preset = Next.js. Vercel recognizes the root npm workspace.
4. Set `DATABASE_URL`, `AXIOM_PASSWORD`, `SESSION_SECRET`, `CRON_SECRET` in Vercel project environment variables. Do not create `NEXT_PUBLIC_` copies of private secrets.
5. Run migrations against that production DB from a trusted local terminal **before first use**.
6. Deploy. Verify `/api/health`, login, market sync, and paper order preview.
7. A daily cron is configured in `apps/web/vercel.json`: `0 12 * * *` UTC. **Vercel Hobby is once daily**, not a continuous trading bot. To scan more frequently use a separate trusted scheduler, your own Docker worker, or an appropriate Vercel plan with its own constraints.

## API routes

All except `/api/health`, `/api/auth/login`, `/api/auth/me`, `/api/auth/logout` require a signed session cookie. Cron scan requires `Authorization: Bearer <CRON_SECRET>`.

| Method | Endpoint | Use |
|---|---|---|
| GET | `/api/health` | Service status (no secrets) |
| POST | `/api/auth/login` | Sign in; sets HTTP-only cookie |
| GET | `/api/auth/me` | Session check |
| POST | `/api/auth/logout` | Clear cookie |
| GET | `/api/dashboard` | Cash, positions, orders, logs, P&L, settings |
| GET | `/api/markets?category=All&search=...` | Latest indexed Polymarket markets |
| POST | `/api/markets/sync` | Manual Gamma refresh |
| GET | `/api/quote?marketId=...&side=YES&stake=50` | Fresh CLOB quote and depth-based preview |
| PUT / DELETE | `/api/forecasts` | Save/remove explicit fair YES estimate |
| PUT | `/api/watchlist` | Toggle watchlist |
| POST | `/api/orders` | BUY, CLOSE, or verified SETTLE in paper ledger |
| PUT | `/api/risk` | Enforced server-side limits |
| PUT | `/api/bot` | Arm or pause bot |
| POST | `/api/bot/scan` | Authenticated manual scan |
| GET | `/api/cron/scan` | `CRON_SECRET`-protected scheduled scan |
| PUT | `/api/emergency` | Persisted emergency stop / explicit rearm |
| GET | `/api/export/orders` | Private CSV |
| GET | `/api/export/activity` | Private audit CSV |

## Tests

~~~bash
npm test                     # offline pure-domain & adapter unit tests
npm run check                # JavaScript syntax checks (JSX excluded)
npm run build                # real Next.js compile — requires npm install
npm run test:db              # PostgreSQL transaction / rollback smoke test
npm run smoke                # running server, login, real market-sync smoke test
~~

`test:db` and `smoke` use `apps/web/.env.local`. These are intentionally separate from isolated unit tests and require a configured Postgres database, a running application, and/or access to public Polymarket APIs.

## Data status and limitations

- Market listings and quotes are **real**, not mocked; public upstream failure is surfaced and does not trigger fake data fallback.
- **No trained predictor artifact is included.** The experimental AI Engine contains local training/inference code, but the existing bot still requires user-supplied Fair Probability, never AI certainty.
- CLOB prices and depth describe observed order-book data. Simulated fills are estimates; no exchange guarantees or price priority are implied.
- Dashboard equity is marked **provisional** when quotes are missing or older than the configured maximum. Unmarked positions fall back to cost basis strictly for display; they are not treated as reliably priced.
- Polymarket closed-market settlement requires its Gamma response to contain a definitive binary 1/0 result. **Manual verification trigger**, no automatic settlement of ambiguous results.
- Vercel Hobby's once-per-day cron makes high-frequency unattended automation impossible using its built-in cron alone. See runbook for alternatives.
- The app assumes a trusted single operator. For multi-user operation, expand account isolation, tenancy, monitoring and audit controls before deployment.

## Data provider and licensing

Uses public documentation at [Polymarket developer docs](https://docs.polymarket.com/), [Gamma](https://gamma-api.polymarket.com) and [CLOB](https://clob.polymarket.com). Comply with provider rate limits, geographic restrictions, applicable law and terms. Axiom is not endorsed by Polymarket. This software is for research and paper simulation only.


## LAN AI Copilot (feature implementation)

The dedicated FastAPI AI Engine runs on your existing Ollama LAN host. The Next.js Copilot integrates authenticated streaming Chat, database-backed conversations, model settings, educational Markdown Knowledge RAG, reviewed read-only analytics, Markdown/Mermaid, approval-gated Paper Trading cards, and experimental prediction/research endpoints. All trade execution remains in the original PAPER-only Node engine.

Docs: runbooks/09-lan-ai.md (deployment), runbooks/10-ai-model-training.md (research models), runbooks/11-lan-tls-and-ai-safety.md (TLS and safety), docs/AXIOM_AI_IMPLEMENTATION_PLAN.md (architecture).

IMPORTANT: No LightGBM weights are included. The event predictor requires verified labeled data and a locally trained artifact; Chronos-2 is optional and expects local weights. Neither output authorizes execution. No real-money order integration is included.
