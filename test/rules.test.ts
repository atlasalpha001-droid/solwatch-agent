import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { parsePools, parseTokenInfo } from "../src/lib/coingecko";
import { evaluateHoldings, evaluateToken } from "../src/lib/rules";
import { templateSummary, summarize } from "../src/lib/summary";
import type { Alert, Holding } from "../src/lib/types";

const ADVICE = /\b(buy|sell|buying|selling|invest|investment)\b|you should/i;

function loadFixture(name: string): unknown {
  return JSON.parse(readFileSync(new URL(`../fixtures/${name}`, import.meta.url), "utf8"));
}

function baseHolding(): Holding {
  return {
    mint: "Mint1111111111111111111111111111111111111",
    symbol: "TOK",
    name: "Token",
    amount: 100,
    decimals: 6,
    priceUsd: 1,
    valueUsd: 100,
    foundOnCoinGecko: true,
    isNativeSol: false,
    imageUrl: null,
    priceChangeH24Pct: 1,
    volumeH24Usd: 1_000,
    totalReserveUsd: 100_000,
    gtScore: 80,
    holdersCount: 1_000,
    top10Pct: 10,
    holderDistribution: { top_10: "10" },
    pools: [
      {
        address: "Pool1111111111111111111111111111111111111",
        name: "TOK / SOL",
        reserveUsd: 100_000,
        volumeH24Usd: 1_000,
        priceChangeH24Pct: 1,
        createdAt: "2020-01-01T00:00:00Z",
        txH24: { buys: 5, sells: 4, buyers: 5, sellers: 4 },
      },
    ],
    detailed: true,
  };
}

type RuleCase = {
  name: string;
  now?: string;
  overrides: Partial<Holding>;
  codes: string[];
};

test("token info fixture reads GT score and Solana holder distribution", () => {
  const info = parseTokenInfo(loadFixture("coingecko-token-info.json"));
  assert.equal(info?.symbol, "WOJAK");
  assert.equal(info?.gtScore, 72.74778837438193);
  assert.equal(info?.holdersCount, 19901);
  assert.equal(info?.top10Pct, 32.9547);
  assert.equal(info?.holderDistribution?.["11_20"], "7.1417");
});

test("pool fixture reads reserve, volume, price change, age, and transactions", () => {
  const pools = parsePools(loadFixture("coingecko-pools.json"));
  assert.equal(pools.length, 1);
  assert.equal(pools[0]?.name, "WOJAK / SOL");
  assert.equal(pools[0]?.reserveUsd, 180960.16);
  assert.equal(pools[0]?.volumeH24Usd, 18298.32);
  assert.equal(pools[0]?.priceChangeH24Pct, -1.765);
  assert.equal(pools[0]?.createdAt, "2025-11-03T20:41:29Z");
  assert.deepEqual(pools[0]?.txH24, { buys: 135, sells: 103, buyers: 86, sellers: 72 });
});

test("rules engine matches fixture cases", () => {
  const cases = loadFixture("rules-cases.json") as RuleCase[];
  assert.ok(cases.length >= 10);
  for (const ruleCase of cases) {
    const holding = { ...baseHolding(), ...ruleCase.overrides };
    const now = ruleCase.now ? new Date(ruleCase.now) : new Date("2026-06-01T00:00:00Z");
    const alerts = evaluateToken(holding, now);
    const codes = alerts.map((alert) => alert.code).sort();
    assert.deepEqual(codes, [...ruleCase.codes].sort(), ruleCase.name);
    for (const alert of alerts) {
      assert.equal(alert.reason.includes("\n"), false, ruleCase.name);
      assert.ok(alert.reason.length > 10, ruleCase.name);
      assert.equal(ADVICE.test(alert.reason), false, `${ruleCase.name}: ${alert.reason}`);
    }
  }
});

test("liquidity watch is not labeled risk, and a sharp move is", () => {
  const cases = loadFixture("rules-cases.json") as RuleCase[];
  const byName = new Map(cases.map((ruleCase) => [ruleCase.name, ruleCase]));
  const watch = evaluateToken(
    { ...baseHolding(), ...byName.get("liquidity under the watch line")!.overrides },
    new Date("2026-06-01T00:00:00Z"),
  );
  assert.equal(watch[0]?.severity, "watch");
  const risk = evaluateToken(
    { ...baseHolding(), ...byName.get("sharp 24h price move")!.overrides },
    new Date("2026-06-01T00:00:00Z"),
  );
  assert.equal(risk[0]?.severity, "risk");
  assert.match(risk[0]?.reason ?? "", /60%/);
});

test("alerts sort risk ahead of info", () => {
  const risky = { ...baseHolding(), symbol: "JUMP", priceChangeH24Pct: 80 };
  const calm = { ...baseHolding(), mint: "Mint2222222222222222222222222222222222222", symbol: "GOOD" };
  const alerts = evaluateHoldings([calm, risky], new Date("2026-06-01T00:00:00Z"));
  assert.equal(alerts[0]?.severity, "risk");
  assert.equal(alerts[0]?.symbol, "JUMP");
  assert.equal(alerts.at(-1)?.code, "no-threshold");
});

test("template summary counts severities and skips advice wording", () => {
  const alerts: Alert[] = [
    {
      id: "a:price-move",
      severity: "risk",
      mint: "a",
      symbol: "JUMP",
      code: "price-move",
      reason: "JUMP moved 60% in 24 hours, past the 50% risk line.",
    },
    {
      id: "b:no-threshold",
      severity: "info",
      mint: "b",
      symbol: "GOOD",
      code: "no-threshold",
      reason: "No rule line was crossed for GOOD.",
    },
  ];
  const text = templateSummary(alerts, 2);
  assert.match(text, /Checked 2 tokens/);
  assert.match(text, /1 risk/);
  assert.match(text, /0 watch/);
  assert.match(text, /1 info/);
  assert.equal(ADVICE.test(text), false);
});

test("summary stays on the template when no model key is set", async () => {
  const previous = process.env.OPENAI_API_KEY;
  delete process.env.OPENAI_API_KEY;
  try {
    const result = await summarize([], 0);
    assert.equal(result.source, "template");
    assert.match(result.text, /No risk or watch alerts/);
  } finally {
    if (previous === undefined) delete process.env.OPENAI_API_KEY;
    else process.env.OPENAI_API_KEY = previous;
  }
});
