import { connection } from "next/server";
import { getDb } from "@/lib/db";
import { bestPicks } from "@/lib/picks";
import { scanTier, type ScanContract } from "@/lib/scan";
import { TIERS } from "@/lib/tradeup";
import { getSettings } from "@/lib/tracker";

/** The best trade-ups across every rarity within a budget (USD). */
export async function GET(req: Request) {
  await connection();
  const db = getDb();
  const p = new URL(req.url).searchParams;
  const budget = Number(p.get("budget"));
  const all: ScanContract[] = [];
  for (const tier of TIERS) {
    all.push(
      ...bestPicks(
        scanTier(db, {
          tier,
          market: getSettings(db).sellMarket,
          budgetCents: budget > 0 ? Math.round(budget * 100) : undefined,
          hideRisky: true,
          useOwned: p.get("owned") !== "0",
        }),
        7,
      ),
    );
    // Each scan keeps the server busy; let other requests through in between.
    await new Promise((r) => setImmediate(r));
    if (req.signal.aborted) break;
  }
  return Response.json({ contracts: bestPicks(all, 7) });
}
