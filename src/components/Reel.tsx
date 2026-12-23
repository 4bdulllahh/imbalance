"use client";

import { useEffect, useRef, useState } from "react";
import { pickOutcome } from "@/lib/odds";
import { SkinImage } from "./ui";

export type ReelItem = {
  image: string | null;
  probability: number;
  /** Green edge when it makes money, red when it doesn't. */
  profit: boolean;
};

const WIDTH = 136;
const COUNT = 46;
const STOP = 40;
const MS = 4200;

/**
 * The strip that rolls past and stops on the result. The result is already decided and saved
 * before it starts. The other tiles are drawn with the real odds, and nothing is placed next
 * to the result on purpose, so it never fakes a near miss.
 */
export function Reel({
  items,
  won,
  onDone,
}: {
  items: readonly ReelItem[];
  won: ReelItem;
  onDone: () => void;
}) {
  const strip = useRef<HTMLDivElement>(null);
  const roll = useRef<Animation | null>(null);
  const [tiles] = useState(() =>
    Array.from({ length: COUNT }, (_, i) =>
      i === STOP ? won : pickOutcome(items, Math.random()),
    ),
  );
  const [jitter] = useState(() => (Math.random() - 0.5) * WIDTH * 0.7);
  const done = useRef(onDone);
  useEffect(() => {
    done.current = onDone;
  }, [onDone]);

  useEffect(() => {
    const el = strip.current;
    if (!el) return;
    const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const end = -(STOP * WIDTH + WIDTH / 2 + jitter);
    const a = el.animate(
      [
        { transform: `translateX(${-WIDTH * 2}px)` },
        { transform: `translateX(${end}px)` },
      ],
      {
        duration: reduce ? 0 : MS,
        easing: "cubic-bezier(0.12, 0.7, 0.12, 1)",
        fill: "forwards",
      },
    );
    roll.current = a;
    let hold: ReturnType<typeof setTimeout>;
    a.onfinish = () => {
      hold = setTimeout(() => done.current(), reduce ? 0 : 350);
    };
    return () => {
      a.onfinish = null;
      a.cancel();
      clearTimeout(hold);
    };
  }, [jitter]);

  return (
    <div>
      <div
        aria-hidden
        className="reel relative h-32 overflow-hidden rounded-2xl border border-line bg-bg"
      >
        <div ref={strip} className="absolute top-0 left-1/2 flex h-full">
          {tiles.map((t, i) => (
            <div
              key={i}
              className={`flex shrink-0 items-center justify-center border-b-4 ${t.profit ? "border-good" : "border-bad"}`}
              style={{ width: WIDTH }}
            >
              {t.image && <SkinImage src={t.image} className="h-20" />}
            </div>
          ))}
        </div>
        <span className="absolute inset-y-0 left-1/2 w-0.5 -translate-x-1/2 bg-accent" />
      </div>
      <p role="status" className="sr-only">
        Trading up...
      </p>
      <button
        className="btn mx-auto mt-4 block"
        onClick={() => roll.current?.finish()}
      >
        Skip
      </button>
    </div>
  );
}
