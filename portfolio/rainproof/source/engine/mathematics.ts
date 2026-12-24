/**
 * What the screen *Mathematics* shows: the plan as a Markov decision process, and its lative logic.
 *
 * Nothing here is needed for the other screens. The numbers come from `mdp.ts` and `lative.ts`, which work without the
 * modules of the checks, so this is also a second way to the same answers.
 */

import { Alike } from "./alike.ts";
import type { Branch, Short } from "./branch.ts";
import { writeDay } from "./calendar.ts";
import { homeMoney, isBroke, theorems, weeksIn } from "./checks.ts";
import { type Goal, goals, joinOf, worthOf } from "./compare.ts";
import * as lative from "./lative.ts";
import {
  type NoModel,
  type Process,
  type Value,
  answersOf,
  follow,
  modelOf,
  penalty,
  policiesOf,
  processOf,
  questions,
  shift,
  solve,
} from "./mdp.ts";
import { type Rational, less, opposite } from "./rational.ts";
import { type Saved, settledOf } from "./saved.ts";
import { type Shape, branchesOf, openChoices, picksOf, shapeOf } from "./search.ts";
import { type Amount, decimalsOf, formatAverage, formatRational } from "./text.ts";
import { type Item, type Plan, type Turns, choicesOf } from "./tree.ts";

/** The most states and rows that are listed. More would not be read. */
const mostRows = 150;

/* ---------- The decision process ---------- */

/** A value as text: an amount of money, hours, or a chance as a fraction. */
type Worth = { readonly amount: string; readonly exact: boolean };

function writeWorth(p: Plan, goal: Goal, worth: Rational): Worth {
  switch (goal) {
    case "safest":
    case "richest":
      return formatAverage(decimalsOf(p.home) ?? 2, worth) satisfies Amount;
    // These two goals want little of something, so the process counts it below zero.
    case "freest":
      return formatAverage(2, opposite(worth));
    case "least-risk":
      return { amount: formatRational(opposite(worth)), exact: true };
  }
}

/** The best values for a goal. With choices that look alike, a policy picks once for each group, so every way to do that
 * is tried. `null` if there are too many ways. */
function valuesFor(goal: Goal, saved: Saved, process: Process, alike: Alike): Value[] | null {
  if (alike.work === null) return null;
  const worth = worthOf(goal, weeksIn(saved.plan), saved.wishes);
  const objective = {
    worth: (b: Branch) => worth(b)?.score ?? null,
    chance: joinOf(goal) === "lowest" ? ("worst" as const) : ("average" as const),
  };
  let best: Value[] | null = null;
  for (const settled of alike.tries) {
    const values = solve(process, objective, alike.seen(settled));
    const [here, top] = [values[0]!.worth, best?.[0]!.worth ?? null];
    if (best === null || (here !== null && (top === null || less(top, here)))) best = values;
  }
  return best;
}

function processAnswer(saved: Saved, alike: Alike) {
  const { plan: p } = saved;
  const process = processOf(p);
  const { states } = process;
  const settled = settledOf(saved);
  const values = goals.map((goal) => ({ goal, of: valuesFor(goal, saved, process, alike) }));
  // While the user can still come to an open choice, there is no policy yet, and so no chance of coming to a state.
  const isOpen = openChoices(alike.shape, settled).length > 0;
  const chances = isOpen ? null : follow(process, picksOf(settled));
  const model = modelOf(process);
  return {
    counts: {
      states: states.length,
      choices: states.filter((s) => s.kind === "choice").length,
      events: states.filter((s) => s.kind === "event").length,
      ends: states.filter((s) => s.kind === "end").length,
      policies: `${policiesOf(process, alike.looks)}`,
    },
    states: states.slice(0, mostRows).map((s, n) => ({
      kind: s.kind,
      id: s.id,
      day: s.kind === "end" ? null : writeDay(s.day),
      turns: s.turns,
      trail: s.trail,
      chance: chances && formatRational(chances[n]!),
      moves: s.moves.map(({ label, to }) => ({
        label,
        to: to.map((next) => ({ label: next.label, chance: formatRational(next.chance), state: next.state })),
      })),
      final: s.branch && homeMoney(p)(s.branch.final),
      broke: s.branch && isBroke(s.branch),
    })),
    /** For each goal, what each of these states is worth, and the best moves there. The first is the value of the plan. */
    goals: values.map(({ goal, of }) => ({
      goal,
      values:
        of?.slice(0, mostRows).map(({ worth, best }) => ({ worth: worth && writeWorth(p, goal, worth), best })) ?? null,
    })),
    /** Whether the user sees only part of the state. */
    partial: alike.tied.length > 0,
    noModel: "why" in model ? model.why : null,
  };
}

