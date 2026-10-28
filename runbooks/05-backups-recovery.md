# Runbook 05 — Backups, restore, migrations and incidents

## Storage

All account cash, positions, forecasts, bot settings, orders, equity samples and logs live in PostgreSQL. Browser localStorage is not an authoritative ledger.

## Backup — managed PostgreSQL

Prefer a provider-managed automated snapshot plus tested point-in-time recovery. For an on-demand logical backup:

~~~bash
pg_dump --format=custom --no-owner --no-acl --dbname="$DATABASE_URL" --file="axiom-$(date +%Y%m%d).dump"
~~

Treat the backup as private business data. Encrypt it at rest and do not commit it.

## Restore to a NEW database first

~~~bash
createdb axiom_recovery
pg_restore --no-owner --no-acl --clean --if-exists --dbname=axiom_recovery axiom-YYYYMMDD.dump
~~

Inspect account balance, order totals and emergency state before switching the app's `DATABASE_URL`. For managed databases, follow your vendor's restoration procedure.

## Database migration

~~~bash
npm run db:migrate
~~

Migration SQL is idempotent table creation (`CREATE TABLE IF NOT EXISTS`); it does not automatically handle future schema upgrades. Review new migration files before production execution.

## Outage response

- **Gamma unreachable:** no fictional fallback; scanner shows stale stored listings and an error. Manual BUY still requires a fresh CLOB book and sufficiently current market metadata.
- **CLOB unreachable or stale:** new paper BUY and CLOSE fail closed; avoid inventing marks. For closed markets use verified settlement.
- **PostgreSQL unreachable:** authenticated actions and ledger operations fail; do not reset local state to pretend orders succeeded.
- **Unexpected bot orders:** engage emergency stop; inspect audit and signed cron access, then revoke `CRON_SECRET`.
- **Auth exposed:** change `AXIOM_PASSWORD` and `SESSION_SECRET`; previously signed browser sessions become invalid. Rotate `CRON_SECRET` independently.

## Reset demo state

No destructive reset endpoint is exposed intentionally. For a fresh paper account, restore a known backup or create a separate database. Do not truncate a shared production database casually.
