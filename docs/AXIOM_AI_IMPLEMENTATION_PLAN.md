# Axiom AI — LAN-first implementation plan

Status: Phase 1 implementation on feature/lan-ai-baseline (2026-10-29). This is a **paper-trading-only** system.

## Goals

- Preserve the existing Next.js dashboard, Polymarket read-only feeds, PostgreSQL paper ledger, manual trading and deterministic risk checks.
- Make apps/ai-engine a separately deployable FastAPI service on the existing Ubuntu RTX 4090 / Ollama LAN host.
- Keep the Axiom web/API/DB/worker on another LAN host, while supporting a single-machine deployment later.
- Provide a persistent app-level, collapsible right-side Copilot with fast/deep Gemma model selection, Markdown and Mermaid output, an AI Settings page, model discovery and tested connections.
- Build a secure, typed tool and Action Card system: AI proposes, user confirms, existing risk engine rechecks. **No direct model-generated trades.**
- Support educational Markdown knowledge and eventually read-only SQL analytics, prediction calibration, event research, and Backtesting.

## Architecture

Browser -> Axiom Next.js authenticated /api/ai -> authenticated FastAPI AI Engine -> Ollama (existing installation).
Axiom server -> existing PostgreSQL and @axiom/core risk engine; FastAPI does **not** need Postgres account write credentials.
AI Engine -> local knowledge Markdown read-only; later feature store, model files and training data.

Security: AI_SHARED_TOKEN is only in environment variables on both servers. /api/ai endpoints require Axiom session auth and same-origin mutation checks. Configurable AI Engine URLs must be private IPv4 or localhost with HTTP, no credentials, paths or redirects. Restrict AI service to LAN via firewall. Inference tools never execute arbitrary commands/SQL or send exchange orders.

## Implementation phases

| Phase | Outcome | Acceptance |
|---|---|---|
| 1 — Foundation (this branch) | AI Engine FastAPI + Ollama discovery + streaming, authenticated Next.js gateway, settings, starter side panel, markdown knowledge, separate Compose | Python tests, Node tests/build, model health, successful LAN chat, manual paper trade unchanged |
| 2 — Copilot richness | Persist conversation and conversation history; typed renderer registry; Mermaid, Markdown, source links, analytics/market cards; contextual questions and Tool Registry | Context checked for freshness; actions require confirmation |
| 3 — SQL / Knowledge | Curated read-only analytics views, SQL validation + restricted DB role, RAG with citations, Markdown ingestion + optional pgvector | DB cannot be changed by AI; query timeout, limits, schema allowlist, provenance |
| 4 — Predictions | Collect point-in-time market/order-book snapshots, resolved YES/NO labels, event text metadata; LightGBM baseline + calibration | Walk-forward and time-split tests; costs and uncertainty included; no lookahead |
| 5 — Forecast Research | Evaluate Chronos-2 for price/volatility forecasting vs naive baseline; model comparison; model version registry | Time series forecasts not misrepresented as event probabilities |
| 6 — Action cards & lifecycle | Server-authored paper BUY/CLOSE proposals, approval tokens, preview, execution revalidation, position monitors and audit trail | Emergency stop, no duplicate trades on forecast updates, stale book rejection; paper only |

## Design rules and existing-code work

1. Axiom remains the owner of account balances, fills, Positions, Orders and Risk checks. Never move authoritative risk enforcement into the AI Engine. Keep read-only Polymarket access.
2. There is currently **no trained predictor**. Gemma chat output is not a calibrated probability. A LightGBM prediction service needs point-in-time training data and resolved labels; Chronos-2 is optional research.
3. Existing forecasts are user-entered and saving a forecast resets last_bot_traded_at. Do not write AI suggestions directly into the forecasts table. Add versioned ai_forecast_proposals with expiry, evidence, model version, and approval separately in Phase 4.
4. Historical data and calibration matter more than a more powerful LLM. Collect snapshots before presenting predictive confidence.
5. Browser never connects directly to Ollama; model URL/token never becomes NEXT_PUBLIC_*.
6. Separate WEB_BIND_IP from DB_BIND_IP in Compose; protect LAN access, use TLS where possible. HTTP LAN cookie downgrade must be a conscious dev-only opt-in.
7. The first Copilot slice is **educational chat only**. It does not perform actions, analytics SQL, or live trading.
8. Test/model status: Python unit tests, npm unit tests/build, Docker startup, authenticated proxy smoke test. Recheck CI and manually verify connected Ollama; don't claim runtime verification from code review alone.

## Target app layout

- apps/web: Next.js UI, session authenticated AI gateway, AI Settings, right Copilot panel
- apps/ai-engine: FastAPI/Ollama adapter, knowledge search, future ML training/inference services
- packages/core, packages/engine: existing paper transaction and risk logic, authoritative execution
- packages/db: AI settings + future conversations, proposals, knowledge and historical snapshots
- knowledge/: checked-in educational Markdown with source links and revision tracking
- deploy/ai/compose.yaml: Linux host network deployment to reuse Ollama bound on 127.0.0.1

## Operations

Follow runbooks/09-lan-ai.md. In initial rollout, leave bot disabled, test paper mode and inspect connection diagnostics. Next merge requires review and CI; no live order path is introduced.

## Implemented feature-branch status — 2026-10-29

**In GitHub:** Axiom AI Engine (FastAPI/Ollama), authenticated model discovery and Chat streaming, PostgreSQL AI Settings and persistent conversations, role-based Gemma model selection, Markdown/GFM and strict Mermaid rendering, context-aware prompt bank, explicit action preview/approval cards, audited Paper Trading actions and server-side Risk revalidation.

**Analytics:** Reviewed SQL reporting templates with Gemma report planning and optional grounded explanations. This is a constrained, reviewable Text-to-SQL workflow; **arbitrary AI-generated SQL execution is intentionally unsupported**.

**Knowledge:** Version-controlled educational Markdown chapters, chunked SQLite FTS5 retrieval with source filenames. Semantic embedding RAG is not included.

**Research:** Market snapshot and resolution-label collection, advisory position monitoring, CSV exporter, optional LightGBM training/calibration/test pipeline, model artifact serving, and optional Chronos-2 research forecast API. No pre-trained artifact, historical data backfill, or actual predictive advantage is supplied.

**Deployment:** Two-host LAN Docker Compose (Axiom application + AI GPU host), optional Caddy internal TLS, secret-based service authentication, CI tests and runbooks.

**Not production-verified:** Actual Ollama model connection and latency on the user's LAN, PostgreSQL migrations and Docker networking, model training on adequate verified event data, actual Chronos GPU operation. No live order capability. Research outputs do not authorize trading. Comprehensive out-of-sample model evaluation, robust monitoring, and production hardening remain necessary.
