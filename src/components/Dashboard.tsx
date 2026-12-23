"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import type { NextStep } from "@/lib/timeline";
import { NextSteps } from "./Tracker";
import { AskAi } from "./AskAi";
import { PlainSearch } from "./PlainSearch";
import { usePrices } from "./Prices";
import { formatAgo } from "@/lib/format";

export function Dashboard() {
  const { status, now, busy, update } = usePrices();
  const empty = status && status.skins === 0;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold">Dashboard</h1>
        <p className="text-sm text-muted">
          Update the skin list and prices, then look for trade-ups and deals.
          Log what you buy on the Tracker page.
        </p>
      </div>

      <TrackerSteps />

      <section className="panel space-y-2 p-4">
        <h2 className="font-semibold">Ask the AI</h2>
        <p className="text-sm text-muted">
          Uses your own Gemini, Groq or OpenRouter key. Describe what to find
          and it opens the right page with the filters set, or ask a question
          about your Tracker below.
        </p>
        <PlainSearch />
        <AskAi
          topic="question"
          needsQuestion
          placeholder="e.g. Which of my skins should I sell first?"
        />
      </section>

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="panel p-4">
          <h2 className="font-semibold">Skin list</h2>
          <p className="mt-1 text-sm text-muted">
            {status
              ? `${status.skins} skins in ${status.collections} collections`
              : "Loading..."}
            <br />
            Updated {formatAgo(status?.catalogSyncedAt ?? null, now)}
          </p>
          <button
            className="btn-primary mt-3"
            disabled={busy !== null}
            onClick={() => void update("catalog")}
          >
            {busy === "catalog" ? "Updating..." : "Update skin list"}
          </button>
        </div>
        <div className="panel p-4">
          <h2 className="font-semibold">Prices (Skinport)</h2>
          <p className="mt-1 text-sm text-muted">
            {status
              ? `${status.prices} prices, ${status.snapshots} saved for charts`
              : "Loading..."}
            <br />
            Updated {formatAgo(status?.pricesSyncedAt ?? null, now)}
          </p>
          <button
            className="btn-primary mt-3"
            disabled={busy !== null}
            onClick={() => void update("prices")}
          >
            {busy === "prices" ? "Updating..." : "Update prices"}
          </button>
          {status && status.pricesCooldownMs > 0 && (
            <p className="mt-2 text-xs text-muted">
              Your limit is one Skinport update every{" "}
              {status.limits.skinportMinutes} minutes (change it in{" "}
              <Link href="/settings" className="underline">
                Settings
              </Link>
              ). Next in {Math.ceil(status.pricesCooldownMs / 60_000)} min.
            </p>
          )}
        </div>
      </div>

      {status && !empty && (
        <Link href="/catalog" className="btn inline-block">
          Browse skins
        </Link>
      )}
    </div>
  );
}

/** Next steps from the tracker, if the user has logged anything. */
function TrackerSteps() {
  const [data, setData] = useState<{
    steps: NextStep[];
    comeBackAt: number | null;
  } | null>(null);
  useEffect(() => {
    fetch("/api/tracker")
      .then(
        (r) =>
          r.json() as Promise<{ steps: NextStep[]; comeBackAt: number | null }>,
      )
      .then(setData)
      .catch(() => setData(null));
  }, []);
  return data ? (
    <NextSteps steps={data.steps} comeBackAt={data.comeBackAt} />
  ) : null;
}
