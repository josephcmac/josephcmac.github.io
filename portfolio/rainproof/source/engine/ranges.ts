/**
 * Every rate in a range, as in `Rainproof/Ranges.lean`, `Rainproof/Check/Ranges.lean` and `App/Rates.lean`, and the
 * answer to the question `range`.
 *
 * A box gives each rate that is not known yet a range. For a whole box at once, one pass over a branch finds money that
 * is never more than what the branch has at any rate in the box. If that is enough, the box is settled. If not, a real
 * rate in the box is tried, the box is cut in two, and both halves are looked at in the same way.
 *
 * Trying only the ends of a range would not do: amounts are rounded to the cent, and this can put the worst rate
 * somewhere in the middle.
 *
 * Here a path is taken apart once: what no range touches is worked out once and used for every box. A real rate is a
 * box whose ends are the same, so the same code gives the exact money there.
 */

import type { Money, Quote } from "./bank.ts";
import {
  Branch,
  type Change,
  type Flow,
  type Path,
  flow,
  inForce,
  lowOf,
  momentsOf,
  nextOf,
  type Standing,
} from "./branch.ts";
import { type Day, monthLater, monthly, writeDay } from "./calendar.ts";
import { homeMoney, rulesOn, theorems, weeksIn } from "./checks.ts";
import { keeps, lasting } from "./fixes.ts";
import { type Loan, smallestInstalment, waitOf, withInterest } from "./loan.ts";
import {
  type Rational,
  ceil,
  equal,
  less,
  atMost,
  lowest,
  minus,
  one,
  opposite,
  orZero,
  over,
  plus,
  ratio,
  timesDown,
  timesUp,
  zero,
} from "./rational.ts";
import { validPlan } from "./read.ts";
import { type Moving, type Range, type Saved, settledOf } from "./saved.ts";
import { type Shape, branchesOf, fill, search, shapeOf } from "./search.ts";
import { decimalsOf, formatPercent, formatRate, inSmallest } from "./text.ts";
import { type Item, type Plan, type Settled, type Tree, type Way, totalWeight, wayAt } from "./tree.ts";

/* The plan at some rates */

const sameRate = (a: Moving, b: Moving): boolean =>
  a.kind === "exchange" ? b.kind === "exchange" && a.currency === b.currency : b.kind === "loan" && a.loan === b.loan;

/** The same tree with another yearly rate for one loan. */
function withYearly(tree: Tree, id: number, yearly: Rational): Tree {
  switch (tree.kind) {
    case "stop":
      return tree;
    case "step": {
      const items = tree.items.map((item): Item =>
        item.fact.kind === "loan" && item.fact.loan.id === id
          ? { ...item, fact: { kind: "loan", loan: { ...item.fact.loan, yearly } } }
          : item,
      );
      return { ...tree, items, next: withYearly(tree.next, id, yearly) };
    }
    default:
      return { ...tree, ways: tree.ways.map((way) => ({ ...way, tree: withYearly(way.tree, id, yearly) })) };
  }
}

/** The same plan if a rate turns out to be `x`. */
const withRate = (p: Plan, x: Rational, rate: Moving): Plan =>
  rate.kind === "exchange"
    ? { ...p, quotes: p.quotes.map((q) => (q.currency === rate.currency ? { ...q, units: x } : q)) }
    : { ...p, tree: withYearly(p.tree, rate.loan, x) };

/** The same plan with one rate for each range, in the same order. */
export const planAt = (p: Plan, ranges: readonly Range[], rates: readonly Rational[]): Plan =>
  ranges.slice(0, rates.length).reduce((there, r, n) => withRate(there, rates[n]!, r.rate), p);

/* Every path that the settled picks can still lead to */

