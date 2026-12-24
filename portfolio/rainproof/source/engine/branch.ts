/**
 * One branch of a plan: its money day by day, and its rules week by week.
 *
 * What the numbers mean is in `Rainproof/Semantics.lean`, which looks at every day. This file goes through the days on
 * which something happens, as `Rainproof/Check/Timeline.lean` does. Lean has a proof that the two agree. That this file
 * agrees with them is tested, not proved.
 */

import {
  type Bank,
  type Money,
  type Quote,
  type TaxYear,
  hasInterest,
  keptOf,
  quoteIn,
  quoteOut,
  taxYearStart,
} from "./bank.ts";
import { type Day, type Week, isPosting, monthOf, monthStart, monthly, sharedDays } from "./calendar.ts";
import { type Loan, type Row, owedOn, rowsOf } from "./loan.ts";
import {
  type Rational,
  ceil,
  floor,
  halvings,
  highest,
  isZero,
  lowest,
  orZero,
  plus,
  ratio,
  timesUp,
  total,
  zero,
} from "./rational.ts";
import type { Item, Plan, Rule, Turns, Use, Wish } from "./tree.ts";

/** One way through a tree. */
export type Path = {
  /** The chance that the world takes this path, given the user's picks. */
  readonly chance: Rational;
  readonly items: readonly Item[];
  /** The labels of the options and outcomes along the way. */
  readonly trail: readonly string[];
  readonly turns: Turns;
};

/** Home money that moves on one day. */
export type Flow = {
  readonly day: Day;
  readonly out: bigint;
  readonly in: bigint;
  /** Income that the tax bands apply to. */
  readonly taxed: bigint;
  /** Charged as well if the payment out is not made on its day. */
  readonly late: bigint;
};

export const flow = (day: Day, parts: Partial<Flow> = {}): Flow =>
  ({ day, out: 0n, in: 0n, taxed: 0n, late: 0n, ...parts });

/** Puts flows in order of date, with one flow a day. */
function inOrder(flows: readonly Flow[]): Flow[] {
  const days = new Map<Day, Flow>();
  for (const f of flows) {
    const was = days.get(f.day);
    days.set(
      f.day,
      was
        ? { day: f.day, out: was.out + f.out, in: was.in + f.in, taxed: was.taxed + f.taxed, late: was.late + f.late }
        : f,
    );
  }
  return [...days.values()].sort((a, b) => a.day - b.day);
}

/** Some value from a day on. */
export type Change<A> = readonly [Day, A];

/** The last of some dated values on or before a day, or else `usual`. On one day, the later entry in the list counts. */
export function inForce<A>(changes: readonly Change<A>[], usual: A, day: Day): A {
  let best: Change<A> | null = null;
  for (const change of changes) {
    if (change[0] <= day && (best === null || best[0] <= change[0])) best = change;
  }
  return best === null ? usual : best[1];
}

/** Where the money stands at the end of a day. */
export type Standing = {
  /** Below zero, it is money owed to the bank or on unpaid bills. */
  readonly balance: bigint;
  /** What the overdraft has cost and the bank has not charged yet. */
  readonly cost: Rational;
  /** What the savings have earned and the bank has not paid yet. */
  readonly earned: Rational;
};

/** A day on which something happens, and the days after it on which nothing does. */
export type Moment = {
  readonly day: Day;
  readonly out: bigint;
  readonly in: bigint;
  readonly late: bigint;
  readonly bank: Bank;
  /** Whether interest is charged and paid on this day. */
  readonly post: boolean;
  /** How many days there are until the next moment. */
  readonly days: number;
};

/** The balance at its lowest on the day of a moment: after payments out and before payments in. If even the overdraft
 * does not cover the payments, every loan payment due that day costs its late fee. */
export function lowOf(m: Moment, s: Standing): bigint {
  const left = s.balance - (m.out + (m.post ? orZero(ceil(s.cost)) : 0n));
  return left + m.bank.overdraft < 0n ? left - m.late : left;
}

