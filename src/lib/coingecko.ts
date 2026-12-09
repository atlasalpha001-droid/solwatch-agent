import { cacheGetFresh, cacheGetStale, cacheSet } from "./cache";
import { getCoinGeckoConfig } from "./env";
import { AppError } from "./errors";
import { asNumber, asRecord } from "./json";
import { CACHE_TTL, TOKEN_MULTI_BATCH, TOKEN_PRICE_BATCH } from "./limits";

export type CallLog = {
  endpoints: string[];
  usedCache: boolean;
  servedStale: boolean;
};

function ttlForPath(pathname: string): number {
  if (pathname.endsWith("/info")) return CACHE_TTL.infoMs;
  if (pathname.includes("/pools")) return CACHE_TTL.poolMs;
  return CACHE_TTL.priceMs;
}

export type TokenPrice = {
  priceUsd: number;
  priceChangeH24Pct: number | null;
  volumeH24Usd: number | null;
  totalReserveUsd: number | null;
};

export type TokenInfo = {
  address: string;
  name: string | null;
  symbol: string | null;
  imageUrl: string | null;
  gtScore: number | null;
  holdersCount: number | null;
  top10Pct: number | null;
  holderDistribution: Record<string, string> | null;
};

export type PoolSnapshot = {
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

export type TokenMeta = {
  address: string;
  name: string;
  symbol: string;
  decimals: number | null;
  priceUsd: number | null;
  imageUrl: string | null;
};

function chunks<T>(items: T[], size: number): T[][] {
  const groups: T[][] = [];
  for (let index = 0; index < items.length; index += size) {
    groups.push(items.slice(index, index + size));
  }
  return groups;
}

export async function cgGet(pathWithQuery: string, log: CallLog): Promise<unknown> {
  const { apiKey, baseUrl } = getCoinGeckoConfig();
  const path = pathWithQuery.startsWith("/") ? pathWithQuery : `/${pathWithQuery}`;
  const pathname = path.split("?")[0] ?? path;
  const cacheKey = `cg:${path}`;
  const fresh = cacheGetFresh<unknown>(cacheKey);
  if (fresh !== undefined) {
    log.endpoints.push(pathname);
    log.usedCache = true;
    return fresh;
  }

  let response: Response;
  try {
    response = await fetch(`${baseUrl}${path}`, {
      method: "GET",
      cache: "no-store",
      headers: {
        accept: "application/json",
        "x-cg-pro-api-key": apiKey,
      },
      signal: AbortSignal.timeout(20_000),
    });
  } catch {
    throw new AppError(`Could not reach CoinGecko for ${pathname}.`, 502);
  }

  if (response.status === 401 || response.status === 403) {
    throw new AppError(
      "CoinGecko rejected the API key. Check that COINGECKO_API_KEY is a Pro key.",
      response.status,
    );
  }
  if (response.status === 429) {
    const stale = cacheGetStale<unknown>(cacheKey);
    if (stale !== undefined) {
      log.endpoints.push(pathname);
      log.usedCache = true;
      log.servedStale = true;
      return stale;
    }
    throw new AppError("CoinGecko rate limit reached. Wait a minute and try again.", 429);
  }
  if (!response.ok) {
    throw new AppError(`CoinGecko request failed (${response.status}) for ${pathname}.`, response.status);
  }

  try {
    const body: unknown = await response.json();
    cacheSet(cacheKey, body, ttlForPath(pathname));
    log.endpoints.push(pathname);
    return body;
  } catch {
    throw new AppError(`CoinGecko returned a non-JSON response for ${pathname}.`, 502);
  }
}

export function parseSimplePrice(payload: unknown): number | null {
  const root = asRecord(payload);
  if (!root) {
    throw new AppError("CoinGecko SOL price response was not in the expected shape.", 502);
  }
  return asNumber(asRecord(root.solana)?.usd);
}

export function parseTokenPrices(payload: unknown): Map<string, TokenPrice> {
  const attributes = asRecord(asRecord(asRecord(payload)?.data)?.attributes);
  const tokenPrices = asRecord(attributes?.token_prices);
  if (!attributes || !tokenPrices) {
    throw new AppError("CoinGecko token price response was not in the expected shape.", 502);
  }

  const changes = asRecord(attributes.h24_price_change_percentage);
  const volumes = asRecord(attributes.h24_volume_usd);
  const reserves = asRecord(attributes.total_reserve_in_usd);
  const prices = new Map<string, TokenPrice>();
  for (const [address, raw] of Object.entries(tokenPrices)) {
    const priceUsd = asNumber(raw);
    if (priceUsd == null) continue;
    prices.set(address, {
      priceUsd,
      priceChangeH24Pct: asNumber(changes?.[address]),
      volumeH24Usd: asNumber(volumes?.[address]),
      totalReserveUsd: asNumber(reserves?.[address]),
    });
  }
  return prices;
}

export function parseTokenInfo(payload: unknown): TokenInfo | null {
  const attributes = asRecord(asRecord(asRecord(payload)?.data)?.attributes);
  if (!attributes || typeof attributes.address !== "string") return null;
  const holders = asRecord(attributes.holders);
  const distribution = asRecord(holders?.distribution_percentage);
  const holderDistribution: Record<string, string> = {};
  if (distribution) {
    for (const [key, value] of Object.entries(distribution)) {
      if (typeof value === "string" || typeof value === "number") holderDistribution[key] = String(value);
    }
  }
  const imageUrl = attributes.image_url;
  return {
    address: attributes.address,
    name: typeof attributes.name === "string" ? attributes.name : null,
    symbol: typeof attributes.symbol === "string" ? attributes.symbol : null,
    imageUrl: typeof imageUrl === "string" && imageUrl ? imageUrl : null,
    gtScore: asNumber(attributes.gt_score),
    holdersCount: holders ? asNumber(holders.count) : null,
    top10Pct: asNumber(distribution?.top_10),
    holderDistribution: Object.keys(holderDistribution).length > 0 ? holderDistribution : null,
  };
}

export function parsePools(payload: unknown): PoolSnapshot[] {
  const data = asRecord(payload)?.data;
  if (!Array.isArray(data)) {
    throw new AppError("CoinGecko pool response was not in the expected shape.", 502);
  }

  const pools: PoolSnapshot[] = [];
  for (const item of data) {
    const attributes = asRecord(asRecord(item)?.attributes);
    if (!attributes) continue;
    const address = attributes.address;
    const name = attributes.name;
    if (typeof address !== "string" || typeof name !== "string") continue;
    const volume = asRecord(attributes.volume_usd);
    const change = asRecord(attributes.price_change_percentage);
    const tx = asRecord(asRecord(attributes.transactions)?.h24);
    pools.push({
      address,
      name,
      reserveUsd: asNumber(attributes.reserve_in_usd),
      volumeH24Usd: asNumber(volume?.h24),
      priceChangeH24Pct: asNumber(change?.h24),
      createdAt: typeof attributes.pool_created_at === "string" ? attributes.pool_created_at : null,
      txH24: tx
        ? {
            buys: asNumber(tx.buys) ?? 0,
            sells: asNumber(tx.sells) ?? 0,
            buyers: asNumber(tx.buyers) ?? 0,
            sellers: asNumber(tx.sellers) ?? 0,
          }
        : null,
    });
  }
  return pools;
}

export function parseTokenMetas(payload: unknown): Map<string, TokenMeta> {
  const data = asRecord(payload)?.data;
  if (!Array.isArray(data)) {
    throw new AppError("CoinGecko token list response was not in the expected shape.", 502);
  }

  const metas = new Map<string, TokenMeta>();
  for (const item of data) {
    const attributes = asRecord(asRecord(item)?.attributes);
    if (!attributes) continue;
    const address = attributes.address;
    const name = attributes.name;
    const symbol = attributes.symbol;
    if (typeof address !== "string" || typeof name !== "string" || typeof symbol !== "string") {
      continue;
    }
    const decimals = attributes.decimals;
    const imageUrl = attributes.image_url;
    metas.set(address, {
      address,
      name,
      symbol,
      decimals: typeof decimals === "number" && Number.isFinite(decimals) ? decimals : null,
      priceUsd: asNumber(attributes.price_usd),
      imageUrl: typeof imageUrl === "string" && imageUrl ? imageUrl : null,
    });
  }
  return metas;
}

export async function fetchSolPrice(log: CallLog): Promise<number | null> {
  const payload = await cgGet("/simple/price?ids=solana&vs_currencies=usd", log);
  return parseSimplePrice(payload);
}

export async function fetchTokenPrices(
  mints: string[],
  log: CallLog,
): Promise<Map<string, TokenPrice>> {
  const prices = new Map<string, TokenPrice>();
  for (const group of chunks(mints, TOKEN_PRICE_BATCH)) {
    const path =
      `/onchain/simple/networks/solana/token_price/${group.join(",")}` +
      "?include_24hr_vol=true&include_24hr_price_change=true&include_total_reserve_in_usd=true";
    const payload = await cgGet(path, log);
    for (const [address, price] of parseTokenPrices(payload)) {
      prices.set(address, price);
    }
  }
  return prices;
}

export async function fetchTokenMetas(
  mints: string[],
  log: CallLog,
): Promise<Map<string, TokenMeta>> {
  const metas = new Map<string, TokenMeta>();
  for (const group of chunks(mints, TOKEN_MULTI_BATCH)) {
    const path = `/onchain/networks/solana/tokens/multi/${group.join(",")}`;
    const payload = await cgGet(path, log);
    for (const [address, meta] of parseTokenMetas(payload)) {
      metas.set(address, meta);
    }
  }
  return metas;
}

async function cgGetOrNull(pathWithQuery: string, log: CallLog): Promise<unknown | null> {
  try {
    return await cgGet(pathWithQuery, log);
  } catch (error) {
    if (error instanceof AppError && error.status === 404) return null;
    throw error;
  }
}

export async function fetchTokenInfo(mint: string, log: CallLog): Promise<TokenInfo | null> {
  const payload = await cgGetOrNull(`/onchain/networks/solana/tokens/${mint}/info`, log);
  if (!payload) return null;
  return parseTokenInfo(payload);
}

export async function fetchTokenPools(mint: string, log: CallLog): Promise<PoolSnapshot[]> {
  const payload = await cgGetOrNull(`/onchain/networks/solana/tokens/${mint}/pools?page=1`, log);
  if (!payload) return [];
  return parsePools(payload);
}
