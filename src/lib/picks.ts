import type { FoundContract } from "./finder";

type Pickable = Pick<FoundContract, "inputs"> & {
  risky: boolean;
  result: Pick<
    FoundContract["result"],
    "profitCents" | "oddsToProfit" | "costCents"
  >;
};

/**
 * The trade-ups worth showing first. Ones that win at least half the time come before ones
 * that mostly lose, then the highest average profit wins. Each mix of skins shows up once,
 * because 3+7 and 4+6 of the same two skins are the same idea.
 */
export function bestPicks<T extends Pickable>(
  contracts: readonly T[],
  count: number,
): T[] {
  const likely = (c: T) => (c.result.oddsToProfit >= 0.5 ? 1 : 0);
  const seen = new Set<string>();
  return contracts
    .filter((c) => c.result.profitCents > 0 && !c.risky)
    .sort(
      (a, b) =>
        likely(b) - likely(a) || b.result.profitCents - a.result.profitCents,
    )
    .filter((c) => {
      const names = new Set(c.inputs.map((i) => i.option.skinName));
      const key = [...names].sort().join("|");
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    })
    .slice(0, count);
}
