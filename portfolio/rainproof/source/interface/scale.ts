/** Places on the chart. Amounts stay exact: they are whole numbers of the smallest unit until the
 * last step, which gives a position on the screen. */

/** `1234.5` with two decimals is 123450. */
export function units(amount: string, decimals: number): bigint {
  const negative = amount.startsWith("-");
  const [whole = "0", part = ""] = (negative ? amount.slice(1) : amount).split(".");
  const size = BigInt(whole + part.padEnd(decimals, "0").slice(0, decimals));
  return negative ? -size : size;
}

export const decimalsOf = (amount: string): number => amount.split(".")[1]?.length ?? 0;

/** The other way round, without decimals that are all zero. */
export function amountOf(value: bigint, decimals: number): string {
  const digits = String(value < 0n ? -value : value).padStart(decimals + 1, "0");
  const whole = digits.slice(0, digits.length - decimals);
  const part = digits.slice(digits.length - decimals);
  return `${value < 0n ? "-" : ""}${whole}${/[1-9]/.test(part) ? `.${part}` : ""}`;
}

/** Round amounts from below `low` to above `high`, about `count` steps apart. */
export function roundSteps(low: bigint, high: bigint, count: number): bigint[] {
  const rough = (high - low + BigInt(count) - 1n) / BigInt(count) || 1n;
  const power = 10n ** BigInt(String(rough).length - 1);
  const step = [1n, 2n, 5n, 10n].map((n) => n * power).find((n) => n >= rough) ?? rough;
  const down = (n: bigint) => (n >= 0n ? n / step : -((-n + step - 1n) / step)) * step;
  const steps: bigint[] = [];
  for (let at = down(low); ; at += step) {
    steps.push(at);
    if (at >= high) return steps;
  }
}

const dayLength = 86_400_000;
export const dayNumber = (day: string): number => Date.parse(`${day}T00:00:00Z`) / dayLength;
export const dayText = (n: number): string => new Date(n * dayLength).toISOString().slice(0, 10);

/** The first day of some months between two days, at most `most` of them. */
export function monthStarts(start: string, stop: string, most: number): string[] {
  const [first, last] = [new Date(`${start}T00:00:00Z`), new Date(`${stop}T00:00:00Z`)];
  const count = (d: Date) => d.getUTCFullYear() * 12 + d.getUTCMonth();
  const from = count(first) + (first.getUTCDate() === 1 ? 0 : 1);
  const months = count(last) - from + 1;
  const step = [1, 2, 3, 6, 12, 24, 60, 120].find((n) => months / n <= most) ?? 240;
  const aligned = step === 1 ? from : Math.ceil(from / step) * step;
  const found: string[] = [];
  for (let m = aligned; m <= count(last); m += step) {
    found.push(new Date(Date.UTC(Math.floor(m / 12), m % 12, 1)).toISOString().slice(0, 10));
  }
  return found;
}

/** How solid this many see-through lines look when they lie on each other. Lines of other branches
 * on top of them add up in the same way, so where runs meet the colour says how many there are. */
export const solid = (times: number): number => 1 - (1 - 0.006) ** times;

/** A share as a percentage, to a tenth. It says "about" if it had to be rounded. */
export function percent(part: number, total: number): string {
  if (total < 1) return "–";
  const [a, b] = [BigInt(part) * 1000n, BigInt(total)];
  const tenths = (2n * a + b) / (2n * b);
  const shown = `${tenths / 10n}${tenths % 10n ? `.${tenths % 10n}` : ""}%`;
  return tenths * b === a ? shown : `≈${shown}`;
}

/** A chance such as `1/4` as a percentage with at most one decimal, rounded half up, and no `.0`. At the edges, where a
 * tenth cannot show it, `side` says so: below 0.05% it is `under` 0.1, and from 99.95% on, but not certain, `over` 99.9.
 * Only BigInt, so both parts may have any number of digits. */
export function shareOf(chance: string): { percent: string; side: "under" | "over" | null } {
  const [top = "0", bottom = "1"] = chance.split("/");
  const [num, den] = [BigInt(top), BigInt(bottom)];
  if (num * 2000n < den) return { percent: "0.1", side: "under" };
  if (num < den && num * 2000n >= den * 1999n) return { percent: "99.9", side: "over" };
  // Tenths of a percent, rounded half up.
  const tenths = (2n * num * 1000n + den) / (2n * den);
  const [whole, part] = [tenths / 10n, tenths % 10n];
  return { percent: part === 0n ? `${whole}` : `${whole}.${part}`, side: null };
}
