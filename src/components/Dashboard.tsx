"use client";

import React, { useEffect, useRef, useState } from "react";
import { Results, type SeenAlert } from "@/components/Results";
import type { AnalyzeResult } from "@/lib/types";

const EXAMPLE_WALLET = "HgvMmQinsHLi7pAVEA5Zu7VNQepWBkTrCn8WHBm2SWpC";

export function Dashboard() {
  const [wallet, setWallet] = useState(EXAMPLE_WALLET);
  const [mintsText, setMintsText] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<AnalyzeResult | null>(null);
  const [selectedMint, setSelectedMint] = useState<string | null>(null);
  const [watchOn, setWatchOn] = useState(false);
  const [minutes, setMinutes] = useState(5);
  const [newAlerts, setNewAlerts] = useState<SeenAlert[]>([]);

  const inFlight = useRef(false);
  const seenAlertIds = useRef<Set<string> | null>(null);
  const submittedKey = useRef<string | null>(null);
  const runCheckRef = useRef<() => Promise<void>>(async () => {});

  async function runCheck() {
    if (inFlight.current) return;
    const mints = mintsText
      .split(/[\s,]+/)
      .map((mint) => mint.trim())
      .filter(Boolean);
    const key = `${wallet.trim()}|${mints.join(",")}`;
    if (submittedKey.current !== key) {
      submittedKey.current = key;
      seenAlertIds.current = null;
      setNewAlerts([]);
      setSelectedMint(null);
    }

    inFlight.current = true;
    setLoading(true);
    setError(null);
    try {
      const response = await fetch("/api/analyze", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ wallet: wallet.trim(), mints }),
      });
      const data = (await response.json()) as AnalyzeResult & { error?: string };
      if (!response.ok) {
        setError(data.error || "The check failed.");
        return;
      }
      const ids = new Set(data.alerts.map((alert) => alert.id));
      if (seenAlertIds.current) {
        const seenAt = new Date().toISOString();
        const fresh = data.alerts.filter((alert) => !seenAlertIds.current?.has(alert.id));
        if (fresh.length > 0) {
          setNewAlerts((current) => [...fresh.map((alert) => ({ ...alert, seenAt })), ...current].slice(0, 40));
        }
      }
      seenAlertIds.current = ids;
      setResult(data);
    } catch {
      setError("Could not reach the server.");
    } finally {
      inFlight.current = false;
      setLoading(false);
    }
  }

  runCheckRef.current = runCheck;

  useEffect(() => {
    if (!watchOn) return;
    const timer = window.setInterval(() => {
      void runCheckRef.current();
    }, minutes * 60_000);
    return () => window.clearInterval(timer);
  }, [watchOn, minutes]);

  useEffect(() => {
    if (!selectedMint) return;
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") setSelectedMint(null);
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [selectedMint]);

  return (
    <main className="mx-auto max-w-5xl px-4 py-8">
      <header>
        <p className="text-sm font-medium text-emerald-400">CoinGecko Long Tail · Solana</p>
        <h1 className="mt-2 text-3xl font-semibold tracking-tight">SolWatch Agent</h1>
        <p className="mt-3 max-w-2xl text-zinc-300">
          Paste a Solana wallet. The server reads SOL and SPL tokens, prices them with CoinGecko,
          and writes plain-English alerts from pool, holder, and price data. The API key stays on
          the server.
        </p>
      </header>

      <form
        onSubmit={(event) => {
          event.preventDefault();
          void runCheck();
        }}
        className="mt-8 space-y-4 rounded-2xl border border-zinc-800 bg-zinc-900 p-5"
      >
        <label className="block">
          <span className="text-sm font-medium text-zinc-200">Wallet address</span>
          <input
            value={wallet}
            onChange={(event) => setWallet(event.target.value)}
            spellCheck={false}
            autoCapitalize="off"
            autoCorrect="off"
            className="mt-1 w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 font-mono text-sm text-zinc-100 outline-none ring-emerald-500 focus:ring-2"
            placeholder={EXAMPLE_WALLET}
          />
        </label>

        <label className="block">
          <span className="text-sm font-medium text-zinc-200">Token mint addresses</span>
          <span className="mt-1 block text-sm text-zinc-400">
            Optional. One mint per line if the wallet has few tokens, or to price a mint on its own.
            Amount stays blank for a mint that is not in the wallet.
          </span>
          <textarea
            value={mintsText}
            onChange={(event) => setMintsText(event.target.value)}
            spellCheck={false}
            rows={3}
            className="mt-2 w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 font-mono text-sm text-zinc-100 outline-none ring-emerald-500 focus:ring-2"
            placeholder="EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v"
          />
        </label>

        <div className="flex flex-wrap items-center gap-4">
          <button
            type="submit"
            disabled={loading}
            className="rounded-lg bg-emerald-500 px-4 py-2 text-sm font-semibold text-zinc-950 disabled:opacity-60"
          >
            {loading ? "Checking…" : "Check wallet"}
          </button>
          <label className="flex items-center gap-2 text-sm text-zinc-200">
            <input
              type="checkbox"
              checked={watchOn}
              onChange={(event) => setWatchOn(event.target.checked)}
              className="h-4 w-4 accent-emerald-500"
            />
            Watch mode
          </label>
          <label className="flex items-center gap-2 text-sm text-zinc-300">
            Recheck every
            <select
              value={minutes}
              onChange={(event) => setMinutes(Number(event.target.value))}
              disabled={!watchOn}
              className="rounded-lg border border-zinc-700 bg-zinc-950 px-2 py-1 text-zinc-100 disabled:opacity-50"
            >
              <option value={1}>1 min</option>
              <option value={5}>5 min</option>
              <option value={15}>15 min</option>
            </select>
          </label>
        </div>
        {watchOn ? (
          <p className="text-sm text-zinc-400">
            Watch mode calls the server again on that timer. Closing or leaving this page stops it.
          </p>
        ) : null}
      </form>

      {loading ? (
        <p role="status" className="mt-4 text-sm text-zinc-300">
          Checking Solana and CoinGecko…
        </p>
      ) : null}

      {error ? (
        <p
          role="alert"
          className="mt-4 rounded-xl border border-rose-900 bg-rose-950 px-4 py-3 text-sm text-rose-100"
        >
          {error}
        </p>
      ) : null}

      {!result && !loading && !error ? (
        <section className="mt-8 rounded-2xl border border-dashed border-zinc-800 p-5 text-sm text-zinc-400">
          <p>Press Check wallet. You will get:</p>
          <ul className="mt-2 list-disc space-y-1 pl-5">
            <li>A total, a token count, and alert counts</li>
            <li>A short summary and an alerts feed</li>
            <li>A table you can open for the CoinGecko numbers</li>
            <li>The CoinGecko paths the server called</li>
          </ul>
        </section>
      ) : null}

      {result ? (
        <Results
          result={result}
          selectedMint={selectedMint}
          onSelect={setSelectedMint}
          newAlerts={newAlerts}
          watchOn={watchOn}
          minutes={minutes}
        />
      ) : null}
    </main>
  );
}
