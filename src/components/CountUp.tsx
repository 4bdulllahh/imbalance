"use client";

import { useEffect, useRef, useState } from "react";

const MS = 600;

/** A number that rolls to its new value. Jumps straight there with "reduce motion" on. */
export function CountUp({
  value,
  format,
}: {
  value: number;
  format: (v: number) => string;
}) {
  const [shown, setShown] = useState(value);
  const from = useRef(0);
  useEffect(() => {
    const start = from.current;
    const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
    let frame = 0;
    let t0: number | null = null;
    const step = (t: number) => {
      t0 ??= t;
      const p = reduce ? 1 : Math.min(1, (t - t0) / MS);
      const now = start + (value - start) * (1 - (1 - p) ** 3);
      from.current = now;
      setShown(p === 1 ? value : now);
      if (p < 1) frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [value]);
  return (
    <>
      <span aria-hidden>{format(Math.round(shown))}</span>
      <span className="sr-only">{format(value)}</span>
    </>
  );
}
