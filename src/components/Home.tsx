"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { DEFAULT_PREFS, HOMES, type HomeChoice } from "@/lib/prefs";
import { PATH_STEPS, pathProgress, type PathStep } from "@/lib/path";
import type { ScanContract } from "@/lib/scan";
import type { NextStep } from "@/lib/timeline";
import type { Holding, Portfolio } from "@/lib/tracker";
import { AskAi } from "./AskAi";
import { CardSkeleton, ContractCard } from "./ContractCard";
import { ContractDetail } from "./ContractDetail";
import { CountUp } from "./CountUp";
import { useMoney } from "./Money";
import { PlainSearch } from "./PlainSearch";
import { usePrices } from "./Prices";
import { Setup } from "./Setup";
import { Term } from "./Term";
import { NextSteps } from "./Tracker";
import { Field, numeric } from "./ui";
import { savePrefs, usePrefs } from "./usePrefs";

export const HOME_LABELS: Record<HomeChoice, string> = {
  pick: "Best trade-up now",
  budget: "What can I afford?",
  money: "My money",
  path: "Step by step",
};

type TrackerData = {
  holdings: Holding[];
  portfolio: Portfolio;
  steps: NextStep[];
  comeBackAt: number | null;
};

/** The best contracts for a budget. Waits for fresh prices, reloads when they change. */
function useBest(budgetCents: number | null, enabled = true) {
  const { status, busy } = usePrices();
  const ready = enabled && status?.pricesSyncedAt != null && busy === null;
  const key = `${budgetCents}|${status?.pricesSyncedAt}`;
  const [state, setState] = useState<{
    key: string;
    contracts: ScanContract[];
    error?: string;
  }>({ key: "", contracts: [] });
  useEffect(() => {
    if (!ready) return;
    const ctrl = new AbortController();
    const t = setTimeout(() => {
      fetch(`/api/best?budget=${(budgetCents ?? 0) / 100}`, {
        signal: ctrl.signal,
      })
        .then(async (r) => {
          if (!r.ok) throw new Error();
          const json = (await r.json()) as { contracts: ScanContract[] };
          setState({ key, contracts: json.contracts });
        })
        .catch(() => {
          if (!ctrl.signal.aborted)
            setState({
              key,
              contracts: [],
              error: "Could not search. Is Imbalance still running?",
            });
        });
    }, 300);
    return () => {
      clearTimeout(t);
      ctrl.abort();
    };
  }, [key, ready, budgetCents]);
  return { ...state, loading: !ready || state.key !== key };
}

export function Home() {
  const prefs = usePrefs();
  const { status } = usePrices();
  const [tracker, setTracker] = useState<TrackerData | null>(null);
  const [loads, setLoads] = useState(0);
  const [selected, setSelected] = useState<ScanContract | null>(null);
  const hasAi =
    status &&
    ["GEMINI_API_KEY", "GROQ_API_KEY", "OPENROUTER_API_KEY"].some(
      (k) => status.keys[k],
    );

  useEffect(() => {
    fetch("/api/tracker")
      .then((r) => r.json() as Promise<TrackerData>)
      .then(setTracker)
      .catch((err: unknown) => console.error(err));
  }, [loads]);

  if (!prefs.ready) return <CardSkeleton big />;
  if (!prefs.setupDone) return <Setup />;
  const steps = tracker && (
    <NextSteps steps={tracker.steps} comeBackAt={tracker.comeBackAt} />
  );
  return (
    <div className="space-y-6">
      {prefs.home === "pick" && (
        <>
          <PickHome onOpen={setSelected} />
          {steps}
        </>
      )}
      {prefs.home === "budget" && (
        <>
          <BudgetHome onOpen={setSelected} />
          {steps}
        </>
      )}
      {prefs.home === "money" && (
        <>
          <MoneyHome tracker={tracker} />
          {steps}
          <section className="space-y-3">
            <h2 className="text-lg font-bold">Your next trade-up</h2>
            <BestGrid onOpen={setSelected} count={3} />
          </section>
        </>
      )}
      {prefs.home === "path" && (
        <PathHome tracker={tracker} onOpen={setSelected} />
      )}

      {hasAi && (
        <section className="panel space-y-2 p-4">
          <h2 className="font-semibold">Ask the AI</h2>
          <PlainSearch />
          <AskAi
            topic="question"
            needsQuestion
            placeholder="e.g. Which of my skins should I sell first?"
          />
        </section>
      )}

      <Field label="What Home shows" className="ml-auto w-52">
        <HomePicker />
      </Field>

      {selected && (
        <ContractDetail
          contract={selected}
          onClose={() => {
            setSelected(null);
            // They may have logged a purchase in the popup.
            setLoads((n) => n + 1);
          }}
        />
      )}
    </div>
  );
}

