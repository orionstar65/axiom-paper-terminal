# Runbook 04 — Risk controls and emergency stop

## Enforced limits

Each BUY starts with a fresh live CLOB book, then opens a **PostgreSQL transaction** and locks the single paper account row (`SELECT ... FOR UPDATE`) to serialize simultaneous manual and scheduled requests. It rechecks emergency state, risk settings, existing positions, recent hourly orders, daily realized P&L, quote freshness and forecast state while holding the lock. It then writes the ledger entry, position and cash debit before commit.

Limits: maximum stake, per-market cost exposure, total open cost exposure, max open positions, daily realized-loss stop, minimum cash reserve, max buys/hour, category allowlist, cooldown minutes, minimum 24h volume, maximum quote age, minimum ask-book depth, maximum spread, and closing buffer hours. Bot additionally requires positive user-defined net edge above threshold and a fresh forecast version.

This is still a research-grade paper application, not an exchange-grade risk-management platform.

## Engage emergency stop

Click **Emergency stop** in the header and confirm. The database transaction sets `emergency=true`, `bot_enabled=false`, and writes an audit event. Any buy request that reaches the locked transaction afterward is rejected. Existing positions remain open and can be closed if fresh bids exist.

## Re-arm

Open Risk & settings > **Re-arm PAPER entries**. Confirm explicitly. The database clears emergency state but **leaves the bot disabled**; you must arm it separately.

## Verification test

1. Arm bot, then engage emergency stop.
2. Attempt paper BUY via the UI: expect a rejection.
3. Open Risk & settings: confirm emergency lock active.
4. If there is an open position and bids exist, test closing a small virtual position; should be permitted.
5. Re-arm the engine, then review limits before manually arming bot again.

## Known limitations

- Realization risk: there is no real exchange order routing or guarantee of available bids/asks when you need to exit.
- The daily loss stop checks realized P&L for the current UTC day; it is **not** a complete intraday high-watermark drawdown stop.
- Books are fetched before account locks; staleness is rechecked under lock, but simulated execution does not reserve external order-book liquidity.
- Serverless services and real providers can fail; audit & recovery should treat unavailable market data as a fail-closed condition.
