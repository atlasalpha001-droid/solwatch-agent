import assert from "node:assert/strict";
import { test } from "node:test";
import { expireCacheKey } from "../src/lib/cache";
import { cgGet } from "../src/lib/coingecko";

test("a fresh CoinGecko cache hit does not call the network again", async () => {
  const previous = process.env.COINGECKO_API_KEY;
  process.env.COINGECKO_API_KEY = "fixture-key";
  const original = globalThis.fetch;
  let calls = 0;
  globalThis.fetch = (async () => {
    calls += 1;
    return new Response(JSON.stringify({ solana: { usd: 42 } }), {
      status: 200,
      headers: { "content-type": "application/json" },
    });
  }) as typeof fetch;

  try {
    const path = `/simple/price?ids=solana&vs_currencies=usd&case=fresh-${Date.now()}`;
    const firstLog = { endpoints: [] as string[], usedCache: false, servedStale: false };
    const secondLog = { endpoints: [] as string[], usedCache: false, servedStale: false };
    const first = (await cgGet(path, firstLog)) as { solana: { usd: number } };
    const second = (await cgGet(path, secondLog)) as { solana: { usd: number } };
    assert.equal(first.solana.usd, 42);
    assert.equal(second.solana.usd, 42);
    assert.equal(calls, 1);
    assert.equal(secondLog.usedCache, true);
    assert.equal(secondLog.servedStale, false);
    assert.deepEqual(secondLog.endpoints, ["/simple/price"]);
  } finally {
    globalThis.fetch = original;
    if (previous === undefined) delete process.env.COINGECKO_API_KEY;
    else process.env.COINGECKO_API_KEY = previous;
  }
});

test("HTTP 429 reuses a saved CoinGecko response", async () => {
  const previous = process.env.COINGECKO_API_KEY;
  process.env.COINGECKO_API_KEY = "fixture-key";
  const original = globalThis.fetch;
  let calls = 0;
  globalThis.fetch = (async () => {
    calls += 1;
    if (calls === 1) {
      return new Response(JSON.stringify({ solana: { usd: 42 } }), {
        status: 200,
        headers: { "content-type": "application/json" },
      });
    }
    return new Response("slow down", { status: 429 });
  }) as typeof fetch;

  try {
    const path = `/simple/price?ids=solana&vs_currencies=usd&case=stale-${Date.now()}`;
    const log = { endpoints: [] as string[], usedCache: false, servedStale: false };
    await cgGet(path, log);
    expireCacheKey(`cg:${path}`);
    const staleLog = { endpoints: [] as string[], usedCache: false, servedStale: false };
    const body = (await cgGet(path, staleLog)) as { solana: { usd: number } };
    assert.equal(body.solana.usd, 42);
    assert.equal(staleLog.servedStale, true);
    assert.equal(calls, 2);
  } finally {
    globalThis.fetch = original;
    if (previous === undefined) delete process.env.COINGECKO_API_KEY;
    else process.env.COINGECKO_API_KEY = previous;
  }
});
