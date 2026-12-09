import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { parseAnalyzeInput } from "../src/lib/analyze";
import { isSolanaAddress } from "../src/lib/address";
import { parseSimplePrice, parseTokenMetas, parseTokenPrices } from "../src/lib/coingecko";
import { getCoinGeckoConfig } from "../src/lib/env";
import { AppError } from "../src/lib/errors";
import { parseLamports, parseTokenAccountsResult } from "../src/lib/solana";

function loadFixture(name: string): unknown {
  return JSON.parse(readFileSync(new URL(`../fixtures/${name}`, import.meta.url), "utf8"));
}

test("solana address check accepts the example wallet", () => {
  assert.equal(isSolanaAddress("HgvMmQinsHLi7pAVEA5Zu7VNQepWBkTrCn8WHBm2SWpC"), true);
  assert.equal(isSolanaAddress("not-a-wallet"), false);
  assert.equal(isSolanaAddress("0"), false);
});

test("parseLamports converts the balance result to SOL", () => {
  assert.equal(parseLamports({ value: 99316563 }), 99316563 / 1_000_000_000);
});

test("token account parser skips zeros and sums the same mint", () => {
  const parsed = parseTokenAccountsResult(loadFixture("solana-token-accounts.json"));
  assert.equal(parsed.length, 1);
  assert.equal(parsed[0]?.mint, "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v");
  assert.equal(parsed[0]?.amount, 4);
  assert.equal(parsed[0]?.decimals, 6);
});

test("simple price fixture reads solana.usd", () => {
  assert.equal(parseSimplePrice(loadFixture("coingecko-simple-price.json")), 150.25);
});

test("token price fixture reads onchain token_prices", () => {
  const prices = parseTokenPrices(loadFixture("coingecko-token-price.json"));
  const usdc = prices.get("EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v");
  assert.equal(usdc?.priceUsd, 1);
  assert.equal(usdc?.priceChangeH24Pct, -0.21);
  assert.equal(usdc?.volumeH24Usd, 1000.5);
  assert.equal(usdc?.totalReserveUsd, 50000);
  assert.equal(prices.get("So11111111111111111111111111111111111111112")?.priceUsd, 150.25);
  assert.equal(prices.get("So11111111111111111111111111111111111111112")?.priceChangeH24Pct, null);
});

test("tokens multi fixture reads name and symbol", () => {
  const metas = parseTokenMetas(loadFixture("coingecko-tokens-multi.json"));
  const usdc = metas.get("EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v");
  assert.equal(usdc?.symbol, "USDC");
  assert.equal(usdc?.name, "USD Coin");
  assert.equal(usdc?.priceUsd, 0.999);
});

test("analyze input rejects a bad wallet and accepts mint text", () => {
  assert.throws(
    () => parseAnalyzeInput({ wallet: "nope" }),
    (error: unknown) => error instanceof AppError && error.status === 400,
  );
  const parsed = parseAnalyzeInput({
    wallet: "",
    mints: "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v, EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v",
  });
  assert.equal(parsed.wallet, null);
  assert.deepEqual(parsed.mints, ["EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v"]);
});

test("missing CoinGecko key throws a clear error and does not invent a key", () => {
  const previous = process.env.COINGECKO_API_KEY;
  delete process.env.COINGECKO_API_KEY;
  try {
    assert.throws(
      () => getCoinGeckoConfig(),
      (error: unknown) =>
        error instanceof AppError &&
        error.status === 503 &&
        error.message.includes("COINGECKO_API_KEY") &&
        !error.message.includes("pro-api"),
    );
  } finally {
    if (previous === undefined) delete process.env.COINGECKO_API_KEY;
    else process.env.COINGECKO_API_KEY = previous;
  }
});
