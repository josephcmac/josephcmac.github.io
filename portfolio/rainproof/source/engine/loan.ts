/**
 * Loans, as in `Rainproof/Loan.lean`.
 *
 * Interest is charged once a month, on the day of the month of the first payment, and is rounded up. Each month's
 * payment comes right after the charge.
 */

import { type Day, monthLater } from "./calendar.ts";
import { type Rational, equal, halvings, lowest, orZero, ratio, timesUp } from "./rational.ts";

/** A lender's offer. Its amounts are in the smallest unit of its currency. */
export type Loan = {
  /** Later entries refer to the loan by this number. */
  readonly id: number;
  /** The day on which the money arrives. */
  readonly day: Day;
  readonly currency: string;
  readonly amount: bigint;
  /** Kept by the lender when the money arrives. The whole amount is still owed. */
  readonly setUpFee: bigint;
  /** The yearly rate. A twelfth of it is charged each month. */
  readonly yearly: Rational;
  readonly payments: number;
  /** The day of the first payment. The time before it is the payment-free period. */
  readonly first: Day;
  /** The instalment that the bank wrote down, if the user typed it. */
  readonly typed: bigint | null;
  /** The share of what is repaid ahead of time that the lender charges for it. */
  readonly earlyFee: Rational;
  /** Charged for each payment that is not made on its day. */
  readonly lateFee: bigint;
};

/** What happens to a loan on one of its monthly dates. */
export type Row = {
  readonly day: Day;
  readonly interest: bigint;
  readonly paid: bigint;
  /** The fee for repaying ahead of time. */
  readonly fee: bigint;
  /** What is still owed afterwards. */
  readonly left: bigint;
};

const twelfth = (yearly: Rational): Rational => ratio(yearly.num, yearly.den * 12n);

/** What is owed once a month's interest has been charged. */
export const withInterest = (left: bigint, monthly: Rational): bigint => left + timesUp(left, monthly);

/** What is left after some months in which interest is charged and the instalment is paid. Nobody pays more than is
 * owed. */
function leftAfter(monthly: Rational, instalment: bigint, months: number, left: bigint): bigint {
  for (let n = 0; n < months && left !== 0n; n += 1) {
    left = orZero(withInterest(left, monthly) - instalment);
  }
  return left;
}

/** The smallest instalment that clears what is left on time: after `wait` months in which nothing is paid, `payments`
 * instalments follow. Each step halves the range, because every instalment above one that clears it does too. */
function findInstalment(monthly: Rational, wait: number, payments: number, owed: bigint): bigint {
  const left = leftAfter(monthly, 0n, wait, owed);
  let high = withInterest(left, monthly);
  let low = 0n;
  for (let steps = halvings(high) + 1; steps > 0 && low < high; steps -= 1) {
    const middle = (low + high) / 2n;
    if (leftAfter(monthly, middle, payments, left) === 0n) high = middle;
    else low = middle + 1n;
  }
  return high;
}

/** Long loans take a while, and the same one comes up on many branches. */
const found = new Map<string, bigint>();

export function smallestInstalment(monthly: Rational, wait: number, payments: number, left: bigint): bigint {
  const key = `${monthly.num}/${monthly.den},${wait},${payments},${left}`;
  let instalment = found.get(key);
  if (instalment === undefined) {
    if (found.size > 20_000) found.clear();
    instalment = findInstalment(monthly, wait, payments, left);
    found.set(key, instalment);
  }
  return instalment;
}

/** How many times interest is charged before the month of the first payment. */
export function waitOf(l: Loan): number {
  let wait = 0;
  while (l.day < monthLater(l.first, -(wait + 1))) wait += 1;
  return wait;
}

/** The instalment: the bank's, or else the smallest one that clears the loan on time. */
export const instalmentOf = (l: Loan): bigint =>
  l.typed ?? smallestInstalment(twelfth(l.yearly), waitOf(l), l.payments, l.amount);

/** All the loan's monthly dates, given its yearly rate on each day and whether it is repaid early by then. If the rate
 * has changed since the last date and the user did not type the bank's instalment, the instalment becomes the smallest
 * one that still clears the loan on time. */
export function rowsOf(l: Loan, yearlyOn: (day: Day) => Rational, early: (day: Day) => boolean): Row[] {
  const rows: Row[] = [];
  const waiting = waitOf(l);
  let left = l.amount;
  let instalment = instalmentOf(l);
  let was = l.yearly;
  for (let k = 0; k < waiting + l.payments; k += 1) {
    const day = monthLater(l.first, k - waiting);
    const now = yearlyOn(day);
    const wait = Math.max(0, waiting - k);
    if (l.typed === null && !equal(now, was)) {
      const payments = waiting + l.payments - k - wait;
      instalment = smallestInstalment(twelfth(now), wait, payments, left);
    }
    const due = withInterest(left, twelfth(now));
    const usual = wait > 0 ? 0n : lowest(instalment, due);
    const paid = early(day) ? due : usual;
    const fee = timesUp(paid - usual, l.earlyFee);
    rows.push({ day, interest: due - left, paid, fee, left: due - paid });
    left = due - paid;
    was = now;
  }
  return rows;
}

/** The loan's monthly dates if its rate never changes and it is not repaid early. */
export const offeredRows = (l: Loan): Row[] => rowsOf(l, () => l.yearly, () => false);

/** What is still owed at the end of a day: the balance with the interest charged so far. */
export function owedOn(l: Loan, rows: readonly Row[], day: Day): bigint {
  let left = l.amount;
  for (const row of rows) {
    if (row.day > day) break;
    left = row.left;
  }
  return left;
}

/** What is still owed after the last monthly date. */
export const leftAtEnd = (l: Loan, rows: readonly Row[]): bigint => rows.at(-1)?.left ?? l.amount;

/** Everything that the borrower pays: the set-up fee, every payment and every early fee. */
export const totalPaid = (l: Loan, rows: readonly Row[]): bigint =>
  rows.reduce((all, row) => all + row.paid + row.fee, l.setUpFee);
