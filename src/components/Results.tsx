"use client";

import React from "react";
import { shortAddress } from "@/lib/address";
import { formatAmount, formatPct, formatUsd } from "@/lib/format";
import type { Alert, AnalyzeResult, Holding, PoolView, Severity } from "@/lib/types";

const SEVERITY_STYLE: Record<Severity, string> = {
  risk: "border-rose-900 bg-rose-950 text-rose-100",
  watch: "border-amber-900 bg-amber-950 text-amber-100",
  info: "border-zinc-700 bg-zinc-800 text-zinc-200",
};

export type SeenAlert = Alert & { seenAt: string };

export function Results({
  result,
  selectedMint,
  onSelect,
  newAlerts,
  watchOn,
  minutes,
}: {
  result: AnalyzeResult;
  selectedMint: string | null;
  onSelect: (mint: string | null) => void;
  newAlerts: SeenAlert[];
  watchOn: boolean;
  minutes: number;
}) {
  const selected = result.holdings.find((holding) => holding.mint === selectedMint) ?? null;
  const risk = result.alerts.filter((alert) => alert.severity === "risk").length;
  const watch = result.alerts.filter((alert) => alert.severity === "watch").length;
  const info = result.alerts.filter((alert) => alert.severity === "info").length;

  return (
    <div className="mt-8 space-y-6">
      {result.servedStale ? (
        <p className="rounded-xl border border-amber-900 bg-amber-950 px-4 py-3 text-sm text-amber-100">
          CoinGecko rate limit reached. Saved data from the last few minutes is shown.
        </p>
      ) : null}

      <section className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
        <Card label="Total value" value={formatUsd(result.totalValueUsd)} />
        <Card label="Tokens" value={String(result.holdings.length)} />
        <Card label="Risk" value={String(risk)} tone="text-rose-200" />
        <Card label="Watch" value={String(watch)} tone="text-amber-200" />
        <Card label="Info" value={String(info)} />
      </section>

      <section className="rounded-2xl border border-zinc-800 bg-zinc-900 p-5">
        <h2 className="text-lg font-semibold">Summary</h2>
        <p className="mt-1 text-xs uppercase tracking-wide text-zinc-500">
          {result.summary.source === "llm" ? "Model summary" : "Template summary"}
        </p>
        <p className="mt-2 text-sm leading-6 text-zinc-200">{result.summary.text}</p>
      </section>

      {watchOn || newAlerts.length > 0 ? (
        <section className="rounded-2xl border border-zinc-800 bg-zinc-900 p-5" aria-live="polite">
          <h2 className="text-lg font-semibold">New alerts</h2>
          <p className="mt-1 text-sm text-zinc-400">
            {watchOn
              ? `Watch mode rechecks every ${minutes} minute${minutes === 1 ? "" : "s"} while this page is open.`
              : "Alerts that appeared after the first check."}
          </p>
          {newAlerts.length === 0 ? (
            <p className="mt-3 text-sm text-zinc-300">No new alerts yet.</p>
          ) : (
            <ul className="mt-4 space-y-2">
              {newAlerts.map((alert) => (
                <li key={`${alert.id}-${alert.seenAt}`}>
                  <p className="text-xs text-zinc-500">{new Date(alert.seenAt).toLocaleTimeString()}</p>
                  <AlertRow alert={alert} />
                </li>
              ))}
            </ul>
          )}
        </section>
      ) : null}

      <section className="rounded-2xl border border-zinc-800 bg-zinc-900 p-5">
        <h2 className="text-lg font-semibold">Alerts</h2>
        <p className="mt-1 text-sm text-zinc-400">
          Risk first, then watch, then info. Thresholds live in the rules config.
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
          <p className="text-sm text-zinc-400">Select a token for the CoinGecko numbers behind it.</p>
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
                    selected={holding.mint === selectedMint}
                    onSelect={() => onSelect(holding.mint)}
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

      {selected ? (
        <TokenDrawer
          holding={selected}
          alerts={result.alerts.filter((alert) => alert.mint === selected.mint)}
          onClose={() => onSelect(null)}
        />
      ) : null}
    </div>
  );
}

