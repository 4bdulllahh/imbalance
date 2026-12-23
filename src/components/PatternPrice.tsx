"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import {
  MAX_PATTERN,
  patternKind,
  patternLabel,
  splitName,
  timesNormal,
  type PatternEstimate,
  type PatternKind,
  type PatternSale,
  type PatternScore,
} from "@/lib/patterns";
import { useMoney } from "./Money";
import { Term } from "./Term";

type Answer = {
  kind: PatternKind;
  normalCents: number | null;
  count: number;
  score: PatternScore | null;
  estimate: PatternEstimate | null;
  same: PatternSale[];
  top: PatternSale[];
  error?: string;
};

const WHY: Record<PatternKind, string> = {
  blue: "Buyers pay extra for a lot of blue, above all on the front. The bluest ones are called blue gems.",
  fade: "Buyers pay extra when more of the fade shows. It mostly starts to matter close to 100%.",
  marble:
    "Buyers pay extra for red and blue without yellow, called Fire & Ice. No formula finds those, so compare your skin with real sales.",
};

const times = (x: number) => `${x < 10 ? x.toFixed(1) : Math.round(x)}x`;

/** What a pattern number is worth on this skin, from what similar ones really sold for. */
export function PatternPrice({
  name,
  names,
  onName,
}: {
  name: string;
  /** Every wear of this skin that has a price. */
  names: readonly string[];
  onName: (name: string) => void;
}) {
  const { money } = useMoney();
  const [typed, setTyped] = useState("");
  const [asked, setAsked] = useState("");
  const [state, setState] = useState<{ key: string; data?: Answer }>({
    key: "",
  });
  const key = `${name}|${asked}`;

  useEffect(() => {
    const ctrl = new AbortController();
    fetch(
      `/api/patterns?${new URLSearchParams({ name, ...(asked && { pattern: asked }) })}`,
      { signal: ctrl.signal },
    )
      .then((r) => r.json() as Promise<Answer>)
      .then((data) => setState({ key: `${name}|${asked}`, data }))
      .catch(() => {
        if (!ctrl.signal.aborted) setState({ key: `${name}|${asked}` });
      });
    return () => ctrl.abort();
  }, [name, asked]);

  const kind = patternKind(name);
  if (!kind) return null;
  const loading = state.key !== key;
  const d = state.data;
  return (
    <section className="mt-5 space-y-3 rounded-2xl border border-line bg-bg p-4 text-sm">
      <div>
        <h3 className="text-base font-semibold">What is your pattern worth?</h3>
        <p className="text-muted">
          Every {splitName(name).finish} has a{" "}
          <Term k="pattern">pattern number</Term>. {WHY[kind]}
        </p>
      </div>
      <form
        className="flex flex-wrap items-end gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          setAsked(typed);
        }}
      >
        <label className="block">
          <span className="block text-muted">Your skin</span>
          <select
            className="input mt-1"
            value={name}
            onChange={(e) => onName(e.target.value)}
          >
            {names.map((n) => (
              <option key={n} value={n}>
                {/^(★ )?StatTrak/.test(n)
                  ? "StatTrak "
                  : n.startsWith("Souvenir ")
                    ? "Souvenir "
                    : ""}
                {n.match(/\(([^)]*)\)$/)?.[1] ?? "No wear"}
              </option>
            ))}
          </select>
        </label>
        <label className="block">
          <span className="block text-muted">
            Pattern number (0 to {MAX_PATTERN})
          </span>
          <input
            className="input num mt-1 w-40"
            inputMode="numeric"
            required
            value={typed}
            onChange={(e) =>
              setTyped(e.target.value.replace(/\D/g, "").slice(0, 4))
            }
          />
        </label>
        <button className="btn-primary">Check</button>
      </form>

      <div role="status">
        {loading ? (
          <p className="text-muted">Looking at real sales...</p>
        ) : !d ? (
          <p className="text-bad">
            Could not check. Is Imbalance still running?
          </p>
        ) : (
          <>
            {d.error && <p className="text-bad">{d.error}</p>}
            {asked && !d.kind ? null : asked ? (
              <Result pattern={asked} data={d} />
            ) : null}
          </>
        )}
      </div>

      {!loading && d?.top && d.top.length > 0 && (
        <div className="overflow-x-auto">
          <table className="w-full">
            <caption className="mb-1 text-left font-medium">
              Paid the most over normal, out of {d.count} saved sales
            </caption>
            <thead className="text-left text-muted">
              <tr>
                <th className="py-1 font-normal">Pattern</th>
                <th className="font-normal">Look</th>
                <th className="font-normal">Sold for</th>
                <th className="font-normal">Normal price</th>
              </tr>
            </thead>
            <tbody>
              {d.top.map((s) => (
                <tr key={s.id} className="border-t border-line">
                  <td className="num py-1">{s.pattern}</td>
                  <td>
                    {s.score != null
                      ? patternLabel(kind, s.score)
                      : (s.tag ?? "-")}
                  </td>
                  <td>
                    {money(s.priceCents)}{" "}
                    <span className="text-muted">
                      ({times(timesNormal(s))})
                    </span>
                  </td>
                  <td>{money(s.normalCents)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="mt-2 text-xs text-muted">
            From CSFloat. Sales with expensive stickers are left out. Imbalance
            saves new sales each time you look, so prices get better over time.
          </p>
        </div>
      )}
    </section>
  );
}

function Result({ pattern, data: d }: { pattern: string; data: Answer }) {
  const { money } = useMoney();
  const { score, estimate: e } = d;
  return (
    <div className="rounded-xl border border-line bg-panel p-4">
      {score && (
        <p>
          Pattern <strong className="num">{pattern}</strong>:{" "}
          <strong>{patternLabel(d.kind, score.score)}</strong>
          {score.back != null &&
            ` on the front, ${Math.round(score.back)}% on the back`}
          . Better than {Math.floor(score.betterThan * 100)}% of patterns.
        </p>
      )}
      {e ? (
        <>
          <div className="num mt-2 text-4xl leading-none">
            about {money(e.cents)}
          </div>
          <p className="mt-2 text-muted">
            {times(e.times)} the normal {money(d.normalCents)}. The {e.sales}{" "}
            most similar patterns sold for the equivalent of {money(e.lowCents)}{" "}
            to {money(e.highCents)} today, before fees.
          </p>
        </>
      ) : (
        <p className="mt-2">
          {score
            ? "Fewer than 3 similar patterns sold lately, so there is no honest price for it yet."
            : "There is no formula for this pattern. Compare it with the sales below."}{" "}
          {score &&
            score.betterThan >= 0.95 &&
            "It is one of the best patterns, so don't sell it at the normal price before you check CSFloat."}
        </p>
      )}
      {d.same.length > 0 && (
        <p className="mt-2">
          This exact pattern sold for{" "}
          {d.same.map((s) => money(s.priceCents)).join(", ")}
          {d.same.some((s) => s.extrasCents > s.priceCents * 0.1) &&
            " (stickers included)"}
          .
        </p>
      )}
    </div>
  );
}

/** Reminder next to a skin whose pattern can be worth more than its normal price. */
export function PatternHint({ name }: { name: string }) {
  if (!patternKind(name)) return null;
  const { weapon, finish } = splitName(name);
  return (
    <p className="text-sm text-accent">
      Rare patterns of this skin sell for more.{" "}
      <Link
        className="underline"
        href={`/catalog?q=${encodeURIComponent(`${weapon} | ${finish}`)}`}
      >
        Check yours before you sell
      </Link>
      .
    </p>
  );
}
