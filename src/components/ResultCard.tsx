"use client";

import { RARITY_COLORS } from "@/lib/rarity";
import { CountUp } from "./CountUp";
import { useMoney } from "./Money";
import { SkinImage, SkinName } from "./ui";

/** What came out of a trade-up and what it did to your money. */
export function ResultCard({
  item,
  image,
  rarity,
  wear,
  netCents,
  costCents,
  averageCents,
}: {
  item: string;
  image: string | null;
  rarity: string | null;
  wear?: string | null;
  /** Null when the item has no market price. */
  netCents: number | null;
  costCents: number;
  averageCents?: number;
}) {
  const { money } = useMoney();
  const profit = netCents == null ? null : netCents - costCents;
  return (
    <div className="result text-center" role="status">
      {image && (
        <SkinImage
          src={image}
          glow={RARITY_COLORS[rarity ?? ""] ?? RARITY_COLORS.Rare}
          className="result-art mx-auto h-40 sm:h-48"
        />
      )}
      <SkinName name={item} rarity={rarity} className="text-xl font-bold" />
      {wear && <div className="text-sm text-muted">{wear}</div>}
      {profit == null ? (
        <p className="mt-3">This item has no market price yet.</p>
      ) : (
        <>
          <div
            className={`num mt-3 text-5xl ${profit >= 0 ? "text-good" : "text-bad"}`}
          >
            {profit > 0 && "+"}
            <CountUp value={profit} format={money} />
          </div>
          <p className="mt-1 text-sm text-muted">
            You paid {money(costCents)} and it sells for {money(netCents)} after
            fees.
          </p>
        </>
      )}
      {averageCents != null && (
        <p className="mt-2 text-sm text-muted">
          The average for this trade-up is {averageCents > 0 && "+"}
          {money(averageCents)}. One try can land far from it.
        </p>
      )}
    </div>
  );
}
