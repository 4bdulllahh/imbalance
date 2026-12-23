import { describe, expect, it } from "vitest";
import { progress, readyTradeUps } from "./progress";

const item = {
  source: "skinport",
  status: "holding",
  costCents: 100,
  boughtAt: 1,
  soldNetCents: null,
  soldAt: null,
};
const done = (p: ReturnType<typeof progress>) =>
  p.milestones.filter((m) => m.done).map((m) => m.id);

describe("progress", () => {
  it("starts empty", () => {
    expect(done(progress([], 0))).toEqual([]);
    expect(progress([], 0).profit).toEqual([]);
  });
  it("adds up profit in the order of the sales, losses included", () => {
    const out = { ...item, source: "trade-up", status: "sold" };
    const p = progress(
      [
        { ...out, soldNetCents: 40, soldAt: 9 },
        { ...out, costCents: 500, soldNetCents: 1700, soldAt: 5 },
        { ...item, status: "used" },
      ],
      1,
    );
    expect(p.profit).toEqual([
      { at: 1, cents: 0 },
      { at: 5, cents: 1200 },
      { at: 9, cents: 1140 },
    ]);
    expect(done(p)).toEqual([
      "practice",
      "buy",
      "tradeup",
      "sale",
      "win",
      "p10",
    ]);
  });
});

describe("readyTradeUps", () => {
  const skin = {
    marketHashName: "A (Field-Tested)",
    rarity: "Restricted",
    status: "holding",
    tradableAt: 5,
  };
  const many = (n: number, over = {}) =>
    Array.from({ length: n }, () => ({ ...skin, ...over }));
  it("needs 10 unlocked skins of one kind, or 5 Coverts", () => {
    expect(readyTradeUps(many(10), 5)).toEqual([
      { rarity: "Restricted", stattrak: false, count: 10 },
    ]);
    expect(readyTradeUps(many(10), 4)).toEqual([]);
    expect(readyTradeUps(many(9), 5)).toEqual([]);
    expect(readyTradeUps(many(5, { rarity: "Covert" }), 5)).toHaveLength(1);
  });
  it("counts Souvenir skins as normal ones, but not for knives", () => {
    const sv = { marketHashName: "Souvenir A (Field-Tested)" };
    expect(readyTradeUps([...many(6), ...many(4, sv)], 5)).toHaveLength(1);
    expect(readyTradeUps(many(5, { ...sv, rarity: "Covert" }), 5)).toEqual([]);
  });
  it("never mixes StatTrak with normal, or counts knives", () => {
    const st = many(5, { marketHashName: "StatTrak™ A (Field-Tested)" });
    expect(readyTradeUps([...many(5), ...st], 5)).toEqual([]);
    const knives = many(5, { marketHashName: "★ Bayonet", rarity: "Covert" });
    expect(readyTradeUps(knives, 5)).toEqual([]);
  });
});
