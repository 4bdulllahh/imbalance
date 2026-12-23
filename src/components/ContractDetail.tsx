"use client";

import { useState } from "react";
import type { ScanContract, ScanOutcome } from "@/lib/scan";
import { nextTier } from "@/lib/tradeup";
import { MARKETPLACE_IDS, MARKETPLACES } from "@/lib/fees";
import { DAY } from "@/lib/timeline";
import { pct } from "@/lib/format";
import { riskNotes, THIN_MARKET } from "@/lib/risk";
import { RARITY_COLORS, readable } from "@/lib/rarity";
import { useMoney } from "./Money";
import { Term } from "./Term";
import { AskAi } from "./AskAi";
import { FloatBadges } from "./FloatBadges";
import { PracticeRunner } from "./PracticeRunner";
import { ChanceBar, worstText } from "./ContractCard";
import { Field, Modal, numeric, SkinImage, SkinName, Stat } from "./ui";

const tone = (cents: number) => (cents >= 0 ? "text-good" : "text-bad");

type OutcomeSort = "profit" | "chance" | "price";

const day = (ms: number) =>
  new Date(ms).toLocaleDateString(undefined, {
    weekday: "long",
    month: "long",
    day: "numeric",
  });

export function ContractDetail({
  contract: c,
  onClose,
}: {
  contract: ScanContract;
  onClose: () => void;
}) {
  const { money } = useMoney();
  const { tier, market } = c;
  const [order, setOrder] = useState<OutcomeSort>("profit");
  const [practice, setPractice] = useState(false);
  const risks = riskNotes(c.result.outcomes, c.result.evCents);
  const cost = c.result.costCents;
  const profit = c.result.profitCents;
  const outTier = nextTier(tier);
  const outName = outTier === "Rare" ? "knife or pair of gloves" : outTier;
  const n = c.inputs.reduce((s, i) => s + i.count, 0);
  const avgFloat =
    c.inputs.reduce((s, i) => s + i.option.float * i.count, 0) / n;
  const toBuy = c.inputs.filter((i) => !i.option.owned);
  const buyCents = toBuy.reduce((s, i) => s + i.option.costCents * i.count, 0);
  const { holdDays, sellDays } = c.timeline;
  const outcomes = [...c.result.outcomes].sort((a, b) =>
    order === "chance"
      ? b.probability - a.probability
      : order === "price"
        ? (b.priceCents ?? 0) - (a.priceCents ?? 0)
        : b.netCents - a.netCents,
  );

  if (practice)
    return <PracticeRunner contract={c} onClose={() => setPractice(false)} />;
  return (
    <Modal
      size="xl"
      onClose={onClose}
      title="Your trade-up plan"
      subtitle={
        <>
          {n} {tier} skins in, one{" "}
          <span style={{ color: readable(RARITY_COLORS[outTier]) }}>
            {outName}
          </span>{" "}
          out.
        </>
      }
    >
      <section className="grid items-center gap-5 rounded-2xl border border-line bg-bg p-4 md:grid-cols-[auto_1fr] md:gap-8">
        <div>
          <div className={`num text-5xl leading-none ${tone(profit)}`}>
            {profit >= 0 && "+"}
            {money(profit)}
          </div>
          <div className="mt-1 text-sm text-muted">
            <Term k="average">average profit</Term> after{" "}
            {MARKETPLACES[market].label}&apos;s fee
          </div>
        </div>
        <div className="space-y-3">
          <p>
            Put in <strong className="num">{money(cost)}</strong> and get about{" "}
            <strong className="num">{money(c.result.evCents)}</strong> back.
            That is the average over many tries: one try gives you one item,
            worth from {money(c.worstCents)} to {money(c.bestCents)} after fees.
          </p>
          <ChanceBar chance={c.result.oddsToProfit} />
          <p className={c.worstCents < cost ? "text-sm text-bad" : "text-sm"}>
            {worstText(c, money)}.
          </p>
          {toBuy.length === c.inputs.length && (
            <button className="btn" onClick={() => setPractice(true)}>
              Try it with fake money first
            </button>
          )}
        </div>
      </section>

      {risks.length > 0 && (
        <div className="mt-3 rounded-2xl border border-bad p-3 text-sm">
          <strong>Be careful with this one</strong>
          <ul className="mt-1 list-disc pl-5">
            {risks.map((r) => (
              <li key={r}>{r}</li>
            ))}
          </ul>
        </div>
      )}

      <h3 className="mt-6 text-lg font-semibold">What to do</h3>
      <ol className="mt-3 space-y-6">
        <Step n={1} title={toBuy.length ? "Buy these skins" : "Use your skins"}>
          <p className="text-sm text-muted">
            {toBuy.length ? (
              <>
                Any listing in the <Term k="wear">wear</Term> shown works. A
                lower <Term k="float">float</Term> only makes it better. Check
                that the price is still the same before you pay.
              </>
            ) : (
              "You already own everything this needs."
            )}
          </p>
          <ul className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
            {c.inputs.map((i) => (
              <li
                key={i.option.marketHashName + (i.option.owned ? "own" : "")}
                className="relative flex flex-col rounded-xl border border-line bg-bg p-3 text-sm"
              >
                <span className="num absolute top-2 right-2 rounded-lg bg-accent/15 px-2 text-accent">
                  {i.count}x
                </span>
                {i.option.image && (
                  <SkinImage
                    src={i.option.image}
                    glow={RARITY_COLORS[tier]}
                    className="mx-auto h-20"
                  />
                )}
                <SkinName
                  name={i.option.skinName}
                  rarity={tier}
                  className="mt-1 font-medium"
                />
                <span className="text-xs text-muted">
                  {i.option.wear}, float up to {i.option.float.toFixed(3)}
                </span>
                <span className="mt-1">
                  <strong className="num">{money(i.option.costCents)}</strong>{" "}
                  <span className="text-xs text-muted">each</span>
                </span>
                {i.option.owned ? (
                  <span className="mt-auto pt-2 text-xs font-medium text-good">
                    You own these
                  </span>
                ) : (
                  <>
                    <span className="mb-2 text-xs text-muted">
                      {i.option.quantity} for sale
                    </span>
                    <a
                      className="btn-primary mt-auto text-center"
                      href={`https://skinport.com/market?search=${encodeURIComponent(i.option.marketHashName)}`}
                      target="_blank"
                      rel="noreferrer"
                    >
                      Open on Skinport
                    </a>
                  </>
                )}
              </li>
            ))}
          </ul>
        </Step>
        {toBuy.length > 0 && (
          <Step n={2} title="Tell Imbalance you bought them">
            <LogPurchase inputs={toBuy} holdDays={holdDays} />
          </Step>
        )}
        <Step n={toBuy.length ? 3 : 2} title="Do the trade-up in CS2">
          <p className="text-sm text-muted">
            {holdDays > 0 && toBuy.length > 0 && (
              <>
                Skins that reach you by trade are{" "}
                <Term k="hold">locked for {holdDays} days</Term>, so wait until
                then.{" "}
              </>
            )}
            In CS2, open your inventory, right-click one of the skins and pick
            the trade up contract. Add all {n} skins and confirm. This
            can&apos;t be undone.
          </p>
        </Step>
        <Step n={toBuy.length ? 4 : 3} title="Sell what you get">
          <p className="text-sm text-muted">
            Record the result under My skins, then sell it on{" "}
            {MARKETPLACES[market].label}. At the usual price that takes about{" "}
            {Math.ceil(sellDays)} {Math.ceil(sellDays) === 1 ? "day" : "days"}.
          </p>
        </Step>
      </ol>

      <div className="mt-8 flex flex-wrap items-end justify-between gap-2">
        <h3 className="text-lg font-semibold">
          What you can get{" "}
          <span className="text-sm font-normal text-muted">
            (green makes money, red loses money)
          </span>
        </h3>
        <label className="flex items-center gap-2 text-sm">
          <span className="text-muted">Show first</span>
          <select
            className="input"
            value={order}
            onChange={(e) => setOrder(e.target.value as OutcomeSort)}
          >
            <option value="profit">Highest profit</option>
            <option value="chance">Most likely</option>
            <option value="price">Highest price</option>
          </select>
        </label>
      </div>
      <ul className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
        {outcomes.map((o) => (
          <OutcomeCard
            key={o.skin.id + (o.skin.phase ?? "")}
            o={o}
            cost={cost}
            color={RARITY_COLORS[outTier]}
          />
        ))}
      </ul>

      <details className="mt-6">
        <summary className="cursor-pointer text-sm text-muted hover:text-text">
          All the numbers
        </summary>
        <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
          <Stat label="Average float">
            {avgFloat.toFixed(4)}
            <div className="text-xs font-normal text-muted">
              {(c.result.avgNormFloat * 100).toFixed(1)}% of range
            </div>
          </Stat>
          <Stat label="Return">
            {((c.result.evCents / cost) * 100).toFixed(1)}%
            <div className="text-xs font-normal text-muted">
              {((c.grossEvCents / cost) * 100).toFixed(1)}% without fees
            </div>
          </Stat>
          <Stat label="Profit without fees">
            {money(c.grossEvCents - cost)}
          </Stat>
          <Stat label="Cost to buy now">{money(buyCents)}</Stat>
          {MARKETPLACE_IDS.map((id) => (
            <Stat key={id} label={`Back on ${MARKETPLACES[id].label}`}>
              {money(c.evByMarket[id])}
            </Stat>
          ))}
          <Stat label="Days in total">
            {Math.ceil(c.timeline.totalDays)}
            <div className="text-xs font-normal text-muted">
              {holdDays} locked, {Math.ceil(sellDays)} to sell
            </div>
          </Stat>
        </div>
      </details>

      <div className="mt-6">
        <AskAi topic="contract" data={contractForAi(c, risks)} />
      </div>
    </Modal>
  );
}

