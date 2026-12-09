import { getCoinGeckoConfig } from "./env";
import { AppError } from "./errors";
import { asNumber, asRecord } from "./json";
import { TOKEN_MULTI_BATCH, TOKEN_PRICE_BATCH } from "./limits";

export type TokenPrice = {
  priceUsd: number;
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

export async function cgGet(pathWithQuery: string, endpoints: string[]): Promise<unknown> {
  const { apiKey, baseUrl } = getCoinGeckoConfig();
  const path = pathWithQuery.startsWith("/") ? pathWithQuery : `/${pathWithQuery}`;
  const pathname = path.split("?")[0] ?? path;
  endpoints.push(pathname);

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
    throw new AppError("CoinGecko rate limit reached. Wait a minute and try again.", 429);
  }
  if (!response.ok) {
    throw new AppError(`CoinGecko request failed (${response.status}) for ${pathname}.`, response.status);
  }

  try {
    return await response.json();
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

  const prices = new Map<string, TokenPrice>();
  for (const [address, raw] of Object.entries(tokenPrices)) {
    const priceUsd = asNumber(raw);
    if (priceUsd != null) prices.set(address, { priceUsd });
  }
  return prices;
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

export async function fetchSolPrice(endpoints: string[]): Promise<number | null> {
  const payload = await cgGet("/simple/price?ids=solana&vs_currencies=usd", endpoints);
  return parseSimplePrice(payload);
}

export async function fetchTokenPrices(
  mints: string[],
  endpoints: string[],
): Promise<Map<string, TokenPrice>> {
  const prices = new Map<string, TokenPrice>();
  for (const group of chunks(mints, TOKEN_PRICE_BATCH)) {
    const path = `/onchain/simple/networks/solana/token_price/${group.join(",")}`;
    const payload = await cgGet(path, endpoints);
    for (const [address, price] of parseTokenPrices(payload)) {
      prices.set(address, price);
    }
  }
  return prices;
}

export async function fetchTokenMetas(
  mints: string[],
  endpoints: string[],
): Promise<Map<string, TokenMeta>> {
  const metas = new Map<string, TokenMeta>();
  for (const group of chunks(mints, TOKEN_MULTI_BATCH)) {
    const path = `/onchain/networks/solana/tokens/multi/${group.join(",")}`;
    const payload = await cgGet(path, endpoints);
    for (const [address, meta] of parseTokenMetas(payload)) {
      metas.set(address, meta);
    }
  }
  return metas;
}
