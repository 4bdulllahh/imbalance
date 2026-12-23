"use client";

import { savePrefs, usePrefs } from "./usePrefs";

/** Simple cards or the full table. Shared by Trade-ups and Deals, remembered in this browser. */
export function ViewToggle() {
  const { view } = usePrefs();
  return (
    <div
      role="group"
      aria-label="How to show the list"
      className="flex rounded-xl border border-line bg-panel p-1 text-sm"
    >
      {(["cards", "table"] as const).map((v) => (
        <button
          key={v}
          aria-pressed={view === v}
          className={`rounded-lg px-3 py-1 font-medium transition-colors ${view === v ? "bg-accent/15 text-accent" : "text-muted hover:text-text"}`}
          onClick={() => savePrefs({ view: v })}
        >
          {v === "cards" ? "Simple" : "Pro view"}
        </button>
      ))}
    </div>
  );
}
