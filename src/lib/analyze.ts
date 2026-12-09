import { isSolanaAddress, shortAddress } from "./address";
import { mapLimit } from "./async";
import {
  fetchSolPrice,
  fetchTokenInfo,
  fetchTokenMetas,
  fetchTokenPools,
  fetchTokenPrices,
  type CallLog,
} from "./coingecko";
import { getCoinGeckoConfig } from "./env";
import { AppError } from "./errors";
import { DETAIL_CONCURRENCY, MAX_DETAILED_TOKENS, MAX_DIRECT_MINTS, MAX_POOLS_KEPT, MAX_WALLET_TOKENS } from "./limits";
import { evaluateHoldings } from "./rules";
import { readWallet } from "./solana";
import { summarize } from "./summary";
import type { AnalyzeResult, Holding } from "./types";

const NATIVE_SOL_MINT = "native-sol";

type Position = {
  mint: string;
  amount: number | null;
  decimals: number | null;
  isNativeSol: boolean;
};

export function parseAnalyzeInput(body: unknown): { wallet: string | null; mints: string[] } {
  const record = body && typeof body === "object" ? (body as Record<string, unknown>) : null;
  if (!record) {
    throw new AppError("Send a JSON body with a wallet address or mint addresses.", 400);
  }

  let wallet: string | null = null;
  if (typeof record.wallet === "string" && record.wallet.trim()) {
    wallet = record.wallet.trim();
    if (!isSolanaAddress(wallet)) {
      throw new AppError("That wallet address does not look like a Solana address.", 400);
    }
  }

  const rawMints = Array.isArray(record.mints)
    ? record.mints
    : typeof record.mints === "string"
      ? record.mints.split(/[\s,]+/)
      : [];

  const mints: string[] = [];
  const seen = new Set<string>();
  for (const item of rawMints) {
    if (typeof item !== "string") continue;
    const mint = item.trim();
    if (!mint || seen.has(mint)) continue;
    if (!isSolanaAddress(mint)) {
      throw new AppError(`This mint address does not look valid: ${mint}`, 400);
    }
    seen.add(mint);
    mints.push(mint);
  }

  if (!wallet && mints.length === 0) {
    throw new AppError("Enter a Solana wallet address or at least one token mint.", 400);
  }

  return { wallet, mints };
}

function lookup<T>(map: Map<string, T>, mint: string): T | undefined {
  return map.get(mint);
}

