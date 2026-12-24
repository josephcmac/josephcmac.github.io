/**
 * The lative logic of a plan, as in `Rainproof/Lative/`.
 *
 * In lative logic, the parts of a logic are built in a fixed order, each from those before it: signatures give terms,
 * sentences are about terms, and only then does one thing follow from another. Terms move into sentences and never
 * back. P. Eklund, U. Höhle and J. Kortelainen write such a logic as a tuple `(Sign, C, Θ, D, Sen, Mod, Φ, L, ⊢, ⊨)`.
 * For a plan, and in the order of this file:
 *
 * - `Sign`: the words in which people write what happens (`Vocabulary`);
 * - `C`: open ends, which are places where somebody else says how the plan goes on (the variables `X`);
 * - `Θ`: parts of plans, as terms over the operators *stop, step, choice, event, nil, cons* (`Term`);
 * - `D`: types;
 * - `Sen`: a claim is *sure*, or it *may fail*, or an amount is *on average* between two others (`Sentence`);
 * - `Φ`: finite lists of sentences;
 * - `L`: sets of amounts, namely those that can be spent today so that the sentence is still true (`Truth`);
 * - `⊢`: the rules of proof, which follow the operators (`Proof`);
 * - `Mod` and `⊨`: how the user picks and how the plan goes on at its open ends, and what is then true (`Model`).
 *
 * Lean proves that the rules are sound and complete, and what they say about the checks: *whatever you choose* means
 * that a claim is proved, *with the right choices* means that its failure is not proved, and *safe to spend* is how far
 * the truth value of "the money never runs out" reaches. This file uses neither `checks.ts` nor `search.ts`, so the
 * tests can compare two ways to the same answers.
 */

import { Branch, largestAmount, lowestOn, standingAfter } from "./branch.ts";
import { type Day, weeksOf } from "./calendar.ts";
import { leftAtEnd } from "./loan.ts";
import {
  type Rational,
  atMost,
  ceil,
  floor,
  higher,
  highest,
  lower,
  lowest,
  one,
  orZero,
  plus,
  ratio,
  times,
  whole,
  zero,
} from "./rational.ts";
import {
  type Item,
  type Plan,
  type Rule,
  type Settled,
  type Tree,
  type Turns,
  type Way,
  spend,
  totalWeight,
  wayAt,
} from "./tree.ts";

/* ---------- Sign: words ---------- */

/** The words in which a plan is written. People may write its entries `E` in their own way, as long as it is clear which
 * item each entry means. */
export type Vocabulary<E> = { readonly read: (entry: E) => Item };

/** The program's own words, in which an entry is an item. */
export const items: Vocabulary<Item> = { read: (item) => item };

/* ---------- C and Θ: open ends and terms ---------- */

/** The sorts of terms: what can happen from some moment on, and the options or outcomes at a branching point. */
export type Kind = "tree" | "forest";

/** The operators of a plan that is written in some words. */
export type Operator<E> =
  | { readonly op: "stop" }
  | { readonly op: "step"; readonly entries: readonly E[] }
  | { readonly op: "choice" | "event"; readonly id: number; readonly day: Day }
  | { readonly op: "nil" }
  | { readonly op: "cons"; readonly label: string; readonly weight: bigint };

/** The sorts of the arguments of each operator, and the sort of its result. */
export const sorts: Record<Operator<unknown>["op"], { readonly takes: readonly Kind[]; readonly gives: Kind }> = {
  stop: { takes: [], gives: "tree" },
  step: { takes: ["tree"], gives: "tree" },
  choice: { takes: ["forest"], gives: "tree" },
  event: { takes: ["forest"], gives: "tree" },
  nil: { takes: [], gives: "forest" },
  cons: { takes: ["tree", "forest"], gives: "forest" },
};

/** A term: an open end, or an operator with a term in each of its places. All open ends here are trees. */
export type Term<E, X> =
  | { readonly kind: "var"; readonly end: X }
  | { readonly kind: "app"; readonly operator: Operator<E>; readonly on: readonly Term<E, X>[] };

export const sortOf = <E, X>(t: Term<E, X>): Kind => (t.kind === "var" ? "tree" : sorts[t.operator.op].gives);

/** Puts an operator on some terms, and refuses terms of the wrong sort. */
export function app<E, X>(operator: Operator<E>, ...on: Term<E, X>[]): Term<E, X> {
  const { takes } = sorts[operator.op];
  if (takes.length !== on.length || takes.some((sort, n) => sortOf(on[n]!) !== sort)) {
    throw new Error(`${operator.op} does not take these terms`);
  }
  return { kind: "app", operator, on };
}

export const openEnd = <X>(end: X): Term<never, X> => ({ kind: "var", end });

/** The tree of a plan as a term. It has no open ends. */
export const ofTree = (tree: Tree): Term<Item, never> => leaveOpen<never>(tree, null);

