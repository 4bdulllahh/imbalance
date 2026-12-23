import type { DatabaseSync } from "node:sqlite";
import { getMeta } from "./db";
import type { InputOption } from "./finder";
import { nextTier, type OutcomeSkin, type PriceFn, type Tier } from "./tradeup";
import { marketHashName, WEARS, type WearName } from "./wear";
import { patternWorth } from "./pattern-worth";
import { listHoldings } from "./tracker";

export type Variant = "normal" | "stattrak";

/**
 * "Limited Edition Item" skins from the Armory shop (e.g. Desert Eagle | Heat Treated). The
 * catalog lists them as one collection, but they don't come from a real one, and the
 * game doesn't take them in a trade-up (the owner checked in CS2, 2026-12-24). Counted in,
 * they look like free money.
 */
const NOT_LIMITED = " AND sc.collection_id NOT LIKE 'collection-set-xpshop-%'";

/**
 * Souvenir skins go in next to normal ones since Valve's update of 2026-05-22, and the result
 * is always a normal skin. Kept out of Covert (knife) trade-ups: the notes don't mention those.
 */
const inputVariants = (tier: Tier, variant: Variant, souvenir: number) =>
  variant === "normal" && souvenir && tier !== "Covert"
    ? (["normal", "souvenir"] as const)
    : ([variant] as const);

/** Names of skins that only exist as Limited Edition Items, so no trade-up takes them. */
export function limitedSkins(db: DatabaseSync): Set<string> {
  const rows = db
    .prepare(
      `SELECT s.name FROM skins s JOIN skin_collections sc ON sc.skin_id = s.id
       GROUP BY s.name
       HAVING MIN(sc.collection_id LIKE 'collection-set-xpshop-%') = 1`,
    )
    .all() as { name: string }[];
  return new Set(rows.map((r) => r.name));
}

type PriceRow = {
  market_hash_name: string;
  version: string;
  min_cents: number | null;
  quantity: number;
  median_7d: number | null;
  volume_7d: number | null;
  median_30d: number | null;
  volume_30d: number | null;
  median_90d: number | null;
  volume_90d: number | null;
};

type Prices = Map<string, PriceRow>;
let loaded: { db: DatabaseSync; at: string; prices: Prices } | null = null;

/** Skinport prices keyed by "name|version". Kept until the next price update. */
function loadPrices(db: DatabaseSync): Prices {
  const at = getMeta(db, "skinport_synced_at");
  if (at && loaded?.db === db && loaded.at === at) return loaded.prices;
  const rows = db
    .prepare(
      `SELECT p.market_hash_name, p.version, p.min_cents, p.quantity, h.median_7d, h.volume_7d,
              h.median_30d, h.volume_30d, h.median_90d, h.volume_90d
       FROM prices p LEFT JOIN price_history h
         ON h.market_hash_name = p.market_hash_name AND h.source = p.source AND h.version = p.version
       WHERE p.source = 'skinport'`,
    )
    .all() as PriceRow[];
  const prices = new Map(
    rows.map((r) => [`${r.market_hash_name}|${r.version}`, r]),
  );
  if (at) loaded = { db, at, prices };
  return prices;
}

/**
 * What a skin really sells for: the most recent sales median with at least 3 sales
 * (7, then 30, then 90 days), otherwise the lowest listing. Sales beat hopeful listings.
 */
export function sellPrice(r: PriceRow | undefined): number | null {
  if (!r) return null;
  if (r.median_7d != null && (r.volume_7d ?? 0) >= 3) return r.median_7d;
  if (r.median_30d != null && (r.volume_30d ?? 0) >= 3) return r.median_30d;
  if (r.median_90d != null && (r.volume_90d ?? 0) >= 3) return r.median_90d;
  return r.min_cents;
}

type SkinRow = {
  id: string;
  name: string;
  image: string | null;
  min_float: number | null;
  max_float: number | null;
  wears: string;
  collection_id: string;
  souvenir: number;
};

