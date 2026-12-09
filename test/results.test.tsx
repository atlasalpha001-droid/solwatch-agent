import assert from "node:assert/strict";
import { test } from "node:test";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { Results } from "../src/components/Results";
import type { AnalyzeResult } from "../src/lib/types";

const result: AnalyzeResult = {
  wallet: "HgvMmQinsHLi7pAVEA5Zu7VNQepWBkTrCn8WHBm2SWpC",
  totalValueUsd: 12.5,
  servedStale: false,
  checkedAt: "2026-06-01T00:00:00.000Z",
  notes: [],
  endpoints: ["/simple/price", "/onchain/networks/solana/tokens/Mint111/info"],
  summary: { text: "Checked 1 tokens. 1 risk, 0 watch, 0 info.", source: "template" },
  alerts: [
    {
      id: "Mint111:low-liquidity",
      severity: "risk",
      mint: "Mint111",
      symbol: "WOJAK",
      code: "low-liquidity",
      reason: "WOJAK liquidity is about $500, under the $2,000 risk line.",
    },
  ],
  holdings: [
    {
      mint: "Mint111",
      symbol: "WOJAK",
      name: "Wojak",
      amount: 10,
      decimals: 6,
      priceUsd: 1.25,
      valueUsd: 12.5,
      foundOnCoinGecko: true,
      isNativeSol: false,
      imageUrl: null,
      priceChangeH24Pct: -1.765,
      volumeH24Usd: 18298,
      totalReserveUsd: 180960,
      gtScore: 72.7,
      holdersCount: 19901,
      top10Pct: 32.95,
      holderDistribution: { top_10: "32.95", rest: "50.4" },
      pools: [
        {
          address: "Pool111",
          name: "WOJAK / SOL",
          reserveUsd: 180960,
          volumeH24Usd: 18298,
          priceChangeH24Pct: -1.765,
          createdAt: "2025-11-03T20:41:29Z",
          txH24: { buys: 135, sells: 103, buyers: 86, sellers: 72 },
        },
      ],
      detailed: true,
    },
  ],
};

test("dashboard results render summary cards, alerts, and the detail drawer", () => {
  const html = renderToStaticMarkup(
    <Results
      result={result}
      selectedMint="Mint111"
      onSelect={() => {}}
      newAlerts={[]}
      watchOn={false}
      minutes={5}
    />,
  );
  assert.match(html, /Total value/);
  assert.match(html, /\$12\.50/);
  assert.match(html, /under the \$2,000 risk line/);
  assert.match(html, /WOJAK \/ SOL/);
  assert.match(html, /GT score/);
  assert.match(html, /19,901/);
  assert.match(html, /\/simple\/price/);
  assert.match(html, /Template summary/);
});