/** The tree of a plan as a term, with an open end in the place of everything that follows some turns. */
export function leaveOpen<X>(tree: Tree, at: { readonly turns: Turns; readonly name: X } | null): Term<Item, X> {
  if (at && at.turns.length === 0) return { kind: "var", end: at.name };
  switch (tree.kind) {
    case "stop":
      return app<Item, X>({ op: "stop" });
    case "step":
      return app({ op: "step", entries: tree.items }, leaveOpen(tree.next, at));
    case "choice":
    case "event":
      return app(
        { op: tree.kind, id: tree.id, day: tree.day },
        tree.ways.reduceRight<Term<Item, X>>((rest, { label, weight, tree }, n) => {
          const inside = at && at.turns[0] === n ? { ...at, turns: at.turns.slice(1) } : null;
          return app({ op: "cons", label, weight }, leaveOpen(tree, inside), rest);
        }, app({ op: "nil" })),
      );
  }
}

/** Puts terms in the place of the open ends, and translates the words. This is the monad of terms at work: what one
 * person says at an open end becomes part of the plan of another. */
export function fill<E, F, X, Y>(
  term: Term<E, X>,
  translate: (entry: E) => F,
  put: (end: X) => Term<F, Y>,
): Term<F, Y> {
  if (term.kind === "var") return put(term.end);
  const { operator } = term;
  const read: Operator<F> =
    operator.op === "step" ? { op: "step", entries: operator.entries.map(translate) } : operator;
  return app(read, ...term.on.map((t) => fill(t, translate, put)));
}

/** What the operators of a plan do to the things that terms stand for: `A` for trees and `B` for forests. */
export type Algebra<E, A, B> = {
  stop(): A;
  step(entries: readonly E[], next: A): A;
  choice(id: number, day: Day, options: B): A;
  event(id: number, day: Day, outcomes: B): A;
  nil(): B;
  cons(label: string, weight: bigint, first: A, rest: B): B;
};

/** What a term stands for, when each open end stands for what `ends` says. */
export function evaluate<E, X, A, B>(term: Term<E, X>, algebra: Algebra<E, A, B>, ends: (end: X) => A): A {
  const tree = (t: Term<E, X>): A => {
    if (t.kind === "var") return ends(t.end);
    const { operator } = t;
    switch (operator.op) {
      case "stop":
        return algebra.stop();
      case "step":
        return algebra.step(operator.entries, tree(t.on[0]!));
      case "choice":
      case "event":
        return algebra[operator.op](operator.id, operator.day, forest(t.on[0]!));
      default:
        throw new Error(`${operator.op} is not a tree`);
    }
  };
  const forest = (t: Term<E, X>): B => {
    if (t.kind === "app" && t.operator.op === "nil") return algebra.nil();
    if (t.kind === "app" && t.operator.op === "cons") {
      const { label, weight } = t.operator;
      return algebra.cons(label, weight, tree(t.on[0]!), forest(t.on[1]!));
    }
    throw new Error("this is not a forest");
  };
  return tree(term);
}

/** The algebra in which every operator builds a tree. */
export const trees = <E>({ read }: Vocabulary<E>): Algebra<E, Tree, readonly Way[]> => ({
  stop: () => ({ kind: "stop" }),
  step: (entries, next) => ({ kind: "step", items: entries.map(read), next }),
  choice: (id, day, ways) => ({ kind: "choice", id, day, ways }),
  event: (id, day, ways) => ({ kind: "event", id, day, ways }),
  nil: () => [],
  cons: (label, weight, tree, rest) => [{ label, weight, tree }, ...rest],
});

/** The tree that a part becomes when its open ends are closed. */
export const close = <E, X>(term: Term<E, X>, words: Vocabulary<E>, ends: (end: X) => Tree): Tree =>
  evaluate(term, trees(words), ends);

/* ---------- Sen: sentences ---------- */

/** What can be true of a finished branch. */
export type Claim =
  /** Available money is at or above the floor on every day. */
  | { readonly kind: "never-broke" }
  /** The balance itself is, so the overdraft is never used. */
  | { readonly kind: "never-overdrawn" }
  /** There is at least this much final money. */
  | { readonly kind: "ends-with"; readonly least: bigint }
  /** These rules hold in every week. */
  | { readonly kind: "keeps"; readonly rules: readonly Rule[] }
  /** Every payment of this loan that falls inside the plan is made on its day. */
  | { readonly kind: "paid"; readonly loan: number }
  /** Nothing is left of this loan after its last payment. */
  | { readonly kind: "clears"; readonly loan: number }
  | { readonly kind: "both"; readonly first: Claim; readonly second: Claim };

/** An amount that every branch has: final money, or one if a claim fails and zero if it holds. The average of the second
 * is the chance that the claim fails. */
export type Quantity = { readonly kind: "final" } | { readonly kind: "fails"; readonly claim: Claim };

/** What can be said about everything that may still happen. */
export type Verdict =
  /** The claim holds on every branch. */
  | { readonly kind: "sure"; readonly claim: Claim }
  /** The claim fails on some branch. */
  | { readonly kind: "risk"; readonly claim: Claim }
  /** Weighted by chance, the amount lies between `low` and `high`. */
  | { readonly kind: "average"; readonly amount: Quantity; readonly low: Rational; readonly high: Rational };

