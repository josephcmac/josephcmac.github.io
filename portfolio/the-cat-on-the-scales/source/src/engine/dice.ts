/** Mulberry32: small, fast, and its whole state is one 32-bit number. */
export function dice(state: number) {
  let s = state | 0;
  const next = (): number => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), s | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return {
    next,
    chance: (outOf100: number): boolean => next() * 100 < outOf100,
    one: <T>(from: readonly T[]): T => from[Math.floor(next() * from.length)]!,
    /** Picks an item by its weight. */
    weighted: <T>(items: readonly T[], weights: readonly number[]): T => {
      let left = next() * weights.reduce((sum, w) => sum + w, 0);
      return items.find((_, i) => (left -= weights[i]!) < 0) ?? items.at(-1)!;
    },
    state: (): number => s,
  };
}
export type Dice = ReturnType<typeof dice>;
