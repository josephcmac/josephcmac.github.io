/**
 * The checks, as in `Rainproof/Check/Checks.lean`, and the answer to the question `check`, as in `App/Api.lean`.
 *
 * *Whatever* means whatever the user chooses later, and *right* means with the right choices. In the plan's lative
 * logic, the first is that a claim is proved, and the second is that its failure is not. `lative.ts` finds the same
 * answers in that way.
 */

import { Alike, type AlikeAnswer, alikeAnswer } from "./alike.ts";
import type { Branch } from "./branch.ts";
import { type Week, weeksOf, writeDay } from "./calendar.ts";
import { instalmentOf, leftAtEnd, offeredRows, owedOn, totalPaid } from "./loan.ts";
import type { Loan } from "./loan.ts";
import { type Rational, one, orZero, whole, zero } from "./rational.ts";
import { type Saved, settledOf } from "./saved.ts";
import {
  type Mode,
  type Shape,
  averageOf,
  branchesOf,
  fill,
  leastOf,
  openChoices,
  picksOf,
  search,
  shapeOf,
} from "./search.ts";
import { decimalsOf, formatAmount, formatAverage, formatRational } from "./text.ts";
import type { Picks, Plan, Settled } from "./tree.ts";

/** Writes an amount in the home currency of a plan. */
export const homeMoney = (p: Plan): ((amount: bigint) => string) => {
  const decimals = decimalsOf(p.home) ?? 2;
  return (amount) => formatAmount(decimals, amount);
};

/** Writes an amount in some currency. */
export const moneyIn = (currency: string, amount: bigint): string => formatAmount(decimalsOf(currency) ?? 2, amount);

export const weeksIn = (p: Plan): Week[] => weeksOf(p.start, p.stop);

export const isBroke = (b: Branch): boolean => b.firstShort !== null;

/** What the user can spend today if the world takes this branch. */
export const spareOn = (own: boolean) => (b: Branch): bigint => b.spare(own);
export const finalOn = (b: Branch): bigint => b.final;
export const rulesOn = (weeks: readonly Week[]) => (b: Branch): bigint => (b.breaks(weeks) === null ? 1n : 0n);

export const chanceBroke = (shape: Shape, picks: Picks): Rational =>
  averageOf(shape, picks, (b) => (isBroke(b) ? one : zero));

export const averageFinal = (shape: Shape, picks: Picks): Rational =>
  averageOf(shape, picks, (b) => whole(b.final));

/** Whether every payment of this loan inside the plan is made on its day. */
export const paidInPlan = (branches: readonly Branch[], loan: number): boolean =>
  branches.every((b) => b.loans.every((l) => l.loan.id !== loan || b.pays(l.loan)));

/** Whether nothing is left of this loan after its last payment, if every payment is made. */
export const clears = (branches: readonly Branch[], loan: number): boolean =>
  branches.every((b) => b.loans.every((l) => l.loan.id !== loan || leftAtEnd(l.loan, b.rows(l.loan)) === 0n));

/** The theorems behind some answers, by the name of the answer. */
export const theorems = (names: Record<string, string>): Record<string, string> =>
  Object.fromEntries(Object.entries(names).map(([check, name]) => [check, `Rainproof.${name}`]));

/** Every loan taken out on some branch, once. */
function loansOf(branches: readonly Branch[]): { what: string; loan: Loan }[] {
  const all = branches.flatMap((b) => b.loans);
  return all.filter((x, n) => all.findIndex((y) => y.loan.id === x.loan.id) === n);
}

/** What is said of one loan: what the lender offers, and whether it is paid on every branch. */
function debtOf(branches: readonly Branch[], what: string, l: Loan) {
  const rows = offeredRows(l);
  const last = rows.filter((r) => r.paid > 0n).at(-1);
  // A debt that exists already is written as a loan whose lender kept all of it. That is no cost.
  const owed = l.amount === l.setUpFee;
  return {
    id: l.id,
    what,
    currency: l.currency,
    instalment: moneyIn(l.currency, instalmentOf(l)),
    lastPayment: last ? moneyIn(l.currency, last.paid) : null,
    lastDay: last ? writeDay(last.day) : null,
    total: moneyIn(l.currency, orZero(totalPaid(l, rows) - (owed ? l.setUpFee : 0n))),
    owed,
    paidInPlan: paidInPlan(branches, l.id),
    clears: clears(branches, l.id),
  };
}

