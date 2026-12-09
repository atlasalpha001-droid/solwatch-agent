/**
 * Every alert compares CoinGecko numbers to these lines.
 * Change a number here and the plain-English reason changes with it.
 */
export const RULES = {
  /** Reserve below this raises a watch alert. */
  lowLiquidityUsd: 10_000,
  /** Reserve below this raises a risk alert. */
  veryLowLiquidityUsd: 2_000,
  /** Holding value divided by liquidity. At or above this raises a risk alert. */
  holdingsToLiquidityRatio: 0.25,
  /** Absolute 24h price change that raises a watch alert. */
  priceMoveWatchPct: 20,
  /** Absolute 24h price change that raises a risk alert. */
  priceMoveRiskPct: 50,
  /** 24h volume divided by liquidity. At or above this raises a watch alert. */
  volumeToLiquidityRatio: 3,
  /** A pool younger than this raises a watch alert. */
  newPoolHours: 72,
  /** Top-10 holder share that raises a watch alert. */
  holderTop10WatchPct: 40,
  /** Top-10 holder share that raises a risk alert. */
  holderTop10RiskPct: 70,
  /** GeckoTerminal score below this raises a watch alert when a score is present. */
  lowGtScore: 50,
} as const;
