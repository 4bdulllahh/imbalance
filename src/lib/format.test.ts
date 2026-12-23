import { describe, expect, it } from "vitest";
import { formatAgo, otherPct, pct } from "./format";

describe("format", () => {
  it("formats time ago", () => {
    const now = 10_000_000_000;
    expect(formatAgo(null, now)).toBe("never");
    expect(formatAgo(now - 5 * 60_000, now)).toBe("5 min ago");
    expect(formatAgo(now - 3 * 3_600_000, now)).toBe("3 h ago");
    expect(formatAgo(now - 72 * 3_600_000, now)).toBe("3 days ago");
  });
});

describe("pct", () => {
  it("never claims a sure thing that isn't one", () => {
    expect(pct(1)).toBe("100%");
    expect(pct(0.996)).toBe("over 99%");
    expect(pct(0.67)).toBe("67%");
    expect(pct(0.034)).toBe("3.4%");
    expect(pct(0.0002)).toBe("under 0.1%");
    expect(pct(0)).toBe("0%");
  });
  it("rounds both sides of a chance to 100% together", () => {
    expect([pct(0.375), otherPct(0.375)]).toEqual(["38%", "62%"]);
    expect(otherPct(0.996)).toBe("0.4%");
    expect(otherPct(1)).toBe("0%");
  });
});
