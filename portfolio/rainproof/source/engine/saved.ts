/** What is saved of a plan, and what is said when something in it cannot be used. */

import type { Rational } from "./rational.ts";
import type { Plan, Settled, Wish } from "./tree.ts";

/** A rate that may turn out differently: what a unit of home money buys, or the yearly rate of a loan. */
export type Moving =
  | { readonly kind: "exchange"; readonly currency: string }
  | { readonly kind: "loan"; readonly loan: number };

/** A rate and where it may lie. Both ends belong to the range. */
export type Range = { readonly rate: Moving; readonly low: Rational; readonly high: Rational };

/** The plan, the picks made so far, the wishes, the ranges and which choices look alike. */
export type Saved = {
  readonly name: string;
  readonly plan: Plan;
  /** Pairs of a choice and the option taken there. A choice without one is open. */
  readonly picks: readonly (readonly [choice: number, option: number])[];
  readonly wishes: readonly Wish[];
  readonly ranges: readonly Range[];
  /** Groups of choices that look alike to the user. A choice in none of them looks like no other. */
  readonly alike: readonly (readonly number[])[];
};

/** Something that Rainproof cannot use. The words for each code are in the interface's text files. */
export class InputError extends Error {
  readonly code: string;
  readonly place: string;
  readonly found: string;

  constructor(code: string, place = "", found = "") {
    super(`${code} at ${place || "the start"}: ${found}`);
    this.code = code;
    this.place = place;
    this.found = found;
  }
}

/** The picks that are saved with a plan. Alike choices have the same pick, so this is also what is settled for each
 * look. */
export const settledOf = (s: Saved): Settled => new Map(s.picks);
