import { afterEach, describe, expect, it, vi } from "vitest";
import { openDb } from "./db";
import { patternScore } from "./pattern-data";
import {
  estimatePattern,
  patternKind,
  patternLabel,
  type PatternSale,
} from "./patterns";
import { normalPrice, patternSales } from "./prices/csfloat-sales";

const DEAGLE = "Desert Eagle | Heat Treated (Field-Tested)";

describe("pattern scores", () => {
  // Read from real CSFloat sales on 2026-12-24.
  it.each([
    ["★ Karambit | Fade (Factory New)", 817, 97.98067],
    ["★ Karambit | Fade (Factory New)", 94, 83.141136],
    ["Glock-18 | Fade (Factory New)", 793, 99.03928],
    ["Glock-18 | Fade (Factory New)", 0, 84.86796],
    ["AK-47 | Case Hardened (Field-Tested)", 605, 35.52],
    ["StatTrak™ AK-47 | Case Hardened (Field-Tested)", 73, 40.5],
    [DEAGLE, 225, 48.01],
  ])("matches CSFloat for %s pattern %i", (name, pattern, score) => {
    expect(patternScore(name, pattern)!.score).toBeCloseTo(score, 0);
    expect(Math.abs(patternScore(name, pattern)!.score - score)).toBeLessThan(
      0.06,
    );
  });
  it("knows which skins have patterns that matter", () => {
    expect(
      patternKind("★ StatTrak™ Talon Knife | Marble Fade (Factory New)"),
    ).toBe("marble");
    expect(patternKind("AK-47 | Redline (Field-Tested)")).toBeNull();
    expect(patternKind("AK-47 | Crossfade (Factory New)")).toBeNull();
    expect(
      patternKind("★ Hydra Gloves | Case Hardened (Field-Tested)"),
    ).toBeNull();
    expect(
      patternScore("★ Karambit | Marble Fade (Factory New)", 1),
    ).toBeNull();
    expect(patternScore(DEAGLE, 5000)).toBeNull();
  });
  it("never rounds up to a full fade", () => {
    expect(patternLabel("fade", 99.96)).toBe("99.9% fade");
  });
});

const sale = (score: number, times: number, over = {}): PatternSale => ({
  id: `${score}-${times}`,
  pattern: 1,
  score,
  tag: null,
  priceCents: times * 100,
  normalCents: 100,
  extrasCents: 0,
  soldAt: 1,
  ...over,
});

describe("estimatePattern", () => {
  it("takes the middle of similar sales, times today's price", () => {
    const sales = [sale(60, 30), sale(62, 40), sale(64, 90), sale(10, 1)];
    expect(estimatePattern(sales, "blue", 62, 200)).toEqual({
      cents: 8000,
      lowCents: 6000,
      highCents: 18000,
      times: 40,
      sales: 3,
    });
  });
  it("gives no number with fewer than three similar sales", () => {
    const sales = [sale(60, 30), sale(62, 40), sale(20, 1)];
    expect(estimatePattern(sales, "blue", 62, 200)).toBeNull();
  });
  it("ignores sales with expensive stickers", () => {
    const sticker = { extrasCents: 5000 };
    const sales = [sale(60, 30), sale(62, 40), sale(61, 90, sticker)];
    expect(estimatePattern(sales, "blue", 62, 200)).toBeNull();
  });
});

describe("patternSales", () => {
  afterEach(() => vi.unstubAllGlobals());
  const raw = (id: string, over = {}) => ({
    id,
    price: 2800,
    sold_at: "2026-12-23T18:50:44.771484Z",
    reference: { base_price: 80, float_factor: 1.25 },
    item: {
      paint_seed: 225,
      stickers: [{ reference: { price: 30 } }, {}],
      keychains: [{ reference: { price: 12 } }],
    },
    ...over,
  });
  const now = Date.parse("2026-12-24T00:00:00Z");

  it("saves sales, skips ones without a normal price, asks once an hour", async () => {
    const db = openDb(":memory:");
    const fetchMock = vi.fn(async () =>
      Response.json([raw("a"), raw("b", { reference: null })]),
    );
    vi.stubGlobal("fetch", fetchMock);
    const { sales } = await patternSales(db, DEAGLE, now);
    expect(sales).toHaveLength(1);
    expect(sales[0]).toMatchObject({
      pattern: 225,
      score: 48,
      priceCents: 2800,
      normalCents: 100,
      extrasCents: 42,
    });
    expect(normalPrice(sales)).toBe(100);
    await patternSales(db, DEAGLE, now + 1000);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
  it("keeps the saved sales when CSFloat is down", async () => {
    const db = openDb(":memory:");
    vi.stubGlobal("fetch", async () => Response.json([raw("a")]));
    await patternSales(db, DEAGLE, now);
    vi.stubGlobal("fetch", async () => new Response("down", { status: 500 }));
    const r = await patternSales(db, DEAGLE, now + 2 * 3_600_000);
    expect(r.sales).toHaveLength(1);
    expect(r.error).toMatch(/error 500/);
  });
});
