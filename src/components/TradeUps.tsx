"use client";

import { useSearchParams } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import type { ScanContract } from "@/lib/scan";
import { isTier, TIERS, type Tier } from "@/lib/tradeup";
import { isMarketplaceId, MARKETPLACES, type MarketplaceId } from "@/lib/fees";
import { urlFlag, urlNumber } from "@/lib/filters";
import { pct } from "@/lib/format";
import { riskNotes } from "@/lib/risk";
import { RARITY_COLORS, readable } from "@/lib/rarity";
import { WEARS } from "@/lib/wear";
import { CardSkeleton, ContractCard } from "./ContractCard";
import { ContractDetail } from "./ContractDetail";
import { Term } from "./Term";
import { useMoney } from "./Money";
import { usePrices } from "./Prices";
import { Field, numeric, SkinImage, SortTh, useSort } from "./ui";
import { savePrefs, usePrefs } from "./usePrefs";

const TIER_LABEL: Record<Tier, { name: string; color: string }> = {
  "Consumer Grade": { name: "Consumer", color: "white" },
  "Industrial Grade": { name: "Industrial", color: "light blue" },
  "Mil-Spec Grade": { name: "Mil-Spec", color: "blue" },
  Restricted: { name: "Restricted", color: "purple" },
  Classified: { name: "Classified", color: "pink" },
  Covert: { name: "Covert", color: "red, gives a knife or gloves" },
};

const tone = (cents: number) => (cents >= 0 ? "text-good" : "text-bad");
const contractRisks = (c: ScanContract) =>
  riskNotes(c.result.outcomes, c.result.evCents);
const colorOf = (t: Tier) => RARITY_COLORS[t];

const CARD_SORTS = {
  profit: { label: "Highest profit", key: "profit", dir: "desc" },
  odds: { label: "Best chance", key: "odds", dir: "desc" },
  roi: { label: "Most profit per dollar", key: "roi", dir: "desc" },
  cost: { label: "Cheapest", key: "cost", dir: "asc" },
} as const;
const PAGE = 24;

const COLUMNS = {
  inputs: (c: ScanContract) => c.inputs[0].option.skinName,
  cost: (c: ScanContract) => c.result.costCents,
  ev: (c: ScanContract) => c.result.evCents,
  gross: (c: ScanContract) => c.grossEvCents,
  steam: (c: ScanContract) => c.evByMarket.steam,
  skinport: (c: ScanContract) => c.evByMarket.skinport,
  csfloat: (c: ScanContract) => c.evByMarket.csfloat,
  profit: (c: ScanContract) => c.result.profitCents,
  roi: (c: ScanContract) => c.result.roiPercent,
  odds: (c: ScanContract) => c.result.oddsToProfit,
  best: (c: ScanContract) => c.bestCents,
  worst: (c: ScanContract) => c.worstCents,
  days: (c: ScanContract) => c.timeline.totalDays,
  risk: (c: ScanContract) => (c.risky ? 1 : 0),
};

