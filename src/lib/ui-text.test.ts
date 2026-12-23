import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { GLOSSARY } from "./glossary";
import { MARKETPLACES } from "./fees";

const files = readdirSync("src", { recursive: true, encoding: "utf8" }).filter(
  (f) => /\.(tsx?|css)$/.test(f),
);

describe("text on screen", () => {
  it("has no em dashes, en dashes or ellipsis characters", () => {
    const bad = files.filter((f) =>
      /[\u2013\u2014\u2026]/.test(readFileSync(path.join("src", f), "utf8")),
    );
    expect(bad).toEqual([]);
  });
  it("explains words briefly", () => {
    for (const { text } of Object.values(GLOSSARY))
      expect(text.length).toBeLessThan(220);
  });
  it("quotes the same fees the maths uses", () => {
    expect(10_000 - MARKETPLACES.skinport.net(10_000)).toBe(800);
    expect(10_000 - MARKETPLACES.csfloat.net(10_000)).toBe(200);
    expect(1 - MARKETPLACES.steam.net(10_000) / 10_000).toBeCloseTo(0.13, 2);
  });
});
