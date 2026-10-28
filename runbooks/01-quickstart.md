# Runbook 01 — Quickstart

## Prerequisites

- Windows, macOS or Linux.
- Node.js 20 or newer (Node.js 22 LTS recommended).
- A modern browser.
- Free TCP port 4173.

## Install

1. Extract axiom-paper-terminal.zip.
2. Open a terminal inside the axiom-paper-terminal directory.
3. Check Node.js:

~~~sh
node --version
~~~

4. Start the application:

~~~sh
npm start
~~~

5. Open http://127.0.0.1:4173

There is no npm install step because the project has no external packages.

## Verify

- The page title reads Axiom.
- The banner says Paper trading only.
- Starting equity is $10,000.
- The market scanner contains synthetic markets.
- The bot is stopped by default.

## Test

~~~sh
npm test
npm run check
~~~

## Docker alternative

~~~sh
docker compose up --build
~~~

Open the same localhost address.

## Stop

Press Ctrl+C in the terminal, or run:

~~~sh
docker compose down
~~~

Stopping the server does not erase browser localStorage.
