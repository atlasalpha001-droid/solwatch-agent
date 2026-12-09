import { RULES } from "./rules.config";
import type { Alert, Holding, PoolView, Severity } from "./types";

const SEVERITY_RANK: Record<Severity, number> = { risk: 0, watch: 1, info: 2 };

function usd(value: number): string {
  const abs = Math.abs(value);
  if (abs >= 1) {
    return `$${Math.round(value).toLocaleString("en-US")}`;
  }
  return `$${value.toLocaleString("en-US", { maximumSignificantDigits: 3 })}`;
}

function pct(value: number): string {
  const rounded = Math.round(value * 10) / 10;
  return `${rounded.toLocaleString("en-US")}%`;
}

function primaryPool(pools: PoolView[]): PoolView | null {
  if (pools.length === 0) return null;
  return [...pools].sort((a, b) => (b.reserveUsd ?? -1) - (a.reserveUsd ?? -1))[0] ?? null;
}

function liquidityUsd(holding: Holding): number | null {
  const poolReserve = primaryPool(holding.pools)?.reserveUsd;
  if (poolReserve != null) return poolReserve;
  return holding.totalReserveUsd;
}

function priceChangePct(holding: Holding): number | null {
  if (holding.priceChangeH24Pct != null) return holding.priceChangeH24Pct;
  return primaryPool(holding.pools)?.priceChangeH24Pct ?? null;
}

function volumeUsd(holding: Holding): number | null {
  if (holding.volumeH24Usd != null) return holding.volumeH24Usd;
  return primaryPool(holding.pools)?.volumeH24Usd ?? null;
}

function alert(holding: Holding, severity: Severity, code: string, reason: string): Alert {
  return {
    id: `${holding.mint}:${code}`,
    severity,
    mint: holding.mint,
    symbol: holding.symbol,
    code,
    reason,
  };
}

