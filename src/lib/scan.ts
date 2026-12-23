import type { DatabaseSync } from "node:sqlite";
import { getMeta } from "./db";
import { MARKETPLACE_IDS, MARKETPLACES, type MarketplaceId } from "./fees";
import { findContracts, type FoundContract } from "./finder";
import { riskNotes } from "./risk";
import { contractTimeline, type ContractTimeline } from "./timeline";
import { getSettings } from "./tracker";
import type { Outcome, Tier } from "./tradeup";
import { loadTierData } from "./tradeup-data";

export type ScanOutcome = Outcome & { volume30d: number };
export type ScanContract = Omit<FoundContract, "result"> & {
  tier: Tier;
  market: MarketplaceId;
  stattrak: boolean;
  timeline: ContractTimeline;
  risky: boolean;
  /** Expected back before any fee, and after each marketplace's fee. */
  grossEvCents: number;
  evByMarket: Record<MarketplaceId, number>;
  bestCents: number;
  worstCents: number;
  result: Omit<FoundContract["result"], "outcomes"> & {
    outcomes: ScanOutcome[];
  };
};

export type ScanOptions = {
  tier: Tier;
  market: MarketplaceId;
  stattrak?: boolean;
  budgetCents?: number;
  minBudgetCents?: number;
  hideRisky?: boolean;
  useOwned?: boolean;
};

// Same scan on the same prices gives the same answer: reuse it until prices or settings change.
const g = globalThis as unknown as {
  imbalanceScans?: Map<string, ScanContract[]>;
};
const scans = (g.imbalanceScans ??= new Map());

/** The most profitable contracts for one rarity. Takes 1 to 4 seconds, then cached. */
export function scanTier(db: DatabaseSync, o: ScanOptions): ScanContract[] {
  // Owned skins are inputs too, so what the user holds is part of the key.
  const owned = JSON.stringify(
    db
      .prepare(
        `SELECT COUNT(*) n, MAX(id) id, SUM(status = 'holding') h, SUM(tradable_at) t, TOTAL(id * (pattern + 1)) p,
                (SELECT COUNT(*) FROM pattern_sales) s FROM holdings`,
      )
      .get(),
  );
  const key = `${JSON.stringify(o)}|${getMeta(db, "skinport_synced_at")}|${getMeta(db, "catalog_synced_at")}|${getMeta(db, "settings")}|${owned}`;
  const cached = scans.get(key);
  if (cached) return cached;

  const { holdDays } = getSettings(db);
  const data = loadTierData(
    db,
    o.tier,
    o.stattrak ? "stattrak" : "normal",
    o.useOwned ?? true,
  );
  const withVolume = (c: FoundContract) =>
    c.result.outcomes.map((x) => ({
      ...x,
      volume30d: data.volume30d(x.skin, x.wear),
    }));
  const isRisky = (c: FoundContract) =>
    riskNotes(withVolume(c), c.result.evCents).length > 0;

  const contracts = findContracts(data.options, data.outcomes, data.price, {
    tier: o.tier,
    market: MARKETPLACES[o.market],
    budgetCents: o.budgetCents,
    minBudgetCents: o.minBudgetCents,
    // Risk is checked inside the finder, so safe contracts aren't crowded out of the limit.
    accept: o.hideRisky ? (c) => !isRisky(c) : undefined,
    limit: 150,
  }).map((c): ScanContract => {
    const outcomes = withVolume(c);
    const evAfter = (net: (p: number) => number) =>
      Math.round(
        outcomes.reduce(
          (s, x) => s + x.probability * net(x.priceCents ?? 0),
          0,
        ),
      );
    const nets = outcomes.map((x) => x.netCents);
    return {
      ...c,
      tier: o.tier,
      market: o.market,
      stattrak: o.stattrak ?? false,
      risky: isRisky(c),
      timeline: contractTimeline(holdDays, outcomes),
      grossEvCents: evAfter((x) => x),
      evByMarket: Object.fromEntries(
        MARKETPLACE_IDS.map((id) => [id, evAfter(MARKETPLACES[id].net)]),
      ) as Record<MarketplaceId, number>,
      bestCents: Math.max(...nets),
      worstCents: Math.min(...nets),
      result: { ...c.result, outcomes },
    };
  });
  if (scans.size > 30) scans.clear();
  scans.set(key, contracts);
  return contracts;
}
