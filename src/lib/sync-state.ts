import type { DatabaseSync } from "node:sqlite";
import { getMeta } from "./db";

/**
 * Milliseconds left before Skinport may be asked again. Failed tries count too: retrying
 * them right away is what gets an IP blocked.
 */
export const skinportWait = (
  db: DatabaseSync,
  cooldownMs: number,
  now = Date.now(),
) =>
  Math.max(
    cooldownLeft(db, "skinport_synced_at", cooldownMs, now),
    cooldownLeft(db, "skinport_tried_at", cooldownMs, now),
  );

/** Milliseconds left before a sync may run again, 0 when it's allowed now. */
export function cooldownLeft(
  db: DatabaseSync,
  key: string,
  cooldownMs: number,
  now = Date.now(),
): number {
  const last = Number(getMeta(db, key) ?? 0);
  return Math.max(0, last + cooldownMs - now);
}
