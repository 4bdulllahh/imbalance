import { getDb } from "@/lib/db";
import { patternScore } from "@/lib/pattern-data";
import { estimatePattern, patternKind, patternLabel } from "@/lib/patterns";
import { normalPrice, patternSales } from "@/lib/prices/csfloat-sales";
import { getKey } from "@/lib/keys";
import {
  fetchListings,
  savedListings,
  saveListings,
  type Listing,
} from "@/lib/prices/csfloat";
import { errorResponse } from "../errors";

export type PricedListing = Listing & {
  /** "62% blue", for finishes where the pattern matters. */
  look?: string;
  /** What similar patterns really sold for. */
  worthCents?: number;
};

async function withPatterns(
  name: string,
  listings: Listing[],
): Promise<PricedListing[]> {
  const kind = patternKind(name);
  if (!kind) return listings;
  const { sales } = await patternSales(getDb(), name);
  const normal = normalPrice(sales);
  return listings.map((l) => {
    const s = l.paintSeed == null ? null : patternScore(name, l.paintSeed);
    if (!s) return l;
    const e =
      normal == null ? null : estimatePattern(sales, kind, s.score, normal);
    return {
      ...l,
      look: patternLabel(kind, s.score),
      worthCents: e?.cents,
    };
  });
}

/** CSFloat listings with floats for one market name. Reuses saved ones for 10 minutes. */
export async function GET(req: Request) {
  const name = new URL(req.url).searchParams.get("name")?.slice(0, 200);
  if (!name)
    return Response.json({ error: "Pick a skin first." }, { status: 400 });
  const key = getKey("CSFLOAT_API_KEY");
  if (!key)
    return Response.json(
      {
        error: "Add a free CSFloat key to see listings with floats.",
        needsKey: true,
      },
      { status: 400 },
    );

  const db = getDb();
  const saved = savedListings(db, name);
  if (saved.fresh)
    return Response.json({
      listings: await withPatterns(name, saved.listings),
    });
  try {
    const listings = await fetchListings(key, name);
    saveListings(db, name, listings);
    return Response.json({ listings: await withPatterns(name, listings) });
  } catch (err) {
    return errorResponse(err, 502);
  }
}