export function openPaths(p: Plan, settled: Settled): Path[] {
  const paths: Path[] = [];
  const walk = (tree: Tree, path: Path): void => {
    if (tree.kind === "stop") paths.push(path);
    else if (tree.kind === "step") walk(tree.next, { ...path, items: [...path.items, ...tree.items] });
    else {
      const n = tree.kind === "choice" ? settled.get(tree.id) : undefined;
      const all = tree.kind === "event" ? totalWeight(tree.ways) : 0n;
      const go = (way: Way, k: number): void => {
        const chance = tree.kind === "event" ? ratio(way.weight * path.chance.num, all * path.chance.den) : path.chance;
        walk(way.tree, { chance, items: path.items, trail: [...path.trail, way.label], turns: [...path.turns, k] });
      };
      if (n !== undefined) go(wayAt(tree.ways, n), Math.min(n, tree.ways.length - 1));
      else if (tree.ways.length === 0) paths.push(path);
      else tree.ways.forEach(go);
    }
  };
  walk(p.tree, { chance: one, items: [], trail: [], turns: [] });
  return paths;
}

/* Loans */

/** Where an amount or a rate may lie. Both ends belong to it. */
type Span<A> = { readonly low: A; readonly high: A };

/** What may happen to a loan on one of its monthly dates. `pay` has the fee in it. */
type RowSpan = { readonly day: Day; readonly pay: Span<bigint>; readonly left: Span<bigint> };

/** What is the same for every box in the months of a loan along a path. It is worked out once, because dates take a
 * while. */
type Schedule = {
  readonly waiting: number;
  readonly months: readonly {
    readonly day: Day;
    /** The rate that an event of the path has set, or `null` while the rate of the offer or of the range counts. */
    readonly set: Span<Rational> | null;
    /** Whether the loan is repaid early by then. */
    readonly early: boolean;
  }[];
};

function scheduleOf(path: Path, l: Loan): Schedule {
  const changes: Change<Span<Rational> | null>[] = [];
  let early: Day | null = null;
  for (const { fact } of path.items) {
    if (fact.kind === "loan-rate" && fact.loan === l.id) {
      changes.push([fact.day, { low: fact.yearly, high: fact.yearly }]);
    }
    if (fact.kind === "repay-early" && fact.loan === l.id && (early === null || fact.day < early)) early = fact.day;
  }
  const waiting = waitOf(l);
  const months = Array.from({ length: waiting + l.payments }, (_, k) => {
    const day = monthLater(l.first, k - waiting);
    return { day, set: inForce(changes, null, day), early: early !== null && early <= day };
  });
  return { waiting, months };
}

const twelfth = (yearly: Rational): Rational => ratio(yearly.num, yearly.den * 12n);

/** All the monthly dates of a loan, when its yearly rate at the start lies in `usual`. */
function spansOf({ waiting, months }: Schedule, l: Loan, usual: Span<Rational>): RowSpan[] {
  const atStart = (yearly: Rational): bigint => smallestInstalment(twelfth(yearly), waiting, l.payments, l.amount);
  let lowInstalment = l.typed ?? atStart(usual.low);
  let highInstalment = l.typed ?? atStart(usual.high);
  let left: Span<bigint> = { low: l.amount, high: l.amount };
  let was = usual;
  let low = twelfth(usual.low);
  let high = twelfth(usual.high);
  const rows: RowSpan[] = [];
  for (let k = 0; k < months.length; k += 1) {
    const { day, set, early } = months[k]!;
    const now = set ?? usual;
    const wait = Math.max(0, waiting - k);
    if (now !== was && !(equal(now.low, was.low) && equal(now.high, was.high))) {
      low = twelfth(now.low);
      high = twelfth(now.high);
      if (l.typed === null) {
        const payments = Math.max(0, months.length - k - wait);
        const lowNext = smallestInstalment(low, wait, payments, left.low);
        const highNext = smallestInstalment(high, wait, payments, left.high);
        const apart = less(was.high, now.low) || less(now.high, was.low);
        lowInstalment = apart ? lowNext : lowest(lowInstalment, lowNext);
        highInstalment = apart || highNext > highInstalment ? highNext : highInstalment;
      }
    }
    was = now;
    const lowDue = withInterest(left.low, low);
    const highDue = withInterest(left.high, high);
    const lowUsual = wait > 0 ? 0n : lowest(lowInstalment, lowDue);
    const highUsual = wait > 0 ? 0n : lowest(highInstalment, highDue);
    let pay: Span<bigint>;
    if (early) {
      // Everything is paid, with the fee on what is paid ahead of time.
      pay = {
        low: lowDue + timesUp(wait > 0 ? lowDue : orZero(lowDue - highInstalment), l.earlyFee),
        high: highDue + timesUp(wait > 0 ? highDue : orZero(highDue - lowInstalment), l.earlyFee),
      };
      left = { low: 0n, high: 0n };
    } else {
      pay = { low: lowUsual, high: highUsual };
      left =
        wait > 0
          ? { low: lowDue, high: highDue }
          : { low: orZero(lowDue - highInstalment), high: orZero(highDue - lowInstalment) };
    }
    rows.push({ day, pay, left });
  }
  return rows;
}

