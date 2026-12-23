import { hasFade } from "./fade";

/** fade: how much of the fade shows. blue: how blue the front is. marble: no known formula. */
export type PatternKind = "fade" | "blue" | "marble";

/** Highest pattern number a skin can have (999, or 1000 from a trade-up). */
export const MAX_PATTERN = 1000;

/** "StatTrak™ AK-47 | Case Hardened (Field-Tested)" to its weapon and finish. */
export function splitName(name: string): { weapon: string; finish: string } {
  const [weapon = "", finish = ""] = name
    .replace(/^★ /, "")
    .replace(/^StatTrak™ |^Souvenir /, "")
    .replace(/ \([^)]*\)$/, "")
    .split(" | ");
  return { weapon, finish };
}

/** Which kind of pattern changes this skin's price, or null when none is known to. */
export function patternKind(name: string): PatternKind | null {
  const { weapon, finish } = splitName(name);
  if (/Gloves|Wraps/.test(weapon)) return null;
  if (hasFade(weapon, finish)) return "fade";
  if (finish === "Case Hardened" || finish === "Heat Treated") return "blue";
  if (finish === "Marble Fade") return "marble";
  return null;
}

export type PatternScore = {
  /** Fade or blue on the front, in percent. */
  score: number;
  /** Blue on the back, in percent. */
  back: number | null;
  /** Share of all patterns that score lower, 0 to 1. */
  betterThan: number;
};

export type PatternSale = {
  id: string;
  pattern: number;
  /** Fade or blue in percent. Null for finishes without a formula. */
  score: number | null;
  /** CSFloat's own tag, like "Fire & Ice". */
  tag: string | null;
  priceCents: number;
  /** What this skin normally cost that day, at this float. */
  normalCents: number;
  /** Market value of the stickers and charm on it. */
  extrasCents: number;
  soldAt: number;
};

/** Expensive stickers push a price up too, so those sales say nothing about the pattern. */
export const isClean = (s: PatternSale) =>
  s.normalCents > 0 && s.extrasCents <= s.priceCents * 0.1;

/** How many times the normal price it sold for. */
export const timesNormal = (s: PatternSale) => s.priceCents / s.normalCents;

/** How close two patterns must be to count as similar, in percentage points. */
const SIMILAR: Record<PatternKind, number> = { fade: 1.5, blue: 5, marble: 0 };
const MIN_SALES = 3;
const MAX_SALES = 7;

export type PatternEstimate = {
  cents: number;
  lowCents: number;
  highCents: number;
  times: number;
  sales: number;
};

/**
 * What a pattern is worth: the middle of what the most similar patterns really sold for,
 * measured against the normal price so float and price changes don't get in the way. Null
 * with fewer than three similar sales: no guess is better than a made-up one.
 */
export function estimatePattern(
  sales: readonly PatternSale[],
  kind: PatternKind,
  score: number,
  normalCents: number,
): PatternEstimate | null {
  const distance = (s: PatternSale) => Math.abs((s.score ?? NaN) - score);
  const times = sales
    .filter((s) => isClean(s) && distance(s) <= SIMILAR[kind])
    .sort((a, b) => distance(a) - distance(b) || b.soldAt - a.soldAt)
    .slice(0, MAX_SALES)
    .map(timesNormal)
    .sort((a, b) => a - b);
  if (times.length < MIN_SALES) return null;
  const mid = times.length >> 1;
  const middle =
    times.length % 2 ? times[mid] : (times[mid - 1] + times[mid]) / 2;
  return {
    cents: Math.round(middle * normalCents),
    lowCents: Math.round(times[0] * normalCents),
    highCents: Math.round(times[times.length - 1] * normalCents),
    times: middle,
    sales: times.length,
  };
}

/** "98.1% fade" or "62% blue". */
export function patternLabel(kind: PatternKind, score: number): string {
  // Rounded down: 99.96% isn't a full fade.
  return kind === "fade"
    ? `${(Math.floor(score * 10) / 10).toFixed(1)}% fade`
    : `${Math.round(score)}% blue`;
}
