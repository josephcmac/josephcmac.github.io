/**
 * The plan and its tree of decisions, as in `Rainproof/Tree.lean`.
 *
 * Time runs from the root to the leaves. The tree branches only at a *choice*, where the user picks, and at an *event*,
 * where the world picks. Everything else that happens is an *item*.
 *
 * Read as a Markov decision process, a choice is a state with one action for each option, an event is a state in which
 * chance moves, and the picks at the choices are a policy. `mdp.ts` writes the process out.
 */

import type { Bank, Money, Quote, TaxYear } from "./bank.ts";
import type { Day } from "./calendar.ts";
import type { Loan } from "./loan.ts";
import type { Rational } from "./rational.ts";

/** What a stretch of time is used for. */
export type Use = "paid-work" | "study" | "people" | "rest" | "living";

/** How the tax on an income is worked out: this share of each payment, or by the tax bands (`null`). */
export type IncomeTax = Rational | null;

/** Something that happens, from the day on which it is decided or known. */
export type Fact =
  | { readonly kind: "income"; readonly first: Day; readonly last: Day; readonly money: Money; readonly tax: IncomeTax }
  | { readonly kind: "bill"; readonly first: Day; readonly last: Day; readonly money: Money }
  | { readonly kind: "help"; readonly who: string; readonly day: Day; readonly money: Money; readonly payBack: Day | null }
  | { readonly kind: "loan"; readonly loan: Loan }
  | { readonly kind: "loan-rate"; readonly loan: number; readonly day: Day; readonly yearly: Rational }
  | { readonly kind: "repay-early"; readonly loan: number; readonly day: Day }
  | { readonly kind: "exchange"; readonly day: Day; readonly quote: Quote }
  | { readonly kind: "bank"; readonly day: Day; readonly bank: Bank }
  /** `perWeek` is in hundredths of an hour a week, or of a day a week for rest and for living somewhere. */
  | { readonly kind: "time"; readonly use: Use; readonly place: string; readonly perWeek: bigint; readonly first: Day; readonly last: Day };

/** Where a number comes from, and the day on which it was true. No check depends on it. */
export type Source = { readonly text: string; readonly day: Day | null };

export type Item = { readonly what: string; readonly source: Source; readonly fact: Fact };

/** An option of a choice, or an outcome of an event. The weight of an option is 1 and does not count. */
export type Way = { readonly label: string; readonly weight: bigint; readonly tree: Tree };

/** What can happen from some moment to the end of the plan. */
export type Tree =
  | { readonly kind: "stop" }
  | { readonly kind: "step"; readonly items: readonly Item[]; readonly next: Tree }
  | { readonly kind: "choice"; readonly id: number; readonly day: Day; readonly ways: readonly Way[] }
  | { readonly kind: "event"; readonly id: number; readonly day: Day; readonly ways: readonly Way[] };

/** What a rule limits. */
export type Limit =
  | { readonly kind: "weekly"; readonly use: Use; readonly place: string | null; readonly first: Day; readonly last: Day; readonly atLeast: boolean; readonly perWeek: bigint }
  /** The most help to accept from someone, or from everyone together, in home money. */
  | { readonly kind: "help"; readonly who: string | null; readonly most: bigint };

/** Something that must hold in every week. */
export type Rule = { readonly what: string; readonly limit: Limit };

/** Something that the user would like to keep in every week, and what keeping it is worth in home money. */
export type Wish = { readonly rule: Rule; readonly worth: bigint };

/** A plan: where the user stands, how long the plan lasts, and what can happen. */
export type Plan = {
  readonly start: Day;
  /** The last day of the plan, included. */
  readonly stop: Day;
  readonly home: string;
  /** Home money before anything happens on the first day. */
  readonly opening: bigint;
  /** Foreign money on the first day. It is converted that day. */
  readonly accounts: readonly Money[];
  /** Having less than this counts as being broke. */
  readonly floor: bigint;
  readonly bank: Bank;
  /** What the overdraft has cost, and the savings have earned, before the plan starts and has not been booked yet. */
  readonly costBefore: Rational;
  readonly earnedBefore: Rational;
  readonly taxYear: TaxYear;
  readonly quotes: readonly Quote[];
  readonly rules: readonly Rule[];
  readonly tree: Tree;
};

/** The option or outcome taken at each branching point from the root on. They name a place in the tree. */
export type Turns = readonly number[];

/** The picks that the user has made so far, by the number of the choice. */
export type Settled = ReadonlyMap<number, number>;

/** Which option is taken at each choice, counting from 0. */
export type Picks = (choice: number) => number;

/** The same plan after taking `x` out of the bank today, or putting it in when `x` is negative. */
export const spend = (p: Plan, x: bigint): Plan => ({ ...p, opening: p.opening - x });

/** The way with this number. A number that is too large means the last one. */
export const wayAt = <W>(ways: readonly W[], n: number): W => ways[Math.min(n, ways.length - 1)]!;

export const totalWeight = (ways: readonly Way[]): bigint => ways.reduce((all, way) => all + way.weight, 0n);

/** Whether these turns lead to a place in the tree. */
export function isPlace(tree: Tree, turns: Turns): boolean {
  if (turns.length === 0) return true;
  if (tree.kind === "stop") return false;
  if (tree.kind === "step") return isPlace(tree.next, turns);
  const way = tree.ways[turns[0]!];
  return way !== undefined && isPlace(way.tree, turns.slice(1));
}

/** The number of every choice in the tree, from left to right. */
export function choicesOf(tree: Tree): number[] {
  switch (tree.kind) {
    case "stop":
      return [];
    case "step":
      return choicesOf(tree.next);
    case "choice":
      return [tree.id, ...tree.ways.flatMap((way) => choicesOf(way.tree))];
    case "event":
      return tree.ways.flatMap((way) => choicesOf(way.tree));
  }
}
