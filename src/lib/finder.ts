import type { Marketplace } from "./fees";
import {
  evaluateContract,
  inputCount,
  normalizeFloat,
  outputFloat,
  type ContractResult,
  type OutcomeSkin,
  type PriceFn,
  type Tier,
} from "./tradeup";
import { wearForFloat, type WearName } from "./wear";

/** One way to buy an input: a skin at a wear, priced, with the worst float that wear allows. */
export type InputOption = {
  skinId: string;
  skinName: string;
  image: string | null;
  collectionId: string;
  wear: WearName;
  marketHashName: string;
  /** Worst-case float when buying "any" listing at this wear. */
  float: number;
  minFloat: number;
  maxFloat: number;
  costCents: number;
  quantity: number;
  /**
   * True for skins the user already owns (from the tracker). Their cost is today's market
   * price: using them gives up selling them. Float is the worst one they own.
   */
  owned?: boolean;
};

export type FoundContract = {
  key: string;
  inputs: { option: InputOption; count: number }[];
  result: ContractResult;
};

export type FinderOptions = {
  tier: Tier;
  market: Marketplace;
  budgetCents?: number;
  /** Skip contracts cheaper than this (the budget's minimum). */
  minBudgetCents?: number;
  /** Keep only contracts this accepts (e.g. not risky). Checked before the limit. */
  accept?: (c: FoundContract) => boolean;
  /** How many of the best two-skin contracts to try a third skin in. */
  mixDepth?: number;
  /** How many of the cheapest options to try as fillers. */
  fillerPool?: number;
  limit?: number;
};

type Part = { option: InputOption; count: number };

/**
 * Profit of a mix without building the full result: the finder ranks tens of thousands of
 * mixes and keeps 150. Adds in the same order as evaluateContract, so both always agree to
 * the cent (finder.test.ts checks that).
 */
export function profitCalculator(
  tier: Tier,
  outcomesByCollection: ReadonlyMap<string, readonly OutcomeSkin[]>,
  price: PriceFn,
  market: Marketplace,
): (parts: readonly Part[]) => number {
  const n = inputCount(tier);
  const net = (skin: OutcomeSkin, wear: WearName | null) => {
    const cents = price(skin, wear);
    return cents == null ? 0 : market.net(cents);
  };
  const pools = new Map(
    [...outcomesByCollection].map(([id, skins]) => [
      id,
      skins.map((skin) => ({
        skin,
        nets: new Map<WearName | null, number>(),
      })),
    ]),
  );
  return (parts) => {
    let cost = 0;
    let norm = 0;
    const counts = new Map<string, number>();
    for (const { option: o, count } of parts) {
      cost += o.costCents * count;
      const f = normalizeFloat(o.float, o.minFloat, o.maxFloat);
      for (let i = 0; i < count; i++) norm += f;
      counts.set(o.collectionId, (counts.get(o.collectionId) ?? 0) + count);
    }
    const avg = norm / n;
    let tickets = 0;
    for (const [id, k] of counts) tickets += k * (pools.get(id)?.length ?? 0);
    let ev = 0;
    for (const [id, k] of counts) {
      for (const { skin, nets } of pools.get(id) ?? []) {
        const wear = skin.hasWear
          ? wearForFloat(outputFloat(avg, skin.minFloat, skin.maxFloat))
          : null;
        let value = nets.get(wear);
        if (value === undefined) nets.set(wear, (value = net(skin, wear)));
        ev += (k / tickets) * value;
      }
    }
    return Math.round(ev) - cost;
  };
}

/**
 * Tries k target inputs (1..N) with N-k filler inputs for every target option and the
 * cheapest filler options. Fillers can be any collection with outcomes, and low-float
 * fillers pull the average float down. Avoids testing every combination of every skin.
 */