/** Interest on the same amount for some days. */
const accrue = (before: Rational, amount: bigint, yearly: Rational, days: number): Rational =>
  isZero(yearly) || amount === 0n
    ? before
    : plus(before, ratio(amount * BigInt(days) * yearly.num, yearly.den * 365n));

/** Where the money stands before the next moment. */
export function nextOf(m: Moment, s: Standing, low: bigint): Standing {
  const balance = low + m.in + (m.post ? orZero(floor(s.earned)) : 0n);
  return {
    balance,
    cost: accrue(m.post ? zero : s.cost, orZero(-balance), m.bank.overdraftYearly, m.days),
    earned: accrue(m.post ? zero : s.earned, orZero(balance - m.bank.savingsAbove), m.bank.savingsYearly, m.days),
  };
}

/** What counts besides the balance: the overdraft, unless only the user's own money counts. */
const roomOf = (own: boolean, bank: Bank): bigint => (own ? 0n : bank.overdraft);

/** The largest amount for which `g` is not below zero. `g` falls by at least one for each cent, so its value says how
 * far the answer can be. That finds it in a few steps, and halving is there so that they are always enough. */
export function largestAmount(g: (x: bigint) => bigint): bigint {
  const now = g(0n);
  let low = lowest(0n, now);
  let high = now >= 0n ? now : now + g(now);
  for (let steps = halvings(orZero(high - low)) + 1; steps > 0 && low < high; steps -= 1) {
    const atHigh = g(high);
    if (atHigh >= 0n) return high;
    low = highest(low, high + atHigh);
    high = lowest(high - 1n, low + g(low));
    if (high <= low) return low;
    const middle = (low + high + 1n) >> 1n;
    if (g(middle) >= 0n) low = middle;
    else high = middle - 1n;
  }
  return low;
}

/** From this day on, until the next point: the least money on the day, and the most at its end. */
export type Point = { readonly day: Day; readonly least: bigint; readonly most: bigint };

/** The first day below the floor, and what is missing. */
export type Short = { readonly day: Day; readonly short: bigint };

/** What a run of money needs to know. A branch comes down to one. */
export type Run = {
  readonly start: Day;
  readonly stop: Day;
  readonly begin: Standing;
  readonly flows: readonly Flow[];
  readonly bank: Bank;
  readonly changes: readonly Change<Bank>[];
  readonly taxYear: TaxYear;
};

/** The moments of a run in order, from its first day to its last. There is always one on the first day, even if it moves
 * nothing, so that the first day is looked at. */
export function momentsOf(r: Run): Moment[] {
  const { start, stop, begin, bank, changes, taxYear } = r;
  const flows = [...r.flows];
  const incomes = inOrder(flows.filter((f) => f.taxed !== 0n));
  for (const income of incomes) {
    const first = taxYearStart(taxYear, income.day);
    const earned = incomes
      .filter((f) => first <= f.day && f.day <= income.day)
      .reduce((all, f) => all + f.taxed, first <= start ? taxYear.before : 0n);
    flows.push(flow(income.day, { in: keptOf(taxYear, income.taxed, earned) }));
  }
  const interest =
    !isZero(begin.cost) || !isZero(begin.earned) || hasInterest(bank) || changes.some((c) => hasInterest(c[1]));
  if (interest) {
    for (let month = monthOf(start); monthStart(month) <= stop; month += 1) flows.push(flow(monthStart(month)));
  }
  for (const [day] of changes) flows.push(flow(day));
  flows.push(flow(start));
  const line = inOrder(flows.filter((f) => start <= f.day && f.day <= stop));
  return line.map((f, n) => ({
    day: f.day,
    out: f.out,
    in: f.in,
    late: f.late,
    bank: inForce(changes, bank, f.day),
    post: interest && isPosting(f.day),
    days: (line[n + 1]?.day ?? stop + 1) - f.day,
  }));
}

