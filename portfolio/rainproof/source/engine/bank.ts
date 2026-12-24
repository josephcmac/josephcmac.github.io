/**
 * Money in other currencies, overdrafts, interest and tax bands, as in `Rainproof/Money.lean` and
 * `Rainproof/Bank.lean`.
 */

import { type Day, dateOf, dayOf } from "./calendar.ts";
import {
  type Rational,
  ceil,
  isZero,
  lowest,
  minus,
  one,
  orZero,
  over,
  plus,
  times,
  timesDown,
  timesUp,
  whole,
  zero,
} from "./rational.ts";

/** An amount in some currency, in that currency's smallest unit. */
export type Money = { readonly amount: bigint; readonly currency: string };

/** What the bank does with one foreign currency. */
export type Quote = {
  readonly currency: string;
  /** How many of the currency's smallest units one smallest unit of home money buys. */
  readonly units: Rational;
  /** The bank keeps this share of money that comes in, and adds it to money that goes out. */
  readonly fee: Rational;
};

/** What a foreign amount is worth when it arrives: after the fee, rounded down. */
export const quoteIn = (q: Quote, amount: bigint): bigint =>
  timesDown(amount, over(minus(one, q.fee), q.units));

/** What a foreign amount costs when it is paid: with the fee, rounded up. */
export const quoteOut = (q: Quote, amount: bigint): bigint =>
  timesUp(amount, over(plus(one, q.fee), q.units));

/** What the bank does with the balance. All zeros means no overdraft and no interest. */
export type Bank = {
  /** How far below zero the balance may go. */
  readonly overdraft: bigint;
  /** The yearly rate on what is below zero. */
  readonly overdraftYearly: Rational;
  /** Interest is paid on the part of the balance above this. */
  readonly savingsAbove: bigint;
  /** The yearly rate on that part, after any tax on interest. */
  readonly savingsYearly: Rational;
};

export const noBank: Bank = { overdraft: 0n, overdraftYearly: zero, savingsAbove: 0n, savingsYearly: zero };

export const hasInterest = (k: Bank): boolean => !isZero(k.overdraftYearly) || !isZero(k.savingsYearly);

/** This share of the year's income above some amount is tax, up to where the next band starts. */
export type Band = { readonly above: bigint; readonly share: Rational };

export type TaxYear = {
  /** The day on which it starts, such as 1 January or 6 April. */
  readonly month: number;
  readonly day: number;
  readonly bands: readonly Band[];
  /** Income of this tax year from before the plan starts. Its tax is set aside already. */
  readonly before: bigint;
};

/** The tax on a year's income, rounded up to a whole unit. */
export function tax(bands: readonly Band[], income: bigint): bigint {
  let exact = zero;
  bands.forEach((band, n) => {
    const next = bands[n + 1];
    const upTo = next ? lowest(income, next.above) : income;
    exact = plus(exact, times(band.share, whole(orZero(upTo - band.above))));
  });
  return orZero(ceil(exact));
}

/** The first day of the tax year that a day belongs to. */
export function taxYearStart(t: TaxYear, day: Day): Day {
  const { year } = dateOf(day);
  const start = dayOf({ year, month: t.month, day: t.day });
  return start <= day ? start : dayOf({ year: year - 1, month: t.month, day: t.day });
}

/** What is left of some income after setting its tax aside, if the year's income is `earned` with it. */
export const keptOf = (t: TaxYear, income: bigint, earned: bigint): bigint =>
  orZero(income - orZero(tax(t.bands, earned) - tax(t.bands, orZero(earned - income))));
