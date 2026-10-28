# Runbook 03 — Risk and Safety

## Risk controls

- Maximum single stake.
- Maximum exposure per market.
- Maximum total open cost exposure.
- Maximum open positions.
- Session equity-loss stop.
- Minimum cash reserve.
- Maximum buy orders per hour.
- Market cooldown.
- Minimum user-estimated net probability edge for bot orders.
- Maximum synthetic spread and minimum synthetic volume.
- Estimated entry and exit fees and slippage.
- Allowed categories.

## Emergency stop

Click Emergency stop in the top bar.

Expected behavior:
- Bot status becomes stopped.
- All new paper buys are rejected.
- Existing virtual positions can still be closed to reduce risk.
- Emergency state is saved in browser storage.

To re-arm:
1. Open Risk controls.
2. Type RESET.
3. Click Re-arm paper engine.
4. Bot remains stopped until manually restarted.

## Bot safety

The bot is stopped by default.
It trades only markets with a user-entered forecast.
It checks net edge after estimated costs.
It does not automatically resume after a page reload.
It prevents duplicate automated entries for the same forecast version.

## Scope

These safeguards are browser-side educational controls, not exchange-grade risk
enforcement. Do not attach real funds or credentials to this application.