function settledAnswer(p: Plan, shape: Shape, settled: Settled) {
  const picks = picksOf(settled);
  const branches = branchesOf(shape, picks);
  const weeks = weeksIn(p);
  const money = homeMoney(p);
  const failure = (b: Branch) => {
    const short = b.firstShort;
    return short && { trail: b.path.trail, day: writeDay(short.day), short: money(short.short) };
  };
  const failed = branches.find(isBroke);
  const worst = leastOf(shape, picks, finalOn);
  const breaking = branches.find((b) => b.breaks(weeks) !== null);
  const broken = breaking?.breaks(weeks) ?? null;
  return {
    settled: true as const,
    neverBroke: failed === undefined,
    failure: failed ? failure(failed) : null,
    safe: money(leastOf(shape, picks, spareOn(false))),
    safeOwn: money(leastOf(shape, picks, spareOn(true))),
    worst: { final: money(worst), trail: branches.find((b) => b.final === worst)?.path.trail ?? null },
    chanceBroke: formatRational(chanceBroke(shape, picks)),
    average: formatAverage(decimalsOf(p.home) ?? 2, averageFinal(shape, picks)),
    debts: loansOf(branches).map(({ what, loan }) => debtOf(branches, what, loan)),
    rules: {
      hold: broken === null,
      broken: broken && {
        trail: breaking!.path.trail,
        week: { first: writeDay(broken.week.first), last: writeDay(broken.week.last) },
        rule: ruleIndex(p, broken.index),
        what: broken.rule.what,
      },
    },
    branches: branches.map((b) => ({
      trail: b.path.trail,
      chance: formatRational(b.path.chance),
      final: money(b.final),
      spare: money(b.spare(false)),
      failure: failure(b),
      loans: b.loans.map(({ loan }) => {
        const rows = b.rows(loan);
        return {
          id: loan.id,
          total: moneyIn(loan.currency, totalPaid(loan, rows)),
          owedAtEnd: moneyIn(loan.currency, owedOn(loan, rows, p.stop)),
          clears: leftAtEnd(loan, rows) === 0n,
        };
      }),
    })),
    theorems: theorems({
      neverBroke: "checkNeverBroke_iff",
      safe: "safe_spec",
      safeOwn: "safeOwnAlways_spec",
      worst: "worst_spec",
      chanceBroke: "chanceBroke_eq",
      average: "average_eq",
      paidInPlan: "paidInPlan_iff",
      clears: "clears_iff",
      rules: "checkRules_iff",
    }),
  };
}

/** The position of a rule in the plan. Of two rules that are the same, it is the first. */
export function ruleIndex(p: Plan, index: number): number {
  const write = (n: number) =>
    JSON.stringify(p.rules[n], (_, value: unknown) => (typeof value === "bigint" ? `${value}n` : value));
  const wanted = write(index);
  return p.rules.findIndex((_, n) => write(n) === wanted);
}

/** What every check finds when some choices are open. */
export function searchAll(p: Plan, shape: Shape, settled: Settled, mode: Mode) {
  const weeks = weeksIn(p);
  const safe = search(shape, mode, settled, spareOn(false));
  return {
    safe,
    safeOwn: search(shape, mode, settled, spareOn(true)).value,
    worst: search(shape, mode, settled, finalOn).value,
    rules: search(shape, mode, settled, rulesOn(weeks)).value === 1n,
  };
}

function openAnswer(saved: Saved, shape: Shape, alike: Alike) {
  const p = saved.plan;
  const settled = settledOf(saved);
  const money = homeMoney(p);
  const write = (found: { safe: bigint; safeOwn: bigint; worst: bigint; rules: boolean }) => ({
    neverBroke: found.safe >= 0n,
    safe: money(found.safe),
    safeOwn: money(found.safeOwn),
    worst: money(found.worst),
    rules: found.rules,
  });
  const whatever = searchAll(p, shape, settled, "worst");
  const right = () => {
    if (alike.any) {
      if (alike.work === null) return null;
      return {
        ...write({
          safe: alike.search(spareOn(false)).value,
          safeOwn: alike.search(spareOn(true)).value,
          worst: alike.search(finalOn).value,
          rules: alike.search(rulesOn(weeksIn(p))).value === 1n,
        }),
        theorems: theorems({ alike: "alike_checks" }),
      };
    }
    const found = searchAll(p, shape, settled, "right");
    const picks = fill(found.safe.picks, settled);
    return {
      ...write({ ...found, safe: found.safe.value }),
      picks: openChoices(shape, settled).map(({ id }) => ({ choice: id, option: picks(id) })),
      theorems: theorems({
        neverBroke: "withRightChoices_iff",
        safe: "safeRight_spec",
        safeOwn: "safeOwnRight_spec",
        worst: "worstRight_spec",
        rules: "rulesRight_iff",
        picks: "rightChoices_spec",
      }),
    };
  };
  return {
    settled: false as const,
    alike: alikeAnswer(alike) satisfies AlikeAnswer,
    whatever: {
      ...write({ ...whatever, safe: whatever.safe.value }),
      theorems: theorems({
        neverBroke: "always_iff",
        safe: "safeAlways_spec",
        safeOwn: "safeOwnAlways_spec",
        worst: "worstAlways_spec",
        rules: "rulesAlways_iff",
        ...(alike.any && { alike: "alike_branches" }),
      }),
    },
    right: right(),
  };
}

/** The answers of every check, without the picture. */
export function checkAnswer(saved: Saved, shape: Shape = shapeOf(saved.plan), alike = new Alike(saved, shape)) {
  const settled = settledOf(saved);
  return openChoices(shape, settled).length === 0
    ? settledAnswer(saved.plan, shape, settled)
    : openAnswer(saved, shape, alike);
}

