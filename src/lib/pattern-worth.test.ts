import { beforeEach, describe, expect, it } from "vitest";
import type { DatabaseSync } from "node:sqlite";
import { openDb } from "./db";
import { holdingWorth, patternWorth } from "./pattern-worth";
import { nextSteps } from "./timeline";
import {
  addHolding,
  exportTracker,
  importTracker,
  listHoldings,
  setPattern,
} from "./tracker";
import { limitedSkins, loadTierData } from "./tradeup-data";

const AK = "AK-47 | Case Hardened (Field-Tested)";
let db: DatabaseSync;
const buy = (pattern: number | null) =>
  addHolding(db, { marketHashName: AK, costCents: 9000, boughtAt: 1, pattern });

beforeEach(() => {
  db = openDb(":memory:");
  db.prepare(
    `INSERT INTO prices (market_hash_name, source, version, min_cents, quantity, updated_at)
     VALUES (?, 'skinport', '', 10000, 50, 0)`,
  ).run(AK);
  // Pattern 605 is 36% blue. Three sales of it at 3x, three of pattern 851 (0% blue) at 1x.
  const sale = db.prepare(
    `INSERT INTO pattern_sales (id, market_hash_name, pattern, price_cents, normal_cents, extras_cents, sold_at)
     VALUES (?, ?, ?, ?, 17000, 0, ?)`,
  );
  for (let i = 0; i < 3; i++) {
    sale.run(`b${i}`, AK, 605, 51000, i);
    sale.run(`n${i}`, AK, 851, 17000, i);
  }
});

describe("what a held pattern is worth", () => {
  it("multiplies the normal price only for patterns that sell for more", () => {
    const worth = holdingWorth(db, "csfloat");
    const h = { marketHashName: AK, version: "" };
    expect(worth({ ...h, pattern: null }).valueCents).toBe(9800);
    expect(worth({ ...h, pattern: 851 })).toMatchObject({
      valueCents: 9800,
      special: false,
    });
    expect(worth({ ...h, pattern: 605 })).toMatchObject({
      valueCents: 29400,
      times: 3,
      special: true,
      look: "36% blue",
    });
  });
  it("gives no value for a top pattern nobody sold lately", () => {
    expect(patternWorth(db, AK, 661)).toMatchObject({
      times: null,
      special: true,
    });
    const r = holdingWorth(
      db,
      "csfloat",
    )({
      marketHashName: AK,
      version: "",
      pattern: 661,
    });
    expect(r.valueCents).toBeNull();
    const [step] = nextSteps(
      [
        {
          id: 1,
          tradableAt: 1,
          status: "holding",
          costCents: 1,
          marketHashName: AK,
          ...r,
        },
      ],
      5,
    ).steps;
    expect(step).toMatchObject({ kind: "hold", special: true });
  });
  it("never offers a rare pattern as a trade-up input", () => {
    db.exec("INSERT INTO collections (id, name) VALUES ('c', 'C')");
    db.exec(
      `INSERT INTO skins (id, name, rarity_id, rarity_name, min_float, max_float, stattrak, souvenir, wears)
       VALUES ('ak', 'AK-47 | Case Hardened', 'r', 'Classified', 0, 1, 1, 0, '["Field-Tested"]')`,
    );
    db.exec(
      "INSERT INTO skin_collections (skin_id, collection_id) VALUES ('ak', 'c')",
    );
    buy(605);
    buy(661);
    const owned = () =>
      loadTierData(db, "Classified", "normal", true).options.filter(
        (o) => o.owned,
      );
    expect(owned()).toEqual([]);
    buy(851);
    buy(null);
    expect(owned()[0].quantity).toBe(2);
  });
  it("knows which skins only exist as Limited Edition Items", () => {
    db.exec(
      `INSERT INTO collections (id, name) VALUES ('c', 'C'), ('collection-set-xpshop-wpn-01', 'Limited Edition Item');
       INSERT INTO skins (id, name, rarity_id, rarity_name, min_float, max_float, stattrak, souvenir, wears)
       VALUES ('a', 'Only limited', 'r', 'Classified', 0, 1, 0, 0, '[]'),
              ('b', 'Both', 'r', 'Classified', 0, 1, 0, 0, '[]');
       INSERT INTO skin_collections (skin_id, collection_id)
       VALUES ('a', 'collection-set-xpshop-wpn-01'), ('b', 'collection-set-xpshop-wpn-01'), ('b', 'c');`,
    );
    expect([...limitedSkins(db)]).toEqual(["Only limited"]);
  });
  it("saves, changes and backs up the number", () => {
    const id = buy(null);
    setPattern(db, id, 605);
    const backup = JSON.parse(JSON.stringify(exportTracker(db)));
    importTracker(db, backup);
    expect(listHoldings(db)[0].pattern).toBe(605);
    // Backups from before patterns existed still load.
    delete backup.holdings[0].pattern;
    importTracker(db, backup);
    expect(listHoldings(db)[0].pattern).toBeNull();
    expect(() => buy(1500)).toThrow();
  });
});