/** A sentence is about a term: after some items, a verdict on what is still to come there. */
export type Sentence<E, X> = {
  readonly before: readonly Item[];
  readonly verdict: Verdict;
  readonly term: Term<E, X>;
};

/** What is said inside a proof, also about forests. That a forest is *filled*, so that there is something to pick from,
 * is a sentence too in Lean. Here the rules look at the forest themselves. */
export type Says =
  | { readonly about: "tree"; readonly before: readonly Item[]; readonly verdict: Verdict }
  /** The verdict is right for the option with this number, for every one of them, or for some. */
  | { readonly about: "option"; readonly n: number; readonly before: readonly Item[]; readonly verdict: Verdict }
  | { readonly about: "every" | "some"; readonly before: readonly Item[]; readonly verdict: Verdict }
  /** The weights add up to this. */
  | { readonly about: "weighs"; readonly total: bigint }
  /** What these outcomes add to an average, when all the weights of the event add up to `total`. */
  | {
      readonly about: "shares";
      readonly amount: Quantity;
      readonly before: readonly Item[];
      readonly total: bigint;
      readonly low: Rational;
      readonly high: Rational;
    };

/* ---------- L: truth values ---------- */

/** A set of amounts of money. A sentence is not just true or false: it is true after spending some amounts today, and
 * those are its truth value. All sets here are made of amounts that lie next to each other. `null` as an end means that
 * there is none, and `null` as a whole is the empty set. */
export type Truth = { readonly from: bigint | null; readonly to: bigint | null } | null;

export const always: Truth = { from: null, to: null };
export const upTo = (to: bigint): Truth => ({ from: null, to });
export const above = (x: bigint): Truth => ({ from: x + 1n, to: null });

/** Whether a sentence with this truth value is true after spending `x` today. */
export const contains = (t: Truth, x: bigint): boolean =>
  t !== null && (t.from === null || t.from <= x) && (t.to === null || x <= t.to);

/** What two sets share: the truth value of "both". */
export function both(a: Truth, b: Truth): Truth {
  if (a === null || b === null) return null;
  const from = a.from === null ? b.from : b.from === null ? a.from : highest(a.from, b.from);
  const to = a.to === null ? b.to : b.to === null ? a.to : lowest(a.to, b.to);
  return from !== null && to !== null && to < from ? null : { from, to };
}

export const all = (truths: readonly Truth[]): Truth => truths.reduce(both, always);

/** Whether the first set has every amount of the second. */
function covers(a: Truth, b: Truth): boolean {
  if (b === null) return true;
  const shared = both(a, b);
  return shared !== null && shared.from === b.from && shared.to === b.to;
}

/** The amounts that are not in a set without a lower end. */
function opposite(t: Truth): Truth {
  if (t === null) return always;
  return t.to === null ? null : above(t.to);
}

/* ---------- What is true of a finished branch ---------- */

/** How much can be spent today so that a claim holds on a branch. No claim gets true by spending more, so this set has
 * no lower end. */
function truthOf(claim: Claim, b: Branch): Truth {
  const { plan } = b;
  switch (claim.kind) {
    case "never-broke":
      return upTo(b.spare(false));
    case "never-overdrawn":
      return upTo(b.spare(true));
    case "ends-with":
      return upTo(largestAmount((x) => finalAfter(b, x) - claim.least));
    case "keeps": {
      const weeks = weeksOf(plan.start, plan.stop);
      return weeks.every((week) => claim.rules.every((rule) => b.holds(rule, week))) ? always : null;
    }
    case "paid": {
      const days = duesOf(b, claim.loan);
      const { moments, begin } = b.run;
      const lowAfter = (x: bigint) => (day: Day) =>
        lowestOn(false, day, plan.bank, moments, { ...begin, balance: begin.balance - x });
      return days.length === 0 ? always : upTo(largestAmount((x) => days.map(lowAfter(x)).reduce(lowest)));
    }
    case "clears":
      return isCleared(b, claim.loan) ? always : null;
    case "both":
      return both(truthOf(claim.first, b), truthOf(claim.second, b));
  }
}

/** The days inside the plan on which a payment of this loan is due. */
const duesOf = (b: Branch, id: number): Day[] =>
  b.loans
    .filter(({ loan }) => loan.id === id)
    .flatMap(({ loan }) => b.rows(loan))
    .filter((r) => r.paid + r.fee > 0n && b.plan.start <= r.day && r.day <= b.plan.stop)
    .map((r) => r.day);

/** Whether nothing is left of this loan after its last payment. */
const isCleared = (b: Branch, id: number): boolean =>
  b.loans.every(({ loan }) => loan.id !== id || leftAtEnd(loan, b.rows(loan)) === 0n);

/** Final money after spending `x` today. */
function finalAfter(b: Branch, x: bigint): bigint {
  const { moments, begin } = b.run;
  const s = standingAfter(moments, { ...begin, balance: begin.balance - x });
  return s.balance - (b.debts + orZero(ceil(s.cost)));
}