/** What the first lines of a model say. They are comments in the PRISM language. */
const aboutModel = (p: Plan, constants: string): string =>
  `// A plan as a Markov decision process, in the PRISM language. The page of Rainproof wrote it.
//
// Storm (https://www.stormchecker.org) answers three questions about it, in exact arithmetic. With NAME for this file:
//
//   storm --prism NAME ${constants && `--constants '${constants}' `}--prop '${questions}' --exact
//
// 1. The lowest chance that the money runs out.
// 2. The highest average final money.
// 3. The same when running out costs ${penalty} more, so that choices that never run out come first.
//
// Each step is one day: payments out, then a late fee if there is one, then payments in. Money is in the smallest unit
// of ${p.home}. The second and third answers are ${shift} too high, because Storm wants rewards that are not negative.
// A constant cN is the option that is taken at choice N, counted from 0. At -1, Storm takes the best one.
// The must-haves and the wishes of the plan are not here, nor which choices look alike.

`;

/** The process in the PRISM language, for a model checker on the user's own computer, how to ask it, and what it should
 * answer. */
export function modelAnswer(
  saved: Saved,
):
  | { model: string; constants: string; questions: string; answers: string[]; shift: string; penalty: string }
  | { noModel: NoModel } {
  const process = processOf(saved.plan);
  const written = modelOf(process);
  if ("why" in written) return { noModel: written.why };
  const settled = settledOf(saved);
  const constants = choicesOf(saved.plan.tree)
    .map((id) => `c${id}=${settled.get(id) ?? -1}`)
    .join(",");
  return {
    model: aboutModel(saved.plan, constants) + written.model,
    constants,
    questions,
    answers: answersOf(process, settled).map(formatRational),
    shift: `${shift}`,
    penalty: `${penalty}`,
  };
}

/* ---------- The lative logic ---------- */

type Term<X> = lative.Term<Item, X>;
type Proof = lative.Proof<Item, never>;

const neverBroke: lative.Claim = { kind: "never-broke" };
const neverOverdrawn: lative.Claim = { kind: "never-overdrawn" };

/** One line for each operator of the term, with the rule that each of two proofs uses there. */
type Row = {
  depth: number;
  operator: "stop" | "step" | "choice" | "event" | "cons";
  id: number | null;
  day: string | null;
  label: string | null;
  weight: string | null;
  items: string[];
  /** The proof that the money never runs out, whatever the user chooses, and up to which amount it goes through. */
  sure: { rule: string; upTo: string } | null;
  /** The proof that it may run out, whatever the user chooses, and above which amount it goes through. */
  risk: { rule: string; above: string } | null;
};

/** The step of a proof at each term. */
function stepsOf(proof: Proof | null): Map<Term<never>, Proof> {
  const steps = new Map<Term<never>, Proof>();
  const walk = (p: Proof): void => {
    if (!steps.has(p.term)) steps.set(p.term, p);
    p.from.forEach(walk);
  };
  if (proof) walk(proof);
  return steps;
}

