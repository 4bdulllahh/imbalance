import blue from "./data/blue.json";
import { fadePercentages } from "./fade";
import { patternKind, splitName, type PatternScore } from "./patterns";

const BLUE: Record<string, { front: string; back: string }> = blue;
type Scores = { front: (number | null)[]; back: (number | null)[] };
const cache = new Map<string, Scores | null>();

const numbers = (csv: string) =>
  csv ? csv.split(",").map((v) => (v === "" ? null : Number(v))) : [];

function load(name: string): Scores | null {
  const { weapon, finish } = splitName(name);
  const kind = patternKind(name);
  if (kind === "fade")
    return { front: fadePercentages(weapon, finish), back: [] };
  const row = kind === "blue" ? BLUE[`${weapon} | ${finish}`] : undefined;
  return row ? { front: numbers(row.front), back: numbers(row.back) } : null;
}

/** How good one pattern number is on this skin. Null when there is no data for it. */
export function patternScore(
  name: string,
  pattern: number,
): PatternScore | null {
  const { weapon, finish } = splitName(name);
  const key = `${weapon} | ${finish}`;
  let s = cache.get(key);
  if (s === undefined) cache.set(key, (s = load(name)));
  const score = s?.front[pattern];
  if (s == null || score == null) return null;
  const known = s.front.filter((v) => v != null);
  return {
    score,
    back: s.back[pattern] ?? null,
    betterThan: known.filter((v) => v < score).length / known.length,
  };
}