/** The value of an amount on a branch when nothing is spent. */
const valueOf = (amount: Quantity, b: Branch): Rational =>
  amount.kind === "final" ? whole(b.final) : contains(truthOf(amount.claim, b), 0n) ? zero : one;

const isBetween = (x: Rational, low: Rational, high: Rational): boolean => atMost(low, x) && atMost(x, high);

/** How much can be spent today so that a verdict is right about one finished branch. */
function truthAt(verdict: Verdict, b: Branch): Truth {
  if (verdict.kind === "sure") return truthOf(verdict.claim, b);
  if (verdict.kind === "risk") return opposite(truthOf(verdict.claim, b));
  const { amount, low, high } = verdict;
  if (amount.kind === "final") {
    // Final money falls by at least a cent for each cent that is spent.
    const from = -largestAmount((x) => floor(high) - finalAfter(b, -x));
    const to = largestAmount((x) => finalAfter(b, x) - ceil(low));
    return from <= to ? { from, to } : null;
  }
  const holds = truthOf(amount.claim, b);
  const [ifHolds, ifFails] = [isBetween(zero, low, high), isBetween(one, low, high)];
  if (ifHolds && ifFails) return always;
  return ifHolds ? holds : ifFails ? opposite(holds) : null;
}

/* ---------- ⊢: the rules of proof ---------- */

/** What a proof is about: the plan, its words, the picks that the user has made, and the sentences that are given. */
export type Logic<E, X> = {
  readonly plan: Plan;
  readonly words: Vocabulary<E>;
  readonly settled: Settled;
  readonly given: readonly Sentence<E, X>[];
};

/** The rules, with their names in `Rainproof/Lative/Rules.lean`. */
export type RuleName =
  | "given"
  | "stop"
  | "step"
  | "settled"
  | "unsettled"
  | "sure"
  | "risk"
  | "average"
  | "first"
  | "last"
  | "next"
  | "everyNil"
  | "everyCons"
  | "someHere"
  | "someNext"
  | "weighsNil"
  | "weighsCons"
  | "sharesNil"
  | "sharesCons";

/** A proof that something said about a term holds. There are only two ways to make one: `infer` applies a single rule of
 * a plan, and `byCases` the rule for choices that look alike. Both refuse if the rule does not fit. So whatever has a
 * proof here is proved by the rules, however the proof was found. */
export class Proof<E, X> {
  readonly logic: Logic<E, X>;
  readonly rule: RuleName | "cases";
  readonly says: Says;
  readonly term: Term<E, X>;
  readonly from: readonly Proof<E, X>[];
  /** The amounts that can be spent today so that this proof still goes through. */
  readonly truth: NonNullable<Truth>;

  private constructor(
    logic: Logic<E, X>,
    rule: RuleName | "cases",
    says: Says,
    term: Term<E, X>,
    from: readonly Proof<E, X>[],
    truth: NonNullable<Truth>,
  ) {
    this.logic = logic;
    this.rule = rule;
    this.says = says;
    this.term = term;
    this.from = from;
    this.truth = truth;
  }