function rowsOf(p: Plan, term: Term<never>, sure: Proof | null, risk: Proof | null): { rows: Row[]; more: number } {
  const money = homeMoney(p);
  const [inSure, inRisk] = [stepsOf(sure), stepsOf(risk)];
  const rows: Row[] = [];
  const walk = (t: Term<never>, depth: number): void => {
    if (t.kind === "var" || t.operator.op === "nil") return;
    const { operator, on } = t;
    const [a, b] = [inSure.get(t), inRisk.get(t)];
    const isPlace = operator.op === "choice" || operator.op === "event";
    rows.push({
      depth,
      operator: operator.op as Row["operator"],
      id: isPlace ? operator.id : null,
      day: isPlace ? writeDay(operator.day) : null,
      label: operator.op === "cons" ? operator.label : null,
      weight: operator.op === "cons" ? `${operator.weight}` : null,
      items: operator.op === "step" ? operator.entries.map((item) => item.what) : [],
      sure: a?.truth.to != null ? { rule: a.rule, upTo: money(a.truth.to) } : null,
      risk: b?.truth.from != null ? { rule: b.rule, above: money(b.truth.from - 1n) } : null,
    });
    if (operator.op === "cons") {
      // An option or outcome is one line, what follows it is further in, and the next one is a line like it.
      walk(on[0]!, depth + 1);
      walk(on[1]!, depth);
    } else on.forEach((next) => walk(next, operator.op === "step" ? depth : depth + 1));
  };
  walk(term, 0);
  return { rows: rows.slice(0, mostRows), more: Math.max(0, rows.length - mostRows) };
}

/** A sentence about the whole plan, and what its proof says. */
type Said = {
  verdict: "sure" | "risk" | "average";
  claim: lative.Claim["kind"] | "final";
  /** The amount, the chance or the loan that it speaks about. */
  about: string | null;
  /** Whether that is the whole amount, and not one that is rounded down. */
  exact: boolean;
  isProved: boolean;
  /** How much can be spent today so that the sentence stays true, or above which amount it is true. */
  upTo: string | null;
  above: string | null;
  theorem: string;
};

function logicAnswer(saved: Saved, alike: Alike, shape: Shape) {
  const { plan: p } = saved;
  const money = homeMoney(p);
  const settled = settledOf(saved);
  const term = lative.ofTree(p.tree);
  const logic: lative.Logic<Item, never> = { plan: p, words: lative.items, settled, given: [] };
  const isOpen = lative.openIn(logic, term).length > 0;
  const tooMany = alike.work === null;
  const prove = (sentence: lative.Sentence<Item, never>) => lative.proveAlike(logic, saved.alike, sentence);
  const said: Said[] = [];
  const say = (
    verdict: Said["verdict"],
    claim: Said["claim"],
    proof: Proof | null,
    theorem: string,
    about: string | null = null,
    exact = true,
  ): void => {
    const truth = proof?.truth ?? null;
    // An average changes with every cent that is spent, so only its proof for today counts.
    const hasReach = verdict !== "average";
    said.push({
      verdict,
      claim,
      about,
      exact,
      isProved: lative.contains(truth, 0n),
      upTo: hasReach && truth?.to != null ? money(truth.to) : null,
      above: hasReach && truth?.from != null ? money(truth.from - 1n) : null,
      theorem: Object.values(theorems({ theorem }))[0]!,
    });
  };
  const sure = prove(lative.sure(neverBroke, term));
  const risk = isOpen && !tooMany ? prove(lative.risk(neverBroke, term)) : null;
  say("sure", "never-broke", sure, "safeAlways_proved");
  if (risk) say("risk", "never-broke", risk, alike.any ? "alike_checks_proved" : "safeRight_proved");
  say("sure", "never-overdrawn", prove(lative.sure(neverOverdrawn, term)), "safeOwnAlways_proved");
  const { low, high } = lative.boundsOf(logic, { kind: "final" }, lative.nothing, term)!;
  const least = leastFinal(logic, term);
  say("sure", "ends-with", prove(lative.sure({ kind: "ends-with", least }, term)), "worstAlways_proved", money(least));
  if (p.rules.length > 0) {
    say("sure", "keeps", prove(lative.sure({ kind: "keeps", rules: p.rules }, term)), "rulesAlways_proved");
  }
  if (!isOpen) {
    const average = (amount: lative.Quantity, { low, high }: lative.Bounds) =>
      prove({ before: lative.nothing, verdict: { kind: "average", amount, low, high }, term });
    const fails: lative.Quantity = { kind: "fails", claim: neverBroke };
    const chance = lative.boundsOf(logic, fails, lative.nothing, term)!;
    say("average", "never-broke", average(fails, chance), "chanceBroke_proved", formatRational(chance.low));
    const { amount, exact } = formatAverage(decimalsOf(p.home) ?? 2, low);
    say("average", "final", average({ kind: "final" }, { low, high }), "average_proved", amount, exact);
    const loans = new Map(
      branchesOf(shape, picksOf(settled)).flatMap((b) => b.loans.map(({ what, loan }) => [loan.id, what] as const)),
    );
    for (const [loan, what] of loans) {
      say("sure", "paid", prove(lative.sure({ kind: "paid", loan }, term)), "paidInPlan_proved", what);
      say("sure", "clears", prove(lative.sure({ kind: "clears", loan }, term)), "clears_proved", what);
    }
  }
  return {
    isOpen,
    sentences: said,
    /** With alike choices, the second proof goes by cases, so it has no single step at each place. */
    cases: alike.tied.length > 0 && !tooMany ? alike.tries.length : null,
    ...rowsOf(p, term, sure, risk?.rule === "cases" ? null : risk),
  };
}