function Step({
  n,
  title,
  children,
}: {
  n: number;
  title: string;
  children: React.ReactNode;
}) {
  return (
    <li className="grid grid-cols-[auto_minmax(0,1fr)] gap-3">
      <span
        aria-hidden
        className="num grid size-8 place-items-center rounded-full bg-accent/15 text-accent"
      >
        {n}
      </span>
      <div>
        <h4 className="pt-1 font-semibold">{title}</h4>
        <div className="mt-1">{children}</div>
      </div>
    </li>
  );
}

/** Saves the shopping list under My skins, at the prices the user really paid. */
function LogPurchase({
  inputs,
  holdDays,
}: {
  inputs: ScanContract["inputs"];
  holdDays: number;
}) {
  const { currency, rates } = useMoney();
  const rate = rates[currency] ?? 1;
  const [open, setOpen] = useState(false);
  const [paid, setPaid] = useState<Record<string, string>>({});
  const [state, setState] = useState<{
    busy?: boolean;
    error?: string;
    unlocksAt?: number;
  }>({});
  const priceOf = (i: ScanContract["inputs"][number]) =>
    paid[i.option.marketHashName] ??
    ((i.option.costCents / 100) * rate).toFixed(2);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setState({ busy: true });
    const boughtAt = Date.now();
    try {
      const res = await fetch("/api/tracker", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "buyMany",
          items: inputs.flatMap((i) =>
            Array.from({ length: i.count }, () => ({
              marketHashName: i.option.marketHashName,
              costCents: Math.round((Number(priceOf(i)) / rate) * 100),
              boughtAt,
              source: "skinport",
            })),
          ),
        }),
      });
      const json = (await res.json()) as { error?: string };
      if (!res.ok) throw new Error(json.error ?? "Could not save. Try again.");
      setState({ unlocksAt: boughtAt + holdDays * DAY });
    } catch (err) {
      setState({
        error:
          err instanceof Error && !(err instanceof TypeError)
            ? err.message
            : "Could not save. Is Imbalance still running?",
      });
    }
  }

  if (state.unlocksAt)
    return (
      <p role="status" className="rise text-sm">
        <strong className="text-good">Saved under My skins.</strong>{" "}
        {holdDays > 0 ? (
          <>
            Come back on <strong>{day(state.unlocksAt)}</strong>, when they
            unlock.
          </>
        ) : (
          "You can do the trade-up now."
        )}
      </p>
    );
  if (!open)
    return (
      <>
        <p className="mb-2 text-sm text-muted">
          It then tracks their value and tells you when to come back.
        </p>
        <button className="btn" onClick={() => setOpen(true)}>
          I bought these
        </button>
      </>
    );
  return (
    <form onSubmit={(e) => void save(e)} className="rise space-y-3">
      <p className="text-sm text-muted">What did you pay for each?</p>
      <div className="flex flex-wrap items-end gap-3">
        {inputs.map((i) => (
          <Field
            key={i.option.marketHashName}
            label={`${i.count}x ${i.option.skinName} (${currency})`}
          >
            <input
              className="input w-40"
              inputMode="decimal"
              required
              value={priceOf(i)}
              onChange={(e) =>
                setPaid({
                  ...paid,
                  [i.option.marketHashName]: numeric(e.target.value),
                })
              }
            />
          </Field>
        ))}
        <button className="btn-primary" disabled={state.busy}>
          {state.busy ? "Saving..." : "Save to My skins"}
        </button>
      </div>
      {state.error && (
        <p role="alert" className="text-sm text-bad">
          {state.error}
        </p>
      )}
    </form>
  );
}

