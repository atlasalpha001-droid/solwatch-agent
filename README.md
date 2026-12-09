# SolWatch Agent

A small web app that reads a Solana wallet and prices its tokens with the CoinGecko Pro API. The API key stays on the server.

This is step 1 of the CoinGecko Long Tail Solana hackathon build (AI Agents track): wallet balances and prices. Alerts and the dashboard come in the next steps.

## Setup

You need Node.js 20 or newer.

```bash
npm install
cp .env.example .env
```

Edit `.env` and set `COINGECKO_API_KEY` to your CoinGecko Pro key. Do not commit `.env`.

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000). The wallet field starts with an example address. If that wallet has few SPL tokens, paste mint addresses in the second box.

If the key is missing, the page shows an error and does not call CoinGecko.

## Scripts

- `npm run dev` — local app
- `npm test` — parser tests using saved fixtures (no API key)
- `npm run build` — production build

## Not financial advice

Data: CoinGecko API + Solana RPC.
