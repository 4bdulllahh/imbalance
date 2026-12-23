import { describe, expect, it } from "vitest";
import { DEFAULT_PREFS, parsePrefs } from "./prefs";

describe("parsePrefs", () => {
  it("starts with cards, best pick, no budget and setup not done", () => {
    expect(parsePrefs(null)).toEqual({
      view: "cards",
      home: "pick",
      budgetCents: null,
      setupDone: false,
    });
  });
  it("keeps good fields when another one is broken", () => {
    const p = parsePrefs('{"view":"table","home":"moon","budgetCents":-5}');
    expect(p).toEqual({ ...DEFAULT_PREFS, view: "table" });
  });
  it("survives text that isn't an object", () => {
    expect(parsePrefs("oops")).toEqual(DEFAULT_PREFS);
    expect(parsePrefs("null")).toEqual(DEFAULT_PREFS);
  });
});
