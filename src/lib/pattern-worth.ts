import type { DatabaseSync } from "node:sqlite";
import { MARKETPLACES, type MarketplaceId } from "./fees";
import { patternScore } from "./pattern-data";
import { estimatePattern, patternKind, patternLabel } from "./patterns";
import { normalPrice, savedSales } from "./prices/csfloat-sales";
import { priceLookup } from "./tradeup-data";

export type PatternWorth = {
  /** "62% blue", or null when there is no data for it. */
  look: string | null;
  /** How many times the normal price similar ones sold for. Null when too few sold. */
  times: number | null;
  /** Worth clearly more than normal, or so rare that it may be. */
  special: boolean;
};

/** Judges a pattern from the sales already saved. Makes no requests. */
export function patternWorth(
  db: DatabaseSync,
  name: string,
  pattern: number | null,
): PatternWorth | null {
  const kind = patternKind(name);
  if (!kind || pattern == null) return null;
  const sales = savedSales(db, name);
  const s = patternScore(name, pattern);
  if (!s) {
    const tag = sales.find((x) => x.pattern === pattern && x.tag)?.tag ?? null;
    return { look: tag, times: null, special: tag != null };
  }
  const normal = normalPrice(sales);
  const e = normal ? estimatePattern(sales, kind, s.score, normal) : null;
  return {
    look: patternLabel(kind, s.score),
    times: e?.times ?? null,
    special: e ? e.times > 1.1 : s.betterThan >= 0.95,
  };
}

/** What a held skin gives after fees today, its pattern included. */
export function holdingWorth(db: DatabaseSync, marketId: MarketplaceId) {
  const lookup = priceLookup(db);
  const market = MARKETPLACES[marketId];
  return (h: {
    marketHashName: string;
    version: string;
    pattern: number | null;
  }) => {
    const { sellCents, volume30d } = lookup(h.marketHashName, h.version);
    const p = patternWorth(db, h.marketHashName, h.pattern);
    // Rare but without similar sales: no price beats a far too low one.
    const unknown = p?.special && p.times == null;
    const cents =
      sellCents == null || unknown
        ? null
        : p?.special
          ? Math.round(sellCents * p.times!)
          : sellCents;
    return {
      valueCents: cents == null ? null : market.net(cents),
      volume30d,
      look: p?.look ?? null,
      times: p?.times ?? null,
      special: p?.special ?? false,
    };
  };
}