export function TradeUps() {
  const { money, rates, currency } = useMoney();
  const { status, busy } = usePrices();
  const prefs = usePrefs();
  const rate = rates[currency] ?? 1;
  // Filters can arrive in the URL from the plain-English search.
  const params = useSearchParams();
  const [tier, setTier] = useState<Tier>(() => {
    const t = params.get("tier");
    return t && isTier(t) ? t : "Restricted";
  });
  const [stattrak, setStattrak] = useState(() =>
    urlFlag(params, "stattrak", false),
  );
  const [market, setMarket] = useState<MarketplaceId>(() => {
    const m = params.get("market");
    return m && isMarketplaceId(m) ? m : "skinport";
  });
  const [minBudget, setMinBudget] = useState(() =>
    urlNumber(params, "min", ""),
  );
  // Null until the user types: then the saved budget fills in.
  const [typedMax, setTypedMax] = useState<string | null>(
    () => urlNumber(params, "max", "") || null,
  );
  const max =
    typedMax ??
    (prefs.budgetCents
      ? String(Math.round((prefs.budgetCents / 100) * rate * 100) / 100)
      : "");
  const [hideRisky, setHideRisky] = useState(() =>
    urlFlag(params, "hideRisky", true),
  );
  const [state, setState] = useState<{
    query: string;
    error?: string;
    contracts: ScanContract[];
  }>({ query: "", contracts: [] });
  const [selected, setSelected] = useState<ScanContract | null>(null);
  const [show, setShow] = useState(PAGE);
  const sort = useSort(state.contracts, COLUMNS, "profit");

  // Amounts are typed in the shown currency; the server works in USD.
  const usd = (v: string) => (v ? String(Number(v) / rate || "") : "");
  const query = useMemo(
    () =>
      `${new URLSearchParams({
        tier,
        market,
        stattrak: stattrak ? "1" : "0",
        hideRisky: hideRisky ? "1" : "0",
        budget: usd(max),
        minBudget: usd(minBudget),
      })}#${status?.pricesSyncedAt ?? ""}`,
    // usd only depends on rate.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [tier, market, stattrak, hideRisky, max, minBudget, rate, status],
  );
  // Wait for prices: scanning old ones while new ones load would only be thrown away.
  const ready = prefs.ready && status?.pricesSyncedAt != null && busy === null;
  const loading = !ready || state.query !== query;

  useEffect(() => {
    if (!ready) return;
    const ctrl = new AbortController();
    const t = setTimeout(() => {
      fetch(`/api/tradeups?${query.split("#")[0]}`, { signal: ctrl.signal })
        .then(async (res) => {
          const json = (await res.json()) as {
            error?: string;
            contracts?: ScanContract[];
          };
          if (!res.ok) throw new Error(json.error ?? "The search failed.");
          setState({ query, contracts: json.contracts ?? [] });
          setShow(PAGE);
        })
        .catch((err: unknown) => {
          if (ctrl.signal.aborted) return;
          setState({
            query,
            contracts: [],
            error:
              err instanceof Error && !(err instanceof TypeError)
                ? err.message
                : "Could not search. Is Imbalance still running?",
          });
        });
    }, 300);
    return () => {
      clearTimeout(t);
      ctrl.abort();
    };
  }, [query, ready]);

  const table = prefs.view === "table";
  const cardSort =
    Object.entries(CARD_SORTS).find(([, s]) => s.key === sort.key)?.[0] ??
    "profit";
  const scanTier = state.contracts[0]?.tier ?? tier;
  const scanMarket = MARKETPLACES[state.contracts[0]?.market ?? market];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">Trade-ups</h1>
          <p className="text-sm text-muted">
            A <Term k="tradeup">trade-up</Term> turns 10 skins into 1 better
            skin. These make money on average, after <Term k="fee">fees</Term>.
          </p>
        </div>
        <div
          role="group"
          aria-label="How to show trade-ups"
          className="flex rounded-xl border border-line bg-panel p-1 text-sm"
        >
          {(["cards", "table"] as const).map((v) => (
            <button
              key={v}
              aria-pressed={prefs.view === v}
              className={`rounded-lg px-3 py-1 font-medium transition-colors ${prefs.view === v ? "bg-accent/15 text-accent" : "text-muted hover:text-text"}`}
              onClick={() => savePrefs({ view: v })}
            >
              {v === "cards" ? "Simple" : "Pro view"}
            </button>
          ))}
        </div>
      </div>

      <div className="panel space-y-3 p-3">
        <div className="flex flex-wrap items-end gap-3">
          <fieldset className="min-w-0">
            <legend className="mb-1 text-xs text-muted">
              Rarity you trade in
            </legend>
            <div className="flex flex-wrap gap-1.5">
              {TIERS.map((t) => (
                <button
                  key={t}
                  type="button"
                  aria-pressed={tier === t}
                  title={TIER_LABEL[t].color}
                  className="rounded-xl border px-3 py-1.5 text-sm font-medium transition-colors"
                  style={{
                    color: readable(colorOf(t)),
                    borderColor: tier === t ? colorOf(t) : "var(--border)",
                    background:
                      tier === t
                        ? `color-mix(in oklab, ${colorOf(t)} 18%, transparent)`
                        : undefined,
                  }}
                  onClick={() => setTier(t)}
                >
                  {TIER_LABEL[t].name}
                </button>
              ))}
            </div>
          </fieldset>
          <Field label={`Most to spend (${currency})`}>
            <input
              className="input w-32"
              inputMode="decimal"
              value={max}
              onChange={(e) => setTypedMax(numeric(e.target.value))}
              placeholder="Any"
            />
          </Field>
          {!table && (
            <Field label="Show first">
              <select
                className="input"
                value={cardSort}
                onChange={(e) => {
                  const s =
                    CARD_SORTS[e.target.value as keyof typeof CARD_SORTS];
                  sort.setKey(s.key);
                  sort.setDir(s.dir);
                }}
              >
                {Object.entries(CARD_SORTS).map(([k, s]) => (
                  <option key={k} value={k}>
                    {s.label}
                  </option>
                ))}
              </select>
            </Field>
          )}
        </div>
        <details open={table || undefined}>
          <summary className="cursor-pointer text-sm text-muted hover:text-text">
            More filters
          </summary>
          <div className="mt-3 flex flex-wrap items-end gap-3">
            <Field label="Type">
              <select
                className="input"
                value={stattrak ? "st" : "normal"}
                onChange={(e) => setStattrak(e.target.value === "st")}
              >
                <option value="normal">Normal</option>
                <option value="st">StatTrak™</option>
              </select>
            </Field>
            <Field label="Where you'll sell">
              <select
                className="input"
                value={market}
                onChange={(e) => setMarket(e.target.value as MarketplaceId)}
              >
                {Object.values(MARKETPLACES).map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.label} ({m.feeNote.split(" (")[0]})
                  </option>
                ))}
              </select>
            </Field>
            <Field label={`Least to spend (${currency})`}>
              <input
                className="input w-32"
                inputMode="decimal"
                value={minBudget}
                onChange={(e) => setMinBudget(numeric(e.target.value))}
                placeholder="0"
              />
            </Field>
            <label className="flex items-center gap-2 pb-2 text-sm">
              <input
                type="checkbox"
                checked={hideRisky}
                onChange={(e) => setHideRisky(e.target.checked)}
              />
              Hide risky ones
            </label>
          </div>
        </details>
      </div>

      <p role="status" className="text-sm text-muted">
        {loading
          ? "Checking thousands of combinations..."
          : state.contracts.length > 0 &&
            `${state.contracts.length} trade-ups found. ${table ? "Click a column to sort, click a row for details." : "Pick one to see what to buy."}`}
      </p>

      {!loading && state.contracts.length > 0 && (
        <p className="flex flex-wrap gap-x-4 gap-y-1 text-sm text-muted">
          <span>What does it mean?</span>
          <Term k="average" />
          <Term k="chance" />
          <Term k="rarity" />
          <Term k="hold" />
          <Term k="risky" />
        </p>
      )}

      {!loading && state.error && (
        <p role="alert" className="text-sm text-bad">
          {state.error}
        </p>
      )}
      {!loading && !state.error && state.contracts.length === 0 && (
        <p className="panel p-4 text-sm">
          Nothing profitable here right now. Try another rarity
          {max && ", or raise the most you want to spend"}.
        </p>
      )}

      {loading ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {[0, 1, 2, 3, 4, 5].map((i) => (
            <CardSkeleton key={i} />
          ))}
        </div>
      ) : table ? (
        state.contracts.length > 0 && (
          <div className="panel overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="text-left text-muted">
                <tr>
                  <SortTh k="inputs" sort={sort}>
                    Inputs
                  </SortTh>
                  <SortTh k="cost" sort={sort}>
                    Cost
                  </SortTh>
                  <SortTh
                    k="ev"
                    sort={sort}
                    title={`Average you get back after ${scanMarket.label}'s fee`}
                  >
                    Expected back
                  </SortTh>
                  <SortTh k="profit" sort={sort}>
                    Profit
                  </SortTh>
                  <SortTh k="roi" sort={sort}>
                    ROI
                  </SortTh>
                  <SortTh
                    k="odds"
                    sort={sort}
                    title="Chance the item you get is worth more than the cost, after fees"
                  >
                    Chance
                  </SortTh>
                  <SortTh
                    k="gross"
                    sort={sort}
                    title="Expected back before any fee"
                    className="hidden xl:table-cell"
                  >
                    No fee
                  </SortTh>
                  <SortTh
                    k="steam"
                    sort={sort}
                    title="Expected back after Steam's fee (about 13%)"
                    className="hidden xl:table-cell"
                  >
                    After Steam
                  </SortTh>
                  <SortTh
                    k="skinport"
                    sort={sort}
                    title="Expected back after Skinport's 8% fee"
                    className="hidden xl:table-cell"
                  >
                    After Skinport
                  </SortTh>
                  <SortTh
                    k="csfloat"
                    sort={sort}
                    title="Expected back after CSFloat's 2% fee"
                    className="hidden 2xl:table-cell"
                  >
                    After CSFloat
                  </SortTh>
                  <SortTh
                    k="best"
                    sort={sort}
                    title="Best item you can get, after fees"
                    className="hidden lg:table-cell"
                  >
                    Best
                  </SortTh>
                  <SortTh
                    k="worst"
                    sort={sort}
                    title="Worst item you can get, after fees"
                    className="hidden lg:table-cell"
                  >
                    Worst
                  </SortTh>
                  <SortTh
                    k="days"
                    sort={sort}
                    title="Trade hold plus expected time to sell"
                    className="hidden md:table-cell"
                  >
                    Days
                  </SortTh>
                  <SortTh k="risk" sort={sort}>
                    Risk
                  </SortTh>
                </tr>
              </thead>
              <tbody>
                {sort.sorted.map((c) => {
                  const risks = contractRisks(c);
                  return (
                    <tr
                      key={c.key}
                      className="cursor-pointer border-t border-line align-middle hover:bg-bg"
                      onClick={() => setSelected(c)}
                    >
                      <td className="p-2">
                        <button
                          className="flex flex-col gap-1 text-left"
                          onClick={() => setSelected(c)}
                          aria-label="Show contract details"
                        >
                          {c.inputs.map((i) => (
                            <span
                              key={i.option.marketHashName}
                              className="flex items-center gap-2"
                            >
                              {i.option.image && (
                                <SkinImage
                                  src={i.option.image}
                                  className="h-6"
                                />
                              )}
                              <span className="whitespace-nowrap">
                                <span className="font-mono text-muted">
                                  {i.count}x
                                </span>{" "}
                                {i.option.owned && (
                                  <strong className="text-good">yours </strong>
                                )}
                                <span
                                  style={{ color: readable(colorOf(scanTier)) }}
                                >
                                  {i.option.skinName}
                                </span>{" "}
                                <span
                                  className="text-muted"
                                  title={i.option.wear}
                                >
                                  {WEARS.find((w) => w.name === i.option.wear)
                                    ?.short ?? i.option.wear}
                                </span>
                              </span>
                            </span>
                          ))}
                        </button>
                      </td>
                      <td className="p-2 whitespace-nowrap">
                        {money(c.result.costCents)}
                      </td>
                      <td className="p-2 whitespace-nowrap">
                        {money(c.result.evCents)}
                      </td>
                      <td
                        className={`p-2 font-medium whitespace-nowrap ${tone(c.result.profitCents)}`}
                      >
                        {money(c.result.profitCents)}
                      </td>
                      <td className={`p-2 ${tone(c.result.profitCents)}`}>
                        {c.result.roiPercent.toFixed(0)}%
                      </td>
                      <td className="p-2">{pct(c.result.oddsToProfit)}</td>
                      <td className="hidden p-2 whitespace-nowrap xl:table-cell">
                        {money(c.grossEvCents)}
                      </td>
                      <td className="hidden p-2 whitespace-nowrap xl:table-cell">
                        {money(c.evByMarket.steam)}
                      </td>
                      <td className="hidden p-2 whitespace-nowrap xl:table-cell">
                        {money(c.evByMarket.skinport)}
                      </td>
                      <td className="hidden p-2 whitespace-nowrap 2xl:table-cell">
                        {money(c.evByMarket.csfloat)}
                      </td>
                      <td className="hidden p-2 whitespace-nowrap text-good lg:table-cell">
                        {money(c.bestCents)}
                      </td>
                      <td className="hidden p-2 whitespace-nowrap text-bad lg:table-cell">
                        {money(c.worstCents)}
                      </td>
                      <td className="hidden p-2 md:table-cell">
                        {Math.ceil(c.timeline.totalDays)}
                      </td>
                      <td className="p-2">
                        {risks.length ? (
                          <span className="text-bad" title={risks.join(". ")}>
                            Check
                          </span>
                        ) : (
                          <span className="text-muted">OK</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )
      ) : (
        <>
          <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {sort.sorted.slice(0, show).map((c, i) => (
              <li key={c.key} className="min-w-0">
                <ContractCard
                  contract={c}
                  index={i % PAGE}
                  onOpen={() => setSelected(c)}
                />
              </li>
            ))}
          </ul>
          {state.contracts.length > show && (
            <button
              className="btn mx-auto block"
              onClick={() => setShow((n) => n + PAGE)}
            >
              Show more
            </button>
          )}
        </>
      )}

      {selected && (
        <ContractDetail contract={selected} onClose={() => setSelected(null)} />
      )}
    </div>
  );
}
