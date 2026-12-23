export type PathInput = {
  hasPrices: boolean;
  holdings: readonly { source: string; status: string }[];
  /** Skins still under the trade lock. */
  locked: number;
};

export const PATH_STEPS = ["prices", "buy", "wait", "tradeup", "sell"] as const;
export type PathStep = (typeof PATH_STEPS)[number];

/** Which steps of a first trade-up are done, read from what the user logged. */
export function pathProgress(p: PathInput): {
  done: Record<PathStep, boolean>;
  current: PathStep | null;
} {
  const made = p.holdings.filter((h) => h.source === "trade-up");
  const traded = made.length > 0;
  const bought = traded || p.holdings.length > 0;
  const done = {
    prices: p.hasPrices,
    buy: bought,
    wait: traded || (bought && p.locked === 0),
    tradeup: traded,
    sell: made.some((h) => h.status === "sold"),
  };
  return { done, current: PATH_STEPS.find((s) => !done[s]) ?? null };
}
