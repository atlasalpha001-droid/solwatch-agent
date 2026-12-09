export type Severity = "info" | "watch" | "risk";

export type PoolView = {
  address: string;
  name: string;
  reserveUsd: number | null;
  volumeH24Usd: number | null;
  priceChangeH24Pct: number | null;
  createdAt: string | null;
  txH24: {
    buys: number;
    sells: number;
    buyers: number;
    sellers: number;
  } | null;
};

export type Holding = {
  mint: string;
  symbol: string;
  name: string;
  amount: number | null;
  decimals: number | null;
  priceUsd: number | null;
  valueUsd: number | null;
  foundOnCoinGecko: boolean;
  isNativeSol: boolean;
  imageUrl: string | null;
  priceChangeH24Pct: number | null;
  volumeH24Usd: number | null;
  totalReserveUsd: number | null;
  gtScore: number | null;
  holdersCount: number | null;
  top10Pct: number | null;
  holderDistribution: Record<string, string> | null;
  pools: PoolView[];
  /** True when token info and top pools were requested for this mint. */
  detailed: boolean;
};

export type Alert = {
  id: string;
  severity: Severity;
  mint: string;
  symbol: string;
  code: string;
  reason: string;
};

export type AnalyzeResult = {
  wallet: string | null;
  holdings: Holding[];
  alerts: Alert[];
  summary: {
    text: string;
    source: "template" | "llm";
  };
  endpoints: string[];
  servedStale: boolean;
  notes: string[];
  checkedAt: string;
  totalValueUsd: number | null;
};
