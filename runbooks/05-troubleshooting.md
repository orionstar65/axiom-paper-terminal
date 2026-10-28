# Runbook 05 — Troubleshooting

## Browser shows connection refused

- Verify npm start is still running.
- Use http://127.0.0.1:4173, not HTTPS.
- Check whether another program is using port 4173.

Change port on macOS/Linux:

~~~sh
PORT=5000 npm start
~~~

Windows PowerShell:

~~~powershell
$env:PORT=5000
npm start
~~~

Then open http://127.0.0.1:5000

## The bot does not place orders

- Verify the bot is running and emergency stop is off.
- Save your own probability forecast for a market.
- Confirm net edge exceeds the configured threshold.
- Review cash, exposure, hourly order count and cooldown.
- Quotes are synthetic, and risk limits may reject entries.
- The bot only runs while the browser page is open.

## Data disappeared

- Check whether you used a different browser/profile.
- Check whether localStorage was cleared or private browsing was used.
- Restore from a developer backup if one exists.

## Changes are not saved

- Browser storage may be blocked or full.
- Try a normal browser profile.
- Check developer console for storage errors.

## Tests fail

Run:

~~~sh
node --version
npm test
npm run check
~~~

Node.js 20+ is required.

## Security

The server binds to 127.0.0.1 by default. Avoid exposing it publicly.
Do not enter API keys or wallet credentials.
