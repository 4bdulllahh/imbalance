/** Prices older than this update by themselves when the app is open, or show a warning. */
export const STALE_MS = 60 * 60_000;
/** New skins only arrive with game updates, so the skin list refreshes weekly. */
export const CATALOG_STALE_MS = 7 * 24 * 60 * 60_000;

export type SyncInfo = {
  skins: number;
  catalogSyncedAt: number | null;
  pricesSyncedAt: number | null;
  /** Milliseconds until Skinport may be asked again. */
  pricesCooldownMs: number;
  limits: { autoUpdateMinutes: number };
};

export const isStale = (syncedAt: number | null, now: number) =>
  syncedAt == null || now - syncedAt > STALE_MS;

/**
 * What to update now without the user asking. `opening` is the first check after the app
 * opens; later checks only run when the user turned on auto update in Settings.
 */
export function syncPlan(s: SyncInfo, now: number, opening: boolean) {
  const age = now - (s.pricesSyncedAt ?? 0);
  const every = s.limits.autoUpdateMinutes * 60_000;
  const due =
    (opening && isStale(s.pricesSyncedAt, now)) || (every > 0 && age >= every);
  return {
    catalog:
      opening &&
      (s.skins === 0 || now - (s.catalogSyncedAt ?? 0) > CATALOG_STALE_MS),
    prices: due && s.pricesCooldownMs === 0,
  };
}
