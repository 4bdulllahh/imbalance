"use client";

import type { ProfitPoint, Progress } from "@/lib/progress";
import { useMoney } from "./Money";

const W = 600;
const H = 140;

/** Total profit over time, one step per sale. The dashed line is zero. */
export function ProfitChart({ points }: { points: ProfitPoint[] }) {
  const { money } = useMoney();
  if (points.length < 2) return null;
  const values = points.map((p) => p.cents);
  const lo = Math.min(0, ...values);
  const hi = Math.max(0, ...values);
  const t0 = points[0].at;
  const t1 = points[points.length - 1].at;
  // Room for the line's thickness at the edges.
  const x = (at: number) => 3 + ((at - t0) / (t1 - t0 || 1)) * (W - 6);
  const y = (c: number) => 5 + (1 - (c - lo) / (hi - lo || 1)) * (H - 10);
  const last = values[values.length - 1];
  const color = last >= 0 ? "var(--good)" : "var(--bad)";
  const day = (at: number) =>
    new Date(at).toLocaleDateString(undefined, {
      month: "short",
      day: "numeric",
    });
  return (
    <figure>
      <figcaption className="text-sm text-muted">
        Profit from everything you sold
      </figcaption>
      <svg
        viewBox={`0 0 ${W} ${H}`}
        preserveAspectRatio="none"
        className="mt-2 h-36 w-full"
        role="img"
        aria-label={`Total profit went from 0 to ${money(last)}, highest ${money(hi)}, lowest ${money(lo)}`}
      >
        <line
          x1={0}
          x2={W}
          y1={y(0)}
          y2={y(0)}
          stroke="var(--muted)"
          strokeDasharray="4 4"
          vectorEffect="non-scaling-stroke"
        />
        <path
          d={points
            .map((p, i) =>
              i ? `H${x(p.at)}V${y(p.cents)}` : `M${x(p.at)},${y(p.cents)}`,
            )
            .join("")}
          fill="none"
          stroke={color}
          strokeWidth={3}
          strokeLinejoin="round"
          vectorEffect="non-scaling-stroke"
        />
      </svg>
      <div className="flex justify-between text-xs text-muted">
        <span>{day(t0)}</span>
        <span>{day(t1)}</span>
      </div>
    </figure>
  );
}

export function ProgressPanel({ progress: p }: { progress: Progress }) {
  const next = p.milestones.find((m) => !m.done);
  return (
    <section className="panel space-y-4 p-4">
      <div>
        <h2 className="text-lg font-semibold">Your progress</h2>
        <p className="text-sm text-muted">
          {p.milestones.filter((m) => m.done).length} of {p.milestones.length}{" "}
          done.{next && ` Next: ${next.label}.`}
        </p>
      </div>
      <ul className="flex flex-wrap gap-2 text-sm">
        {p.milestones.map((m) => (
          <li
            key={m.id}
            className={`rounded-full border px-3 py-1 ${m.done ? "border-good/50 bg-good/15 text-good" : "border-line text-muted"}`}
          >
            {m.done && (
              <>
                <span aria-hidden>✓ </span>
                <span className="sr-only">Done: </span>
              </>
            )}
            {m.label}
          </li>
        ))}
      </ul>
      <ProfitChart points={p.profit} />
    </section>
  );
}