export function evaluateToken(holding: Holding, now = new Date()): Alert[] {
  if (holding.isNativeSol) {
    const alerts = [
      alert(
        holding,
        "info",
        "native-sol",
        "Native SOL is the network coin. Pool and holder checks are for SPL tokens.",
      ),
    ];
    if (holding.priceUsd == null) {
      alerts.push(
        alert(holding, "watch", "missing-price", "CoinGecko did not return a USD price for SOL."),
      );
    }
    return alerts;
  }

  if (!holding.foundOnCoinGecko) {
    return [
      alert(
        holding,
        "risk",
        "not-listed",
        `${holding.symbol} is not listed on CoinGecko, so there is no price, pool, or holder data to check.`,
      ),
    ];
  }

  const alerts: Alert[] = [];
  const liquidity = liquidityUsd(holding);

  if (liquidity == null) {
    alerts.push(
      alert(
        holding,
        "info",
        "liquidity-unknown",
        `CoinGecko did not report pool liquidity for ${holding.symbol}.`,
      ),
    );
  } else if (liquidity < RULES.veryLowLiquidityUsd) {
    alerts.push(
      alert(
        holding,
        "risk",
        "low-liquidity",
        `${holding.symbol} liquidity is about ${usd(liquidity)}, under the ${usd(RULES.veryLowLiquidityUsd)} risk line.`,
      ),
    );
  } else if (liquidity < RULES.lowLiquidityUsd) {
    alerts.push(
      alert(
        holding,
        "watch",
        "low-liquidity",
        `${holding.symbol} liquidity is about ${usd(liquidity)}, under the ${usd(RULES.lowLiquidityUsd)} watch line.`,
      ),
    );
  }

  if (holding.valueUsd != null && holding.valueUsd > 0 && liquidity != null) {
    if (liquidity <= 0) {
      alerts.push(
        alert(
          holding,
          "risk",
          "holdings-vs-liquidity",
          `This ${holding.symbol} holding has a USD value and reported liquidity is ${usd(0)}.`,
        ),
      );
    } else {
      const ratio = holding.valueUsd / liquidity;
      if (ratio >= RULES.holdingsToLiquidityRatio) {
        alerts.push(
          alert(
            holding,
            "risk",
            "holdings-vs-liquidity",
            `This ${holding.symbol} holding is worth about ${usd(holding.valueUsd)}, which is ${pct(ratio * 100)} of reported liquidity. The line is ${pct(RULES.holdingsToLiquidityRatio * 100)}.`,
          ),
        );
      }
    }
  }

  const change = priceChangePct(holding);
  if (change != null) {
    const magnitude = Math.abs(change);
    if (magnitude >= RULES.priceMoveRiskPct) {
      alerts.push(
        alert(
          holding,
          "risk",
          "price-move",
          `${holding.symbol} moved ${pct(change)} in 24 hours, past the ${pct(RULES.priceMoveRiskPct)} risk line.`,
        ),
      );
    } else if (magnitude >= RULES.priceMoveWatchPct) {
      alerts.push(
        alert(
          holding,
          "watch",
          "price-move",
          `${holding.symbol} moved ${pct(change)} in 24 hours, past the ${pct(RULES.priceMoveWatchPct)} watch line.`,
        ),
      );
    }
  }

  const volume = volumeUsd(holding);
  if (volume != null && liquidity != null && liquidity > 0) {
    const ratio = volume / liquidity;
    if (ratio >= RULES.volumeToLiquidityRatio) {
      const rounded = Math.round(ratio * 10) / 10;
      alerts.push(
        alert(
          holding,
          "watch",
          "volume-spike",
          `${holding.symbol} 24-hour volume is about ${rounded.toLocaleString("en-US")} times reported liquidity, above the ${RULES.volumeToLiquidityRatio}x line.`,
        ),
      );
    }
  }

  const pool = primaryPool(holding.pools);
  if (pool?.createdAt) {
    const created = Date.parse(pool.createdAt);
    if (!Number.isNaN(created)) {
      const hours = (now.getTime() - created) / 3_600_000;
      if (hours < RULES.newPoolHours && hours > -1) {
        const age = hours < 1 ? "under 1 hour" : `${Math.max(1, Math.round(hours))} hours`;
        alerts.push(
          alert(
            holding,
            "watch",
            "new-pool",
            `The main ${holding.symbol} pool is ${age} old, inside the ${RULES.newPoolHours} hour window.`,
          ),
        );
      }
    }
  }

  if (holding.top10Pct != null) {
    if (holding.top10Pct >= RULES.holderTop10RiskPct) {
      alerts.push(
        alert(
          holding,
          "risk",
          "holder-concentration",
          `The top 10 ${holding.symbol} wallets hold ${pct(holding.top10Pct)} of supply, above the ${pct(RULES.holderTop10RiskPct)} risk line.`,
        ),
      );
    } else if (holding.top10Pct >= RULES.holderTop10WatchPct) {
      alerts.push(
        alert(
          holding,
          "watch",
          "holder-concentration",
          `The top 10 ${holding.symbol} wallets hold ${pct(holding.top10Pct)} of supply, above the ${pct(RULES.holderTop10WatchPct)} watch line.`,
        ),
      );
    }
  }

  if (holding.gtScore != null && holding.gtScore < RULES.lowGtScore) {
    alerts.push(
      alert(
        holding,
        "watch",
        "low-gt-score",
        `The GeckoTerminal score for ${holding.symbol} is ${(Math.round(holding.gtScore * 10) / 10).toLocaleString("en-US")}, under the ${RULES.lowGtScore} line.`,
      ),
    );
  }

  if (holding.priceUsd == null) {
    alerts.push(
      alert(
        holding,
        "info",
        "missing-price",
        `CoinGecko did not return a USD price for ${holding.symbol}.`,
      ),
    );
  }

  if (!alerts.some((item) => item.severity === "risk" || item.severity === "watch") && alerts.length === 0) {
    alerts.push(
      alert(
        holding,
        "info",
        "no-threshold",
        `No rule line was crossed for ${holding.symbol}.`,
      ),
    );
  }

  return alerts;
}

export function evaluateHoldings(holdings: Holding[], now = new Date()): Alert[] {
  return holdings
    .flatMap((holding) => evaluateToken(holding, now))
    .sort((a, b) => SEVERITY_RANK[a.severity] - SEVERITY_RANK[b.severity] || a.symbol.localeCompare(b.symbol));
}
