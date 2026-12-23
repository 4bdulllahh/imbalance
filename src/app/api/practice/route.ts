import { randomInt } from "node:crypto";
import { z } from "zod";
import { connection } from "next/server";
import { getDb } from "@/lib/db";
import {
  practiceSchema,
  practiceState,
  resetPractice,
  runPractice,
} from "@/lib/practice";
import { isSameOrigin } from "@/lib/same-origin";
import { errorResponse, forbidden } from "../errors";

export async function GET() {
  await connection();
  return Response.json(practiceState(getDb()));
}

const actionSchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("run"), contract: practiceSchema }),
  z.object({ action: z.literal("reset") }),
]);

export async function POST(req: Request) {
  if (!isSameOrigin(req)) return forbidden();
  try {
    const parsed = actionSchema.safeParse(await req.json());
    if (!parsed.success)
      throw new Error("That trade-up can't be practised. Pick another one.");
    const db = getDb();
    if (parsed.data.action === "reset") {
      resetPractice(db);
      return Response.json(practiceState(db));
    }
    const random = randomInt(2 ** 32) / 2 ** 32;
    const run = runPractice(db, parsed.data.contract, random, Date.now());
    return Response.json({ run, balanceCents: practiceState(db).balanceCents });
  } catch (err) {
    return errorResponse(err, 400);
  }
}
