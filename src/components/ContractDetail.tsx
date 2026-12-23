"use client";

import { useState } from "react";
import type { ScanContract, ScanOutcome } from "@/lib/scan";
import { nextTier } from "@/lib/tradeup";
import { MARKETPLACES } from "@/lib/fees";
import { pct } from "@/lib/format";
import { riskNotes, THIN_MARKET } from "@/lib/risk";
import { RARITY_COLORS, readable } from "@/lib/rarity";
import { useMoney } from "./Money";
import { AskAi } from "./AskAi";
import { FloatBadges } from "./FloatBadges";
import { Modal, SkinImage, Stat } from "./ui";

const tone = (cents: number) => (cents >= 0 ? "text-good" : "text-bad");

type OutcomeSort = "profit" | "chance" | "price";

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
  const risks = riskNotes(c.result.outcomes, c.result.evCents);
  const cost = c.result.costCents;
  const outTier = nextTier(tier);
  const n = c.inputs.reduce((s, i) => s + i.count, 0);
  const avgFloat =
    c.inputs.reduce((s, i) => s + i.option.float * i.count, 0) / n;
  // No-fee versions of the headline numbers, to show what fees cost you.
  const oddsNoFee = c.result.outcomes
    .filter((o) => (o.priceCents ?? 0) > cost)
    .reduce((s, o) => s + o.probability, 0);
  const roi = (ev: number) => `${((ev / cost) * 100).toFixed(1)}%`;
  const outcomes = [...c.result.outcomes].sort((a, b) =>
    order === "chance"
      ? b.probability - a.probability
      : order === "price"
        ? (b.priceCents ?? 0) - (a.priceCents ?? 0)
        : b.netCents - a.netCents,
  );

  return (
    <Modal
      size="xl"
      onClose={onClose}
      title="Trade-up contract"
      subtitle={
        <>
          {n} {tier} skins in, one{" "}
          <span style={{ color: readable(RARITY_COLORS[outTier]) }}>
            {outTier === "Rare" ? "knife or glove" : outTier}
          </span>{" "}
          out. Selling on {MARKETPLACES[market].label}.
        </>
      }
    >
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-8">
        <Stat label="Avg float">
          <span className="font-mono">{avgFloat.toFixed(4)}</span>
          <div className="text-xs font-normal text-muted">
            {(c.result.avgNormFloat * 100).toFixed(1)}% of range
          </div>
        </Stat>
        <Stat label="Cost" tone="bad">
          {money(cost)}
        </Stat>
        <Stat label="Expected back" tone="accent">
          {money(c.result.evCents)}
          <div className="text-xs font-normal text-muted">
            {money(c.grossEvCents)} no fee
          </div>
        </Stat>
        <Stat
          label="Profitability"
          tone={c.result.profitCents >= 0 ? "good" : "bad"}
        >
          {roi(c.result.evCents)}
          <div className="text-xs font-normal text-muted">
            {roi(c.grossEvCents)} no fee
          </div>
        </Stat>
        <Stat
          label="Profit / trade"
          tone={c.result.profitCents >= 0 ? "good" : "bad"}
        >
          <span className={tone(c.result.profitCents)}>
            {money(c.result.profitCents)}
          </span>
          <div className="text-xs font-normal text-muted">
            {money(c.grossEvCents - cost)} no fee
          </div>
        </Stat>
        <Stat label="Odds to profit">
          {pct(c.result.oddsToProfit)}
          <div className="text-xs font-normal text-muted">
            {pct(oddsNoFee)} no fee
          </div>
        </Stat>
        <Stat label="Best item" tone="good">
          {money(c.bestCents)}
        </Stat>
        <Stat label="Worst item" tone="bad">
          {money(c.worstCents)}
        </Stat>
      </div>

      <p className="mt-3 text-sm">
        Takes about <strong>{Math.ceil(c.timeline.totalDays)} days</strong>: a{" "}
        {c.timeline.holdDays}-day trade hold before you can sell what you get
        (change it under My skins), then about {Math.ceil(c.timeline.sellDays)}{" "}
        days to sell it at the usual price.
      </p>
      {risks.length > 0 && (
        <ul className="mt-2 list-disc pl-5 text-sm text-bad">
          {risks.map((r) => (
            <li key={r}>{r}</li>
          ))}
        </ul>
      )}

      <div className="mt-5 flex flex-wrap items-end justify-between gap-2">
        <h3 className="font-semibold">
          Outcomes{" "}
          <span className="text-sm font-normal text-muted">
            ({outcomes.length}, green pays more than the cost after fees)
          </span>
        </h3>
        <label className="flex items-center gap-2 text-sm">
          <span className="text-muted">Sort</span>
          <select
            className="input"
            value={order}
            onChange={(e) => setOrder(e.target.value as OutcomeSort)}
          >
            <option value="profit">Profit: best first</option>
            <option value="chance">Chance: highest first</option>
            <option value="price">Price: highest first</option>
          </select>
        </label>
      </div>
      <ul className="mt-2 grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
        {outcomes.map((o) => (
          <OutcomeCard
            key={o.skin.id + (o.skin.phase ?? "")}
            o={o}
            cost={cost}
            color={RARITY_COLORS[outTier]}
          />
        ))}
      </ul>

      <h3 className="mt-6 mb-2 font-semibold">
        Inputs{" "}
        <span className="text-sm font-normal text-muted">(buy these)</span>
      </h3>
      <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
        {c.inputs.map((i) => (
          <li
            key={i.option.marketHashName}
            className="relative flex flex-col rounded-lg border border-line bg-bg p-2 text-sm"
            style={{ borderTop: `3px solid ${RARITY_COLORS[tier]}` }}
          >
            <span className="absolute top-1.5 right-2 rounded bg-panel px-1.5 font-mono text-xs font-semibold">
              {i.count}x
            </span>
            <span className="truncate pr-8 text-xs text-muted">
              {i.option.skinName.split(" | ")[0]}
            </span>
            <span
              className="truncate font-medium"
              style={{ color: readable(RARITY_COLORS[tier]) }}
            >
              {i.option.skinName.split(" | ")[1] ?? i.option.skinName}
            </span>
            {i.option.image && (
              <SkinImage
                src={i.option.image}
                glow={RARITY_COLORS[tier]}
                className="mx-auto my-1 h-16"
              />
            )}
            <span className="text-center text-xs text-muted">
              {i.option.wear}
            </span>
            <span className="text-center font-semibold">
              {money(i.option.costCents)}{" "}
              <span className="text-xs font-normal text-muted">each</span>
            </span>
            <span className="mt-1 text-center text-xs text-muted">
              Float up to {i.option.float.toFixed(3)}
              {i.option.owned ? " (yours)" : `, ${i.option.quantity} listed`}
            </span>
            {!i.option.owned && (
              <a
                className="mt-1 text-center text-xs text-accent hover:underline"
                href={`https://skinport.com/market?search=${encodeURIComponent(i.option.marketHashName)}`}
                target="_blank"
                rel="noreferrer"
              >
                Buy on Skinport
              </a>
            )}
          </li>
        ))}
      </ul>

      <div className="mt-6">
        <AskAi topic="contract" data={contractForAi(c, risks)} />
      </div>
    </Modal>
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
            {money(profit)} <span className="text-muted">fees</span>
          </div>
          <div className={tone(profitNoFee)} title="Profit before any fee">
            {profitNoFee >= 0 ? "+" : ""}
            {money(profitNoFee)} <span className="text-muted">no fee</span>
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
