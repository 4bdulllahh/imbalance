"use client";

import { useEffect, useState } from "react";
import type { ScanContract } from "@/lib/scan";
import { usePrices } from "./Prices";

/** The best contracts for a budget. Waits for fresh prices, reloads when they change. */
export function useBest(
  budgetCents: number | null,
  { useOwned = true, enabled = true } = {},
) {
  const { status, busy } = usePrices();
  const ready = enabled && status?.pricesSyncedAt != null && busy === null;
  const key = `${budgetCents}|${useOwned}|${status?.pricesSyncedAt}`;
  const [state, setState] = useState<{
    key: string;
    contracts: ScanContract[];
    error?: string;
  }>({ key: "", contracts: [] });
  useEffect(() => {
    if (!ready) return;
    const ctrl = new AbortController();
    const t = setTimeout(() => {
      fetch(
        `/api/best?budget=${(budgetCents ?? 0) / 100}&owned=${useOwned ? 1 : 0}`,
        { signal: ctrl.signal },
      )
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
  }, [key, ready, budgetCents, useOwned]);
  return { ...state, loading: !ready || state.key !== key };
}
