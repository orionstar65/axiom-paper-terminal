# Runbook 02 — Daily Operations

## Start-of-session checklist

1. Start the Node server.
2. Open the dashboard and verify PAPER SANDBOX.
3. Confirm available cash and positions are expected.
4. Review the risk settings.
5. Check emergency-stop status.
6. Confirm market quotes are labeled synthetic.
7. Enter or review your own fair YES probability forecasts.
8. Start the bot only if you want foreground paper automation.

## Normal operation

- Market prices move synthetically every five seconds.
- The bot evaluates user-forecast markets every ten seconds while running.
- New orders are blocked by the local risk engine if a limit is exceeded.
- Each order and status change appears in local history.
- Closing a position uses simulated bid-side proceeds after estimated costs.

## End-of-session checklist

1. Pause the bot.
2. Inspect open positions and virtual P&L.
3. Export Orders CSV and Activity CSV.
4. Close the browser or stop the server.

The bot never runs in the background after the page is closed.

## Important

No prediction model is supplied. Forecasts are user inputs, not verified edges.
No actual trades are executed.