/** What may still be owed at the end of a day. */
function spanLeft(amount: bigint, rows: readonly RowSpan[], day: Day): Span<bigint> {
  let left: Span<bigint> = { low: amount, high: amount };
  for (const row of rows) {
    if (row.day > day) break;
    left = row.left;
  }
  return left;
}

/* A path in a box */

/** Where the units of a currency lie in a box. Of two ranges for one rate, the later counts. */
function inBox(box: readonly Range[], rate: Moving): Span<Rational> | null {
  for (let n = box.length - 1; n >= 0; n -= 1) if (sameRate(box[n]!.rate, rate)) return box[n]!;
  return null;
}

/** Which of the two bounds: `low` has never more money than the path, and `high` never less. */
type Side = "low" | "high";

/** A run of money comes down to its lowest point above the floor and to its final money. */
type Outcome = { readonly room: bigint; readonly end: bigint };

/** Turns money of one currency into home money on a day. */
type Convert = (m: Money, day: Day) => bigint;

const written = (s: Span<Rational>): string => `${s.low.num}/${s.low.den},${s.high.num}/${s.high.den};`;

/** One path, ready to be looked at in many boxes. */
class Looked {
  readonly plan: Plan;
  readonly path: Path;
  readonly #exact: Branch;
  /** The currencies and loans of this path that have a range. */
  readonly #currencies: Set<string>;
  readonly #loans: Set<number>;
  /** The money that no range touches, and what is still owed of it at the end. */
  readonly #fixed: Flow[] = [];
  readonly #fixedDebts: bigint;
  readonly #moving: Item[] = [];
  readonly #banks: Change<Plan["bank"]>[] = [];
  readonly #exchanges = new Map<string, Change<Quote | null>[]>();
  readonly #schedules = new Map<Loan, Schedule>();
  readonly #spans = new Map<string, RowSpan[]>();
  readonly #dates = new Map<Item["fact"], Day[]>();
  readonly #outcomes = new Map<string, Outcome>();
  readonly #rules = new Map<string, bigint>();
  readonly #rulesMove: boolean;

  constructor(plan: Plan, ranges: readonly Range[], path: Path) {
    this.plan = plan;
    this.path = path;
    this.#exact = new Branch(plan, path);
    this.#currencies = new Set(ranges.flatMap(({ rate }) => (rate.kind === "exchange" ? [rate.currency] : [])));
    this.#loans = new Set(ranges.flatMap(({ rate }) => (rate.kind === "loan" ? [rate.loan] : [])));
    const moves = (m: Money): boolean => this.#currencies.has(m.currency);
    let debts = 0n;
    for (const item of path.items) {
      const { fact } = item;
      if (fact.kind === "bank") this.#banks.push([fact.day, fact.bank]);
      if (fact.kind === "exchange") {
        const changes = this.#exchanges.get(fact.quote.currency) ?? [];
        changes.push([fact.day, fact.quote]);
        this.#exchanges.set(fact.quote.currency, changes);
      }
      const touched =
        fact.kind === "loan"
          ? this.#loans.has(fact.loan.id) || this.#currencies.has(fact.loan.currency)
          : (fact.kind === "income" || fact.kind === "bill" || fact.kind === "help") && moves(fact.money);
      if (touched) this.#moving.push(item);
      else {
        for (const f of this.#exact.flowsOf(item)) this.#fixed.push(f);
        if (fact.kind === "loan") {
          const rows = this.#exact.rows(fact.loan);
          const left = rows.filter((r) => r.day <= plan.stop).at(-1)?.left ?? fact.loan.amount;
          debts += this.#exact.valueOut({ amount: left, currency: fact.loan.currency }, plan.stop);
        }
        if (fact.kind === "help" && fact.payBack !== null && plan.stop < fact.payBack) {
          debts += this.#exact.valueOut(fact.money, plan.stop);
        }
      }
    }
    this.#fixedDebts = debts;
    this.#rulesMove =
      plan.rules.some((r) => r.limit.kind === "help") &&
      path.items.some(({ fact }) => fact.kind === "help" && moves(fact.money));
  }

  /** The quotes with each ranged currency at one end of its range. */
  #quotesAt(box: readonly Range[], end: Side): Quote[] {
    return this.plan.quotes.map((q) => {
      const span = inBox(box, { kind: "exchange", currency: q.currency });
      return span ? { ...q, units: span[end] } : q;
    });
  }

