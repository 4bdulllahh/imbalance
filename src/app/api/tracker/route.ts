import { z } from "zod";
import { after, connection } from "next/server";
import { getDb } from "@/lib/db";
import { baseSkinName, skinLookup } from "@/lib/deals";
import { MARKETPLACE_IDS } from "@/lib/fees";
import { patternKind } from "@/lib/patterns";
import { limitedSkins } from "@/lib/tradeup-data";
import { holdingWorth } from "@/lib/pattern-worth";
import { patternSales } from "@/lib/prices/csfloat-sales";
import { isSameOrigin } from "@/lib/same-origin";
import {
  addHolding,
  addHoldings,
  buySchema,
  deleteHolding,
  getSettings,
  importTracker,
  listHoldings,
  markSold,
  portfolio,
  recordTradeUp,
  saveSettings,
  patternValue,
  setPattern,
  settingsSchema,
  type Holding,
} from "@/lib/tracker";
import { practiceState } from "@/lib/practice";
import { progress, readyTradeUps } from "@/lib/progress";
import { nextSteps } from "@/lib/timeline";
import { errorResponse, forbidden } from "../errors";

let refreshedAt = 0;
/** Newer sales for the patterns you hold, after the page got its answer. */
async function refreshPatterns(holdings: readonly Holding[], now: number) {
  if (now - refreshedAt < 10 * 60_000) return;
  refreshedAt = now;
  const names = holdings
    .filter((h) => h.status === "holding" && h.pattern != null)
    .map((h) => h.marketHashName);
  for (const name of new Set(names)) await patternSales(getDb(), name, now);
}

/** Loads sales first, so a new pattern shows its value right away. */
async function loadSales(name: string, pattern: number | null | undefined) {
  if (pattern != null && patternKind(name)) await patternSales(getDb(), name);
}

export async function GET() {
  await connection();
  const db = getDb();
  const settings = getSettings(db);
  const worth = holdingWorth(db, settings.sellMarket);
  const skins = skinLookup(db);
  const limited = limitedSkins(db);
  const holdings = listHoldings(db).map((h) => {
    const skin = skins.get(baseSkinName(h.marketHashName));
    return {
      ...h,
      image: skin?.image ?? null,
      rarity: skin?.rarity ?? null,
      limited: limited.has(baseSkinName(h.marketHashName)),
      ...worth(h),
    };
  });
  const now = Date.now();
  after(() => refreshPatterns(holdings, now));
  const values = new Map(holdings.map((h) => [h.id, h.valueCents]));
  return Response.json({
    holdings,
    settings,
    portfolio: portfolio(holdings, (h) => values.get(h.id) ?? null),
    ...nextSteps(holdings, now),
    ready: readyTradeUps(
      holdings.filter((h) => !h.special && !h.limited),
      now,
    ),
    progress: progress(holdings, practiceState(db).runs.length),
  });
}

const id = z.number().int().positive();
const actionSchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("buy"), item: buySchema }),
  z.object({
    action: z.literal("buyMany"),
    items: z.array(buySchema).min(1).max(10),
  }),
  z.object({
    action: z.literal("sell"),
    id,
    soldCents: z.number().int().min(0),
    market: z.enum(MARKETPLACE_IDS),
    soldAt: z.number().int().positive(),
  }),
  z.object({
    action: z.literal("tradeup"),
    inputIds: z.array(id).max(10),
    output: z.object({
      marketHashName: z.string().trim().min(1).max(200),
      float: z.number().min(0).max(1).nullish(),
      pattern: patternValue,
    }),
    at: z.number().int().positive(),
  }),
  z.object({ action: z.literal("delete"), id }),
  z.object({ action: z.literal("pattern"), id, pattern: patternValue }),
  z.object({
    action: z.literal("settings"),
    settings: settingsSchema.partial(),
  }),
  z.object({ action: z.literal("import"), data: z.unknown() }),
]);

export async function POST(req: Request) {
  if (!isSameOrigin(req)) return forbidden();
  try {
    const parsed = actionSchema.safeParse(await req.json());
    if (!parsed.success)
      throw new Error(
        "Some fields are missing or wrong. Check the form and try again.",
      );
    const db = getDb();
    const a = parsed.data;
    if (a.action === "buy") {
      const newId = addHolding(db, a.item);
      await loadSales(a.item.marketHashName, a.item.pattern);
      return Response.json({ id: newId });
    }
    if (a.action === "buyMany")
      return Response.json({ ids: addHoldings(db, a.items) });
    if (a.action === "sell")
      markSold(db, a.id, a.soldCents, a.market, a.soldAt);
    if (a.action === "tradeup") {
      const newId = recordTradeUp(db, a.inputIds, a.output, a.at);
      await loadSales(a.output.marketHashName, a.output.pattern);
      return Response.json({ id: newId });
    }
    if (a.action === "pattern") {
      setPattern(db, a.id, a.pattern ?? null);
      const h = listHoldings(db).find((x) => x.id === a.id);
      if (h) await loadSales(h.marketHashName, h.pattern);
    }
    if (a.action === "delete") deleteHolding(db, a.id);
    if (a.action === "settings")
      return Response.json({ settings: saveSettings(db, a.settings) });
    if (a.action === "import")
      return Response.json({ imported: importTracker(db, a.data) });
    return Response.json({ ok: true });
  } catch (err) {
    return errorResponse(err, 400);
  }
}
