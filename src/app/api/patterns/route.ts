import { getDb } from "@/lib/db";
import { patternScore } from "@/lib/pattern-data";
import {
  estimatePattern,
  isClean,
  MAX_PATTERN,
  patternKind,
  timesNormal,
} from "@/lib/patterns";
import { normalPrice, patternSales } from "@/lib/prices/csfloat-sales";

/** Real sales by pattern for one market name, and what one pattern number is worth. */
export async function GET(req: Request) {
  const p = new URL(req.url).searchParams;
  const name = p.get("name")?.slice(0, 200) ?? "";
  const kind = patternKind(name);
  if (!kind)
    return Response.json(
      { error: "The pattern isn't known to change this skin's price." },
      { status: 400 },
    );
  const typed = p.get("pattern");
  const pattern = typed ? Number(typed) : null;
  if (
    pattern != null &&
    !(Number.isInteger(pattern) && pattern >= 0 && pattern <= MAX_PATTERN)
  )
    return Response.json(
      { error: `A pattern number is a whole number from 0 to ${MAX_PATTERN}.` },
      { status: 400 },
    );

  const { sales, error } = await patternSales(getDb(), name);
  const normalCents = normalPrice(sales);
  const score = pattern == null ? null : patternScore(name, pattern);
  return Response.json({
    kind,
    normalCents,
    count: sales.length,
    score,
    estimate:
      score && normalCents != null
        ? estimatePattern(sales, kind, score.score, normalCents)
        : null,
    same: sales.filter((s) => s.pattern === pattern).slice(0, 5),
    // The most special ones first, so it's clear what buyers pay extra for.
    top: sales
      .filter(isClean)
      .sort((a, b) => timesNormal(b) - timesNormal(a))
      .slice(0, 8),
    error,
  });
}
