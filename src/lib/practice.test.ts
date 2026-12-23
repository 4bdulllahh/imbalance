import { describe, expect, it } from "vitest";
import { openDb } from "./db";
import { pickOutcome } from "./odds";
import {
  PRACTICE_START_CENTS,
  practiceState,
  resetPractice,
  runPractice,
  type PracticeInput,
} from "./practice";

/** One Restricted skin that trades up to a $20 or a $1 Classified skin. */
function setup(costDollars: number, souvenirCents?: number) {
  const db = openDb(":memory:");
  db.exec("INSERT INTO collections (id, name) VALUES ('c', 'C')");
  const skin = db.prepare(
    `INSERT INTO skins (id, name, rarity_id, rarity_name, min_float, max_float, stattrak, souvenir, wears)
     VALUES (?, ?, ?, ?, 0, 1, 0, 1, '["Field-Tested"]')`,
  );
  const link = db.prepare(
    "INSERT INTO skin_collections (skin_id, collection_id) VALUES (?, 'c')",
  );
  const price = db.prepare(
    `INSERT INTO prices (market_hash_name, source, version, min_cents, quantity, updated_at)
     VALUES (?, 'skinport', '', ?, 50, 0)`,
  );
  for (const [id, rarity, cents] of [
    ["In", "Restricted", costDollars * 100],
    ["Good", "Classified", 2000],
    ["Bad", "Classified", 100],
  ] as const) {
    skin.run(id, id, rarity, rarity);
    link.run(id);
    price.run(`${id} (Field-Tested)`, cents);
  }
  if (souvenirCents) price.run("Souvenir In (Field-Tested)", souvenirCents);
  const input: PracticeInput = {
    tier: "Restricted",
    market: "csfloat",
    stattrak: false,
    items: [
      { marketHashName: "In (Field-Tested)", collectionId: "c", count: 10 },
    ],
  };
  return { db, input };
}

describe("pickOutcome", () => {
  const outcomes = [{ probability: 0.2 }, { probability: 0.8 }];
  it("follows the real odds", () => {
    const hits = Array.from({ length: 1000 }, (_, i) =>
      pickOutcome(outcomes, i / 1000),
    ).filter((o) => o === outcomes[0]).length;
    expect(hits).toBe(200);
  });
  it("always gives something, even at the very end", () => {
    expect(pickOutcome([{ probability: 0.999999 }], 0.9999999)).toBeDefined();
  });
});

describe("practice money", () => {
  it("pays the cost and gets the item's value after the fee", () => {
    const { db, input } = setup(1);
    const good = runPractice(db, input, 0, 1);
    expect(good).toMatchObject({
      item: "Good",
      costCents: 1000,
      netCents: 1960,
    });
    const bad = runPractice(db, input, 0.99, 2);
    expect(bad).toMatchObject({ item: "Bad", netCents: 98, chance: 0.5 });
    expect(practiceState(db)).toMatchObject({
      balanceCents: PRACTICE_START_CENTS + 960 - 902,
      wins: 1,
      profitCents: 58,
      expectedCents: 58,
    });
    resetPractice(db);
    expect(practiceState(db).balanceCents).toBe(PRACTICE_START_CENTS);
  });
  it("takes a cheaper Souvenir skin and gives a normal one back", () => {
    const { db, input } = setup(1, 40);
    const items = [
      { ...input.items[0], marketHashName: "Souvenir In (Field-Tested)" },
    ];
    const run = runPractice(db, { ...input, items }, 0, 1);
    expect(run).toMatchObject({ item: "Good", costCents: 400, netCents: 1960 });
  });
  it("can't spend more than it has, or invent a skin or its count", () => {
    const { db, input } = setup(11);
    expect(() => runPractice(db, input, 0, 1)).toThrow("enough practice money");
    const other = { ...input.items[0], marketHashName: "Fake" };
    expect(() => runPractice(db, { ...input, items: [other] }, 0, 1)).toThrow(
      "Prices changed",
    );
    const three = { ...input.items[0], count: 3 };
    expect(() => runPractice(db, { ...input, items: [three] }, 0, 1)).toThrow(
      "exactly 10",
    );
    expect(practiceState(db).runs).toEqual([]);
  });
});
