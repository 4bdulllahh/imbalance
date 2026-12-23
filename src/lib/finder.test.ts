import { describe, expect, it } from "vitest";
import { MARKETPLACES } from "./fees";
import { findContracts, profitCalculator, type InputOption } from "./finder";
import { openDb } from "./db";
import { saveCatalog } from "./catalog";
import { saveSkinport } from "./prices/skinport";
import { loadTierData, sellPrice } from "./tradeup-data";
import { addHolding } from "./tracker";
import { evaluateContract, type OutcomeSkin } from "./tradeup";

const noFee = { ...MARKETPLACES.csfloat, net: (p: number) => p };
const opt = (
  collectionId: string,
  costCents: number,
  float = 0.2,
  wear: InputOption["wear"] = "Field-Tested",
): InputOption => ({
  skinId: `${collectionId}-${wear}`,
  skinName: collectionId,
  image: null,
  collectionId,
  wear,
  marketHashName: `${collectionId} (${wear})`,
  float,
  minFloat: 0,
  maxFloat: 1,
  costCents,
  quantity: 50,
});
const out = (id: string, collectionId: string): OutcomeSkin => ({
  id,
  name: id,
  collectionId,
  minFloat: 0,
  maxFloat: 1,
  hasWear: true,
});

describe("profitCalculator", () => {
  it("agrees to the cent with the full maths, across wears and shared collections", () => {
    const skin = (id: string, col: string, min: number, max: number) => ({
      ...out(id, col),
      minFloat: min,
      maxFloat: max,
    });
    const pools = new Map([
      ["A", [skin("a1", "A", 0, 0.7), skin("a2", "A", 0.06, 0.8)]],
      ["B", [skin("b1", "B", 0, 1), { ...out("b2", "B"), hasWear: false }]],
      ["C", [skin("c1", "C", 0.1, 0.5)]],
    ]);
    const price = (s: OutcomeSkin, wear: string | null) =>
      s.id === "a2" && wear === "Well-Worn"
        ? null
        : s.id.charCodeAt(0) * 7 +
          s.id.charCodeAt(1) * 13 +
          (wear?.length ?? 0) * 31;
    const market = MARKETPLACES.steam;
    const profit = profitCalculator("Restricted", pools, price, market);
    const items = [
      opt("A", 71, 0.069),
      opt("A", 33, 0.379),
      opt("B", 52, 0.9),
      opt("C", 19, 0.15),
    ];
    for (const a of items)
      for (const b of items)
        for (const c of items)
          for (let i = 1; i < 9; i++)
            for (let j = 1; i + j < 10; j++) {
              const parts = [
                { option: a, count: i },
                { option: b, count: j },
                { option: c, count: 10 - i - j },
              ];
              const full = evaluateContract(
                "Restricted",
                parts.flatMap((p) =>
                  Array<InputOption>(p.count).fill(p.option),
                ),
                pools,
                price,
                market,
              );
              expect(profit(parts)).toBe(full.profitCents);
            }
  });
});

describe("findContracts", () => {
  const outcomes = new Map([
    ["GOLD", [out("jackpot", "GOLD")]],
    ["JUNK", [out("dud1", "JUNK"), out("dud2", "JUNK")]],
  ]);
  const prices: Record<string, number> = { jackpot: 50000, dud1: 10, dud2: 10 };
  const price = (s: OutcomeSkin) => prices[s.id];

  it("finds that all-target beats mixing in a bad filler", () => {
    const found = findContracts(
      [opt("GOLD", 300), opt("JUNK", 50)],
      outcomes,
      price,
      { tier: "Restricted", market: noFee },
    );
    expect(found[0].inputs).toEqual([
      { option: expect.objectContaining({ collectionId: "GOLD" }), count: 10 },
    ]);
    expect(found[0].result.profitCents).toBe(47000);
  });

  it("finds a cheap-filler mix when the target is expensive", () => {
    const found = findContracts(
      [opt("GOLD", 1000), opt("JUNK", 10)],
      outcomes,
      price,
      { tier: "Restricted", market: noFee, budgetCents: 5000 },
    );
    // 10x GOLD costs 10000, over budget. Best within budget mixes in JUNK fillers.
    expect(found.every((f) => f.result.costCents <= 5000)).toBe(true);
    const best = found[0];
    expect(best.inputs.map((i) => i.option.collectionId).sort()).toEqual([
      "GOLD",
      "JUNK",
    ]);
    expect(best.result.profitCents).toBeGreaterThan(0);
  });

  it("mixes a third skin from another collection when listings run short", () => {
    const three = new Map([
      ["GOLD", [out("jackpot", "GOLD")]],
      ["JUNK", [out("dud1", "JUNK")]],
      ["JUNK2", [out("dud3", "JUNK2")]],
    ]);
    const found = findContracts(
      [
        opt("GOLD", 1000),
        { ...opt("JUNK", 10), quantity: 3 },
        { ...opt("JUNK2", 10), quantity: 3 },
      ],
      three,
      (s) => ({ jackpot: 50000, dud1: 10, dud3: 10 })[s.id] ?? null,
      {
        tier: "Restricted",
        market: noFee,
        budgetCents: 7000,
        minBudgetCents: 4000,
      },
    );
    // Two-skin mixes need 7+ GOLD (only 3 of each filler listed), which is over budget.
    expect(found.length).toBeGreaterThan(0);
    for (const f of found) {
      expect(f.inputs).toHaveLength(3);
      expect(f.result.costCents).toBeLessThanOrEqual(7000);
      expect(f.result.costCents).toBeGreaterThanOrEqual(4000);
    }
  });

  it("never needs more of a skin than is listed or owned", () => {
    const scarce = { ...opt("GOLD", 300), quantity: 3 };
    const found = findContracts([scarce, opt("JUNK", 50)], outcomes, price, {
      tier: "Restricted",
      market: noFee,
    });
    expect(
      found.every((f) => f.inputs.every((i) => i.count <= i.option.quantity)),
    ).toBe(true);
    const owned = findContracts(
      [{ ...scarce, owned: true }, opt("JUNK", 50)],
      outcomes,
      price,
      { tier: "Restricted", market: noFee },
    );
    expect(
      owned.some((f) => f.inputs.some((i) => i.option.owned && i.count === 3)),
    ).toBe(true);
    expect(
      owned.every((f) => f.inputs.every((i) => i.count <= i.option.quantity)),
    ).toBe(true);
  });

  it("skips options whose collection can't trade up", () => {
    expect(
      findContracts([opt("NOWHERE", 1)], outcomes, price, {
        tier: "Restricted",
        market: noFee,
      }),
    ).toEqual([]);
  });
});

