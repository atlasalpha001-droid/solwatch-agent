"use client";

import { useState } from "react";
import { shortAddress } from "@/lib/address";
import { formatAmount, formatUsd } from "@/lib/format";
import type { Alert, AnalyzeResult, Holding, Severity } from "@/lib/types";

const EXAMPLE_WALLET = "HgvMmQinsHLi7pAVEA5Zu7VNQepWBkTrCn8WHBm2SWpC";

export function Dashboard() {
  const [wallet, setWallet] = useState(EXAMPLE_WALLET);
  const [mintsText, setMintsText] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<AnalyzeResult | null>(null);

  async function onSubmit(event: React.FormEvent) {
    event.preventDefault();
    setLoading(true);
    setError(null);
    const mints = mintsText
      .split(/[\s,]+/)
      .map((mint) => mint.trim())
      .filter(Boolean);

    try {
      const response = await fetch("/api/analyze", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ wallet: wallet.trim(), mints }),
      });
      const data = (await response.json()) as AnalyzeResult & { error?: string };
      if (!response.ok) {
        setResult(null);
        setError(data.error || "The check failed.");
        return;
      }
      setResult(data);
    } catch {
      setResult(null);
      setError("Could not reach the server.");
    } finally {
      setLoading(false);
    }
  }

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
        onSubmit={onSubmit}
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

        <button
          type="submit"
          disabled={loading}
          className="rounded-lg bg-emerald-500 px-4 py-2 text-sm font-semibold text-zinc-950 disabled:opacity-60"
        >
          {loading ? "Checking…" : "Check wallet"}
        </button>
      </form>

      {error ? (
        <p
          role="alert"
          className="mt-4 rounded-xl border border-rose-900 bg-rose-950 px-4 py-3 text-sm text-rose-100"
        >
          {error}
        </p>
      ) : null}

      {result ? <Results result={result} /> : null}
    </main>
  );
}

