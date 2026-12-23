"use client";

import { useEffect, useState } from "react";
import type { Deal } from "@/lib/deals";
import type { SteamPrice } from "@/lib/prices/steam";
import {
  isMarketplaceId,
  MARKETPLACES,
  steamNet,
  type MarketplaceId,
} from "@/lib/fees";
import { RARITY_COLORS } from "@/lib/rarity";
import { CardSkeleton } from "./ContractCard";
import { useMoney } from "./Money";
import { usePrices } from "./Prices";
import { usePrefs } from "./usePrefs";
import { ViewToggle } from "./ViewToggle";
import { Term } from "./Term";
import { AskAi } from "./AskAi";
import { useSearchParams } from "next/navigation";
import { urlFlag, urlNumber } from "@/lib/filters";
import { PriceHistory, TrendBadge } from "./PriceHistory";
import {
  SkinImage,
  Field,
  Modal,
  numeric,
  SkinName,
  SortTh,
  useSort,
} from "./ui";

const DEAL_COLUMNS = {
  name: (d: Deal) => d.marketHashName,
  buy: (d: Deal) => d.buyCents,
  usual: (d: Deal) => d.usualCents,
  below: (d: Deal) => d.discount,
  sold: (d: Deal) => d.volume30d,
  listed: (d: Deal) => d.quantity,
  steam: (d: Deal) => MARKETPLACES.steam.net(d.usualCents),
  skinport: (d: Deal) => MARKETPLACES.skinport.net(d.usualCents),
  csfloat: (d: Deal) => MARKETPLACES.csfloat.net(d.usualCents),
  profit: (d: Deal) => d.flipProfitCents,
  roi: (d: Deal) => d.flipProfitCents / d.buyCents,
};

const CARD_SORTS = {
  profit: { label: "Highest profit", key: "profit", dir: "desc" },
  below: { label: "Biggest discount", key: "below", dir: "desc" },
  sold: { label: "Sells fastest", key: "sold", dir: "desc" },
  buy: { label: "Cheapest", key: "buy", dir: "asc" },
} as const;
const PAGE = 24;

