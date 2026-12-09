import { cacheGetFresh, cacheGetStale, cacheSet } from "./cache";
import { getSolanaRpcUrl } from "./env";
import { AppError } from "./errors";
import { asNumber, asRecord } from "./json";
import { CACHE_TTL } from "./limits";

export const TOKEN_PROGRAM_ID = "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA";
export const TOKEN_2022_PROGRAM_ID = "TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb";
const LAMPORTS_PER_SOL = 1_000_000_000;

export type TokenBalance = {
  mint: string;
  amount: number;
  decimals: number;
};

type RpcResponse = {
  result?: unknown;
  error?: { message?: string };
};

export function parseLamports(result: unknown): number {
  const root = asRecord(result);
  const lamports = root?.value;
  if (typeof lamports !== "number" || !Number.isFinite(lamports) || lamports < 0) {
    throw new AppError("Solana balance response was not in the expected shape.", 502);
  }
  return lamports / LAMPORTS_PER_SOL;
}

/**
 * Read jsonParsed token accounts. Zero balances are skipped.
 * Several accounts can share one mint, so amounts are added together.
 */
export function parseTokenAccountsResult(result: unknown): TokenBalance[] {
  const root = asRecord(result);
  if (!root || !Array.isArray(root.value)) {
    throw new AppError("Solana token account response was not in the expected shape.", 502);
  }

  const totals = new Map<string, TokenBalance>();
  for (const entry of root.value) {
    const account = asRecord(asRecord(entry)?.account);
    const data = asRecord(account?.data);
    const parsed = asRecord(data?.parsed);
    const info = asRecord(parsed?.info);
    const tokenAmount = asRecord(info?.tokenAmount);
    const mint = info?.mint;
    if (typeof mint !== "string" || !mint) continue;

    const decimalsRaw = tokenAmount?.decimals;
    const decimals = typeof decimalsRaw === "number" && Number.isFinite(decimalsRaw) ? decimalsRaw : 0;
    const uiString = tokenAmount?.uiAmountString;
    const amount =
      typeof uiString === "string" && uiString.trim() !== ""
        ? asNumber(uiString)
        : asNumber(tokenAmount?.uiAmount);
    if (amount == null || amount <= 0) continue;

    const existing = totals.get(mint);
    if (existing) {
      existing.amount += amount;
    } else {
      totals.set(mint, { mint, amount, decimals });
    }
  }

  return [...totals.values()];
}

async function rpcCall(method: string, params: unknown[]): Promise<unknown> {
  const cacheKey = `solana:${method}:${JSON.stringify(params)}`;
  const fresh = cacheGetFresh<unknown>(cacheKey);
  if (fresh !== undefined) return fresh;

  const url = getSolanaRpcUrl();
  let response: Response;
  try {
    response = await fetch(url, {
      method: "POST",
      cache: "no-store",
      headers: { "content-type": "application/json", accept: "application/json" },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
      signal: AbortSignal.timeout(20_000),
    });
  } catch {
    const stale = cacheGetStale<unknown>(cacheKey);
    if (stale !== undefined) return stale;
    throw new AppError("Could not reach the Solana RPC. Check SOLANA_RPC_URL and try again.", 502);
  }

  if (!response.ok) {
    const status = response.status === 429 ? 429 : 502;
    const stale = cacheGetStale<unknown>(cacheKey);
    if (stale !== undefined && (response.status === 429 || response.status >= 500)) return stale;
    throw new AppError(
      response.status === 429
        ? "Solana RPC rate limit reached. Wait a minute and try again."
        : `Solana RPC returned HTTP ${response.status}.`,
      status,
    );
  }

  let body: RpcResponse;
  try {
    body = (await response.json()) as RpcResponse;
  } catch {
    throw new AppError("Solana RPC returned a non-JSON response.", 502);
  }

  if (body.error) {
    const message = body.error.message?.trim() || "Solana RPC request failed.";
    throw new AppError(message, 502);
  }

  cacheSet(cacheKey, body.result, CACHE_TTL.solanaMs);
  return body.result;
}

export async function readWallet(address: string): Promise<{ sol: number; tokens: TokenBalance[] }> {
  const [balanceResult, tokenResult, token2022Result] = await Promise.all([
    rpcCall("getBalance", [address]),
    rpcCall("getTokenAccountsByOwner", [
      address,
      { programId: TOKEN_PROGRAM_ID },
      { encoding: "jsonParsed" },
    ]),
    rpcCall("getTokenAccountsByOwner", [
      address,
      { programId: TOKEN_2022_PROGRAM_ID },
      { encoding: "jsonParsed" },
    ]),
  ]);

  const tokens = [
    ...parseTokenAccountsResult(tokenResult),
    ...parseTokenAccountsResult(token2022Result),
  ];
  const merged = new Map<string, TokenBalance>();
  for (const token of tokens) {
    const existing = merged.get(token.mint);
    if (existing) existing.amount += token.amount;
    else merged.set(token.mint, { ...token });
  }

  return { sol: parseLamports(balanceResult), tokens: [...merged.values()] };
}
