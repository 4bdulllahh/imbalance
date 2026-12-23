import { describe, expect, it } from "vitest";
import type { InputOption } from "./finder";
import { bestPicks } from "./picks";

const c = (
  skins: string[],
  profitCents: number,
  oddsToProfit: number,
  risky = false,
) => ({
  inputs: skins.map((skinName) => ({
    option: { skinName } as InputOption,
    count: 5,
  })),
  risky,
  result: { profitCents, oddsToProfit, costCents: 1000 },
});

describe("bestPicks", () => {
  it("puts likely wins before bigger long shots", () => {
    const longShot = c(["A"], 900, 0.2);
    const small = c(["B"], 100, 0.8);
    const good = c(["C"], 300, 0.5);
    expect(bestPicks([longShot, small, good], 3)).toEqual([
      good,
      small,
      longShot,
    ]);
  });
  it("leaves out risky and losing ones", () => {
    expect(bestPicks([c(["A"], 500, 1, true), c(["B"], -1, 0.4)], 3)).toEqual(
      [],
    );
  });
  it("shows each mix of skins once, keeping the best", () => {
    const best = c(["A", "B"], 200, 0.6);
    const twoWears = c(["A", "B", "B"], 150, 0.6);
    expect(bestPicks([twoWears, c(["B", "A"], 150, 0.6), best], 3)).toEqual([
      best,
    ]);
  });
});
