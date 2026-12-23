import { describe, expect, it } from "vitest";
import { pathProgress } from "./path";

const held = { source: "skinport", status: "holding" };

describe("pathProgress", () => {
  it("walks through a first trade-up in order", () => {
    const at = (
      holdings: { source: string; status: string }[],
      locked = 0,
      hasPrices = true,
    ) => pathProgress({ holdings, locked, hasPrices }).current;
    expect(at([], 0, false)).toBe("prices");
    expect(at([])).toBe("buy");
    expect(at([held], 1)).toBe("wait");
    expect(at([held])).toBe("tradeup");
    const used = { ...held, status: "used" };
    const out = { source: "trade-up", status: "holding" };
    expect(at([used, out], 1)).toBe("sell");
    expect(at([used, { ...out, status: "sold" }])).toBeNull();
  });
  it("selling a bought skin doesn't count as finishing a trade-up", () => {
    const p = pathProgress({
      hasPrices: true,
      locked: 0,
      holdings: [{ ...held, status: "sold" }],
    });
    expect(p.done.sell).toBe(false);
  });
});