/** The lowest point that money reaches. */
export function lowestOf(own: boolean, bank: Bank, moments: readonly Moment[], begin: Standing): bigint {
  let s = begin;
  let least: bigint | null = null;
  for (const m of moments) {
    const low = lowOf(m, s);
    const here = low + roomOf(own, m.bank);
    if (least === null || here < least) least = here;
    s = nextOf(m, s, low);
  }
  const last = s.balance + roomOf(own, moments.at(-1)?.bank ?? bank);
  return least === null ? last : lowest(least, last);
}

/** The lowest point on one day. */
export function lowestOn(own: boolean, day: Day, bank: Bank, moments: readonly Moment[], begin: Standing): bigint {
  let s = begin;
  let room = roomOf(own, bank);
  for (const m of moments) {
    if (m.day > day) break;
    const low = lowOf(m, s);
    room = roomOf(own, m.bank);
    if (m.day === day) return low + room;
    s = nextOf(m, s, low);
  }
  return s.balance + room;
}

/** Where the money stands after the last moment. */
export const standingAfter = (moments: readonly Moment[], begin: Standing): Standing =>
  moments.reduce((s, m) => nextOf(m, s, lowOf(m, s)), begin);

/** The most that can be taken out before the first day while money stays at or above the floor. */
export const spareOf = (own: boolean, floor_: bigint, bank: Bank, moments: readonly Moment[], begin: Standing): bigint =>
  largestAmount((x) => lowestOf(own, bank, moments, { ...begin, balance: begin.balance - x }) - floor_);

export class Branch {
  readonly plan: Plan;
  readonly path: Path;
  #run: { moments: Moment[]; begin: Standing } | null = null;
  readonly #rows = new Map<Loan, Row[]>();
  readonly #spare = new Map<boolean, bigint>();
  #firstShort: Short | null | undefined;
  #final: bigint | undefined;
  #breaks: { week: Week; rule: Rule; index: number } | null | undefined;

  constructor(plan: Plan, path: Path) {
    this.plan = plan;
    this.path = path;
  }

  /** How the bank converts a foreign currency on a day. */
  quoteOn(currency: string, day: Day): Quote {
    const usual = this.plan.quotes.find((q) => q.currency === currency) ?? {
      currency,
      units: { num: 1n, den: 1n },
      fee: zero,
    };
    const changes: Change<Quote>[] = [];
    for (const { fact } of this.path.items) {
      if (fact.kind === "exchange" && fact.quote.currency === currency) changes.push([fact.day, fact.quote]);
    }
    return inForce(changes, usual, day);
  }

  /** What money is worth, at home, when it arrives on a day. */
  valueIn = (m: Money, day: Day): bigint =>
    m.currency === this.plan.home ? m.amount : quoteIn(this.quoteOn(m.currency, day), m.amount);

  /** What money costs, at home, when it is paid on a day. */
  valueOut = (m: Money, day: Day): bigint =>
    m.currency === this.plan.home ? m.amount : quoteOut(this.quoteOn(m.currency, day), m.amount);

  /** The loans taken out along the branch, each with what it is called. */
  get loans(): { what: string; loan: Loan }[] {
    return this.path.items.flatMap(({ what, fact }) => (fact.kind === "loan" ? [{ what, loan: fact.loan }] : []));
  }

  /** What happens to a loan along the branch, month by month. */
  rows(l: Loan): Row[] {
    let rows = this.#rows.get(l);
    if (!rows) {
      const rates: Change<Rational>[] = [];
      let early: Day | null = null;
      for (const { fact } of this.path.items) {
        if (fact.kind === "loan-rate" && fact.loan === l.id) rates.push([fact.day, fact.yearly]);
        if (fact.kind === "repay-early" && fact.loan === l.id && (early === null || fact.day < early)) early = fact.day;
      }
      rows = rowsOf(l, (day) => inForce(rates, l.yearly, day), (day) => early !== null && early <= day);
      this.#rows.set(l, rows);
    }
    return rows;
  }