describe("loadTierData", () => {
  it("builds options at the worst float of each wear and prices outcomes by variant", () => {
    const db = openDb(":memory:");
    saveCatalog(db, {
      skins: [
        {
          id: "in",
          name: "P250 | Input",
          rarity: { id: "r", name: "Restricted" },
          min_float: 0,
          max_float: 0.5,
          stattrak: true,
          wears: [{ id: "a", name: "Field-Tested" }],
          collections: [{ id: "C", name: "C" }],
        },
        {
          id: "out",
          name: "AK-47 | Output",
          rarity: { id: "r", name: "Classified" },
          min_float: 0,
          max_float: 1,
          stattrak: true,
          wears: [{ id: "a", name: "Field-Tested" }],
          collections: [{ id: "C", name: "C" }],
        },
      ],
      collections: [{ id: "C", name: "C" }],
      crates: [],
    });
    saveSkinport(db, {
      items: [
        {
          market_hash_name: "StatTrak™ P250 | Input (Field-Tested)",
          min_price: 1,
          quantity: 3,
        },
        {
          market_hash_name: "P250 | Input (Field-Tested)",
          min_price: 0.5,
          quantity: 3,
        },
        {
          market_hash_name: "StatTrak™ AK-47 | Output (Field-Tested)",
          min_price: 30,
          quantity: 2,
        },
      ],
      history: [],
    });
    const d = loadTierData(db, "Restricted", "stattrak");
    expect(d.options).toHaveLength(1);
    expect(d.options[0]).toMatchObject({
      costCents: 100,
      wear: "Field-Tested",
    });
    expect(d.options[0].float).toBeCloseTo(0.38 - 1e-6);
    addHolding(db, {
      marketHashName: "StatTrak™ P250 | Input (Field-Tested)",
      costCents: 90,
      boughtAt: 1,
      float: 0.16,
    });
    addHolding(db, {
      marketHashName: "StatTrak™ P250 | Input (Field-Tested)",
      costCents: 110,
      boughtAt: 1,
      float: 0.31,
    });
    const owned = loadTierData(db, "Restricted", "stattrak", true).options.find(
      (o) => o.owned,
    )!;
    expect(owned).toMatchObject({ quantity: 2, float: 0.31, costCents: 100 });

    // The same skin as an Armory "Limited Edition Item" must never be suggested.
    db.exec(
      "PRAGMA foreign_keys = OFF; UPDATE skin_collections SET collection_id = 'collection-set-xpshop-wpn-01'",
    );
    const limited = loadTierData(db, "Restricted", "stattrak");
    expect(limited.options).toHaveLength(0);
    expect(limited.outcomes.size).toBe(0);
    const outSkin = d.outcomes.get("C")![0];
    expect(d.price(outSkin, "Field-Tested")).toBe(3000);
  });

  it("uses the most recent sales median with enough sales", () => {
    const row = {
      market_hash_name: "x",
      version: "",
      min_cents: 100,
      quantity: 1,
      median_7d: 90,
      volume_7d: 5,
      median_30d: 80,
      volume_30d: 10,
      median_90d: 70,
      volume_90d: 30,
    };
    expect(sellPrice(row)).toBe(90);
    expect(sellPrice({ ...row, volume_7d: 1 })).toBe(80);
    expect(sellPrice({ ...row, volume_7d: 1, volume_30d: 2 })).toBe(70);
    expect(
      sellPrice({ ...row, volume_7d: 0, volume_30d: 0, volume_90d: 2 }),
    ).toBe(100);
    expect(sellPrice(undefined)).toBeNull();
  });
});
