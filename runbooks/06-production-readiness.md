# Runbook 06 — Production Readiness and Live-Money Gate

## Current status

Educational local simulator only.
Not production ready. No live exchange connectivity.

## Before any real-money trading system could be considered

1. Obtain jurisdiction-specific legal and platform eligibility review.
2. Confirm exchange terms, geographic restrictions and permitted API access.
3. Build a separate server-side architecture with authenticated accounts.
4. Implement atomic database transactions and immutable order audit records.
5. Verify real market and order-book data with staleness and depth checks.
6. Implement reconciliation, settlement handling and exchange error recovery.
7. Add rate limits, idempotency, monitoring, alerting and an independent kill switch.
8. Store credentials only in a secure server-side secret manager.
9. Establish tested deployment, rollback and disaster recovery procedures.
10. Perform security review, threat modeling and penetration testing.
11. Run extensive paper trading and forward testing with realistic fees and slippage.
12. Independently validate any predictive model and avoid unsupported profit claims.
13. Implement hard risk caps enforced by the backend, not by a browser.
14. Require explicit human authorization before any transition from paper mode.

## Data integration roadmap

- Separate read-only public market data from order execution.
- Normalize market IDs, YES/NO token IDs, outcomes and resolution rules.
- Validate bids, asks, depth, timestamps and liquidity.
- Reject missing, stale or ambiguous markets.
- Preserve raw data timestamps for auditing.
- Never treat model confidence as verified edge.

## Deployment guidance

The included Node server is for localhost development.
Do not expose this app directly to the internet without appropriate authentication,
TLS, security headers, monitoring, infrastructure controls and data protection.

## Hard boundary

Do not add wallet signing or live order submission to the current browser-only engine.
Create a separate audited service if that capability is ever legally permitted and
independently validated.
