import { inputCount, isTier, type Tier } from "./tradeup";

export type ProgressHolding = {
  source: string;
  status: string;
  costCents: number;
  boughtAt: number;
  soldNetCents: number | null;
  soldAt: number | null;
};

export type Milestone = { id: string; label: string; done: boolean };
/** Total profit after a sale. The first point is the start, at 0. */
export type ProfitPoint = { at: number; cents: number };

export type Progress = { milestones: Milestone[]; profit: ProfitPoint[] };

/** Everything here is counted from what was logged, so nothing needs saving. */
export function progress(
  holdings: readonly ProgressHolding[],
  practiceRuns: number,
): Progress {
  const made = holdings.filter((h) => h.source === "trade-up").length;
  const sold = holdings
    .filter((h) => h.status === "sold")
    .sort((a, b) => (a.soldAt ?? 0) - (b.soldAt ?? 0));
  const profit: ProfitPoint[] = [];
  let cents = 0;
  let best = 0;
  let win = false;
  if (sold.length)
    profit.push({ at: Math.min(...sold.map((h) => h.boughtAt)), cents: 0 });
  for (const h of sold) {
    const gain = (h.soldNetCents ?? 0) - h.costCents;
    cents += gain;
    best = Math.max(best, cents);
    if (h.source === "trade-up" && gain > 0) win = true;
    profit.push({ at: h.soldAt ?? h.boughtAt, cents });
  }
  return {
    milestones: [
      { id: "practice", label: "First practice", done: practiceRuns > 0 },
      { id: "buy", label: "First skins bought", done: holdings.length > 0 },
      { id: "tradeup", label: "First real trade-up", done: made > 0 },
      { id: "sale", label: "First sale", done: sold.length > 0 },
      { id: "win", label: "First trade-up that paid", done: win },
      { id: "five", label: "5 trade-ups", done: made >= 5 },
      // In dollars, whatever currency is shown, so they never flip with exchange rates.
      { id: "p10", label: "$10 total profit", done: best >= 1000 },
      { id: "p100", label: "$100 total profit", done: best >= 10_000 },
    ],
    profit,
  };
}

export type ReadyTradeUp = { rarity: Tier; stattrak: boolean; count: number };

/** Rarities where enough unlocked skins are held to do a trade-up now. */
export function readyTradeUps(
  holdings: readonly {
    marketHashName: string;
    rarity: string | null;
    status: string;
    tradableAt: number;
  }[],
  now: number,
): ReadyTradeUp[] {
  const groups = new Map<string, ReadyTradeUp>();
  for (const h of holdings) {
    if (h.status !== "holding" || h.tradableAt > now || !isTier(h.rarity))
      continue;
    // Knives and gloves don't go in, and Souvenir skins not into a knife trade-up.
    if (h.marketHashName.startsWith("★")) continue;
    if (h.rarity === "Covert" && h.marketHashName.startsWith("Souvenir "))
      continue;
    const stattrak = h.marketHashName.startsWith("StatTrak™ ");
    const key = `${h.rarity}|${stattrak}`;
    const g = groups.get(key) ?? { rarity: h.rarity, stattrak, count: 0 };
    g.count++;
    groups.set(key, g);
  }
  return [...groups.values()].filter((g) => g.count >= inputCount(g.rarity));
}
