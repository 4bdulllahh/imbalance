import { z } from "zod";
import type { DatabaseSync } from "node:sqlite";
import { transaction } from "../db";
import { fetchJson } from "../http";
import { patternScore } from "../pattern-data";
import type { PatternSale } from "../patterns";

// Public, no key needed (checked 2026-12-24): the 40 newest sales of one market name, with
// pattern numbers. It takes no filters, so saving them builds a longer list over time.
const URL = "https://csfloat.com/api/v1/history/";
/** Own name in daily_history_fetch, next to the price chart's "csfloat". */
const SOURCE = "csfloat-sales";
export const SALES_FRESH_MS = 60 * 60_000;
/** Older sales say little about today's taste. */
const KEEP_MS = 180 * 86_400_000;

const cents = z.number().nonnegative();
const extra = z.object({ reference: z.object({ price: cents }).nullish() });
export const salesSchema = z.array(
  z.object({
    id: z.string(),
    price: cents,
    sold_at: z.string().datetime({ offset: true }),
    reference: z
      .object({
        base_price: cents,
        float_factor: z.number().positive().nullish(),
      })
      .nullish(),
    item: z.object({
      paint_seed: z.number().int().nullish(),
      badges: z.array(z.string()).nullish(),
      stickers: z.array(extra).nullish(),
      keychains: z.array(extra).nullish(),
    }),
  }),
);

/** "fi_max_2" to "Fire & Ice". Only tags seen in real answers are named. */
const tagOf = (badges: readonly string[] | null | undefined) =>
  badges?.some((b) => b.startsWith("fi_")) ? "Fire & Ice" : null;

export function savedSales(db: DatabaseSync, name: string): PatternSale[] {
  const rows = db
    .prepare(
      `SELECT id, pattern, tag, price_cents, normal_cents, extras_cents, sold_at
       FROM pattern_sales WHERE market_hash_name = ? ORDER BY sold_at DESC`,
    )
    .all(name) as {
    id: string;
    pattern: number;
    tag: string | null;
    price_cents: number;
    normal_cents: number;
    extras_cents: number;
    sold_at: number;
  }[];
  return rows.map((r) => ({
    id: r.id,
    pattern: r.pattern,
    score: patternScore(name, r.pattern)?.score ?? null,
    tag: r.tag,
    priceCents: r.price_cents,
    normalCents: r.normal_cents,
    extrasCents: r.extras_cents,
    soldAt: r.sold_at,
  }));
}

/**
 * Sales with pattern numbers for one item. Asks CSFloat at most once an hour; when it can't be
 * reached, gives the saved ones with the error.
 */
export async function patternSales(
  db: DatabaseSync,
  name: string,
  now = Date.now(),
): Promise<{ sales: PatternSale[]; error?: string }> {
  const fetched = db
    .prepare(
      "SELECT fetched_at FROM daily_history_fetch WHERE market_hash_name = ? AND source = ?",
    )
    .get(name, SOURCE) as { fetched_at: number } | undefined;
  if (fetched && now - fetched.fetched_at < SALES_FRESH_MS)
    return { sales: savedSales(db, name) };
  try {
    const rows = await fetchJson(
      `${URL}${encodeURIComponent(name)}/sales`,
      salesSchema,
      {},
      20_000,
    );
    const worth = (list: z.infer<typeof extra>[] | null | undefined) =>
      (list ?? []).reduce((s, x) => s + (x.reference?.price ?? 0), 0);
    transaction(db, () => {
      const ins = db.prepare(
        `INSERT OR REPLACE INTO pattern_sales
           (id, market_hash_name, pattern, tag, price_cents, normal_cents, extras_cents, sold_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      );
      for (const r of rows) {
        if (r.item.paint_seed == null || !r.reference) continue;
        ins.run(
          r.id,
          name,
          r.item.paint_seed,
          tagOf(r.item.badges),
          Math.round(r.price),
          Math.round(r.reference.base_price * (r.reference.float_factor ?? 1)),
          Math.round(worth(r.item.stickers) + worth(r.item.keychains)),
          Date.parse(r.sold_at),
        );
      }
      db.prepare("DELETE FROM pattern_sales WHERE sold_at < ?").run(
        now - KEEP_MS,
      );
      db.prepare(
        "INSERT OR REPLACE INTO daily_history_fetch (market_hash_name, source, fetched_at) VALUES (?, ?, ?)",
      ).run(name, SOURCE, now);
    });
    return { sales: savedSales(db, name) };
  } catch (err) {
    return {
      sales: savedSales(db, name),
      error: err instanceof Error ? err.message : "CSFloat didn't answer.",
    };
  }
}

/** Today's normal price: the middle of the newest five sales' normal prices. */
export function normalPrice(sales: readonly PatternSale[]): number | null {
  const newest = [...sales]
    .sort((a, b) => b.soldAt - a.soldAt)
    .slice(0, 5)
    .map((s) => s.normalCents)
    .sort((a, b) => a - b);
  return newest.length ? newest[newest.length >> 1] : null;
}
