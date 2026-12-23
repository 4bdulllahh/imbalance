import { z } from "zod";
import type { DatabaseSync } from "node:sqlite";
import { MARKETPLACE_IDS, MARKETPLACES } from "./fees";
import {
  ContractError,
  evaluateContract,
  nextTier,
  TIERS,
  type Outcome,
} from "./tradeup";
import { loadTierData } from "./tradeup-data";

/** Fake money everyone starts with, in USD cents. */
export const PRACTICE_START_CENTS = 10_000;

export const practiceSchema = z.object({
  tier: z.enum(TIERS),
  market: z.enum(MARKETPLACE_IDS),
  stattrak: z.boolean(),
  items: z
    .array(
      z.object({
        marketHashName: z.string().min(1).max(200),
        collectionId: z.string().min(1).max(100),
        count: z.number().int().min(1).max(10),
      }),
    )
    .min(1)
    .max(10),
});
export type PracticeInput = z.infer<typeof practiceSchema>;

export type PracticeRun = {
  id: number;
  at: number;
  costCents: number;
  item: string;
  wear: string | null;
  image: string | null;
  rarity: string;
  /** What selling the item gives after the fee. */
  netCents: number;
  /** Average profit and chance the app promised for this contract. */
  averageCents: number;
  chance: number;
};

export type PracticeState = {
  balanceCents: number;
  runs: PracticeRun[];
  wins: number;
  profitCents: number;
  /** Sum of the average profits: what normal luck would have given. */
  expectedCents: number;
};

/** The outcome for a random number from 0 to 1, by its real chance. */
export function pickOutcome<T extends Pick<Outcome, "probability">>(
  outcomes: readonly T[],
  random: number,
): T {
  let left = random;
  for (const o of outcomes) {
    left -= o.probability;
    if (left < 0) return o;
  }
  // Rounding can leave a tiny rest above the last one.
  return outcomes[outcomes.length - 1];
}

export function practiceState(db: DatabaseSync): PracticeState {
  const runs = (
    db.prepare("SELECT * FROM practice_runs ORDER BY id DESC").all() as Record<
      string,
      string | number | null
    >[]
  ).map((r): PracticeRun => ({
    id: Number(r.id),
    at: Number(r.at),
    costCents: Number(r.cost_cents),
    item: String(r.item),
    wear: r.wear == null ? null : String(r.wear),
    image: r.image == null ? null : String(r.image),
    rarity: String(r.rarity),
    netCents: Number(r.net_cents),
    averageCents: Number(r.average_cents),
    chance: Number(r.chance),
  }));
  const profitCents = runs.reduce((s, r) => s + r.netCents - r.costCents, 0);
  return {
    balanceCents: PRACTICE_START_CENTS + profitCents,
    runs,
    wins: runs.filter((r) => r.netCents > r.costCents).length,
    profitCents,
    expectedCents: runs.reduce((s, r) => s + r.averageCents, 0),
  };
}

/**
 * Buys the skins, does the trade-up and sells the result at once, all with fake money. Prices
 * come from the database, never from the page, and the roll uses the same odds the app shows.
 */
export function runPractice(
  db: DatabaseSync,
  input: PracticeInput,
  random: number,
  now: number,
): PracticeRun {
  const { tier, market, stattrak, items } = practiceSchema.parse(input);
  const data = loadTierData(db, tier, stattrak ? "stattrak" : "normal");
  const inputs = items.flatMap((i) => {
    const option = data.options.find(
      (o) =>
        o.marketHashName === i.marketHashName &&
        o.collectionId === i.collectionId,
    );
    if (!option)
      throw new ContractError(
        "Prices changed since you opened this trade-up. Close it and pick it again.",
      );
    return Array(i.count).fill(option) as (typeof option)[];
  });
  const r = evaluateContract(
    tier,
    inputs,
    data.outcomes,
    data.price,
    MARKETPLACES[market],
  );
  if (r.costCents > practiceState(db).balanceCents)
    throw new Error(
      "You don't have enough practice money for this one. Pick a cheaper trade-up or start over.",
    );
  const won = pickOutcome(r.outcomes, random);
  const { lastInsertRowid } = db
    .prepare(
      `INSERT INTO practice_runs (at, cost_cents, item, wear, image, rarity, net_cents, average_cents, chance)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
    .run(
      now,
      r.costCents,
      won.skin.name + (won.skin.phase ? ` (${won.skin.phase})` : ""),
      won.wear,
      won.skin.image ?? null,
      nextTier(tier),
      won.netCents,
      r.profitCents,
      r.oddsToProfit,
    );
  return practiceState(db).runs.find((x) => x.id === Number(lastInsertRowid))!;
}

export function resetPractice(db: DatabaseSync): void {
  db.exec("DELETE FROM practice_runs");
}
