# Runbook 07 — Verification & acceptance plan

## Offline unit tests

~~~bash
npm test
npm run check
~~

Covers deterministic book-walk fills, partial fills, stale/crossed-book rejection, risk limits, forecast-derived bot edge, Gamma JSON-encoded token fields, CLOB timestamp parsing, level sorting and upstream adapter mocks.

## Build and database integration

After `npm install`:

~~~bash
npm run build
npm run db:migrate
npm run test:db
~~

The DB smoke test proves that a deliberate thrown transaction rolls back a cash debit. It does not replace exhaustive concurrency/integration testing.

## Running server smoke test

With your local server and real upstream access:

~~~bash
npm run dev
# separate shell:
npm run smoke
~~

The smoke test checks health, rejection of unauthenticated dashboard, login cookie, dashboard and market scanner. It does not place paper trades.

## Manual end-to-end acceptance

1. Sign in, refresh Gamma and confirm real listings.
2. Open a market; verify CLOB prices and freshness.
3. Save explicit forecast; verify scanner shows your probability.
4. Place a small paper BUY and compare cash reduction to notional plus fee.
5. Confirm position shares, basis and order ledger recorded.
6. Close or partially close; verify realized P&L and order log.
7. Arm bot; run a scan, verify orders only on forecast markets after risk checks.
8. Hit hourly order cap and confirm rejection.
9. Engage emergency stop and confirm buys are blocked.
10. Re-arm and confirm bot remains disabled.
11. Download CSV exports.
12. Redeploy Vercel and confirm persistence (same DATABASE_URL).
13. On a definitively resolved Gamma market, try verified paper settlement; reject ambiguous resolutions.

## Known build verification caveat

If npm package registry access is unavailable when source is generated, the Next.js dependency install/build cannot be executed in that environment. Run `npm install && npm run build` on an internet-connected machine and review any dependency compatibility diagnostics before deployment. Unit tests run without external packages.