  /** Applies one rule, or gives `null` if it does not fit, or if the proof would go through for no amount. */
  static infer<E, X>(
    logic: Logic<E, X>,
    rule: RuleName,
    says: Says,
    term: Term<E, X>,
    from: readonly Proof<E, X>[] = [],
  ): Proof<E, X> | null {
    const conclude = (fits: boolean, premises: number, own: Truth = always): Proof<E, X> | null => {
      if (!fits || from.length !== premises || from.some((p) => p.logic !== logic)) return null;
      const truth = all([own, ...from.map((p) => p.truth)]);
      return truth && new Proof(logic, rule, says, term, from, truth);
    };
    /** Whether the premise with this number says this about this term. */
    const about = (n: number, of: Says, on: Term<E, X>): boolean => {
      const premise = from[n];
      return premise !== undefined && premise.term === on && sameSays(premise.says, of);
    };
    if (rule === "given") {
      const isGiven = logic.given.some(
        (g) => g.term === term && sameSays({ about: "tree", before: g.before, verdict: g.verdict }, says),
      );
      return conclude(isGiven, 0);
    }
    // No other rule looks at an open end, and this is why terms can be put in its place.
    if (term.kind === "var") return null;
    const { operator, on } = term;
    const [first, second] = on;
    if (says.about === "tree") {
      const { before, verdict } = says;
      switch (operator.op) {
        case "stop":
          if (rule !== "stop") return null;
          return conclude(true, 0, truthAt(verdict, branchAlong(logic.plan, before, term)));
        case "step": {
          const later: Says = { about: "tree", before: after(before, operator.entries, logic.words, term), verdict };
          return conclude(rule === "step" && about(0, later, first!), 1);
        }
        case "choice": {
          const n = logic.settled.get(operator.id);
          return n === undefined
            ? conclude(rule === "unsettled" && isFilled(first!) && about(0, { ...says, about: "every" }, first!), 1)
            : conclude(rule === "settled" && about(0, { ...says, about: "option", n }, first!), 1);
        }
        case "event": {
          if (verdict.kind === "sure") {
            return conclude(rule === "sure" && isFilled(first!) && about(0, { ...says, about: "every" }, first!), 1);
          }
          if (verdict.kind === "risk") {
            return conclude(rule === "risk" && about(0, { ...says, about: "some" }, first!), 1);
          }
          const total = from[0]?.says.about === "weighs" ? from[0].says.total : 0n;
          const { amount, low, high } = verdict;
          const fits =
            rule === "average" &&
            total > 0n &&
            about(0, { about: "weighs", total }, first!) &&
            about(1, { about: "shares", amount, before, total, low, high }, first!);
          return conclude(fits, 2);
        }
        default:
          return null;
      }
    }
    if (operator.op === "nil") {
      if (says.about === "every") return conclude(rule === "everyNil", 0);
      if (says.about === "weighs") return conclude(rule === "weighsNil" && says.total === 0n, 0);
      return conclude(rule === "sharesNil" && says.about === "shares" && isBetween(zero, says.low, says.high), 0);
    }
    if (operator.op !== "cons") return null;
    if (says.about === "weighs") {
      const rest: Says = { about: "weighs", total: says.total - operator.weight };
      return conclude(rule === "weighsCons" && about(0, rest, second!), 1);
    }
    if (says.about === "shares") {
      const [here, others] = [from[0]?.says, from[1]?.says];
      if (rule !== "sharesCons" || here?.about !== "tree" || others?.about !== "shares") return null;
      if (here.verdict.kind !== "average") return null;
      const { low, high } = here.verdict;
      const share = ratio(operator.weight, says.total);
      const fits =
        about(0, { about: "tree", before: says.before, verdict: { kind: "average", amount: says.amount, low, high } }, first!) &&
        about(1, { ...says, low: others.low, high: others.high }, second!) &&
        atMost(says.low, plus(times(share, low), others.low)) &&
        atMost(plus(times(share, high), others.high), says.high);
      return conclude(fits, 2);
    }
    const here: Says = { about: "tree", before: says.before, verdict: says.verdict };
    switch (rule) {
      case "first":
        return conclude(says.about === "option" && says.n === 0 && about(0, here, first!), 1);
      case "last":
        // A number that is too large means the last option.
        return conclude(says.about === "option" && !isFilled(second!) && about(0, here, first!), 1);
      case "next":
        return conclude(says.about === "option" && says.n > 0 && about(0, { ...says, n: says.n - 1 }, second!), 1);
      case "everyCons":
        return conclude(says.about === "every" && about(0, here, first!) && about(1, says, second!), 2);
      case "someHere":
        return conclude(says.about === "some" && about(0, here, first!), 1);
      case "someNext":
        return conclude(says.about === "some" && about(0, says, second!), 1);
      default:
        return null;
    }
  }

  /** The rule *by cases* of `Rainproof/Lative/Alike.lean`, for choices that the user cannot tell apart: what is proved
   * for each number that they may pick at all of them is proved. In the case with number `n`, that number is settled for
   * the whole group. Numbers from the last option on mean the same, so there has to be a case for each option only. */
  static byCases<E, X>(
    logic: Logic<E, X>,
    group: readonly number[],
    cases: readonly Proof<E, X>[],
  ): Proof<E, X> | null {
    const [some] = cases;
    if (!some || group.some((id) => logic.settled.has(id))) return null;
    const { says, term } = some;
    const fits =
      cases.length >= mostOptions(term, group) &&
      cases.every(
        (c, n) =>
          c.term === term &&
          sameSays(c.says, says) &&
          c.logic.plan === logic.plan &&
          c.logic.words === logic.words &&
          c.logic.given === logic.given &&
          same([...c.logic.settled], [...withPick(logic, group, n).settled]),
      );
    const truth = fits ? all(cases.map((c) => c.truth)) : null;
    return truth && new Proof(logic, "cases", says, term, cases, truth);
  }
}

/** The logic after the user has picked the same at all of these choices. */
export const withPick = <E, X>(logic: Logic<E, X>, group: readonly number[], n: number): Logic<E, X> => ({
  ...logic,
  settled: new Map([...logic.settled, ...group.map((id) => [id, n] as const)]),
});

/** There is something to pick from. */
const isFilled = <E, X>(t: Term<E, X>): boolean => t.kind === "app" && t.operator.op === "cons";

/** The options or outcomes of a forest, from left to right. */
function waysOf<E, X>(forest: Term<E, X>): { label: string; weight: bigint; term: Term<E, X> }[] {
  const found: { label: string; weight: bigint; term: Term<E, X> }[] = [];
  for (let t = forest; t.kind === "app" && t.operator.op === "cons"; t = t.on[1]!) {
    found.push({ label: t.operator.label, weight: t.operator.weight, term: t.on[0]! });
  }
  return found;
}

/** The most options that any of these choices has. */
function mostOptions<E, X>(term: Term<E, X>, group: readonly number[]): number {
  if (term.kind === "var") return 0;
  const { operator, on } = term;
  const here = operator.op === "choice" && group.includes(operator.id) ? waysOf(on[0]!).length : 0;
  return Math.max(here, ...on.map((t) => mostOptions(t, group)));
}