/** Everything the finder needs for one tier: input options, outcome pools and a price lookup. */
export function loadTierData(
  db: DatabaseSync,
  tier: Tier,
  variant: Variant,
  includeOwned = false,
) {
  const prices = loadPrices(db);
  const st = variant === "stattrak" ? " AND s.stattrak = 1" : "";
  const next = nextTier(tier);

  const outcomes = new Map<string, OutcomeSkin[]>();
  const addOutcome = (o: OutcomeSkin) => {
    const list = outcomes.get(o.collectionId) ?? [];
    list.push(o);
    outcomes.set(o.collectionId, list);
  };
  if (next === "Rare") {
    const rows = db
      .prepare(
        `SELECT r.collection_id, r.skin_id, r.name, r.phase, COALESCE(r.image, s.image) image,
                s.min_float, s.max_float, s.wears
         FROM rare_pool r LEFT JOIN skins s ON s.id = r.skin_id`,
      )
      .all() as {
      collection_id: string;
      skin_id: string;
      name: string;
      phase: string;
      image: string | null;
      min_float: number | null;
      max_float: number | null;
      wears: string | null;
    }[];
    for (const r of rows) {
      const hasWear = r.wears != null && JSON.parse(r.wears).length > 0;
      addOutcome({
        id: r.phase ? `${r.skin_id}|${r.phase}` : r.skin_id,
        name: r.name,
        collectionId: r.collection_id,
        minFloat: r.min_float ?? 0,
        maxFloat: r.max_float ?? 1,
        hasWear,
        phase: r.phase || undefined,
        image: r.image,
      });
    }
  } else {
    const rows = db
      .prepare(
        `SELECT s.id, s.name, s.image, s.min_float, s.max_float, s.wears, s.souvenir, sc.collection_id
         FROM skins s JOIN skin_collections sc ON sc.skin_id = s.id
         WHERE s.rarity_name = ?${st}${NOT_LIMITED}`,
      )
      .all(next) as SkinRow[];
    for (const r of rows) {
      addOutcome({
        id: r.id,
        name: r.name,
        collectionId: r.collection_id,
        minFloat: r.min_float ?? 0,
        maxFloat: r.max_float ?? 1,
        hasWear: JSON.parse(r.wears).length > 0,
        image: r.image,
      });
    }
  }

  // A scan asks for the same few hundred prices hundreds of thousands of times, so keep the
  // answers instead of building the market name each time.
  type Row = PriceRow & { sellCents: number | null };
  const rows = new Map<OutcomeSkin, Map<WearName | null, Row | undefined>>();
  const priceRow = (skin: OutcomeSkin, wear: WearName | null) => {
    let byWear = rows.get(skin);
    if (!byWear) rows.set(skin, (byWear = new Map()));
    if (!byWear.has(wear)) {
      const r = prices.get(
        `${marketHashName(skin.name, wear, variant)}|${skin.phase ?? ""}`,
      );
      byWear.set(wear, r && { ...r, sellCents: sellPrice(r) });
    }
    return byWear.get(wear);
  };
  const price: PriceFn = (skin, wear) =>
    priceRow(skin, wear)?.sellCents ?? null;
  /** Sales in the last 30 days: low numbers mean the price may be fake or hard to sell at. */
  const volume30d = (skin: OutcomeSkin, wear: WearName | null) =>
    priceRow(skin, wear)?.volume_30d ?? 0;

  const inputRows = db
    .prepare(
      `SELECT s.id, s.name, s.image, s.min_float, s.max_float, s.wears, s.souvenir, sc.collection_id
       FROM skins s JOIN skin_collections sc ON sc.skin_id = s.id
       WHERE s.rarity_name = ?${st}${NOT_LIMITED}`,
    )
    .all(tier) as SkinRow[];
  const options: InputOption[] = [];
  for (const r of inputRows) {
    if (
      !outcomes.has(r.collection_id) ||
      r.min_float == null ||
      r.max_float == null
    )
      continue;
    const variants = inputVariants(tier, variant, r.souvenir);
    for (const [wear, v] of wearsOf(r, variants)) {
      const name = marketHashName(r.name, wear, v);
      const p = prices.get(`${name}|`);
      if (!p || p.min_cents == null || p.quantity === 0) continue;
      const w = WEARS.findIndex((x) => x.name === wear);
      // Worst float inside this wear for this skin (wear upper bounds are exclusive).
      const worst = Math.min(r.max_float, WEARS[w].max - 1e-6);
      options.push({
        skinId: r.id,
        skinName: v === "souvenir" ? `Souvenir ${r.name}` : r.name,
        image: r.image,
        collectionId: r.collection_id,
        wear,
        marketHashName: name,
        float: Math.max(r.min_float, worst),
        minFloat: r.min_float,
        maxFloat: r.max_float,
        costCents: p.min_cents,
        quantity: p.quantity,
      });
    }
  }

  const owned = includeOwned
    ? ownedOptions(db, tier, inputRows, variant, prices)
    : [];
  return {
    options: [...cheapestPerCollectionWear(options), ...owned],
    outcomes,
    price,
    volume30d,
  };
}

