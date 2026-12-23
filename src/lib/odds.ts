/** The outcome for a random number from 0 to 1, by its real chance. */
export function pickOutcome<T extends { probability: number }>(
  outcomes: readonly T[],
  random: number,
): T {
  let left = random;
  for (const o of outcomes) {
    left -= o.probability;
    if (left < 0) return o;
  }
  // Rounding can leave a tiny rest above the last one.
  return outcomes[outcomes.length - 1];
}
