export function formatAgo(ms: number | null, now?: number): string {
  if (ms == null) return "never";
  const min = Math.round(((now ?? Date.now()) - ms) / 60_000);
  if (min < 1) return "just now";
  if (min < 60) return `${min} min ago`;
  const h = Math.round(min / 60);
  return h < 48 ? `${h} h ago` : `${Math.round(h / 24)} days ago`;
}

/**
 * Formats USD cents in another currency. Conversion happens only here, for display:
 * everything stored and calculated stays in USD cents.
 */
export function formatIn(
  usdCents: number | null | undefined,
  currency: string,
  rate: number,
): string {
  if (usdCents == null) return "-";
  try {
    return new Intl.NumberFormat("en-US", {
      style: "currency",
      currency,
    }).format((usdCents / 100) * rate);
  } catch {
    return `${((usdCents / 100) * rate).toFixed(2)} ${currency}`;
  }
}

/** A chance as text. Never rounds up to 100% or down to 0% when it isn't exactly that. */
export function pct(x: number): string {
  if (x > 0 && x < 0.001) return "under 0.1%";
  if (x < 1 && x >= 0.995) return "over 99%";
  return `${(x * 100).toFixed(x > 0 && x < 0.1 ? 1 : 0)}%`;
}

/** The other side of a chance, rounded so the two always add up to 100%. */
export const otherPct = (x: number) =>
  x >= 0.1 && x <= 0.9 ? `${100 - Math.round(x * 100)}%` : pct(1 - x);