  /** How money of each currency becomes home money, coming in or going out, with ranged currencies at one end. */
  #convert(box: readonly Range[], end: Side, coming: boolean): Convert {
    const factors = new Map<string, Rational>();
    for (const q of this.#quotesAt(box, end)) {
      if (!this.#currencies.has(q.currency)) continue;
      factors.set(q.currency, over(coming ? minus(one, q.fee) : plus(one, q.fee), q.units));
    }
    const round = coming ? timesDown : timesUp;
    return (m, day) => {
      const factor = factors.get(m.currency);
      if (factor === undefined) return coming ? this.#exact.valueIn(m, day) : this.#exact.valueOut(m, day);
      // An event of the path that changes the rate counts more than the range.
      const changed = inForce(this.#exchanges.get(m.currency) ?? [], null, day);
      if (changed === null) return round(m.amount, factor);
      const share = over(coming ? minus(one, changed.fee) : plus(one, changed.fee), changed.units);
      return round(m.amount, share);
    };
  }

  #spansOf(box: readonly Range[], l: Loan): RowSpan[] {
    const usual = inBox(box, { kind: "loan", loan: l.id }) ?? { low: l.yearly, high: l.yearly };
    const key = `${l.id}:${written(usual)}`;
    let rows = this.#spans.get(key);
    if (!rows) {
      let schedule = this.#schedules.get(l);
      if (!schedule) this.#schedules.set(l, (schedule = scheduleOf(this.path, l)));
      // A search looks at boxes that are near each other one after another, so old ones can be forgotten.
      if (this.#spans.size >= 64) this.#spans.clear();
      this.#spans.set(key, (rows = spansOf(schedule, l, usual)));
    }
    return rows;
  }

  /** The dates of something monthly. */
  #datesOf(fact: Item["fact"] & { readonly first: Day; readonly last: Day }): Day[] {
    let dates = this.#dates.get(fact);
    if (!dates) this.#dates.set(fact, (dates = monthly(fact.first, fact.last)));
    return dates;
  }

