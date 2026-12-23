import { getDb } from "@/lib/db";
import { isMarketplaceId } from "@/lib/fees";
import { scanTier } from "@/lib/scan";
import { isTier } from "@/lib/tradeup";

const cents = (dollars: string | null) => {
  const n = Number(dollars);
  return n > 0 ? Math.round(n * 100) : undefined;
};

/** Scans one rarity for the most profitable contracts. */
export async function GET(req: Request) {
  const p = new URL(req.url).searchParams;
  const tier = p.get("tier");
  const market = p.get("market") ?? "skinport";
  if (!isTier(tier))
    return Response.json(
      { error: "Pick a rarity to trade up." },
      { status: 400 },
    );
  if (!isMarketplaceId(market))
    return Response.json({ error: "Pick where you'll sell." }, { status: 400 });
  return Response.json({
    contracts: scanTier(getDb(), {
      tier,
      market,
      stattrak: p.get("stattrak") === "1",
      budgetCents: cents(p.get("budget")),
      minBudgetCents: cents(p.get("minBudget")),
      hideRisky: p.get("hideRisky") === "1",
      useOwned: p.get("owned") !== "0",
    }),
  });
}
