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
};

export type AnalyzeResult = {
  wallet: string | null;
  holdings: Holding[];
  endpoints: string[];
  notes: string[];
  checkedAt: string;
  totalValueUsd: number | null;
};
