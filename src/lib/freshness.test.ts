import { describe, expect, it } from "vitest";
import { isStale, syncPlan, type SyncInfo } from "./freshness";

const MIN = 60_000;
const now = 1_800_000_000_000;
const info = (over: Partial<SyncInfo> = {}): SyncInfo => ({
  skins: 2000,
  catalogSyncedAt: now - MIN,
  pricesSyncedAt: now - MIN,
  pricesCooldownMs: 0,
  limits: { autoUpdateMinutes: 0 },
  ...over,
});

describe("isStale", () => {
  it("is stale after an hour, or when never synced", () => {
    expect(isStale(now - 60 * MIN, now)).toBe(false);
    expect(isStale(now - 61 * MIN, now)).toBe(true);
    expect(isStale(null, now)).toBe(true);
  });
});

describe("syncPlan", () => {
  it("does nothing when everything is fresh", () => {
    expect(syncPlan(info(), now, true)).toEqual({
      catalog: false,
      prices: false,
    });
  });
  it("updates both on the very first run", () => {
    const first = info({
      skins: 0,
      catalogSyncedAt: null,
      pricesSyncedAt: null,
    });
    expect(syncPlan(first, now, true)).toEqual({ catalog: true, prices: true });
  });
  it("updates old prices on open, but not later unless auto update is on", () => {
    const old = info({ pricesSyncedAt: now - 90 * MIN });
    expect(syncPlan(old, now, true).prices).toBe(true);
    expect(syncPlan(old, now, false).prices).toBe(false);
    expect(
      syncPlan({ ...old, limits: { autoUpdateMinutes: 30 } }, now, false)
        .prices,
    ).toBe(true);
  });
  it("never asks Skinport during the cooldown", () => {
    const wait = info({ pricesSyncedAt: null, pricesCooldownMs: MIN });
    expect(syncPlan(wait, now, true).prices).toBe(false);
  });
});