/** The least final money of any way through the plan that the user can still take. */
const leastFinal = (logic: lative.Logic<Item, never>, term: Term<never>): bigint =>
  lative
    .coursesOf(logic, term)
    .map(({ items }) => lative.along(logic.plan, items).final)
    .reduce((a, b) => (a < b ? a : b));

/** The answer to the question `mathematics`. */
export function mathematicsAnswer(saved: Saved, shape: Shape = shapeOf(saved.plan), alike = new Alike(saved, shape)) {
  return {
    process: processAnswer(saved, alike),
    logic: logicAnswer(saved, alike, shape),
    /** The options and outcomes after which the plan can be left open, each with the labels on the way to it. */
    places: placesOf(shape).slice(0, mostRows),
  };
}

function placesOf(shape: Shape, trail: readonly string[] = []): { turns: Turns; trail: readonly string[] }[] {
  if (shape.kind === "end") return [];
  return shape.ways.flatMap((way, n) => {
    const here = [...trail, way.label];
    return [{ turns: [...shape.turns, n], trail: here }, ...placesOf(way.shape, here)];
  });
}

/** The answer to the question `open`: what somebody else has to promise when the user leaves to them how the plan goes on
 * after some turns. */
export function openAnswer(saved: Saved, turns: Turns) {
  const { plan: p } = saved;
  const money = homeMoney(p);
  const logic = { plan: p, words: lative.items, settled: settledOf(saved), given: [] };
  const part = lative.leaveOpen(p.tree, { turns, name: "open" });
  const whole = lative.prove<Item, never>(logic, lative.sure(neverBroke, lative.ofTree(p.tree)))!;
  const writeShort = (short: Short | null) => short && { day: writeDay(short.day), short: money(short.short) };
  return {
    /** Each way through the plan that the user can still take, and what must be promised where it ends. */
    promises: lative.needs(logic, neverBroke, part).map(({ items, trail, end }) => {
      // Where the plan ends, the user can check the promise alone. At the open end, this is how things stand if nothing
      // more happens there.
      const alone = lative.along(p, items);
      return {
        trail,
        items: items.map((item) => item.what),
        isOpen: end !== null,
        holds: !isBroke(alone),
        upTo: money(alone.spare(false)),
        failure: writeShort(alone.firstShort),
      };
    }),
    /** The whole plan with the part that is there now. */
    whole: { isProved: lative.contains(whole.truth, 0n), upTo: money(whole.truth.to!) },
  };
}