  /** The money that an item moves. */
  flowsOf(item: Item): Flow[] {
    const { fact } = item;
    switch (fact.kind) {
      case "income":
        return monthly(fact.first, fact.last).map((day) => {
          const value = this.valueIn(fact.money, day);
          return fact.tax === null
            ? flow(day, { taxed: value })
            : flow(day, { in: orZero(value - timesUp(value, fact.tax)) });
        });
      case "bill":
        return monthly(fact.first, fact.last).map((day) => flow(day, { out: this.valueOut(fact.money, day) }));
      case "help": {
        const back = fact.payBack;
        return [
          flow(fact.day, { in: this.valueIn(fact.money, fact.day) }),
          ...(back === null ? [] : [flow(back, { out: this.valueOut(fact.money, back) })]),
        ];
      }
      case "loan": {
        const l = fact.loan;
        const money = (amount: bigint): Money => ({ amount, currency: l.currency });
        return [
          flow(l.day, { in: this.valueIn(money(orZero(l.amount - l.setUpFee)), l.day) }),
          ...this.rows(l)
            .filter((r) => r.paid + r.fee > 0n)
            .map((r) =>
              flow(r.day, { out: this.valueOut(money(r.paid + r.fee), r.day), late: this.valueOut(money(l.lateFee), r.day) }),
            ),
        ];
      }
      default:
        return [];
    }
  }

  /** Where the money stands before the first day, and the moments after it. */
  get run(): { moments: Moment[]; begin: Standing } {
    if (!this.#run) {
      const { start, stop, bank, accounts, opening, costBefore, earnedBefore, taxYear } = this.plan;
      const begin: Standing = {
        balance: opening + total(accounts.map((m) => this.valueIn(m, start))),
        cost: costBefore,
        earned: earnedBefore,
      };
      const changes: Change<Bank>[] = [];
      for (const { fact } of this.path.items) if (fact.kind === "bank") changes.push([fact.day, fact.bank]);
      const flows = this.path.items.flatMap((item) => this.flowsOf(item));
      this.#run = { begin, moments: momentsOf({ start, stop, begin, flows, bank, changes, taxYear }) };
    }
    return this.#run;
  }

  /** The first day on which this branch is broke, if there is one, and what is missing. */
  get firstShort(): Short | null {
    if (this.#firstShort === undefined) {
      this.#firstShort = null;
      let s = this.run.begin;
      for (const m of this.run.moments) {
        const low = lowOf(m, s);
        const here = low + m.bank.overdraft;
        if (here < this.plan.floor) {
          this.#firstShort = { day: m.day, short: this.plan.floor - here };
          break;
        }
        s = nextOf(m, s, low);
      }
    }
    return this.#firstShort;
  }

  /** The most that this branch can do without today: without going broke, or without using the overdraft if only the
   * user's own money counts. Below zero, it is the least that must be added. */
  spare(own: boolean): bigint {
    let spare = this.#spare.get(own);
    if (spare === undefined) {
      spare = spareOf(own, this.plan.floor, this.plan.bank, this.run.moments, this.run.begin);
      this.#spare.set(own, spare);
    }
    return spare;
  }

  /** What is still owed on loans and on help after the last day. */
  get debts(): bigint {
    const { stop } = this.plan;
    return total(
      this.path.items.map(({ fact }) => {
        if (fact.kind === "loan") {
          const amount = owedOn(fact.loan, this.rows(fact.loan), stop);
          return this.valueOut({ amount, currency: fact.loan.currency }, stop);
        }
        return fact.kind === "help" && fact.payBack !== null && stop < fact.payBack ? this.valueOut(fact.money, stop) : 0n;
      }),
    );
  }

