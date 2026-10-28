# AXIOM — Local Paper Trading Terminal

Axiom is a self-hosted, local-first prediction-market paper trading simulator.

## What is included

- Dark responsive dashboard and synthetic market scanner.
- User-entered YES probability forecasts, notes, and net edge calculations.
- Manual virtual YES/NO buys, positions, closes, cash and equity accounting.
- Optional foreground paper bot that trades only when you provide a forecast.
- Configurable local risk limits, emergency stop, order history and activity logs.
- Browser localStorage persistence and CSV exports.
- Built-in Node HTTP server, tests, Docker setup and six operational runbooks.

## Quick start

Requires Node.js 20 or newer. No external npm dependencies.

~~~sh
node --version
npm start
~~~

Open http://127.0.0.1:4173

Run automated tests:

~~~sh
npm test
npm run check
~~~

Docker alternative:

~~~sh
docker compose up --build
~~~

## Important limitations

ALL markets, prices, volume figures, quotes and performance are synthetic.
There is no Polymarket integration in this standalone edition.
No wallets, exchange credentials, real-money order submission or live trading exist.
This is not a predictive AI model. Bot decisions require your own probability forecasts.
The bot runs only while the browser page is open and automatically pauses on reload.
Risk checks and account records run in the browser, not in a hardened backend.
Browser storage is not an authoritative financial ledger and may be deleted.
The simulator is not suitable for live funds, production trading or financial decision-making.

## File structure

- public/index.html: application shell
- public/app.css: dashboard styling
- public/app.js: interface, persistence and event handlers
- src/engine.mjs: paper execution and risk engine
- server.mjs: zero-dependency static HTTP server
- tests/engine.test.mjs: engine unit tests
- runbooks/: setup, operations, safety, backup, troubleshooting and production readiness

## How to use

1. Start the server and open the dashboard.
2. Open Market scanner and select a fictional market.
3. Enter your own fair YES probability and save the forecast.
4. Place a manual virtual buy or start the paper bot.
5. Review Positions, Order history, and Activity log.
6. Adjust Risk controls, or engage Emergency stop.
7. Export orders and logs before clearing browser data.

## Persistence

The account is stored in the current browser profile using localStorage under
axiom-paper-terminal-v1. It is not stored on the Node server. Other browsers and
devices will have separate paper accounts. Browser data deletion resets the account.

## License and usage

This is an independent educational simulator. It is not affiliated with Polymarket.
You may modify and run this generated source for your own development and testing.
