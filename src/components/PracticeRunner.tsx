"use client";

import { useState } from "react";
import type { PracticeRun } from "@/lib/practice";
import type { ScanContract } from "@/lib/scan";
import { ChanceBar, worstText } from "./ContractCard";
import { useMoney } from "./Money";
import { Reel } from "./Reel";
import { ResultCard } from "./ResultCard";
import { Modal } from "./ui";

/** Runs one contract with fake money, as often as the balance allows. */
export function PracticeRunner({
  contract: c,
  onClose,
}: {
  contract: ScanContract;
  onClose: () => void;
}) {
  const { money } = useMoney();
  const [state, setState] = useState<{
    busy?: boolean;
    error?: string;
    run?: PracticeRun;
    /** The strip is still rolling. */
    rolling?: boolean;
    balanceCents?: number;
  }>({});

  async function run() {
    setState((s) => ({ balanceCents: s.balanceCents, busy: true }));
    try {
      const res = await fetch("/api/practice", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "run",
          contract: {
            tier: c.tier,
            market: c.market,
            stattrak: c.stattrak,
            items: c.inputs.map((i) => ({
              marketHashName: i.option.marketHashName,
              collectionId: i.option.collectionId,
              count: i.count,
            })),
          },
        }),
      });
      const json = (await res.json()) as {
        run: PracticeRun;
        balanceCents: number;
        error?: string;
      };
      if (!res.ok) throw new Error(json.error ?? "That didn't work.");
      setState({
        run: json.run,
        rolling: true,
        balanceCents: json.balanceCents,
      });
    } catch (err) {
      setState((s) => ({
        balanceCents: s.balanceCents,
        error:
          err instanceof Error && !(err instanceof TypeError)
            ? err.message
            : "That didn't work. Is Imbalance still running?",
      }));
    }
  }

  const { run: result, rolling } = state;
  const reel = c.result.outcomes.map((o) => ({
    name: o.skin.name + (o.skin.phase ? ` (${o.skin.phase})` : ""),
    image: o.skin.image ?? null,
    probability: o.probability,
    profit: o.netCents > c.result.costCents,
  }));
  return (
    <Modal
      size="md"
      onClose={onClose}
      title="Practice trade-up"
      subtitle="Fake money, real prices and real odds."
    >
      {result && rolling ? (
        <Reel
          key={result.id}
          items={reel}
          won={
            reel.find((o) => o.name === result.item) ?? {
              image: result.image,
              probability: 0,
              profit: result.netCents > result.costCents,
            }
          }
          onDone={() => setState((s) => ({ ...s, rolling: false }))}
        />
      ) : result ? (
        <ResultCard key={result.id} {...result} />
      ) : (
        <div className="space-y-4">
          <p>
            Put in <strong className="num">{money(c.result.costCents)}</strong>{" "}
            and get about{" "}
            <strong className="num">{money(c.result.evCents)}</strong> back on
            average.
          </p>
          <ChanceBar chance={c.result.oddsToProfit} />
          <p className="text-sm text-muted">{worstText(c, money)}.</p>
        </div>
      )}
      {state.error && (
        <p role="alert" className="mt-4 text-sm text-bad">
          {state.error}
        </p>
      )}
      {!rolling && (
        <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
          <button
            className="btn-primary px-6 py-3 text-base"
            disabled={state.busy}
            onClick={() => void run()}
          >
            {state.busy ? "Trading up..." : result ? "Do it again" : "Trade up"}
          </button>
          {state.balanceCents != null && (
            <span className="text-sm text-muted">
              Practice money left:{" "}
              <strong className="num text-text">
                {money(state.balanceCents)}
              </strong>
            </span>
          )}
        </div>
      )}
    </Modal>
  );
}
