# SolWatch Agent

SolWatch Agent is a small web app for the CoinGecko Long Tail Solana hackathon (AI Agents track). Paste a Solana wallet address. The server reads that wallet’s SOL and SPL tokens, asks CoinGecko about each one, and writes plain-English alerts.

It does not tell you to trade, and it does not predict prices.

Not financial advice. Data: CoinGecko API + Solana RPC.

## The problem

Long-tail Solana tokens are hard to judge from a wallet screen. A balance can look fine while the pool is thin, the pool is only a few hours old, the 24h price moved a lot, or a few wallets hold most of the supply. SolWatch turns those public numbers into short alerts a beginner can read.

## How CoinGecko data powers it

The browser never sees the API key. Next.js API routes call the CoinGecko Pro API (`https://pro-api.coingecko.com/api/v3`, header `x-cg-pro-api-key`). You can override the base URL with `COINGECKO_API_BASE`.

The app uses these endpoints:

| Path | What it is used for |
| --- | --- |
| `GET /simple/price?ids=solana&vs_currencies=usd` | USD price of native SOL |
| `GET /onchain/simple/networks/solana/token_price/{addresses}` | USD price, 24h change, 24h volume, and total reserve for SPL mints. Query: `include_24hr_vol`, `include_24hr_price_change`, `include_total_reserve_in_usd`. Up to 100 addresses per call. |
| `GET /onchain/networks/solana/tokens/multi/{addresses}` | Token name, symbol, image, and a backup price. Up to 50 addresses per call. |
| `GET /onchain/networks/solana/tokens/{address}/info` | GeckoTerminal score, holder count, and holder distribution (`top_10` on Solana) |
| `GET /onchain/networks/solana/tokens/{address}/pools` | Top pools: `reserve_in_usd`, 24h `volume_usd`, 24h `price_change_percentage`, `pool_created_at`, and 24h `transactions` |

The page has an **API calls** panel that lists the paths from the last check. The key is not shown.

A rules file, `src/lib/rules.config.ts`, holds every threshold (low liquidity, holding size versus liquidity, 24h price move, volume versus liquidity, pool age, holder concentration, GT score). Each alert is one sentence that names the line it crossed. Severity is `info`, `watch`, or `risk`.

If `OPENAI_API_KEY` is set, the server asks for a two-sentence neutral summary of those alerts. If it is empty, or the model replies with trade instructions, SolWatch uses a template summary instead.

Prices are cached on the server for about a minute, pool data for about two minutes, and token info for about ten minutes. A CoinGecko `429` reuses the saved response when one exists.

## Solana

`SOLANA_RPC_URL` defaults to `https://api.mainnet-beta.solana.com`.

For the wallet address the server calls:

- `getBalance` for native SOL (lamports). Zero balances are skipped.
- `getTokenAccountsByOwner` with `encoding: jsonParsed` for both the Token program (`TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA`) and Token-2022 (`TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb`).

Accounts for the same mint are added together. You can also paste mint addresses to price tokens that are not in the wallet. Those rows leave amount and USD value blank.

## Setup

You need Node.js 20 or newer.

```bash
npm install
cp .env.example .env
```

Edit `.env`:

```bash
COINGECKO_API_KEY=your_pro_key
COINGECKO_API_BASE=https://pro-api.coingecko.com/api/v3
SOLANA_RPC_URL=https://api.mainnet-beta.solana.com
OPENAI_API_KEY=
OPENAI_MODEL=gpt-4o-mini
```

`COINGECKO_API_KEY` is required. The other lines are optional. Do not commit `.env`.

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000). The wallet field starts with an example address. If the key is missing, the page shows an error and does not invent prices.

Other scripts:

- `npm test` — rules, parsers, and cache behavior using saved fixtures (no API key)
- `npm run build` — production build
- `npm start` — run the production build

Watch mode rechecks every 1, 5, or 15 minutes while the tab is open and lists alerts that were not in the previous check. Closing the page stops it.

## Screenshots

Taken from a live run on Dec 9, 2026 with the default wallet plus four pasted mints (JUP, BONK, WIF, and a new long-tail token). Every number came from Solana RPC and the CoinGecko API at that moment, so they will differ when you run it.

1. Wallet and mint input

   ![Wallet and mint input](docs/screenshots/01-wallet-and-mints.png)

2. Summary cards and alerts feed

   ![Summary cards and alerts](docs/screenshots/02-summary-and-alerts.png)

3. Holdings table with CoinGecko prices

   ![Holdings table](docs/screenshots/03-holdings.png)

4. Token detail drawer (price, GT score, holders, holder distribution)

   ![Token detail drawer](docs/screenshots/04-token-drawer.png)

5. Top pools in the drawer (reserve, 24h volume, pool age, 24h transactions)

   ![Top pools](docs/screenshots/05-token-drawer-pools.png)

6. API calls panel (paths only, no key)

   ![API calls panel](docs/screenshots/06-api-calls.png)

7. Watch mode with the new-alerts feed

   ![Watch mode](docs/screenshots/07-watch-mode.png)

## Hackathon

Built for the CoinGecko Long Tail hackathon, Solana edition, AI Agents track. The “agent” is the rules engine plus an optional short summary: it reads a wallet, pulls CoinGecko onchain data, and explains what crossed a threshold.

## License

MIT. See [LICENSE](LICENSE).
