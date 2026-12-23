"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import type { Status } from "@/lib/queries";
import { isStale, syncPlan } from "@/lib/freshness";
import { formatAgo } from "@/lib/format";

export type FullStatus = Status & {
  keys: Record<string, boolean>;
  pricesCooldownMs: number;
  limits: { skinportMinutes: number; autoUpdateMinutes: number };
};
type Busy = "catalog" | "prices" | null;
type Prices = {
  status: FullStatus | null;
  /** Clock from the last status check, so rendering stays pure. */
  now: number;
  busy: Busy;
  error: string | null;
  stale: boolean;
  update: (kind: "catalog" | "prices") => Promise<void>;
};

const PricesContext = createContext<Prices>({
  status: null,
  now: 0,
  busy: null,
  error: null,
  stale: false,
  update: async () => {},
});
export const usePrices = () => useContext(PricesContext);

/** Keeps prices fresh: updates old ones when the app opens and tells every page their age. */
export function PricesProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<{
    status: FullStatus | null;
    now: number;
  }>({ status: null, now: 0 });
  const [busy, setBusy] = useState<Busy>(null);
  const [error, setError] = useState<string | null>(null);
  const running = useRef(false);
  const opening = useRef(true);

  const load = useCallback(async () => {
    const res = await fetch("/api/status");
    if (!res.ok) throw new Error("Could not check the prices.");
    const status = (await res.json()) as FullStatus;
    setState({ status, now: Date.now() });
    return status;
  }, []);

  const update = useCallback(
    async (kind: "catalog" | "prices") => {
      if (running.current) return;
      running.current = true;
      setBusy(kind);
      setError(null);
      try {
        const res = await fetch(`/api/sync/${kind}`, { method: "POST" });
        const json = (await res.json()) as { error?: string };
        if (!res.ok) throw new Error(json.error ?? "The update failed.");
      } catch (err) {
        setError(
          err instanceof TypeError
            ? "Could not reach Imbalance. Is it still running?"
            : err instanceof Error
              ? err.message
              : "The update failed.",
        );
      } finally {
        await load().catch(() => {});
        running.current = false;
        setBusy(null);
      }
    },
    [load],
  );

  useEffect(() => {
    async function tick() {
      if (running.current) return;
      try {
        const status = await load();
        // Another tab may have finished the update this one was refused.
        if (!isStale(status.pricesSyncedAt, Date.now())) setError(null);
        const plan = syncPlan(status, Date.now(), opening.current);
        opening.current = false;
        if (plan.catalog) await update("catalog");
        if (plan.prices) await update("prices");
      } catch {
        // The app may be restarting; try again next minute.
      }
    }
    const first = setTimeout(() => void tick(), 0);
    const id = setInterval(() => void tick(), 60_000);
    return () => {
      clearTimeout(first);
      clearInterval(id);
    };
  }, [load, update]);

  const { status, now } = state;
  const stale = status != null && isStale(status.pricesSyncedAt, now);
  return (
    <PricesContext value={{ status, now, busy, error, stale, update }}>
      {children}
    </PricesContext>
  );
}

/** Price age for the header. Click to update. */
export function PriceAge() {
  const { status, now, busy, stale, update } = usePrices();
  if (!status) return null;
  const wait = Math.ceil(status.pricesCooldownMs / 60_000);
  return (
    <button
      className="btn flex items-center gap-2 whitespace-nowrap"
      disabled={busy !== null || wait > 0}
      onClick={() => void update("prices")}
      title={
        wait > 0
          ? `You can update again in ${wait} min`
          : "Update Skinport prices now"
      }
    >
      <span
        aria-hidden
        className={`size-2 rounded-full ${busy ? "animate-pulse bg-accent" : stale ? "bg-bad" : "bg-good"}`}
      />
      <span aria-live="polite">
        {busy ? (
          "Updating..."
        ) : (
          <>
            <span className="hidden sm:inline">Prices </span>
            {formatAgo(status.pricesSyncedAt, now)}
          </>
        )}
      </span>
    </button>
  );
}

/** Warning above every page when prices can't be trusted. */
export function PriceWarning() {
  const { status, now, busy, error, stale, update } = usePrices();
  if (!status) return null;
  if (busy && stale)
    return (
      <p role="status" className="panel mb-4 p-3 text-sm">
        {busy === "catalog"
          ? "Getting the skin list..."
          : "Getting today's prices from Skinport..."}{" "}
        This takes under a minute.
      </p>
    );
  if (busy || (!stale && !error)) return null;
  const wait = Math.ceil(status.pricesCooldownMs / 60_000);
  return (
    <div
      role="alert"
      className="panel mb-4 flex flex-wrap items-center justify-between gap-3 border-bad p-3 text-sm"
    >
      <p>
        {stale && (
          <strong>
            {status.pricesSyncedAt == null
              ? "No prices yet. "
              : `Prices are from ${formatAgo(status.pricesSyncedAt, now)}. Check the real price before you buy. `}
          </strong>
        )}
        {error}
      </p>
      <button
        className="btn"
        disabled={wait > 0}
        onClick={() => void update(status.skins === 0 ? "catalog" : "prices")}
      >
        {wait > 0 ? `Try again in ${wait} min` : "Try again"}
      </button>
    </div>
  );
}