  /** Final money: the balance after the last day, minus everything still owed. */
  get final(): bigint {
    if (this.#final === undefined) {
      const s = standingAfter(this.run.moments, this.run.begin);
      this.#final = s.balance - (this.debts + orZero(ceil(s.cost)));
    }
    return this.#final;
  }

  /** Available money at its lowest on a day. */
  lowOn(day: Day): bigint {
    return lowestOn(false, day, this.plan.bank, this.run.moments, this.run.begin);
  }

  /** Whether every payment of a loan that falls inside the plan is made on its day. */
  pays(l: Loan): boolean {
    const { start, stop, bank } = this.plan;
    return (
      lowestOf(false, bank, this.run.moments, this.run.begin) >= 0n ||
      this.rows(l).every((r) => !(r.paid + r.fee > 0n && start <= r.day && r.day <= stop) || this.lowOn(r.day) >= 0n)
    );
  }

  /** How much of a week is used in some way, from `first` to `last`, times the number of days. */
  used(use: Use, place: string | null, first: Day, last: Day, week: Week): bigint {
    return total(
      this.path.items.map(({ fact }) =>
        fact.kind === "time" && fact.use === use && (place === null || place === fact.place)
          ? fact.perWeek *
            BigInt(sharedDays(Math.max(fact.first, week.first), Math.min(fact.last, week.last), first, last))
          : 0n,
      ),
    );
  }

  /** The help that has arrived by the end of a week, in home money. */
  helped(who: string | null, week: Week): bigint {
    return total(
      this.path.items.map(({ fact }) =>
        fact.kind === "help" && fact.day <= week.last && (who === null || who === fact.who)
          ? this.valueIn(fact.money, fact.day)
          : 0n,
      ),
    );
  }

  /** Whether a rule holds in this week of this branch. */
  holds({ limit }: Rule, week: Week): boolean {
    if (limit.kind === "help") return this.helped(limit.who, week) <= limit.most;
    const most = limit.perWeek * BigInt(sharedDays(week.first, week.last, limit.first, limit.last));
    const used = this.used(limit.use, limit.place, limit.first, limit.last, week);
    return limit.atLeast ? most <= used : used <= most;
  }

  /** The first rule of the plan that this branch breaks, and the week. */
  breaks(weeks: readonly Week[]): { week: Week; rule: Rule; index: number } | null {
    if (this.#breaks === undefined) {
      this.#breaks = null;
      search: for (const week of weeks) {
        for (const [index, rule] of this.plan.rules.entries()) {
          if (this.holds(rule, week)) continue;
          this.#breaks = { week, rule, index };
          break search;
        }
      }
    }
    return this.#breaks;
  }

  /** What the wishes that the branch keeps are worth. */
  wished(weeks: readonly Week[], wishes: readonly Wish[]): bigint {
    return total(wishes.map((w) => (weeks.every((week) => this.holds(w.rule, week)) ? w.worth : 0n)));
  }

  /** The hours of paid work and study in the whole plan, in hundredths of an hour. */
  get busy(): Rational {
    const { start, stop } = this.plan;
    return ratio(
      total(
        this.path.items.map(({ fact }) =>
          fact.kind === "time" && (fact.use === "paid-work" || fact.use === "study")
            ? fact.perWeek * BigInt(sharedDays(fact.first, fact.last, start, stop))
            : 0n,
        ),
      ),
      7n,
    );
  }

  /** Available money along the branch: the balance and what is left of the overdraft. */
  get points(): Point[] {
    const points: Point[] = [];
    let s = this.run.begin;
    for (const m of this.run.moments) {
      const low = lowOf(m, s);
      s = nextOf(m, s, low);
      const least = low + m.bank.overdraft;
      const after = s.balance + m.bank.overdraft;
      points.push({ day: m.day, least, most: after });
      if (least !== after && m.days > 1) points.push({ day: m.day + 1, least: after, most: after });
    }
    return points.filter((p) => p.day <= this.plan.stop);
  }
}