export function findContracts(
  options: readonly InputOption[],
  outcomesByCollection: ReadonlyMap<string, readonly OutcomeSkin[]>,
  price: PriceFn,
  opts: FinderOptions,
): FoundContract[] {
  const n = inputCount(opts.tier);
  const usable = options.filter(
    (o) =>
      outcomesByCollection.get(o.collectionId)?.length &&
      o.float >= o.minFloat &&
      o.float <= o.maxFloat,
  );
  // Cheapest market options, plus everything the user owns (always worth trying).
  const fillers = [
    ...[...usable]
      .filter((o) => !o.owned)
      .sort((a, b) => a.costCents - b.costCents)
      .slice(0, opts.fillerPool ?? 30),
    ...usable.filter((o) => o.owned),
  ];
  const profitOf = profitCalculator(
    opts.tier,
    outcomesByCollection,
    price,
    opts.market,
  );

  // A number per item, so a mix has a cheap key: the same items in any order match.
  const label = (o: InputOption) =>
    `${o.owned ? "owned:" : ""}${o.marketHashName}`;
  const ids = new Map<string, number>();
  for (const o of usable)
    if (!ids.has(label(o))) ids.set(label(o), ids.size + 1);
  const idOf = new Map(usable.map((o) => [o, ids.get(label(o)) ?? 0]));
  const base = (ids.size + 1) * (n + 1);
  const mixKey = (parts: readonly Part[]) =>
    parts
      .map((p) => (idOf.get(p.option) ?? 0) * (n + 1) + p.count)
      .sort((a, b) => a - b)
      .reduce((key, code) => key * base + code, 0);

  type Mix = { parts: Part[]; profitCents: number };
  const found = new Map<number, Mix>();
  const tryParts = (parts: Part[]) => {
    // Can't use 10 of something with only 3 listed (or 3 owned).
    if (parts.some((p) => p.count < 1 || p.count > p.option.quantity)) return;
    const key = mixKey(parts);
    if (!found.has(key))
      found.set(key, { parts, profitCents: profitOf(parts) });
  };
  /** Best first, with the full maths done only until enough are accepted. */
  const take = (
    count: number,
    ok: (parts: readonly Part[]) => boolean,
  ): FoundContract[] => {
    const out: FoundContract[] = [];
    const ranked = [...found.values()]
      .filter((m) => ok(m.parts))
      .sort((a, b) => b.profitCents - a.profitCents);
    for (const { parts } of ranked) {
      if (out.length >= count) break;
      const c: FoundContract = {
        key: parts
          .map((p) => `${p.count}x${label(p.option)}`)
          .sort()
          .join("+"),
        inputs: parts,
        result: evaluateContract(
          opts.tier,
          parts.flatMap((p) => Array<InputOption>(p.count).fill(p.option)),
          outcomesByCollection,
          price,
          opts.market,
        ),
      };
      if (opts.accept?.(c) ?? true) out.push(c);
    }
    return out;
  };

  for (const target of usable) {
    tryParts([{ option: target, count: n }]);
    for (const filler of fillers) {
      if (filler === target) continue;
      for (let k = 1; k < n; k++)
        tryParts([
          { option: target, count: k },
          { option: filler, count: n - k },
        ]);
    }
  }

  // Three-skin mixes: take the best two-skin contracts and move some of the filler slots
  // to a third skin, often from another collection. Mixing collections changes the odds
  // (pool model) and the average float, which is how traders tune a contract.
  const best = take(opts.mixDepth ?? 40, (parts) => parts.length === 2);
  const thirds = fillers.slice(0, 15);
  for (const c of best) {
    const [a, b] = c.inputs;
    for (const third of thirds) {
      if (third === a.option || third === b.option) continue;
      for (let m = 1; m < b.count; m++)
        tryParts([
          a,
          { ...b, count: b.count - m },
          { option: third, count: m },
        ]);
      for (let m = 1; m < a.count; m++)
        tryParts([
          { ...a, count: a.count - m },
          b,
          { option: third, count: m },
        ]);
    }
  }

  // Budget is checked last: an over-budget two-skin mix can still seed a cheaper three-skin one.
  return take(opts.limit ?? 100, (parts) => {
    const cost = parts.reduce((s, p) => s + p.option.costCents * p.count, 0);
    return (
      (opts.budgetCents == null || cost <= opts.budgetCents) &&
      (opts.minBudgetCents == null || cost >= opts.minBudgetCents)
    );
  });
}
