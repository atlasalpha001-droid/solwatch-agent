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