function OutcomeCard({
  o,
  cost,
  color,
}: {
  o: ScanOutcome;
  cost: number;
  color: string;
}) {
  const { money } = useMoney();
  const profit = o.netCents - cost;
  const profitNoFee = (o.priceCents ?? 0) - cost;
  const [weapon, skin] = o.skin.name.includes(" | ")
    ? o.skin.name.split(" | ")
    : ["", o.skin.name];
  return (
    <li
      className={`flex flex-col overflow-hidden rounded-lg border-2 bg-bg text-sm ${profit > 0 ? "border-good/70" : "border-bad/60"}`}
    >
      <div className="px-2 pt-2 text-center">
        <div className="truncate text-xs text-muted">{weapon}</div>
        <div
          className="truncate font-medium"
          style={{ color: readable(color) }}
        >
          {skin}
          {o.skin.phase ? ` ${o.skin.phase}` : ""}
        </div>
      </div>
      {o.skin.image && (
        <SkinImage
          src={o.skin.image}
          glow={color}
          className="mx-auto my-1 h-16"
        />
      )}
      <div className="px-2 text-center text-xs text-muted">
        {o.wear ?? "No wear"}{" "}
        <span className="font-mono">{o.float.toFixed(4)}</span>
        <FloatBadges
          float={o.float}
          min={o.skin.minFloat}
          max={o.skin.maxFloat}
        />
      </div>
      <div className="px-2 pb-1 text-center text-base font-semibold">
        {money(o.priceCents)}
      </div>
      <div className="mt-auto grid grid-cols-[1fr_auto] border-t border-line text-xs">
        <div className="space-y-0.5 p-1.5">
          <div className={tone(profit)} title="Profit after the fee">
            {profit >= 0 ? "+" : ""}
            {money(profit)} <span className="text-muted">after fees</span>
          </div>
          <div className={tone(profitNoFee)} title="Profit before any fee">
            {profitNoFee >= 0 ? "+" : ""}
            {money(profitNoFee)} <span className="text-muted">before fees</span>
          </div>
        </div>
        <div className="flex items-center border-l border-line px-2 font-semibold text-accent">
          {pct(o.probability)}
        </div>
      </div>
      <div
        className={`border-t border-line px-2 py-1 text-center text-[11px] ${o.volume30d < THIN_MARKET ? "text-bad" : "text-muted"}`}
      >
        {o.volume30d} sold in 30 days
        {o.betterWear && (
          <span className="block text-muted">
            {o.betterWear.wear} under{" "}
            {(o.betterWear.maxAvgNorm * 100).toFixed(1)}%
          </span>
        )}
      </div>
    </li>
  );
}

/** The computed facts about a contract, compact, for the AI to comment on. */
function contractForAi(c: ScanContract, risks: string[]) {
  return {
    costCents: c.result.costCents,
    expectedValueAfterFeesCents: c.result.evCents,
    profitCents: c.result.profitCents,
    roiPercent: Math.round(c.result.roiPercent),
    chanceToProfit: c.result.oddsToProfit,
    days: c.timeline,
    warnings: risks,
    inputs: c.inputs.map((i) => ({
      count: i.count,
      item: i.option.marketHashName,
      eachCents: i.option.costCents,
      owned: Boolean(i.option.owned),
    })),
    outcomes: c.result.outcomes.map((o) => ({
      item: o.skin.name,
      wear: o.wear,
      float: Number(o.float.toFixed(4)),
      probability: Number(o.probability.toFixed(3)),
      sellCents: o.priceCents,
      afterFeeCents: o.netCents,
      sales30d: o.volume30d,
    })),
  };
}