export function HomePicker() {
  const { home } = usePrefs();
  return (
    <select
      className="input"
      value={home}
      onChange={(e) => savePrefs({ home: e.target.value as HomeChoice })}
    >
      {HOMES.map((h) => (
        <option key={h} value={h}>
          {HOME_LABELS[h]}
          {h === DEFAULT_PREFS.home ? " (default)" : ""}
        </option>
      ))}
    </select>
  );
}

type Open = (c: ScanContract) => void;

function PickHome({ onOpen }: { onOpen: Open }) {
  const { money } = useMoney();
  const { budgetCents } = usePrefs();
  const { contracts, loading, error } = useBest(budgetCents);
  const [best, ...more] = contracts;
  return (
    <>
      <div>
        <h1 className="text-2xl font-bold sm:text-3xl">
          Best trade-up right now
        </h1>
        <p className="text-sm text-muted">
          {budgetCents
            ? `For up to ${money(budgetCents)}. `
            : "For any budget. "}
          Highest <Term k="average">average profit</Term> that wins at least
          half the time.
        </p>
      </div>
      {loading ? (
        <Loading>
          <CardSkeleton big />
        </Loading>
      ) : !best ? (
        <Nothing error={error} />
      ) : (
        <>
          <ContractCard big contract={best} onOpen={() => onOpen(best)} />
          {best.result.oddsToProfit < 0.5 && (
            <p className="text-sm text-bad">
              Nothing wins at least half the time right now, so this one loses
              more often than it wins.
            </p>
          )}
          {more.length > 0 && (
            <section className="space-y-3">
              <div className="flex items-baseline justify-between gap-3">
                <h2 className="text-lg font-bold">More good ones</h2>
                <Link
                  href="/tradeups"
                  className="text-sm text-accent underline"
                >
                  See all trade-ups
                </Link>
              </div>
              <Cards contracts={more.slice(0, 3)} onOpen={onOpen} />
            </section>
          )}
        </>
      )}
    </>
  );
}

const QUICK = [5, 10, 25, 50, 100];

function BudgetHome({ onOpen }: { onOpen: Open }) {
  const { currency, rates } = useMoney();
  const { budgetCents } = usePrefs();
  const rate = rates[currency] ?? 1;
  const [typed, setTyped] = useState<string | null>(null);
  const shown =
    typed ??
    (budgetCents ? String(Math.round((budgetCents / 100) * rate)) : "");
  const save = (text: string) => {
    setTyped(text);
    const usd = Math.round((Number(text) / rate) * 100);
    savePrefs({ budgetCents: usd > 0 ? usd : null });
  };
  return (
    <>
      <div className="panel p-5 text-center sm:p-8">
        <h1 className="text-2xl font-bold sm:text-3xl">
          <label htmlFor="home-budget">How much do you want to spend?</label>
        </h1>
        <div className="mt-4 flex items-center justify-center gap-3">
          <input
            id="home-budget"
            className="input num w-40 text-center text-3xl"
            inputMode="decimal"
            placeholder="Any"
            value={shown}
            onChange={(e) => save(numeric(e.target.value))}
          />
          <span className="text-muted">{currency}</span>
        </div>
        <div className="mt-4 flex flex-wrap justify-center gap-2">
          {QUICK.map((q) => (
            <button key={q} className="btn" onClick={() => save(String(q))}>
              {q}
            </button>
          ))}
        </div>
        <p className="mt-4 text-xs text-muted">
          Only spend what you can afford to lose.
        </p>
      </div>
      <BestGrid onOpen={onOpen} count={6} />
    </>
  );
}

function MoneyHome({ tracker }: { tracker: TrackerData | null }) {
  const { money } = useMoney();
  if (!tracker) return <CardSkeleton big />;
  const p = tracker.portfolio;
  const total = p.realizedCents + p.unrealizedCents;
  return (
    <section className="panel p-5 sm:p-8">
      <h1 className="text-sm text-muted">Your total profit so far</h1>
      <div
        className={`num mt-1 text-5xl leading-none sm:text-6xl ${total >= 0 ? "text-good" : "text-bad"}`}
      >
        {total > 0 && "+"}
        <CountUp value={total} format={money} />
      </div>
      <dl className="mt-5 grid gap-3 text-sm sm:grid-cols-3">
        {[
          ["Already made from sales", p.realizedCents],
          ["If you sold everything now", p.unrealizedCents],
          ["Worth of what you hold", p.valueCents],
        ].map(([label, cents]) => (
          <div key={label}>
            <dt className="text-muted">{label}</dt>
            <dd className="num text-xl">{money(Number(cents))}</dd>
          </div>
        ))}
      </dl>
      <Link href="/tracker" className="btn mt-5 inline-block">
        Open My skins
      </Link>
    </section>
  );
}

