/** How many SPL token accounts from one wallet we price in a single check. */
export const MAX_WALLET_TOKENS = 100;

/** Extra mint addresses pasted into the form, on top of the wallet. */
export const MAX_DIRECT_MINTS = 50;

/**
 * CoinGecko documents up to 100 addresses on token_price
 * and up to 50 on tokens/multi (Analyst plan and above).
 */
export const TOKEN_PRICE_BATCH = 100;
export const TOKEN_MULTI_BATCH = 50;

/** Token info and top-pool calls. Prices still run for every token. */
export const MAX_DETAILED_TOKENS = 20;

/** Parallel CoinGecko info and pool requests. */
export const DETAIL_CONCURRENCY = 3;

/** Pools kept per token for the page and the rules. */
export const MAX_POOLS_KEPT = 10;

/** Short server cache so a refresh or a rate limit can reuse a recent response. */
export const CACHE_TTL = {
  priceMs: 60_000,
  poolMs: 2 * 60_000,
  infoMs: 10 * 60_000,
  solanaMs: 30_000,
} as const;
