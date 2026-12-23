"use client";

import type { ScanContract } from "@/lib/scan";
import { otherPct, pct } from "@/lib/format";
import { RARITY_COLORS } from "@/lib/rarity";
import { nextTier } from "@/lib/tradeup";
import { useMoney } from "./Money";
import { CountUp } from "./CountUp";
import { SkinImage, SkinName } from "./ui";

/** What the worst result means in plain words. */
export function worstText(
  c: ScanContract,
  money: (cents: number) => string,
): string {
  const diff = c.worstCents - c.result.costCents;
  if (diff > 0) return `Even the worst item makes ${money(diff)}`;
  if (diff === 0) return "The worst item gets your money back";
  return `Worst case: you lose ${money(-diff)}`;
}

/** Green is the chance to make money, red the chance to lose some. */
export function ChanceBar({ chance }: { chance: number }) {
  return (
    <span className="block">
      <span
        aria-hidden
        className="flex h-2 gap-0.5 overflow-hidden rounded-full"
      >
        <span className="bg-good" style={{ width: `${chance * 100}%` }} />
        <span className="flex-1 bg-bad/70" />
      </span>
      <span className="mt-1 flex justify-between text-xs">
        <span className="text-good">{pct(chance)} chance to profit</span>
        {chance < 1 && (
          <span className="text-bad">{otherPct(chance)} to lose money</span>
        )}
      </span>
    </span>
  );
}

/** One trade-up in plain numbers. `big` is the single best pick on Home. */
export function ContractCard({
  contract: c,
  onOpen,
  index = 0,
  big = false,
}: {
  contract: ScanContract;
  onOpen: () => void;
  index?: number;
  big?: boolean;
}) {
  const { money } = useMoney();
  const r = c.result;
  const best = r.outcomes.reduce((a, b) => (b.netCents > a.netCents ? b : a));
  const out = nextTier(c.tier);
  const count = c.inputs.reduce((s, i) => s + i.count, 0);
  const owned = c.inputs.some((i) => i.option.owned);
  return (
    <button
      onClick={onOpen}
      className={`panel rise lift flex h-full w-full flex-col text-left focus-visible:outline-2 focus-visible:outline-accent ${big ? "gap-4 p-5 sm:p-6" : "gap-3 p-4"}`}
      style={{ "--i": index } as React.CSSProperties}
    >
      <span className="flex w-full items-center gap-2">
        <span className="flex min-w-0 flex-1 flex-wrap gap-1">
          {c.inputs.map((i) => (
            <span
              key={i.option.marketHashName + (i.option.owned ? "own" : "")}
              className="relative"
            >
              {i.option.image && (
                <SkinImage
                  src={i.option.image}
                  glow={RARITY_COLORS[c.tier]}
                  className={big ? "h-20" : "h-13"}
                />
              )}
              <span className="num absolute right-0 bottom-0 rounded-md bg-bg/90 px-1 text-xs">
                {i.count}x
              </span>
            </span>
          ))}
        </span>
        <span aria-hidden className="text-xl text-muted">
          →
        </span>
        {best.skin.image && (
          <SkinImage
            src={best.skin.image}
            glow={RARITY_COLORS[out]}
            className={big ? "h-24 sm:h-28" : "h-16"}
          />
        )}
      </span>

      <span className="block w-full text-sm">
        <span className="block truncate font-medium">
          {[...new Set(c.inputs.map((i) => i.option.skinName))].map(
            (name, n) => (
              <span key={name}>
                {n > 0 && " + "}
                <SkinName name={name} rarity={c.tier} />
              </span>
            ),
          )}
        </span>
        <span className="block truncate text-xs text-muted">
          {count} skins in, best result{" "}
          <SkinName name={best.skin.name} rarity={out} />
        </span>
      </span>

      <span className="flex w-full items-end justify-between gap-3">
        <span>
          <span
            className={`num block leading-none ${big ? "text-5xl" : "text-3xl"} ${r.profitCents >= 0 ? "text-good" : "text-bad"}`}
          >
            {r.profitCents >= 0 && "+"}
            <CountUp value={r.profitCents} format={money} />
          </span>
          <span className="mt-1 block text-xs text-muted">
            average profit after fees
          </span>
        </span>
        <span className="text-right text-sm">
          <span className="block">
            Put in <strong className="num">{money(r.costCents)}</strong>
          </span>
          <span className="block text-muted">
            Get about <strong className="num">{money(r.evCents)}</strong>
          </span>
        </span>
      </span>

      <span className="mt-auto block w-full space-y-2">
        <ChanceBar chance={r.oddsToProfit} />
        <span className="flex flex-wrap justify-between gap-x-3 text-xs text-muted">
          <span className={c.worstCents < r.costCents ? "text-bad" : ""}>
            {worstText(c, money)}
          </span>
          <span>About {Math.ceil(c.timeline.totalDays)} days</span>
        </span>
        {(owned || c.risky) && (
          <span className="flex gap-2 text-xs font-medium">
            {owned && <span className="text-good">Uses skins you own</span>}
            {c.risky && (
              <span className="text-bad">Risky: may be hard to sell</span>
            )}
          </span>
        )}
      </span>
    </button>
  );
}

/** Placeholder with the same shape as a card. */
export const CardSkeleton = ({ big = false }: { big?: boolean }) => (
  <div
    aria-hidden
    className={`skeleton rounded-2xl border border-line ${big ? "h-80" : "h-72"}`}
  />
);
