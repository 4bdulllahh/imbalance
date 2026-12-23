import { getDb, getLimits, setMeta } from "@/lib/db";
import { fetchSkinport, saveSkinport } from "@/lib/prices/skinport";
import { skinportWait } from "@/lib/sync-state";
import { isSameOrigin } from "@/lib/same-origin";
import { errorResponse, forbidden } from "../../errors";

export async function POST(req: Request) {
  if (!isSameOrigin(req)) return forbidden();
  const db = getDb();
  const every = getLimits(db).skinportMinutes;
  const wait = skinportWait(db, every * 60_000);
  if (wait > 0) {
    const min = Math.ceil(wait / 60_000);
    return Response.json(
      {
        error: `Skinport was asked for prices a moment ago. Your limit is one Skinport update every ${every} minutes (change it in Settings), try again in ${min} min.`,
      },
      { status: 429 },
    );
  }
  setMeta(db, "skinport_tried_at", String(Date.now()));
  try {
    return Response.json(saveSkinport(db, await fetchSkinport()));
  } catch (err) {
    return errorResponse(err, 502);
  }
}