function Results({ result }: { result: AnalyzeResult }) {
  return (
    <div className="mt-8 space-y-6">
      <section className="rounded-2xl border border-zinc-800 bg-zinc-900 p-5">
        <h2 className="text-lg font-semibold">Summary</h2>
        <p className="mt-1 text-xs uppercase tracking-wide text-zinc-500">
          {result.summary.source === "llm" ? "Model summary" : "Template summary"}
        </p>
        <p className="mt-2 text-sm leading-6 text-zinc-200">{result.summary.text}</p>
      </section>

      <section className="rounded-2xl border border-zinc-800 bg-zinc-900 p-5">
        <h2 className="text-lg font-semibold">Alerts</h2>
        <p className="mt-1 text-sm text-zinc-400">
          Each line uses the thresholds in the rules config. Sorted with risk first.
        </p>
        {result.alerts.length === 0 ? (
          <p className="mt-3 text-sm text-zinc-300">No alerts.</p>
        ) : (
          <ul className="mt-4 space-y-2">
            {result.alerts.map((alert) => (
              <li key={alert.id}>
                <AlertRow alert={alert} />
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="rounded-2xl border border-zinc-800 bg-zinc-900 p-5">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 className="text-lg font-semibold">Holdings</h2>
            <p className="mt-1 text-sm text-zinc-400">
              {result.wallet ? shortAddress(result.wallet) : "Mint check"} ·{" "}
              {new Date(result.checkedAt).toLocaleString()}
            </p>
          </div>
          <p className="text-sm text-zinc-300">
            Total{" "}
            <span className="font-semibold text-zinc-50">{formatUsd(result.totalValueUsd)}</span>
          </p>
        </div>

        {result.notes.length > 0 ? (
          <ul className="mt-4 space-y-1 text-sm text-zinc-400">
            {result.notes.map((note) => (
              <li key={note}>{note}</li>
            ))}
          </ul>
        ) : null}

        {result.holdings.length === 0 ? (
          <p className="mt-4 text-sm text-zinc-300">Nothing with a balance to show.</p>
        ) : (
          <div className="mt-4 overflow-x-auto">
            <table className="w-full min-w-[36rem] text-left text-sm">
              <thead className="text-zinc-400">
                <tr className="border-b border-zinc-800">
                  <th className="py-2 pr-4 font-medium">Token</th>
                  <th className="py-2 pr-4 text-right font-medium">Amount</th>
                  <th className="py-2 pr-4 text-right font-medium">Price</th>
                  <th className="py-2 text-right font-medium">USD value</th>
                </tr>
              </thead>
              <tbody>
                {result.holdings.map((holding) => (
                  <HoldingRow
                    key={`${holding.mint}-${holding.amount ?? "mint"}`}
                    holding={holding}
                    severity={topSeverity(result.alerts, holding.mint)}
                  />
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="rounded-2xl border border-zinc-800 bg-zinc-900 p-5">
        <h2 className="text-lg font-semibold">API calls</h2>
        <p className="mt-1 text-sm text-zinc-400">
          CoinGecko paths used for this check. The key is not included.
        </p>
        {result.endpoints.length === 0 ? (
          <p className="mt-3 text-sm text-zinc-300">No CoinGecko calls were needed.</p>
        ) : (
          <ul className="mt-3 space-y-2">
            {result.endpoints.map((endpoint, index) => (
              <li key={`${endpoint}-${index}`}>
                <code className="block overflow-x-auto rounded-lg bg-zinc-950 px-3 py-2 text-xs text-emerald-200">
                  {endpoint}
                </code>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

const SEVERITY_STYLE: Record<Severity, string> = {
  risk: "border-rose-900 bg-rose-950 text-rose-100",
  watch: "border-amber-900 bg-amber-950 text-amber-100",
  info: "border-zinc-700 bg-zinc-800 text-zinc-200",
};

function topSeverity(alerts: Alert[], mint: string): Severity | null {
  if (alerts.some((alert) => alert.mint === mint && alert.severity === "risk")) return "risk";
  if (alerts.some((alert) => alert.mint === mint && alert.severity === "watch")) return "watch";
  if (alerts.some((alert) => alert.mint === mint && alert.severity === "info")) return "info";
  return null;
}

function AlertRow({ alert }: { alert: Alert }) {
  return (
    <div className={`rounded-xl border px-3 py-2 ${SEVERITY_STYLE[alert.severity]}`}>
      <div className="flex flex-wrap items-center gap-2 text-xs font-semibold uppercase tracking-wide">
        <span>{alert.severity}</span>
        <span>{alert.symbol}</span>
      </div>
      <p className="mt-1 text-sm normal-case tracking-normal">{alert.reason}</p>
    </div>
  );
}

function HoldingRow({ holding, severity }: { holding: Holding; severity: Severity | null }) {
  return (
    <tr className="border-b border-zinc-800/80 last:border-0">
      <td className="py-3 pr-4">
        <div className="flex items-center gap-3">
          {holding.imageUrl ? (
            // CoinGecko hosts these images. A plain img avoids extra image-domain setup.
            // eslint-disable-next-line @next/next/no-img-element
            <img src={holding.imageUrl} alt="" className="h-8 w-8 rounded-full bg-zinc-800" />
          ) : (
            <div className="flex h-8 w-8 items-center justify-center rounded-full bg-zinc-800 text-xs text-zinc-300">
              {holding.symbol.slice(0, 1)}
            </div>
          )}
          <div>
            <div className="flex flex-wrap items-center gap-2 font-medium text-zinc-50">
              <span>
                {holding.symbol} <span className="font-normal text-zinc-400">{holding.name}</span>
              </span>
              {severity ? (
                <span className={`rounded-full border px-2 py-0.5 text-[11px] uppercase ${SEVERITY_STYLE[severity]}`}>
                  {severity}
                </span>
              ) : null}
            </div>
            <div className="font-mono text-xs text-zinc-500">
              {holding.isNativeSol ? "Native SOL" : shortAddress(holding.mint)}
              {holding.amount == null ? " · mint check" : ""}
              {holding.foundOnCoinGecko ? "" : " · not on CoinGecko"}
            </div>
          </div>
        </div>
      </td>
      <td className="py-3 pr-4 text-right tabular-nums">{formatAmount(holding.amount)}</td>
      <td className="py-3 pr-4 text-right tabular-nums">{formatUsd(holding.priceUsd)}</td>
      <td className="py-3 text-right tabular-nums">{formatUsd(holding.valueUsd)}</td>
    </tr>
  );
}