export async function analyzeWallet(body: unknown): Promise<AnalyzeResult> {
  const { wallet, mints } = parseAnalyzeInput(body);
  getCoinGeckoConfig();
  const notes: string[] = [];
  const positions: Position[] = [];

  if (wallet) {
    const chain = await readWallet(wallet);
    if (chain.sol > 0) {
      positions.push({
        mint: NATIVE_SOL_MINT,
        amount: chain.sol,
        decimals: 9,
        isNativeSol: true,
      });
    }

    let tokens = chain.tokens;
    if (tokens.length > MAX_WALLET_TOKENS) {
      tokens = [...tokens].sort((a, b) => b.amount - a.amount).slice(0, MAX_WALLET_TOKENS);
      notes.push(
        `This wallet has more than ${MAX_WALLET_TOKENS} tokens with a balance. SolWatch priced the ${MAX_WALLET_TOKENS} with the largest amounts.`,
      );
    }
    if (tokens.length === 0) {
      notes.push(
        "No SPL token accounts with a non-zero balance. Paste mint addresses to check tokens directly.",
      );
    }
    for (const token of tokens) {
      positions.push({
        mint: token.mint,
        amount: token.amount,
        decimals: token.decimals,
        isNativeSol: false,
      });
    }
  }

  const knownMints = new Set(positions.filter((position) => !position.isNativeSol).map((position) => position.mint));
  const direct = mints.slice(0, MAX_DIRECT_MINTS);
  if (mints.length > MAX_DIRECT_MINTS) {
    notes.push(`Only the first ${MAX_DIRECT_MINTS} pasted mint addresses were checked.`);
  }
  for (const mint of direct) {
    if (knownMints.has(mint)) continue;
    positions.push({ mint, amount: null, decimals: null, isNativeSol: false });
  }

  const splMints = positions.filter((position) => !position.isNativeSol).map((position) => position.mint);
  const needsSol = positions.some((position) => position.isNativeSol);
  const log: CallLog = { endpoints: [], usedCache: false, servedStale: false };

  const [solPrice, prices, metas] = await Promise.all([
    needsSol ? fetchSolPrice(log) : Promise.resolve(null),
    splMints.length > 0 ? fetchTokenPrices(splMints, log) : Promise.resolve(new Map()),
    splMints.length > 0 ? fetchTokenMetas(splMints, log) : Promise.resolve(new Map()),
  ]);

  if (needsSol && solPrice == null) {
    notes.push("CoinGecko did not return a USD price for SOL.");
  }

  const holdings: Holding[] = positions.map((position) => {
    if (position.isNativeSol) {
      const priceUsd = solPrice;
      const valueUsd = priceUsd != null && position.amount != null ? priceUsd * position.amount : null;
      return {
        mint: position.mint,
        symbol: "SOL",
        name: "Solana",
        amount: position.amount,
        decimals: position.decimals,
        priceUsd,
        valueUsd,
        foundOnCoinGecko: priceUsd != null,
        isNativeSol: true,
        imageUrl: null,
        priceChangeH24Pct: null,
        volumeH24Usd: null,
        totalReserveUsd: null,
        gtScore: null,
        holdersCount: null,
        top10Pct: null,
        holderDistribution: null,
        pools: [],
        detailed: false,
      };
    }

    const meta = lookup(metas, position.mint);
    const priced = lookup(prices, position.mint);
    const priceUsd = priced?.priceUsd ?? meta?.priceUsd ?? null;
    const valueUsd = priceUsd != null && position.amount != null ? priceUsd * position.amount : null;
    const foundOnCoinGecko = meta != null || priced != null;
    return {
      mint: position.mint,
      symbol: meta?.symbol || shortAddress(position.mint),
      name: meta?.name || "Unknown token",
      amount: position.amount,
      decimals: position.decimals ?? meta?.decimals ?? null,
      priceUsd,
      valueUsd,
      foundOnCoinGecko,
      isNativeSol: false,
      imageUrl: meta?.imageUrl ?? null,
      priceChangeH24Pct: priced?.priceChangeH24Pct ?? null,
      volumeH24Usd: priced?.volumeH24Usd ?? null,
      totalReserveUsd: priced?.totalReserveUsd ?? null,
      gtScore: null,
      holdersCount: null,
      top10Pct: null,
      holderDistribution: null,
      pools: [],
      detailed: false,
    };
  });

  const detailedMints = pickDetailedMints(holdings);
  const foundSpl = holdings.filter((holding) => !holding.isNativeSol && holding.foundOnCoinGecko).length;
  if (foundSpl > detailedMints.length) {
    notes.push(
      `Pool and holder checks ran for ${detailedMints.length} tokens. Every token still has a price, 24h change, volume, and reserve check.`,
    );
  }

  const details = await mapLimit(detailedMints, DETAIL_CONCURRENCY, async (mint) => {
    const [info, pools] = await Promise.all([
      fetchTokenInfo(mint, log),
      fetchTokenPools(mint, log),
    ]);
    return { mint, info, pools };
  });

  for (const detail of details) {
    const holding = holdings.find((item) => item.mint === detail.mint && !item.isNativeSol);
    if (!holding) continue;
    holding.detailed = true;
    if (detail.info) {
      holding.foundOnCoinGecko = true;
      if (holding.name === "Unknown token" && detail.info.name) holding.name = detail.info.name;
      if (detail.info.symbol && holding.symbol === shortAddress(holding.mint)) holding.symbol = detail.info.symbol;
      holding.gtScore = detail.info.gtScore;
      holding.holdersCount = detail.info.holdersCount;
      holding.top10Pct = detail.info.top10Pct;
      holding.holderDistribution = detail.info.holderDistribution;
      if (!holding.imageUrl && detail.info.imageUrl) holding.imageUrl = detail.info.imageUrl;
    }
    holding.pools = detail.pools
      .slice()
      .sort((a, b) => (b.reserveUsd ?? -1) - (a.reserveUsd ?? -1))
      .slice(0, MAX_POOLS_KEPT);
  }

  holdings.sort((a, b) => {
    if (a.isNativeSol !== b.isNativeSol) return a.isNativeSol ? -1 : 1;
    const aValue = a.valueUsd ?? -1;
    const bValue = b.valueUsd ?? -1;
    if (aValue !== bValue) return bValue - aValue;
    return a.symbol.localeCompare(b.symbol);
  });

  const pricedValues = holdings.map((holding) => holding.valueUsd).filter((value): value is number => value != null);
  const totalValueUsd = pricedValues.length > 0 ? pricedValues.reduce((sum, value) => sum + value, 0) : null;
  if (holdings.some((holding) => holding.valueUsd == null)) {
    notes.push("The total only adds tokens that have both an amount and a CoinGecko price.");
  }
  if (log.servedStale) {
    notes.push("CoinGecko rate limit reached. Saved data from the last few minutes is shown.");
  } else if (log.usedCache) {
    notes.push("Some CoinGecko responses came from a short server cache.");
  }

  const alerts = evaluateHoldings(holdings);
  const summary = await summarize(alerts, holdings.length);

  return {
    wallet,
    holdings,
    alerts,
    summary,
    endpoints: log.endpoints,
    servedStale: log.servedStale,
    notes,
    checkedAt: new Date().toISOString(),
    totalValueUsd,
  };
}

function pickDetailedMints(holdings: Holding[]): string[] {
  const candidates = holdings.filter((holding) => !holding.isNativeSol && holding.foundOnCoinGecko);
  const mintChecks = candidates.filter((holding) => holding.amount == null);
  const walletTokens = candidates
    .filter((holding) => holding.amount != null)
    .sort((a, b) => (b.valueUsd ?? 0) - (a.valueUsd ?? 0) || (b.amount ?? 0) - (a.amount ?? 0));
  const chosen: string[] = [];
  const seen = new Set<string>();
  for (const holding of [...mintChecks, ...walletTokens]) {
    if (seen.has(holding.mint) || chosen.length >= MAX_DETAILED_TOKENS) continue;
    seen.add(holding.mint);
    chosen.push(holding.mint);
  }
  return chosen;
}
