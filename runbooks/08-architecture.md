# Runbook 08 — Architecture & trade lifecycle

~~~text
          Browser UI (Next.js Client Component)
                         |
        Signed HTTP-only session cookie
                         |
       Next.js API route handlers (Node.js)
          |              |              |
   Gamma market API  CLOB book API   Auth/Risk API
          |              |              |
     DB market rows  fresh bid/asks   Account locks
          \              /              /
             Paper-trading engine
                      |
          Postgres atomic transaction
        cash, positions, orders, logs
                      |
             Dashboard metrics

  Vercel Cron or worker (CRON_SECRET)
                 |
           /api/cron/scan
                 |
          Bot forecast selection
                 |
          Exact same BUY engine

        [ NO LIVE ORDER PATH EXISTS ]
~~~

## Trade execution invariants

1. Never send Polymarket trading POST requests.
2. Parse aligned Gamma outcomes and token IDs; discard non-YES/NO listings.
3. The token ID in each CLOB response must match the requested outcome.
4. Fresh, valid and bounded-spread order books are mandatory for new entries.
5. Calculate simulated liquidity by consuming asks in ascending-price order; cash is debited only for filled notional plus estimated paper fee.
6. Lock account row and recheck risk immediately before debiting.
7. An order record and position/cash change commit atomically.
8. Close trades walk bids in descending-price order and release cost basis proportionally for partial fills.
9. The bot uses user-supplied forecasts only and rechecks net edge using the weighted average fill price.
10. Emergency stop blocks ALL new paper buys, including scheduled ones; risk-reducing closes and Gamma-verified settlements remain possible.

## Cron considerations

Cron is intentionally outside the browser so page closure does not affect scheduled scans. Vercel's Hobby cron supports daily runs only; self-hosted worker defaults to five-minute intervals. API function execution is bounded, scanning up to eight untraded forecast markets per call and at most one automated order per scan.

## Pricing provenance and limits

- Gamma price is *indicative metadata*, never an execution price.
- CLOB order-book asks determine simulated buy fills; bids determine close fills.
- New CLOB book is fetched for each paper order and checked for staleness and condition/token correctness.
- Quotes are not reserved, and a real-world live market could move before a hypothetical order would reach an exchange. Resulting paper slippage estimates do not predict realized financial performance.