const PATH_TEXT: Record<PathStep, { title: string; text: string }> = {
  prices: {
    title: "Get today's prices",
    text: "Imbalance does this by itself when you open it.",
  },
  buy: {
    title: "Pick a trade-up and buy its skins",
    text: "Open one below. It shows what to buy, then press 'I bought these'.",
  },
  wait: {
    title: "Wait for the trade lock",
    text: "Bought skins are locked for a few days. We show the date below.",
  },
  tradeup: {
    title: "Do the trade-up in CS2",
    text: "Then open My skins, tick the skins you used and record what you got.",
  },
  sell: {
    title: "Sell what you got",
    text: "Sell it, then press Sold under My skins to see your real profit.",
  },
};

function PathHome({
  tracker,
  onOpen,
}: {
  tracker: TrackerData | null;
  onOpen: Open;
}) {
  const { status } = usePrices();
  if (!tracker || !status) return <CardSkeleton big />;
  const { done, current } = pathProgress({
    hasPrices: status.pricesSyncedAt != null,
    holdings: tracker.holdings,
    locked: tracker.steps.filter((s) => s.kind === "wait").length,
  });
  const count = PATH_STEPS.filter((s) => done[s]).length;
  return (
    <>
      <div>
        <h1 className="text-2xl font-bold sm:text-3xl">
          {current ? "Your first trade-up" : "You did your first trade-up"}
        </h1>
        <p className="text-sm text-muted">
          {count} of {PATH_STEPS.length} steps done. New to this? Tap{" "}
          <Term k="tradeup">trade-up</Term> to see what it is.
        </p>
      </div>
      <ol className="space-y-2">
        {PATH_STEPS.map((s, i) => (
          <li
            key={s}
            aria-current={s === current ? "step" : undefined}
            className={`panel rise flex items-center gap-4 p-4 ${s === current ? "border-accent" : done[s] ? "" : "opacity-60"}`}
            style={{ "--i": i } as React.CSSProperties}
          >
            <span
              className={`num grid size-9 shrink-0 place-items-center rounded-full ${done[s] ? "bg-good/20 text-good" : "bg-accent/15 text-accent"}`}
            >
              <span aria-hidden>{done[s] ? "✓" : i + 1}</span>
              {done[s] && <span className="sr-only">Done</span>}
            </span>
            <div className="min-w-0 flex-1">
              <div className="font-semibold">{PATH_TEXT[s].title}</div>
              <div className="text-sm text-muted">{PATH_TEXT[s].text}</div>
            </div>
            {s === current && (s === "tradeup" || s === "sell") && (
              <Link href="/tracker" className="btn-primary shrink-0">
                Open My skins
              </Link>
            )}
          </li>
        ))}
      </ol>
      <NextSteps steps={tracker.steps} comeBackAt={tracker.comeBackAt} />
      {(current === "buy" || current === null) && (
        <BestGrid onOpen={onOpen} count={3} />
      )}
    </>
  );
}

function BestGrid({ onOpen, count }: { onOpen: Open; count: number }) {
  const { budgetCents } = usePrefs();
  const { contracts, loading, error } = useBest(budgetCents);
  if (loading)
    return (
      <Loading>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: count }, (_, i) => (
            <CardSkeleton key={i} />
          ))}
        </div>
      </Loading>
    );
  if (!contracts.length) return <Nothing error={error} />;
  return <Cards contracts={contracts.slice(0, count)} onOpen={onOpen} />;
}

function Cards({
  contracts,
  onOpen,
}: {
  contracts: ScanContract[];
  onOpen: Open;
}) {
  return (
    <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
      {contracts.map((c, i) => (
        <li key={c.tier + c.key} className="min-w-0">
          <ContractCard contract={c} index={i} onOpen={() => onOpen(c)} />
        </li>
      ))}
    </ul>
  );
}

const Loading = ({ children }: { children: React.ReactNode }) => (
  <div role="status">
    <p className="mb-3 text-sm text-muted">
      Checking every rarity for the best ones...
    </p>
    {children}
  </div>
);

const Nothing = ({ error }: { error?: string }) => (
  <p role={error ? "alert" : undefined} className="panel p-4 text-sm">
    {error ??
      "Nothing safe and profitable for this budget right now. Prices change every day, so try a higher budget or come back tomorrow."}
  </p>
);
