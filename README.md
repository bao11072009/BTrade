# BTrade v3.0

BTrade is a trading journal and market-context workspace. It uses a React + TypeScript frontend (Vite), a Node.js built-in HTTP backend, and JSON-file storage. The JARVIS page uses the supplied Particle Agent WebGL component.

## Requirements
- Node.js 18 or newer
- npm

## Run locally
```bash
npm install
npm run dev
```
Open the Vite URL shown in the terminal (usually http://localhost:5173). The Vite dev server proxies `/api` requests to `http://localhost:3000`, so run the backend in a second terminal:

```bash
npm start
```

For a production-style local run, build first and then start the backend:

```bash
npm install
npm run build
npm start
```
Open http://localhost:3000. The backend serves the compiled `dist/` frontend automatically.

## Deploy to Render
Create a **Web Service** from the GitHub repository. Use:
- Runtime: Node
- Build command: `npm install && npm run build`
- Start command: `npm start`
- Node version: 18 or newer

Set `NODE_VERSION` to `20` in Render environment variables if you want to pin Node 20.

## GitHub upload
Extract this ZIP. Upload the **contents** of the `BTrade_v1` folder to the root of your GitHub repository (not the ZIP file itself). Include `src/`, `public/`, `index.html`, `server.js`, `package.json`, `package-lock.json` if generated, `vite.config.ts`, and `tsconfig.json`. Do not upload `node_modules/`, `.env`, or `btrade-data.json`.

## Data storage warning
Trades are stored in `btrade-data.json` beside `server.js`. This is suitable for local testing. Render's ordinary filesystem may be ephemeral; use a persistent disk or database before relying on it for long-term records. Back up the JSON file before replacing or redeploying the project.

## Important data limitations
- Economic calendar entries are clearly illustrative placeholders, not a verified live calendar.
- Market headlines depend on third-party RSS feeds and may be unavailable.
- JARVIS is a rule-based market-context summarizer, not a predictive trading system. Pair priorities are not trading signals.


## Persistent trade storage on Render

BTrade supports a Render Persistent Disk. Attach a disk to the existing web service with mount path `/var/data`, then add the environment variable:

- `BTRADE_DATA_DIR=/var/data`

The server writes `btrade-data.json` to that directory. Without a Persistent Disk, Render's filesystem is ephemeral and server-side JSON records can be lost when the service is redeployed or restarted. The browser also keeps a local backup and can restore it when the server trade store is empty, but that backup is limited to the same browser and device. For cross-device account-level persistence, connect a managed database and authentication.
