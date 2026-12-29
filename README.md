# BTrade v2.0 — Corbel-inspired interface + JARVIS particle agent

## Requirements
- Node.js 18 or newer (Node.js 22 LTS is recommended)
- No Python, no Visual Studio Build Tools, no npm packages

## Start on Windows
1. Extract this folder.
2. Open CMD in this folder.
3. Run:

```cmd
node server.js
```

4. Open http://localhost:3000

No `npm install` is required. `package.json` has no dependencies; all server features use Node.js built-in modules. You can also run `npm start`, but `node server.js` is the simplest.

## Data
Trades are saved in `btrade-data.json` in this folder. Back up this file regularly. Do not delete it if you want to keep your journal.

## Features
- Record pair, LONG/SHORT, realized P&L, lot size, entry/exit prices, notes, and open time.
- Automatic browser timezone detection.
- Asia/Tokyo, London, and New York session detection using IANA time zones and DST.
- P&L, win rate, profit factor, equity curve, pair/session breakdowns.
- RSS headline aggregation from configured public feeds.
- JARVIS scenario framework based on loaded headlines and event context.

## Important limitations
- The economic calendar is illustrative demo data, not live. Do not use it to schedule trades.
- X/Twitter is not connected. Official API access and credentials would be needed.
- No live prices, broker connection, order execution, pip valuation, or position sizing.
- RSS feeds can change, be blocked, or become unavailable.
- JARVIS rule-based output is a scenario framework, not a guaranteed prediction.
- This local personal version has no login or multi-user security.

## Optional AI
This no-dependency version intentionally runs without external AI credentials. A later version can add an optional AI connection, but the journal itself does not need one.


## BTrade v2.0 updates
- English-only interface, refreshed typography and redesigned BTrade brand mark.
- JARVIS prioritizes a small set of material headlines and explains why each matters, its potential market effect, impact level, affected currencies and source.
- Removed the single-pair analysis selector and added a configurable strategy profile.
- Added a 28-pair FX universe ranked by relative macro research priority.
- Economic Calendar now displays a rolling seven-day demo window.
- The calendar is illustrative, not live. Pair scores are not forecasts or trade signals. This version does not connect live FX prices or technical indicators.


## Interface refresh (v2.0)
- Corbel-inspired light interface: soft neutral surfaces, rounded panels, refined spacing and responsive layout.
- JARVIS remains a dedicated workspace tab and now has an animated particle-bust visual with standing-by, thinking, reviewing and error states. The particle visual is a lightweight Canvas implementation designed to keep this project dependency-free; it is inspired by the supplied Particle Agent reference, not a direct WebGL/React port.
- The existing Node.js API, trade journal, analytics, market feeds, calendar and JARVIS analysis endpoints are retained.
- No React/Tailwind installation is needed for this version. Run with `npm start` or `node server.js`; Render can continue using the existing Node service and start command.
