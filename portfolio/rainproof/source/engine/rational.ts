/**
 * Exact fractions.
 *
 * Nothing in this folder uses floating point. Money and everything that is multiplied with it is a `bigint`, a rate or
 * a chance is a fraction of two of them, and a `number` only ever counts days, places in a list or payments.
 */

/** A fraction in lowest terms. The denominator is positive. */
export type Rational = { readonly num: bigint; readonly den: bigint };

export const zero: Rational = { num: 0n, den: 1n };
export const one: Rational = { num: 1n, den: 1n };

const size = (n: bigint): bigint => (n < 0n ? -n : n);

function commonDivisor(a: bigint, b: bigint): bigint {
  while (b !== 0n) [a, b] = [b, a % b];
  return a;
}

/** `num / den`. As in Lean, dividing by zero gives zero. No valid plan does it. */
export function ratio(num: bigint, den: bigint): Rational {
  if (den === 0n || num === 0n) return zero;
  const shared = commonDivisor(size(num), size(den));
  const sign = den < 0n ? -1n : 1n;
  return { num: (sign * num) / shared, den: (sign * den) / shared };
}

export const whole = (n: bigint): Rational => ({ num: n, den: 1n });

export const plus = (a: Rational, b: Rational): Rational =>
  a.den === b.den && a.den === 1n
    ? whole(a.num + b.num)
    : ratio(a.num * b.den + b.num * a.den, a.den * b.den);

export const minus = (a: Rational, b: Rational): Rational => plus(a, opposite(b));

export const times = (a: Rational, b: Rational): Rational => ratio(a.num * b.num, a.den * b.den);

export const over = (a: Rational, b: Rational): Rational => ratio(a.num * b.den, a.den * b.num);

export const opposite = (a: Rational): Rational => ({ num: -a.num, den: a.den });

export const sum = (all: readonly Rational[]): Rational => all.reduce(plus, zero);

/** Below zero if `a` is less than `b`, zero if they are equal, and above zero if it is more. */
export function compare(a: Rational, b: Rational): number {
  const left = a.num * b.den;
  const right = b.num * a.den;
  return left < right ? -1 : left > right ? 1 : 0;
}

export const less = (a: Rational, b: Rational): boolean => compare(a, b) < 0;
export const atMost = (a: Rational, b: Rational): boolean => compare(a, b) <= 0;
export const equal = (a: Rational, b: Rational): boolean => a.num === b.num && a.den === b.den;
export const isZero = (a: Rational): boolean => a.num === 0n;
export const lower = (a: Rational, b: Rational): Rational => (less(b, a) ? b : a);
export const higher = (a: Rational, b: Rational): Rational => (less(a, b) ? b : a);

/** The quotient of two whole numbers, rounded down. The divisor must be positive. */
export function quotient(a: bigint, b: bigint): bigint {
  const q = a / b;
  return a < 0n && q * b !== a ? q - 1n : q;
}

/** The largest whole number that is not above the fraction. */
export const floor = (a: Rational): bigint => quotient(a.num, a.den);

/** The smallest whole number that is not below the fraction. */
export const ceil = (a: Rational): bigint => -quotient(-a.num, a.den);

/** A whole number, or zero if it is below that. */
export const orZero = (n: bigint): bigint => (n < 0n ? 0n : n);

export const lowest = (a: bigint, b: bigint): bigint => (a < b ? a : b);
export const highest = (a: bigint, b: bigint): bigint => (a > b ? a : b);
export const total = (all: readonly bigint[]): bigint => all.reduce((a, b) => a + b, 0n);

/** How often a positive number can be halved before it is one. Zero gives zero. */
export const halvings = (n: bigint): number => (n <= 1n ? 0 : n.toString(2).length - 1);

/** `amount × share`, rounded down. This is how money that comes in is rounded. The share must not be negative. */
export const timesDown = (amount: bigint, share: Rational): bigint => (amount * orZero(share.num)) / share.den;

/** `amount × share`, rounded up. This is how money that goes out is rounded. The share must not be negative. */
export const timesUp = (amount: bigint, share: Rational): bigint =>
  (amount * orZero(share.num) + (share.den - 1n)) / share.den;