/** Whether two values are the same. What proofs are made of holds only plain data. */
function same(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (typeof a !== "object" || typeof b !== "object" || a === null || b === null) return false;
  const keys = Object.keys(a);
  return (
    keys.length === Object.keys(b).length &&
    keys.every((key) => same((a as Record<string, unknown>)[key], (b as Record<string, unknown>)[key]))
  );
}

const sameSays = (a: Says, b: Says): boolean => a.about === b.about && same(a, b);

/** What has happened after the entries of a step. It is worked out once for each step and what came before it, so that
 * all proofs about a term share it. */
const later = new WeakMap<object, { before: readonly Item[]; after: readonly Item[] }>();
function after<E>(before: readonly Item[], entries: readonly E[], { read }: Vocabulary<E>, term: object): readonly Item[] {
  const known = later.get(term);
  if (known?.before === before) return known.after;
  const all = [...before, ...entries.map(read)];
  later.set(term, { before, after: all });
  return all;
}

/** The branch of a plan on which exactly these items happen. */
export const along = (plan: Plan, items: readonly Item[]): Branch =>
  new Branch(plan, { chance: one, items, trail: [], turns: [] });

/** The branch at an end of a term, worked out once for each end and what came before it. */
const finished = new WeakMap<object, Branch>();
function branchAlong(plan: Plan, before: readonly Item[], term: object): Branch {
  const known = finished.get(term);
  if (known?.plan === plan && known.path.items === before) return known;
  const branch = along(plan, before);
  finished.set(term, branch);
  return branch;
}

/* ---------- Finding proofs ---------- */

/** Nothing has happened yet. It is always the same list, so that proofs about one plan share their work. */
export const nothing: readonly Item[] = [];

export const sure = <E, X>(claim: Claim, term: Term<E, X>): Sentence<E, X> => ({
  before: nothing,
  verdict: { kind: "sure", claim },
  term,
});
export const risk = <E, X>(claim: Claim, term: Term<E, X>): Sentence<E, X> => ({
  before: nothing,
  verdict: { kind: "risk", claim },
  term,
});

/** The proof of a sentence that goes through for the most amounts, or `null` if there is none for any amount. For *sure*
 * and *may fail*, the amounts of this proof are the truth value of the sentence. An average changes with every cent that
 * is spent, so its proof is about spending nothing. */
export function prove<E, X>(logic: Logic<E, X>, { before, verdict, term }: Sentence<E, X>): Proof<E, X> | null {
  type Found = Proof<E, X> | null;
  const infer = (rule: RuleName, says: Says, t: Term<E, X>, from: readonly Found[] = []): Found =>
    from.includes(null) ? null : Proof.infer(logic, rule, says, t, from as readonly Proof<E, X>[]);
  const tree = (before: readonly Item[], verdict: Verdict, t: Term<E, X>): Found => {
    const says: Says = { about: "tree", before, verdict };
    if (t.kind === "var") return infer("given", says, t);
    const { operator, on } = t;
    switch (operator.op) {
      case "stop":
        return infer("stop", says, t);
      case "step":
        return infer("step", says, t, [tree(after(before, operator.entries, logic.words, t), verdict, on[0]!)]);
      case "choice": {
        const n = logic.settled.get(operator.id);
        return n === undefined
          ? infer("unsettled", says, t, [every(before, verdict, on[0]!)])
          : infer("settled", says, t, [option(n, before, verdict, on[0]!)]);
      }
      case "event": {
        if (verdict.kind === "sure") return infer("sure", says, t, [every(before, verdict, on[0]!)]);
        if (verdict.kind === "risk") return infer("risk", says, t, [some(before, verdict, on[0]!)]);
        const total = waysOf(on[0]!).reduce((sum, way) => sum + way.weight, 0n);
        const { amount, low, high } = verdict;
        return infer("average", says, t, [weighs(on[0]!, total), shares(amount, before, total, on[0]!, { low, high })]);
      }
      default:
        return null;
    }
  };
  const every = (before: readonly Item[], verdict: Verdict, t: Term<E, X>): Found => {
    const says: Says = { about: "every", before, verdict };
    if (t.kind === "var" || !isFilled(t)) return infer("everyNil", says, t);
    return infer("everyCons", says, t, [tree(before, verdict, t.on[0]!), every(before, verdict, t.on[1]!)]);
  };
  const option = (n: number, before: readonly Item[], verdict: Verdict, t: Term<E, X>): Found => {
    if (t.kind === "var" || !isFilled(t)) return null;
    const says: Says = { about: "option", n, before, verdict };
    if (n === 0) return infer("first", says, t, [tree(before, verdict, t.on[0]!)]);
    if (!isFilled(t.on[1]!)) return infer("last", says, t, [tree(before, verdict, t.on[0]!)]);
    return infer("next", says, t, [option(n - 1, before, verdict, t.on[1]!)]);
  };
  // A claim may fail when it may fail in one of the outcomes. Of the proofs that there are, the one for the most amounts
  // has all the others inside, because spending more never makes a claim true.
  const some = (before: readonly Item[], verdict: Verdict, t: Term<E, X>): Found => {
    if (t.kind === "var" || !isFilled(t)) return null;
    const says: Says = { about: "some", before, verdict };
    const here = tree(before, verdict, t.on[0]!);
    const others = some(before, verdict, t.on[1]!);
    return here && covers(here.truth, others?.truth ?? null)
      ? infer("someHere", says, t, [here])
      : infer("someNext", says, t, [others]);
  };
  const weighs = (t: Term<E, X>, total: bigint): Found => {
    const says: Says = { about: "weighs", total };
    if (t.kind === "var" || t.operator.op !== "cons") return infer("weighsNil", says, t);
    return infer("weighsCons", says, t, [weighs(t.on[1]!, total - t.operator.weight)]);
  };
  const shares = (amount: Quantity, before: readonly Item[], total: bigint, t: Term<E, X>, wanted: Bounds): Found => {
    const says: Says = { about: "shares", amount, before, total, ...wanted };
    if (t.kind === "var" || !isFilled(t)) return infer("sharesNil", says, t);
    const here = boundsOf(logic, amount, before, t.on[0]!);
    const others = sharesOf(logic, amount, before, total, t.on[1]!);
    if (!here || !others) return null;
    return infer("sharesCons", says, t, [
      tree(before, { kind: "average", amount, ...here }, t.on[0]!),
      shares(amount, before, total, t.on[1]!, others),
    ]);
  };
  return tree(before, verdict, term);
}

