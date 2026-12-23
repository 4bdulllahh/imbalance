import { z } from "zod";

export const HOMES = ["pick", "budget", "money", "path"] as const;
export type HomeChoice = (typeof HOMES)[number];

/**
 * Choices kept in this browser. A broken or missing field falls back to its default on its
 * own, so one bad value never resets the rest.
 */
export const prefsSchema = z.object({
  /** Trade-ups as simple cards, or the full table ("Pro view"). */
  view: z.enum(["cards", "table"]).catch("cards"),
  home: z.enum(HOMES).catch("pick"),
  /** Most to spend on one trade-up, in USD cents. Null = any. */
  budgetCents: z.number().int().positive().nullable().catch(null),
  /** True once the first-visit questions were answered or skipped. */
  setupDone: z.boolean().catch(false),
});
export type Prefs = z.infer<typeof prefsSchema>;
export const DEFAULT_PREFS: Prefs = prefsSchema.parse({});

export function parsePrefs(json: string | null): Prefs {
  try {
    const r = prefsSchema.safeParse(JSON.parse(json ?? "{}"));
    return r.success ? r.data : DEFAULT_PREFS;
  } catch {
    return DEFAULT_PREFS;
  }
}
