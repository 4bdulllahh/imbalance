"use client";

import { useCallback, useEffect, useState } from "react";
import type { PracticeState } from "@/lib/practice";
import type { ScanContract } from "@/lib/scan";
import { CardSkeleton, ContractCard } from "./ContractCard";
import { CountUp } from "./CountUp";
import { useMoney } from "./Money";
import { PracticeRunner } from "./PracticeRunner";
import { Term } from "./Term";
import { SkinImage, SkinName } from "./ui";
import { useBest } from "./useBest";

export function Practice() {
  const { money } = useMoney();
  const [state, setState] = useState<PracticeState | null>(null);
  const [error, setError] = useState("");
  const [picked, setPicked] = useState<ScanContract | null>(null);
  const best = useBest(state?.balanceCents ?? null, {
    useOwned: false,
    enabled: state != null && state.balanceCents > 0,
  });

  const load = useCallback(
    () =>
      fetch("/api/practice")
        .then((r) => r.json() as Promise<PracticeState>)
        .then(setState)
        .catch(() =>
          setError("Could not load practice. Is Imbalance still running?"),
        ),
    [],
  );
  useEffect(() => {
    void load();
  }, [load]);

  async function reset() {
    if (
      !confirm(
        "Start over with fresh practice money? Your practice history is deleted. My skins is not touched.",
      )
    )
      return;
    const res = await fetch("/api/practice", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "reset" }),
    });
    if (res.ok) setState((await res.json()) as PracticeState);
    else setError("Could not start over. Try again.");
  }

  if (error)
    return (
      <p role="alert" className="text-bad">
        {error}
      </p>
    );
  if (!state) return <CardSkeleton big />;
  const { runs, profitCents, expectedCents } = state;
  return (
    <div className="space-y-6">
      <section className="panel p-5 sm:p-8">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold sm:text-3xl">Practice</h1>
            <p className="text-sm text-muted">
              Try <Term k="tradeup">trade-ups</Term> with fake money at
              today&apos;s real prices and odds. Nothing here is real.
            </p>
          </div>
          {runs.length > 0 && (
            <button className="btn" onClick={() => void reset()}>
              Start over
            </button>
          )}
        </div>
        <div className="mt-5 text-sm text-muted">Practice money</div>
        <div className="num text-5xl leading-none sm:text-6xl">
          <CountUp value={state.balanceCents} format={money} />
        </div>
        {runs.length > 0 && (
          <p className="mt-4 text-sm">
            {runs.length} {runs.length === 1 ? "trade-up" : "trade-ups"},{" "}
            {state.wins} made money. You are{" "}
            <strong className={profitCents >= 0 ? "text-good" : "text-bad"}>
              {profitCents >= 0 ? "up" : "down"} {money(Math.abs(profitCents))}
            </strong>
            , or {money(Math.round(profitCents / runs.length))} per trade-up.
            The usual average for these is{" "}
            {money(Math.round(expectedCents / runs.length))} each. The more you
            do, the closer your average gets to it.
          </p>
        )}
      </section>

      <section className="space-y-3">
        <h2 className="text-lg font-bold">Pick one to try</h2>
        {state.balanceCents > 0 && best.loading ? (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {[0, 1, 2].map((i) => (
              <CardSkeleton key={i} />
            ))}
          </div>
        ) : best.contracts.length === 0 || state.balanceCents <= 0 ? (
          <p className="panel p-4 text-sm">
            {best.error ??
              "No good trade-up fits what is left. That happens with real money too. Press Start over to try again."}
          </p>
        ) : (
          <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {best.contracts.slice(0, 6).map((c, i) => (
              <li key={c.tier + c.key} className="min-w-0">
                <ContractCard
                  contract={c}
                  index={i}
                  onOpen={() => setPicked(c)}
                />
              </li>
            ))}
          </ul>
        )}
      </section>

      {runs.length > 0 && (
        <section className="space-y-3">
          <h2 className="text-lg font-bold">What you got</h2>
          <ul className="panel divide-y divide-line">
            {runs.slice(0, 20).map((r) => (
              <li key={r.id} className="flex items-center gap-3 p-3 text-sm">
                {r.image && <SkinImage src={r.image} className="h-10" />}
                <span className="min-w-0 flex-1">
                  <SkinName name={r.item} rarity={r.rarity} />
                  <span className="block text-xs text-muted">
                    Paid {money(r.costCents)}, sold for {money(r.netCents)}
                  </span>
                </span>
                <strong
                  className={`num ${r.netCents >= r.costCents ? "text-good" : "text-bad"}`}
                >
                  {r.netCents > r.costCents && "+"}
                  {money(r.netCents - r.costCents)}
                </strong>
              </li>
            ))}
          </ul>
        </section>
      )}

      {picked && (
        <PracticeRunner
          contract={picked}
          onClose={() => {
            setPicked(null);
            void load();
          }}
        />
      )}
    </div>
  );
}
