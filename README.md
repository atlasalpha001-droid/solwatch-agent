# SolWatch Agent

A small web app that reads a Solana wallet, prices its tokens with the CoinGecko Pro API, and writes plain-English alerts. The API key stays on the server.

SolWatch reads a wallet, prices each token, then runs a small rules engine. Thresholds live in `src/lib/rules.config.ts`. If `OPENAI_API_KEY` is set, the server asks for a short neutral summary of the alerts. Otherwise it uses a template. There is no price prediction and no trade instruction.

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
- `npm test` — parser and rules tests using saved fixtures (no API key)
- `npm run build` — production build

## Not financial advice

Data: CoinGecko API + Solana RPC.