/** Two numbers with an average between them. */
export type Bounds = { readonly low: Rational; readonly high: Rational };

/** The lowest and the highest average that an amount can have in a term, over all the ways to pick at open choices. Without
 * open choices both are the average itself. `null` means that an open end is in the way. */
export function boundsOf<E, X>(
  logic: Logic<E, X>,
  amount: Quantity,
  before: readonly Item[],
  t: Term<E, X>,
): Bounds | null {
  if (t.kind === "var") return null;
  const { operator, on } = t;
  if (operator.op === "stop") {
    const value = valueOf(amount, branchAlong(logic.plan, before, t));
    return { low: value, high: value };
  }
  if (operator.op === "step") return boundsOf(logic, amount, after(before, operator.entries, logic.words, t), on[0]!);
  const ways = waysOf(on[0]!);
  if (operator.op === "event") {
    return sharesOf(logic, amount, before, ways.reduce((sum, way) => sum + way.weight, 0n), on[0]!);
  }
  const n = operator.op === "choice" ? logic.settled.get(operator.id) : undefined;
  const reached = n === undefined ? ways : [ways[Math.min(n, ways.length - 1)]!];
  let all: Bounds | null = null;
  for (const way of reached) {
    const here = boundsOf(logic, amount, before, way.term);
    if (!here) return null;
    all = all === null ? here : { low: lower(all.low, here.low), high: higher(all.high, here.high) };
  }
  return all;
}

/** What the outcomes of an event add to an average, when the weights add up to `total`. */
function sharesOf<E, X>(
  logic: Logic<E, X>,
  amount: Quantity,
  before: readonly Item[],
  total: bigint,
  forest: Term<E, X>,
): Bounds | null {
  let all: Bounds = { low: zero, high: zero };
  for (const { weight, term } of waysOf(forest)) {
    const here = boundsOf(logic, amount, before, term);
    if (!here) return null;
    const share = ratio(weight, total);
    all = { low: plus(all.low, times(share, here.low)), high: plus(all.high, times(share, here.high)) };
  }
  return all;
}

/** The choices that the user can still come to and that are open. */
export function openIn<E, X>({ settled }: Logic<E, X>, term: Term<E, X>): number[] {
  if (term.kind === "var") return [];
  const { operator, on } = term;
  if (operator.op !== "choice") return on.flatMap((t) => openIn({ settled } as Logic<E, X>, t));
  const ways = waysOf(on[0]!);
  const n = settled.get(operator.id);
  if (n !== undefined) return openIn({ settled } as Logic<E, X>, ways[Math.min(n, ways.length - 1)]!.term);
  return [operator.id, ...ways.flatMap((way) => openIn({ settled } as Logic<E, X>, way.term))];
}

/** The proof of a sentence for a user who cannot tell the choices of a group apart: by cases of what they pick there.
 * That a claim is sure needs no cases, because it is about every option anyway. */
export function proveAlike<E, X>(
  logic: Logic<E, X>,
  groups: readonly (readonly number[])[],
  sentence: Sentence<E, X>,
): Proof<E, X> | null {
  const open = openIn(logic, sentence.term);
  const group = groups.find((g) => g.filter((id) => open.includes(id)).length > 1);
  if (!group || sentence.verdict.kind === "sure") return prove(logic, sentence);
  const cases: Proof<E, X>[] = [];
  for (let n = 0; n < mostOptions(sentence.term, group); n += 1) {
    const proof = proveAlike(withPick(logic, group, n), groups, sentence);
    if (!proof) return null;
    cases.push(proof);
  }
  return Proof.byCases(logic, group, cases);
}

