# Runbook 06 — Security, environment variables, and compliance

## Privacy / access

Axiom is built for **one trusted private operator**. Password verified on server; SHA-256-HMAC signed, 24-hour, HTTP-only SameSite=Strict session cookie. Brute-force attempts are counted in Postgres per hashed client IP (best effort; a distributed botnet or forwarded-header spoofing may bypass per-IP controls). All protected routes require the cookie. Cron requires an unrelated bearer secret. Mutating routes check same-origin browser requests.

Use HTTPS and Vercel environment variables. Do not leak secrets in logs, client bundles, error screens, screenshots, or Git history. Use a strong unique dashboard password; this app does not support multiple user accounts or second-factor authentication.

## Secrets

- `DATABASE_URL`: contains credentials; use SSL and least privilege.
- `AXIOM_PASSWORD`: private dashboard password, at least 12 characters; 20+ random is better.
- `SESSION_SECRET`: random 32+ characters, signing HMAC session cookies.
- `CRON_SECRET`: independent random 24+ characters, scheduler only.
- `POSTGRES_PASSWORD`: Docker-local DB password; never commit.

There is **no Polymarket private API key, wallet signing key or trading credential** in this project. Public Gamma and CLOB requests are unauthenticated GETs only. No live trading can be enabled via `.env`.

## Compliance

Polymarket access, permitted jurisdictions, API terms, event restrictions and data licensing should be reviewed independently. Some users and jurisdictions may not be eligible for exchange participation. This app is research/paper-only and must not be used to evade geographic or contractual restrictions.

## Production hardening backlog

For public/multi-user deployment: full tenant-aware authorization, managed identity+MFA, WAF/rate limits, structured metrics and alerts, DB connection pooling and retries, comprehensive transaction and integration test suite, independent ledger reconciliation, upstream WebSocket/latency validation, data-retention policy, paid uptime monitoring and independent security review.