const wearsOf = <V>(r: SkinRow, variants: readonly V[]) =>
  (JSON.parse(r.wears) as WearName[]).flatMap((wear) =>
    variants.map((v) => [wear, v] as const),
  );

/** Keeps only the cheapest skin per collection and wear: the others never win. */
function cheapestPerCollectionWear(options: InputOption[]): InputOption[] {
  const best = new Map<string, InputOption>();
  for (const o of options) {
    const k = `${o.collectionId}|${o.wear}`;
    const cur = best.get(k);
    if (!cur || o.costCents < cur.costCents) best.set(k, o);
  }
  return [...best.values()];
}

/**
 * Skins the user holds (tracker) as finder options, grouped by market name. They count at
 * today's market price, since using them means not selling them.
 */
function ownedOptions(
  db: DatabaseSync,
  tier: Tier,
  skins: SkinRow[],
  variant: Variant,
  prices: Map<string, PriceRow>,
): InputOption[] {
  const groups = new Map<string, number[]>();
  const costs = new Map<string, number[]>();
  for (const h of listHoldings(db)) {
    if (h.status !== "holding") continue;
    // A rare pattern is worth more than the skin, so never offer to burn it.
    if (patternWorth(db, h.marketHashName, h.pattern)?.special) continue;
    groups.set(h.marketHashName, [
      ...(groups.get(h.marketHashName) ?? []),
      h.float ?? -1,
    ]);
    costs.set(h.marketHashName, [
      ...(costs.get(h.marketHashName) ?? []),
      h.costCents,
    ]);
  }
  const options: InputOption[] = [];
  for (const r of skins) {
    if (r.min_float == null || r.max_float == null) continue;
    const variants = inputVariants(tier, variant, r.souvenir);
    for (const [wear, v] of wearsOf(r, variants)) {
      const name = marketHashName(r.name, wear, v);
      const floats = groups.get(name);
      if (!floats) continue;
      const w = WEARS.findIndex((x) => x.name === wear);
      const worstOfWear = Math.max(
        r.min_float,
        Math.min(r.max_float, WEARS[w].max - 1e-6),
      );
      // Unknown floats (-1) count as the worst the wear allows.
      const worst = Math.max(...floats.map((f) => (f < 0 ? worstOfWear : f)));
      const paid = costs.get(name)!;
      options.push({
        skinId: r.id,
        skinName: v === "souvenir" ? `Souvenir ${r.name}` : r.name,
        image: r.image,
        collectionId: r.collection_id,
        wear,
        marketHashName: name,
        float: Math.min(Math.max(worst, r.min_float), r.max_float),
        minFloat: r.min_float,
        maxFloat: r.max_float,
        costCents:
          prices.get(`${name}|`)?.min_cents ??
          Math.round(paid.reduce((a, b) => a + b, 0) / paid.length),
        quantity: floats.length,
        owned: true,
      });
    }
  }
  return options;
}

/** Current sell price and 30-day sales for any market item, for the tracker. */
export function priceLookup(db: DatabaseSync) {
  const prices = loadPrices(db);
  return (marketHashName: string, version = "") => {
    const r = prices.get(`${marketHashName}|${version}`);
    return { sellCents: sellPrice(r), volume30d: r?.volume_30d ?? 0 };
  };
}