  /** One of the two bounds. Money comes in at one end of the ranges of the currencies and goes out at the other. */
  #run(box: readonly Range[], side: Side): Outcome {
    const { plan } = this;
    // Where a unit of home money buys little, foreign money is worth the most.
    const valueIn = this.#convert(box, side === "low" ? "high" : "low", true);
    const valueOut = this.#convert(box, side === "low" ? "low" : "high", false);
    const pick = side === "low" ? "high" : "low";
    const flows = [...this.#fixed];
    let debts = this.#fixedDebts;
    for (const { fact } of this.#moving) {
      switch (fact.kind) {
        case "income":
          for (const day of this.#datesOf(fact)) {
            const value = valueIn(fact.money, day);
            flows.push(
              fact.tax === null
                ? flow(day, { taxed: value })
                : flow(day, { in: orZero(value - timesUp(value, fact.tax)) }),
            );
          }
          break;
        case "bill":
          for (const day of this.#datesOf(fact)) {
            flows.push(flow(day, { out: valueOut(fact.money, day) }));
          }
          break;
        case "help":
          flows.push(flow(fact.day, { in: valueIn(fact.money, fact.day) }));
          if (fact.payBack !== null) {
            flows.push(flow(fact.payBack, { out: valueOut(fact.money, fact.payBack) }));
            if (plan.stop < fact.payBack) debts += valueOut(fact.money, plan.stop);
          }
          break;
        case "loan": {
          const l = fact.loan;
          const money = (amount: bigint): Money => ({ amount, currency: l.currency });
          const rows = this.#spansOf(box, l);
          flows.push(flow(l.day, { in: valueIn(money(orZero(l.amount - l.setUpFee)), l.day) }));
          for (const row of rows) {
            const paid = row.pay[pick];
            if (paid <= 0n) continue;
            const out = valueOut(money(paid), row.day);
            flows.push(flow(row.day, { out, late: valueOut(money(l.lateFee), row.day) }));
          }
          debts += valueOut(money(spanLeft(l.amount, rows, plan.stop)[pick]), plan.stop);
          break;
        }
      }
    }
    const { start, stop, bank, accounts, opening, costBefore, earnedBefore, taxYear } = plan;
    const begin: Standing = {
      balance: accounts.reduce((all, m) => all + valueIn(m, start), opening),
      cost: costBefore,
      earned: earnedBefore,
    };
    const moments = momentsOf({ start, stop, begin, flows, bank, changes: this.#banks, taxYear });
    let s = begin;
    let least: bigint | null = null;
    let room = bank.overdraft;
    for (const m of moments) {
      const low = lowOf(m, s);
      room = m.bank.overdraft;
      if (least === null || low + room < least) least = low + room;
      s = nextOf(m, s, low);
    }
    const last = s.balance + room;
    return {
      room: (least === null ? last : lowest(least, last)) - plan.floor,
      end: s.balance - (debts + orZero(ceil(s.cost))),
    };
  }

  outcome(box: readonly Range[], side: Side): Outcome {
    const key = side + box.map(written).join("");
    let found = this.#outcomes.get(key);
    if (!found) this.#outcomes.set(key, (found = this.#run(box, side)));
    return found;
  }

  /** One if every rule holds with the ranged currencies at one end of their ranges, and zero if not. */
  rules(box: readonly Range[], end: Side): bigint {
    const key = this.#rulesMove ? end + box.map(written).join("") : "";
    let found = this.#rules.get(key);
    if (found === undefined) {
      const branch = this.#rulesMove
        ? new Branch({ ...this.plan, quotes: this.#quotesAt(box, end) }, this.path)
        : this.#exact;
      this.#rules.set(key, (found = rulesOn(weeksIn(this.plan))(branch)));
    }
    return found;
  }
}

/* Three questions about a path, each as a number to be made as low as possible */

/** Something about a path that changes with the rates, and a bound for it over a box. */
type Question = {
  /** For every rate in the box, it is at least this. */
  readonly lower: (box: readonly Range[]) => bigint;
  /** What it is at some rates. */
  readonly value: (rates: readonly Rational[]) => bigint;
};

/** A box that holds nothing but these rates. */
const point = (ranges: readonly Range[], rates: readonly Rational[]): Range[] =>
  ranges.map((r, n) => ({ rate: r.rate, low: rates[n]!, high: rates[n]! }));

/** How far the lowest point of the money is above the floor. */
const askRoom = (path: Looked, ranges: readonly Range[]): Question => ({
  lower: (box) => path.outcome(box, "low").room,
  value: (rates) => path.outcome(point(ranges, rates), "low").room,
});

/** One if every rule holds, and zero if not. */
const askRules = (path: Looked, ranges: readonly Range[]): Question => ({
  lower: (box) => path.rules(box, "low"),
  value: (rates) => path.rules(point(ranges, rates), "low"),
});

/** Final money. */
const askEnd = (path: Looked, ranges: readonly Range[]): Question => ({
  lower: (box) => path.outcome(box, "low").end,
  value: (rates) => path.outcome(point(ranges, rates), "low").end,
});

/** Final money, with the sign changed: making it low makes final money high. */
const askTop = (path: Looked, ranges: readonly Range[]): Question => ({
  lower: (box) => -path.outcome(box, "high").end,
  value: (rates) => -path.outcome(point(ranges, rates), "low").end,
});

/* The search */

/** Cuts one of the ranges of a box in two. */
function halve(box: readonly Range[], n: number): [Range[], Range[]] {
  const r = box[n]!;
  const sum = plus(r.low, r.high);
  const middle = ratio(sum.num, sum.den * 2n);
  return [box.with(n, { ...r, high: middle }), box.with(n, { ...r, low: middle })];
}

/** The number of the range that is widest for its size, if there is one to cut. A size of zero means that the range
 * does not matter. */
function widest(sizes: readonly Rational[], box: readonly Range[]): number | null {
  let best = zero;
  let found: number | null = null;
  for (let n = 0; n < box.length && n < sizes.length; n += 1) {
    const size = sizes[n]!;
    if (atMost(size, zero)) continue;
    const width = over(minus(box[n]!.high, box[n]!.low), size);
    if (less(best, width)) {
      best = width;
      found = n;
    }
  }
  return found;
}

/** What a search found. */
export type Hunted = {
  /** For every rate in the box, the answer is at least this. */
  readonly bound: bigint;
  /** The lowest answer at any rate that was tried. When it is the bound, it is the lowest of all. */
  readonly best: bigint;
  /** The rates that gave it. */
  readonly rates: readonly Rational[];
  /** How many more boxes may be cut. */
  readonly left: number;
};

/** Looks for the lowest answer in a box. A box is not cut again when it cannot have a lower answer than the best one,
 * and when only `enough` matters it stops as soon as that is decided. */
function hunt(
  ask: Question,
  sizes: readonly Rational[],
  enough: bigint | null,
  depth: number,
  box: readonly Range[],
  best: bigint,
  rates: readonly Rational[],
  left: number,
): Hunted {
  const bound = ask.lower(box);
  const stop = { bound, best, rates, left };
  if (depth === 0 || best <= bound || left === 0) return stop;
  if (enough !== null && (enough <= bound || best < enough)) return stop;
  const n = widest(sizes, box);
  if (n === null) return stop;
  const middle = box.map((r) => {
    const sum = plus(r.low, r.high);
    return ratio(sum.num, sum.den * 2n);
  });
  const here = ask.value(middle);
  if (here < best) {
    best = here;
    rates = middle;
  }
  const [first, second] = halve(box, n);
  const a = hunt(ask, sizes, enough, depth - 1, first, best, rates, left - 1);
  const b = hunt(ask, sizes, enough, depth - 1, second, a.best, a.rates, a.left);
  return { ...b, bound: lowest(a.bound, b.bound) };
}

/** How many times a range can be cut in two. Amounts jump by a cent at some rates, and no number of cuts settles a box
 * with such a rate at its edge. This many leave less than a billionth of the range. */
const huntDepth = 30;

/** Answers a question for every rate in the ranges. */
function answerOver(
  ask: Question,
  sizes: readonly Rational[],
  enough: bigint | null,
  ranges: readonly Range[],
  cuts: number,
): Hunted {
  // Go through the ranges once, and move each rate to the end where the answer is lower.
  const rates = ranges.map((r) => r.low);
  let best = ask.value(rates);
  ranges.forEach((r, n) => {
    const other = rates.with(n, r.high);
    const there = ask.value(other);
    if (there < best) {
      best = there;
      rates[n] = r.high;
    }
  });
  return hunt(ask, sizes, enough, huntDepth, ranges, best, rates, cuts);
}

/* The whole plan */

/** Whether a rate plays any part along a path. */
function matters(r: Range, p: Plan, path: Path): boolean {
  const { rate } = r;
  const uses = (currency: string): boolean => rate.kind === "exchange" && rate.currency === currency;
  return (
    p.accounts.some((m) => uses(m.currency)) ||
    path.items.some(({ fact }) => {
      switch (fact.kind) {
        case "income":
        case "bill":
        case "help":
          return uses(fact.money.currency);
        case "loan":
          return (rate.kind === "loan" && rate.loan === fact.loan.id) || uses(fact.loan.currency);
        default:
          return false;
      }
    })
  );
}

const sizesOn = (p: Plan, ranges: readonly Range[], path: Path): Rational[] =>
  ranges.map((r) => (matters(r, p, path) ? plus(r.high, opposite(r.low)) : zero));

/** What the ranges do to one path. */
export type PathRange = {
  readonly path: Path;
  readonly room: Hunted;
  readonly rules: Hunted;
  /** The lowest final money. */
  readonly low: Hunted;
  /** The highest final money, with the sign changed. */
  readonly top: Hunted;
};

function lookAt(p: Plan, ranges: readonly Range[], cuts: number, path: Path): PathRange {
  const sizes = sizesOn(p, ranges, path);
  const looked = new Looked(p, ranges, path);
  return {
    path,
    room: answerOver(askRoom(looked, ranges), sizes, 0n, ranges, cuts),
    rules: answerOver(askRules(looked, ranges), sizes, 1n, ranges, cuts),
    low: answerOver(askEnd(looked, ranges), sizes, null, ranges, cuts),
    top: answerOver(askTop(looked, ranges), sizes, null, ranges, cuts),
  };
}

/** Looks at every path that can still be reached. More paths mean fewer cuts for each. */
export function lookAtAll(p: Plan, ranges: readonly Range[], settled: Settled): PathRange[] {
  const paths = openPaths(p, settled);
  const cuts = Math.max(12, Math.floor(4000 / (paths.length + 1)));
  return paths.map((path) => lookAt(p, ranges, cuts, path));
}

export type RangeVerdict =
  /** It holds at every rate. */
  | { readonly answer: "yes" }
  /** It does not hold at these rates. */
  | { readonly answer: "no"; readonly rates: readonly Rational[] }
  /** Too close to tell. */
  | { readonly answer: "unsettled" };

/** Whether the plan really fails at these rates, by the exact checks. */
function failsAt(
  p: Plan,
  ranges: readonly Range[],
  settled: Settled,
  least: bigint,
  rates: readonly Rational[],
): boolean {
  const inside =
    rates.length === ranges.length && ranges.every((r, n) => atMost(r.low, rates[n]!) && atMost(rates[n]!, r.high));
  if (!inside) return false;
  const there = planAt(p, ranges, rates);
  if (!validPlan(there)) return false;
  const shape = shapeOf(there);
  const kept = rulesOn(weeksIn(there));
  const holds =
    keeps(shape, "worst", settled, lasting) &&
    keeps(shape, "worst", settled, (b) => kept(b) === 1n) &&
    keeps(shape, "worst", settled, (b) => least <= b.final);
  return !holds;
}

/** What to say, once every path has been looked at. */
export function rangeVerdict(
  p: Plan,
  ranges: readonly Range[],
  settled: Settled,
  least: bigint,
  seen: readonly PathRange[],
): RangeVerdict {
  if (seen.every((x) => x.room.bound >= 0n && x.rules.bound >= 1n && least <= x.low.bound)) return { answer: "yes" };
  const bad = seen.flatMap((x) => [
    ...(x.room.best < 0n ? [x.room.rates] : []),
    ...(x.rules.best < 1n ? [x.rules.rates] : []),
    ...(x.low.best < least ? [x.low.rates] : []),
  ]);
  const rates = bad.slice(0, 3).find((there) => failsAt(p, ranges, settled, least, there));
  return rates ? { answer: "no", rates } : { answer: "unsettled" };
}

/** A quicker way to a yes, for proof files. It cuts each path at most `cuts` times, and stops as soon as the answer is
 * clear. */
export function sureWithin(
  p: Plan,
  ranges: readonly Range[],
  settled: Settled,
  least: bigint,
  cuts: number,
): boolean {
  return openPaths(p, settled).every((path) => {
    const sizes = sizesOn(p, ranges, path);
    const looked = new Looked(p, ranges, path);
    const sure = (ask: Question, enough: bigint): boolean =>
      enough <= answerOver(ask, sizes, enough, ranges, cuts).bound;
    return (
      sure(askRoom(looked, ranges), 0n) && sure(askRules(looked, ranges), 1n) && sure(askEnd(looked, ranges), least)
    );
  });
}

/** What every path is sure to end with, as far as `cuts` cuts can tell. */
export function surelyWithin(p: Plan, ranges: readonly Range[], settled: Settled, cuts: number): bigint {
  const ends = openPaths(p, settled).map((path) => {
    const looked = new Looked(p, ranges, path);
    return answerOver(askEnd(looked, ranges), sizesOn(p, ranges, path), null, ranges, cuts).bound;
  });
  return ends.length === 0 ? 0n : ends.reduce(lowest);
}

/** The most that every path is sure to end with. */
export const surely = (seen: readonly PathRange[]): bigint =>
  seen.length === 0 ? 0n : seen.map((x) => x.low.bound).reduce(lowest);

/* The answer */

/** A rate as the user writes it: units of foreign money for one of home money, or a percentage. */
function rateText(p: Plan, r: Range, x: Rational): string {
  if (r.rate.kind === "loan") return formatPercent(x);
  const decimals = (currency: string): number => decimalsOf(currency) ?? 2;
  return formatRate(inSmallest(decimals(r.rate.currency), decimals(p.home), x));
}

const ratesText = (p: Plan, ranges: readonly Range[], rates: readonly Rational[]): string[] =>
  ranges.slice(0, rates.length).map((r, n) => rateText(p, r, rates[n]!));

/** Why the plan fails at some rates: a branch that goes broke, or one that breaks a rule. */
function failureAt(p: Plan, settled: Settled) {
  const money = homeMoney(p);
  const shape: Shape = shapeOf(p);
  if (!keeps(shape, "worst", settled, lasting)) {
    const found = search(shape, "worst", settled, (b) => b.spare(false));
    for (const b of branchesOf(shape, fill(found.picks, settled))) {
      const short = b.firstShort;
      if (short) {
        return { failure: { trail: [...b.path.trail], day: writeDay(short.day), short: money(short.short) } };
      }
    }
  }
  const weeks = weeksIn(p);
  const picks = fill(search(shape, "worst", settled, rulesOn(weeks)).picks, settled);
  for (const b of branchesOf(shape, picks)) {
    const broken = b.breaks(weeks);
    if (!broken) continue;
    const week = { first: writeDay(broken.week.first), last: writeDay(broken.week.last) };
    return { rule: { trail: [...b.path.trail], what: broken.rule.what, week } };
  }
  return {};
}

/** Whether the plan never goes broke and keeps every rule at every rate in the ranges, and the least that every branch
 * is sure to end with. */
export function rangeAnswer(saved: Saved) {
  const { plan: p, ranges } = saved;
  const settled = settledOf(saved);
  const money = homeMoney(p);
  const seen = lookAtAll(p, ranges, settled);
  const least = surely(seen);
  const verdict = rangeVerdict(p, ranges, settled, least, seen);
  const branches = seen.map((x) => ({
    trail: [...x.path.trail],
    lasts: x.room.bound >= 0n,
    low: { sure: money(x.low.bound), reached: money(x.low.best), rates: ratesText(p, ranges, x.low.rates) },
    high: { sure: money(-x.top.bound), reached: money(-x.top.best), rates: ratesText(p, ranges, x.top.rates) },
  }));
  return {
    least: money(least),
    branches,
    theorems: theorems({
      yes: "checkRange_yes",
      no: "checkRange_no",
      least: "surely_spec",
      branches: "lookAt_spec",
      ...(saved.alike.length > 0 && { alike: "alike_branches" }),
    }),
    ...(verdict.answer === "no"
      ? {
          answer: verdict.answer,
          rates: ratesText(p, ranges, verdict.rates),
          ...failureAt(planAt(p, ranges, verdict.rates), settled),
        }
      : { answer: verdict.answer }),
  };
}
