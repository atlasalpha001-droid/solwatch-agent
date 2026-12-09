import { AppError } from "./errors";

const DEFAULT_COINGECKO_BASE = "https://pro-api.coingecko.com/api/v3";
const DEFAULT_SOLANA_RPC = "https://api.mainnet-beta.solana.com";

export type CoinGeckoConfig = {
  apiKey: string;
  baseUrl: string;
};

export function getCoinGeckoConfig(): CoinGeckoConfig {
  const apiKey = process.env.COINGECKO_API_KEY?.trim() ?? "";
  if (!apiKey) {
    throw new AppError(
      "CoinGecko API key is missing. Add COINGECKO_API_KEY to a .env file (see .env.example) and restart the server.",
      503,
    );
  }

  const baseUrl = (process.env.COINGECKO_API_BASE?.trim() || DEFAULT_COINGECKO_BASE).replace(
    /\/$/,
    "",
  );
  return { apiKey, baseUrl };
}

export function getSolanaRpcUrl(): string {
  return process.env.SOLANA_RPC_URL?.trim() || DEFAULT_SOLANA_RPC;
}