export function Deals() {
  const { money, rates, currency } = useMoney();
  // Filters can arrive in the URL from the plain-English search.
  const params = useSearchParams();
  const [market, setMarket] = useState<MarketplaceId>(() => {
    const m = params.get("market");
    return m && isMarketplaceId(m) ? m : "skinport";
  });
  const [minDiscount, setMinDiscount] = useState(() =>
    urlNumber(params, "minDiscount", "10"),
  );
  const [minVolume, setMinVolume] = useState(() =>
    urlNumber(params, "minVolume", "10"),
  );
  const [max, setMax] = useState(() => urlNumber(params, "max", ""));
  const [min, setMin] = useState(() => urlNumber(params, "min", ""));
  const [q, setQ] = useState(() => params.get("q")?.slice(0, 100) ?? "");
  const [weapons, setWeapons] = useState(() =>
    urlFlag(params, "weapons", true),
  );
  const [dips, setDips] = useState(() => urlFlag(params, "dips", false));
  const [chart, setChart] = useState<Deal | null>(null);
  const [state, setState] = useState<{
    query: string;
    error?: string;
    deals: Deal[];
  }>({ query: "", deals: [] });
  const [show, setShow] = useState(PAGE);
  const { status, busy } = usePrices();
  const prefs = usePrefs();
  const rate = rates[currency] ?? 1;

  // Prices are typed in the shown currency; the server works in USD.
  const usd = (v: string) => (v ? String(Number(v) / rate || "") : "");
  const query = `${new URLSearchParams({
    market,
    minDiscount,
    minVolume,
    max: usd(max),
    min: usd(min),
    q,
    weapons: weapons ? "1" : "0",
    dips: dips ? "1" : "0",
  })}#${status?.pricesSyncedAt ?? ""}`;
  const ready = prefs.ready && status?.pricesSyncedAt != null && busy === null;
  const loading = !ready || state.query !== query;

  useEffect(() => {
    if (!ready) return;
    const ctrl = new AbortController();
    const t = setTimeout(() => {
      fetch(`/api/deals?${query.split("#")[0]}`, { signal: ctrl.signal })
        .then(async (res) => {
          const json = (await res.json()) as { error?: string; deals?: Deal[] };
          if (!res.ok) throw new Error(json.error ?? "The search failed.");
          setState({ query, deals: json.deals ?? [] });
          setShow(PAGE);
        })
        .catch((err: unknown) => {
          if (ctrl.signal.aborted) return;
          setState({
            query,
            deals: [],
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

  const num =
    (set: (v: string) => void) => (e: React.ChangeEvent<HTMLInputElement>) =>
      set(numeric(e.target.value));
  const rows = state.deals;
  const sort = useSort(rows, DEAL_COLUMNS, "profit");
  const table = prefs.view === "table";
  const cardSort =
    Object.entries(CARD_SORTS).find(([, s]) => s.key === sort.key)?.[0] ??
    "profit";

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">Deals</h1>
          <p className="text-sm text-muted">
            Skins on Skinport that cost less than their{" "}
            <Term k="usual">usual price</Term> right now, and sell often. Profit
            is what you keep if you resell at the usual price and pay the{" "}
            <Term k="fee">fee</Term>.
          </p>
        </div>
        <ViewToggle />
      </div>

      <div className="panel space-y-3 p-3">
        <div className="flex flex-wrap items-end gap-3">
          <Field label="Search" className="min-w-44 flex-1 sm:max-w-72">
            <input
              className="input"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Any item"
            />
          </Field>
          <Field label={`Most to spend (${currency})`}>
            <input
              className="input w-32"
              inputMode="decimal"
              value={max}
              onChange={num(setMax)}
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
            <Field label="Where you'll resell">
              <select
                className="input"
                value={market}
                onChange={(e) => setMarket(e.target.value as MarketplaceId)}
              >
                {Object.values(MARKETPLACES).map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.label}
                  </option>
                ))}
              </select>
            </Field>
            <Field label={`Least to spend (${currency})`}>
              <input
                className="input w-32"
                inputMode="decimal"
                value={min}
                onChange={num(setMin)}
                placeholder="0"
              />
            </Field>
            <Field label="At least % cheaper">
              <input
                className="input w-28"
                inputMode="decimal"
                value={minDiscount}
                onChange={num(setMinDiscount)}
              />
            </Field>
            <Field label="Sold in 30 days, at least">
              <input
                className="input w-36"
                inputMode="numeric"
                value={minVolume}
                onChange={num(setMinVolume)}
              />
            </Field>
            <label className="flex items-center gap-2 pb-2 text-sm">
              <input
                type="checkbox"
                checked={weapons}
                onChange={(e) => setWeapons(e.target.checked)}
              />
              Weapon skins only
            </label>
            <label className="flex items-center gap-2 pb-2 text-sm">
              <input
                type="checkbox"
                checked={dips}
                onChange={(e) => setDips(e.target.checked)}
              />
              Only sudden drops
            </label>
          </div>
        </details>
      </div>

      <p role="status" className="text-sm text-muted">
        {loading
          ? "Looking for deals..."
          : rows.length > 0 &&
            `${rows.length} deals found. ${table ? "Click a column to sort, click a row for its price chart." : "Pick one to see its price chart."}`}
      </p>
      {!loading && state.error && (
        <p role="alert" className="text-sm text-bad">
          {state.error}
        </p>
      )}
      {!loading && !state.error && rows.length === 0 && (
        <p className="panel p-4 text-sm">
          No deals match right now. Loosen the filters, or try again after the
          next price update.
        </p>
      )}

      {loading ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {[0, 1, 2, 3, 4, 5, 6, 7].map((i) => (
            <CardSkeleton key={i} />
          ))}
        </div>
      ) : table ? (
        rows.length > 0 && (
          <div className="panel overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="text-left text-muted">
                <tr>
                  <SortTh k="name" sort={sort}>
                    Item
                  </SortTh>
                  <SortTh k="buy" sort={sort}>
                    Buy now
                  </SortTh>
                  <SortTh
                    k="usual"
                    sort={sort}
                    title="Median sale price over the last 30 days"
                  >
                    Usually
                  </SortTh>
                  <SortTh k="below" sort={sort}>
                    Below
                  </SortTh>
                  <SortTh k="sold" sort={sort}>
                    Sold 30d
                  </SortTh>
                  <SortTh
                    k="listed"
                    sort={sort}
                    title="Listings on Skinport right now"
                    className="hidden lg:table-cell"
                  >
                    Listed
                  </SortTh>
                  <SortTh
                    k="steam"
                    sort={sort}
                    title="What you keep selling at the usual price on Steam (about 13% fee)"
                    className="hidden xl:table-cell"
                  >
                    After Steam
                  </SortTh>
                  <SortTh
                    k="skinport"
                    sort={sort}
                    title="What you keep selling at the usual price on Skinport (8% fee)"
                    className="hidden xl:table-cell"
                  >
                    After Skinport
                  </SortTh>
                  <SortTh
                    k="csfloat"
                    sort={sort}
                    title="What you keep selling at the usual price on CSFloat (2% fee)"
                    className="hidden xl:table-cell"
                  >
                    After CSFloat
                  </SortTh>
                  <SortTh
                    k="profit"
                    sort={sort}
                    title="Resale after the chosen market's fee, minus what you pay"
                  >
                    Flip profit
                  </SortTh>
                  <SortTh k="roi" sort={sort} className="hidden md:table-cell">
                    ROI
                  </SortTh>
                  <th className="p-2 font-normal whitespace-nowrap">
                    Steam now
                  </th>
                </tr>
              </thead>
              <tbody>
                {sort.sorted.map((d) => (
                  <tr
                    key={`${d.marketHashName}|${d.version}`}
                    className="cursor-pointer border-t border-line hover:bg-bg"
                    onClick={() => setChart(d)}
                  >
                    <td className="p-2">
                      <button
                        className="flex items-center gap-2 text-left hover:underline"
                        onClick={() => setChart(d)}
                        title="Show price chart"
                      >
                        {d.image && <SkinImage src={d.image} className="h-8" />}
                        <span>
                          <SkinName name={d.marketHashName} rarity={d.rarity} />
                          {d.version ? ` (${d.version})` : ""}
                          <TrendBadge trend={d.trend} />
                        </span>
                      </button>
                    </td>
                    <td className="p-2 whitespace-nowrap">
                      {money(d.buyCents)}
                    </td>
                    <td className="p-2 whitespace-nowrap">
                      {money(d.usualCents)}
                    </td>
                    <td className="p-2">{Math.round(d.discount * 100)}%</td>
                    <td className="p-2">{d.volume30d}</td>
                    <td className="hidden p-2 lg:table-cell">{d.quantity}</td>
                    <td className="hidden p-2 whitespace-nowrap xl:table-cell">
                      {money(MARKETPLACES.steam.net(d.usualCents))}
                    </td>
                    <td className="hidden p-2 whitespace-nowrap xl:table-cell">
                      {money(MARKETPLACES.skinport.net(d.usualCents))}
                    </td>
                    <td className="hidden p-2 whitespace-nowrap xl:table-cell">
                      {money(MARKETPLACES.csfloat.net(d.usualCents))}
                    </td>
                    <td className="p-2 font-medium whitespace-nowrap text-good">
                      {money(d.flipProfitCents)}
                    </td>
                    <td className="hidden p-2 text-good md:table-cell">
                      {Math.round((d.flipProfitCents / d.buyCents) * 100)}%
                    </td>
                    <td className="p-2 whitespace-nowrap">
                      <SteamCheck
                        name={d.marketHashName}
                        buyCents={d.buyCents}
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )
      ) : (
        <>
          <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {sort.sorted.slice(0, show).map((d, i) => (
              <li key={`${d.marketHashName}|${d.version}`} className="min-w-0">
                <DealCard
                  deal={d}
                  index={i % PAGE}
                  onOpen={() => setChart(d)}
                />
              </li>
            ))}
          </ul>
          {rows.length > show && (
            <button
              className="btn mx-auto block"
              onClick={() => setShow((n) => n + PAGE)}
            >
              Show more
            </button>
          )}
        </>
      )}

      {chart && (
        <DealDetail
          deal={chart}
          market={market}
          onClose={() => setChart(null)}
        />
      )}
    </div>
  );
}

const dealName = (d: Deal) =>
  `${d.marketHashName}${d.version ? ` (${d.version})` : ""}`;

export function DealCard({
  deal: d,
  index,
  onOpen,
}: {
  deal: Deal;
  index: number;
  onOpen: () => void;
}) {
  const { money } = useMoney();
  return (
    <button
      onClick={onOpen}
      className="panel rise lift relative flex h-full w-full flex-col gap-2 p-4 text-left focus-visible:outline-2 focus-visible:outline-accent"
      style={{ "--i": index } as React.CSSProperties}
    >
      <span className="num absolute top-3 right-3 z-1 rounded-lg bg-good/15 px-2 text-good">
        -{Math.round(d.discount * 100)}%
      </span>
      {d.image && (
        <SkinImage
          src={d.image}
          glow={RARITY_COLORS[d.rarity ?? ""]}
          className="mx-auto h-24"
        />
      )}
      <span className="block w-full text-sm font-medium">
        <SkinName name={dealName(d)} rarity={d.rarity} />
        <TrendBadge trend={d.trend} />
      </span>
      <span className="mt-auto flex w-full items-end justify-between gap-2">
        <span>
          <span className="num block text-2xl leading-none text-good">
            +{money(d.flipProfitCents)}
          </span>
          <span className="text-xs text-muted">profit after fees</span>
        </span>
        <span className="text-right text-sm">
          <span className="block">
            Buy for <strong className="num">{money(d.buyCents)}</strong>
          </span>
          <span className="block text-muted">
            Usually <strong className="num">{money(d.usualCents)}</strong>
          </span>
        </span>
      </span>
      <span className="text-xs text-muted">
        {d.volume30d} sold in the last 30 days
      </span>
    </button>
  );
}

export function DealDetail({
  deal: d,
  market,
  onClose,
}: {
  deal: Deal;
  market: MarketplaceId;
  onClose: () => void;
}) {
  const { money } = useMoney();
  // If the price never comes back, reselling at today's price still costs the fee.
  const lossCents = d.buyCents - MARKETPLACES[market].net(d.buyCents);
  return (
    <Modal
      onClose={onClose}
      title={<SkinName name={dealName(d)} rarity={d.rarity} />}
    >
      <section className="mb-5 flex flex-wrap items-center gap-x-8 gap-y-3 rounded-2xl border border-line bg-bg p-4">
        <div>
          <div className="num text-4xl leading-none text-good">
            +{money(d.flipProfitCents)}
          </div>
          <div className="mt-1 text-sm text-muted">
            if it sells at the usual price on {MARKETPLACES[market].label}
          </div>
        </div>
        <div className="min-w-56 flex-1 text-sm">
          <p>
            Buy for <strong className="num">{money(d.buyCents)}</strong>,
            usually <strong className="num">{money(d.usualCents)}</strong>.
          </p>
          <p className="mt-1 text-bad">
            If the price stays where it is, you lose about {money(lossCents)} in
            fees. If it drops more, you lose more.
          </p>
          <p className="mt-1 text-muted">
            A bought skin has a <Term k="hold">trade lock</Term>, so the price
            can move before you can sell.
          </p>
        </div>
        <a
          className="btn-primary"
          href={`https://skinport.com/market?search=${encodeURIComponent(d.marketHashName)}`}
          target="_blank"
          rel="noreferrer"
        >
          Open on Skinport
        </a>
      </section>
      <PriceHistory name={d.marketHashName} version={d.version} />
      <div className="mt-4">
        <AskAi topic="deal" data={d} />
      </div>
    </Modal>
  );
}

/** Looks up the Steam price for one item on click (Steam limits how often we can ask). */
function SteamCheck({ name, buyCents }: { name: string; buyCents: number }) {
  const { money } = useMoney();
  const [state, setState] = useState<{
    loading?: boolean;
    error?: string;
    price?: SteamPrice;
  } | null>(null);

  async function check() {
    setState({ loading: true });
    try {
      const res = await fetch(
        `/api/steam-price?name=${encodeURIComponent(name)}`,
      );
      const json = (await res.json()) as SteamPrice & { error?: string };
      if (!res.ok) throw new Error(json.error ?? "Steam didn't answer.");
      setState({ price: json });
    } catch (err) {
      setState({
        error: err instanceof Error ? err.message : "Steam didn't answer.",
      });
    }
  }

  if (!state)
    return (
      <button
        className="text-accent underline"
        onClick={(e) => {
          e.stopPropagation();
          void check();
        }}
      >
        Check
      </button>
    );
  if (state.loading) return <span className="text-muted">...</span>;
  if (state.error || !state.price)
    return <span className="text-bad">{state.error}</span>;
  const lowest = state.price.lowestCents;
  if (lowest == null) return <span className="text-muted">Not listed</span>;
  // Undercut the lowest Steam listing by a cent, then Steam takes its fees.
  const profit = steamNet(lowest - 1) - buyCents;
  return (
    <span title={`${state.price.volume24h} sold on Steam in 24 h`}>
      {money(lowest)}{" "}
      <span className={profit > 0 ? "text-good" : "text-bad"}>
        ({profit > 0 ? "+" : ""}
        {money(profit)} on Steam)
      </span>
    </span>
  );
}