function Card({ label, value, tone }: { label: string; value: string; tone?: string }) {
  return (
    <div className="rounded-2xl border border-zinc-800 bg-zinc-900 px-4 py-3">
      <p className="text-xs uppercase tracking-wide text-zinc-500">{label}</p>
      <p className={`mt-1 text-2xl font-semibold tabular-nums ${tone ?? "text-zinc-50"}`}>{value}</p>
    </div>
  );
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

function topSeverity(alerts: Alert[], mint: string): Severity | null {
  if (alerts.some((alert) => alert.mint === mint && alert.severity === "risk")) return "risk";
  if (alerts.some((alert) => alert.mint === mint && alert.severity === "watch")) return "watch";
  if (alerts.some((alert) => alert.mint === mint && alert.severity === "info")) return "info";
  return null;
}

function HoldingRow({
  holding,
  severity,
  selected,
  onSelect,
}: {
  holding: Holding;
  severity: Severity | null;
  selected: boolean;
  onSelect: () => void;
}) {
  return (
    <tr className={`border-b border-zinc-800/80 last:border-0 ${selected ? "bg-zinc-800/60" : ""}`}>
      <td className="py-3 pr-4">
        <button type="button" onClick={onSelect} className="flex items-center gap-3 text-left">
          {holding.imageUrl ? (
            // CoinGecko hosts these images. A plain img avoids extra image-domain setup.
            // eslint-disable-next-line @next/next/no-img-element
            <img src={holding.imageUrl} alt="" className="h-8 w-8 rounded-full bg-zinc-800" />
          ) : (
            <span className="flex h-8 w-8 items-center justify-center rounded-full bg-zinc-800 text-xs text-zinc-300">
              {holding.symbol.slice(0, 1)}
            </span>
          )}
          <span>
            <span className="flex flex-wrap items-center gap-2 font-medium text-zinc-50">
              <span>
                {holding.symbol} <span className="font-normal text-zinc-400">{holding.name}</span>
              </span>
              {severity ? (
                <span className={`rounded-full border px-2 py-0.5 text-[11px] uppercase ${SEVERITY_STYLE[severity]}`}>
                  {severity}
                </span>
              ) : null}
            </span>
            <span className="block font-mono text-xs text-zinc-500">
              {holding.isNativeSol ? "Native SOL" : shortAddress(holding.mint)}
              {holding.amount == null ? " · mint check" : ""}
              {holding.foundOnCoinGecko ? "" : " · not on CoinGecko"}
            </span>
          </span>
        </button>
      </td>
      <td className="py-3 pr-4 text-right tabular-nums">{formatAmount(holding.amount)}</td>
      <td className="py-3 pr-4 text-right tabular-nums">{formatUsd(holding.priceUsd)}</td>
      <td className="py-3 text-right tabular-nums">{formatUsd(holding.valueUsd)}</td>
    </tr>
  );
}

function TokenDrawer({
  holding,
  alerts,
  onClose,
}: {
  holding: Holding;
  alerts: Alert[];
  onClose: () => void;
}) {
  return (
    <div className="fixed inset-0 z-20 flex justify-end bg-black/60" onClick={onClose}>
      <aside
        role="dialog"
        aria-label={`${holding.symbol} details`}
        className="h-full w-full max-w-md overflow-y-auto border-l border-zinc-800 bg-zinc-950 p-5 shadow-xl"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="text-xl font-semibold">
              {holding.symbol} <span className="font-normal text-zinc-400">{holding.name}</span>
            </h2>
            <p className="mt-1 break-all font-mono text-xs text-zinc-500">
              {holding.isNativeSol ? "Native SOL" : holding.mint}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-zinc-700 px-3 py-1 text-sm text-zinc-200"
          >
            Close
          </button>
        </div>

        <dl className="mt-5 grid grid-cols-2 gap-3 text-sm">
          <Stat label="Amount" value={formatAmount(holding.amount)} />
          <Stat label="Price" value={formatUsd(holding.priceUsd)} />
          <Stat label="USD value" value={formatUsd(holding.valueUsd)} />
          <Stat label="24h change" value={formatPct(holding.priceChangeH24Pct)} />
          <Stat label="24h volume" value={formatUsd(holding.volumeH24Usd)} />
          <Stat label="Total reserve" value={formatUsd(holding.totalReserveUsd)} />
          <Stat label="GT score" value={holding.gtScore == null ? "—" : holding.gtScore.toFixed(1)} />
          <Stat
            label="Holders"
            value={holding.holdersCount == null ? "—" : holding.holdersCount.toLocaleString("en-US")}
          />
          <Stat
            label="Top 10 wallets"
            value={
              holding.top10Pct == null
                ? "—"
                : `${holding.top10Pct.toLocaleString("en-US", { maximumFractionDigits: 2 })}%`
            }
          />
        </dl>

        {holding.isNativeSol ? (
          <p className="mt-4 text-sm text-zinc-400">
            Native SOL is priced with CoinGecko /simple/price. Pool and holder checks are for SPL tokens.
          </p>
        ) : null}

        {!holding.detailed && !holding.isNativeSol ? (
          <p className="mt-4 text-sm text-zinc-400">
            Pool and holder calls were not made for this token. Price, 24h change, volume, and reserve
            still come from the token price call when CoinGecko returned them.
          </p>
        ) : null}

        {holding.holderDistribution ? (
          <div className="mt-5">
            <h3 className="text-sm font-semibold text-zinc-200">Holder distribution</h3>
            <ul className="mt-2 space-y-1 text-sm text-zinc-300">
              {Object.entries(holding.holderDistribution).map(([key, value]) => (
                <li key={key} className="flex justify-between gap-3">
                  <span className="font-mono text-xs text-zinc-400">{key}</span>
                  <span>{value}%</span>
                </li>
              ))}
            </ul>
          </div>
        ) : null}

        <div className="mt-5">
          <h3 className="text-sm font-semibold text-zinc-200">Top pools</h3>
          {holding.pools.length === 0 ? (
            <p className="mt-2 text-sm text-zinc-400">No pool list was returned for this token.</p>
          ) : (
            <ul className="mt-2 space-y-3">
              {holding.pools.map((pool) => (
                <PoolCard key={pool.address} pool={pool} />
              ))}
            </ul>
          )}
        </div>

        <div className="mt-5">
          <h3 className="text-sm font-semibold text-zinc-200">Alerts for this token</h3>
          {alerts.length === 0 ? (
            <p className="mt-2 text-sm text-zinc-400">No alerts.</p>
          ) : (
            <ul className="mt-2 space-y-2">
              {alerts.map((alert) => (
                <li key={alert.id}>
                  <AlertRow alert={alert} />
                </li>
              ))}
            </ul>
          )}
        </div>
      </aside>
    </div>
  );
}

function PoolCard({ pool }: { pool: PoolView }) {
  const tx = pool.txH24;
  return (
    <li className="rounded-xl border border-zinc-800 bg-zinc-900 p-3 text-sm">
      <p className="font-medium text-zinc-100">{pool.name}</p>
      <p className="mt-1 break-all font-mono text-xs text-zinc-500">{pool.address}</p>
      <dl className="mt-2 grid grid-cols-2 gap-2 text-zinc-300">
        <Stat label="Reserve" value={formatUsd(pool.reserveUsd)} />
        <Stat label="24h volume" value={formatUsd(pool.volumeH24Usd)} />
        <Stat label="24h change" value={formatPct(pool.priceChangeH24Pct)} />
        <Stat label="Created" value={pool.createdAt ? new Date(pool.createdAt).toLocaleDateString() : "—"} />
      </dl>
      {tx ? (
        <p className="mt-2 text-xs text-zinc-400">
          24h transactions: buys {tx.buys}, sells {tx.sells}, buyers {tx.buyers}, sellers {tx.sellers}
        </p>
      ) : null}
    </li>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-xs uppercase tracking-wide text-zinc-500">{label}</dt>
      <dd className="mt-0.5 font-medium text-zinc-100">{value}</dd>
    </div>
  );
}