/* ---------- Mod and ⊨: models ---------- */

/** One way in which everything may go: how the user picks at the choices, and how the plan goes on at open ends. */
export type Model<X> = {
  readonly picks: (choice: number) => number;
  readonly ends: (end: X) => Tree;
};

/** Whether a sentence is true in a model after spending `x` today. The verdict is read on the branches, without any rule,
 * and so the tests can compare the rules with it. */
export function isTrue<E, X>(plan: Plan, words: Vocabulary<E>, model: Model<X>, s: Sentence<E, X>, x = 0n): boolean {
  const p = spend(plan, x);
  const paths = (tree: Tree, chance: Rational, items: readonly Item[]): { chance: Rational; branch: Branch }[] => {
    switch (tree.kind) {
      case "stop":
        return [{ chance, branch: new Branch(p, { chance, items, trail: [], turns: [] }) }];
      case "step":
        return paths(tree.next, chance, [...items, ...tree.items]);
      case "choice":
        return paths(wayAt(tree.ways, model.picks(tree.id)).tree, chance, items);
      case "event": {
        const total = totalWeight(tree.ways);
        return tree.ways.flatMap((way) => paths(way.tree, times(chance, ratio(way.weight, total)), items));
      }
    }
  };
  const all = paths(close(s.term, words, model.ends), one, s.before);
  const { verdict } = s;
  if (verdict.kind === "sure") return all.every(({ branch }) => holdsOn(verdict.claim, branch));
  if (verdict.kind === "risk") return all.some(({ branch }) => !holdsOn(verdict.claim, branch));
  const { amount, low, high } = verdict;
  const amountOn = (b: Branch): Rational =>
    amount.kind === "final" ? whole(b.final) : holdsOn(amount.claim, b) ? zero : one;
  return isBetween(all.reduce((sum, { chance, branch }) => plus(sum, times(chance, amountOn(branch))), zero), low, high);
}

/** Whether a claim holds on a branch, read day by day as in `Claim.Holds`. */
function holdsOn(claim: Claim, b: Branch): boolean {
  const { start, stop, floor: least, bank } = b.plan;
  const { moments, begin } = b.run;
  const onEachDay = (own: boolean): boolean => {
    for (let day = start; day <= stop; day += 1) if (lowestOn(own, day, bank, moments, begin) < least) return false;
    return true;
  };
  switch (claim.kind) {
    case "never-broke":
      return onEachDay(false);
    case "never-overdrawn":
      return onEachDay(true);
    case "ends-with":
      return claim.least <= b.final;
    case "keeps":
      return weeksOf(start, stop).every((week) => claim.rules.every((rule) => b.holds(rule, week)));
    case "paid":
      return duesOf(b, claim.loan).every((day) => b.lowOn(day) >= 0n);
    case "clears":
      return isCleared(b, claim.loan);
    case "both":
      return holdsOn(claim.first, b) && holdsOn(claim.second, b);
  }
}

/* ---------- Plans that several people make ---------- */

/** One way through a part: what happens on it, the labels of the options and outcomes, and the open end where it stops, or
 * `null` if the plan ends there. */
export type Course<X> = {
  readonly items: readonly Item[];
  readonly trail: readonly string[];
  readonly end: { readonly name: X } | null;
};

type Courses<X> = readonly Course<X>[];

/** The algebra of the ways that the user can still take. */
const courses = <E, X>({ words, settled }: Logic<E, X>): Algebra<E, Courses<X>, readonly Courses<X>[]> => ({
  stop: () => [{ items: [], trail: [], end: null }],
  step: (entries, next) => next.map((w) => ({ ...w, items: [...entries.map(words.read), ...w.items] })),
  choice(id, _, options) {
    const n = settled.get(id);
    return n === undefined ? options.flat() : (options[Math.min(n, options.length - 1)] ?? []);
  },
  event: (_, __, outcomes) => outcomes.flat(),
  nil: () => [],
  cons: (label, _, first, rest) => [first.map((w) => ({ ...w, trail: [label, ...w.trail] })), ...rest],
});

/** The ways through a part that the user can still take. */
export const coursesOf = <E, X>(logic: Logic<E, X>, term: Term<E, X>): Courses<X> =>
  evaluate(term, courses(logic), (name) => [{ items: [], trail: [], end: { name } }]);

/** **What must be promised** at the end of each way through a part, so that a claim holds in all of it. In Lean,
 * `parts_exact` proves that the claim is sure for the whole exactly when every promise is kept. So none is missing, and
 * none asks for too much. */
export function needs<E, X>(logic: Logic<E, X>, claim: Claim, term: Term<E, X>): (Sentence<E, X> & Course<X>)[] {
  const ends = new Map<X, Term<E, X>>();
  const find = (t: Term<E, X>): void => (t.kind === "var" ? void ends.set(t.end, t) : t.on.forEach(find));
  find(term);
  return coursesOf(logic, term).map((course) => ({
    ...course,
    before: course.items,
    verdict: { kind: "sure", claim },
    term: course.end ? ends.get(course.end.name)! : app<E, X>({ op: "stop" }),
  }));
}
