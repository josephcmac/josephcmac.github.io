/**
 * A plan as a Markov decision process.
 *
 * The plan is a tree, so the process is finite and never comes back to a state. What matters now is everything that has
 * happened, so a state is the way taken through the tree so far:
 *
 * - at a *choice*, the user has one move for each option;
 * - at an *event*, there is a single move, and chance takes it to one of the outcomes, in proportion to their weights;
 * - at an *end*, nothing more happens, and the branch gives its reward: final money, or whether the money ran out.
 *
 * What the user picks at the choices is a *policy*. If some choices look alike, the user sees only part of the state, so
 * the process is partially observable, and a policy picks once for each group.
 *
 * `compare.ts` finds best policies by going through the tree once. This file solves the process in another way: it lists
 * the states, and goes through the list. The tests compare the two. It also writes the process for a model checker, in
 * the same words as `eval/storm.py` of the original, whose answers were compared with those of Storm.
 */

import { hasInterest } from "./bank.ts";
import { Branch, type Moment } from "./branch.ts";
import type { Day } from "./calendar.ts";
import {
  type Rational,
  equal,
  isZero,
  less,
  lower,
  one,
  opposite,
  plus,
  ratio,
  times,
  whole,
  zero,
} from "./rational.ts";
import { type Item, type Picks, type Plan, type Settled, type Tree, type Turns, choicesOf, totalWeight } from "./tree.ts";

/* ---------- The process ---------- */

/** What the user can do in a state, and where chance then leads: to each of these states with its chance. */
export type Move = {
  readonly label: string | null;
  readonly to: readonly { readonly label: string; readonly chance: Rational; readonly state: number }[];
};

export type State = {
  readonly kind: "choice" | "event" | "end";
  /** The number of the choice or event in the plan. */
  readonly id: number | null;
  readonly day: Day;
  /** The way to this state. */
  readonly turns: Turns;
  readonly trail: readonly string[];
  readonly moves: readonly Move[];
  /** At an end, everything that has happened. */
  readonly branch: Branch | null;
};

/** The first state is where the user is now. A move only leads to states later in the list. */
export type Process = { readonly plan: Plan; readonly states: readonly State[] };

export function processOf(plan: Plan): Process {
  const states: State[] = [];
  const add = (tree: Tree, chance: Rational, items: readonly Item[], trail: readonly string[], turns: Turns): number => {
    if (tree.kind === "step") return add(tree.next, chance, [...items, ...tree.items], trail, turns);
    const here = states.length;
    if (tree.kind === "stop") {
      const branch = new Branch(plan, { chance, items, trail, turns });
      states.push({ kind: "end", id: null, day: plan.stop, turns, trail, moves: [], branch });
      return here;
    }
    const { kind, id, day, ways } = tree;
    const all = totalWeight(ways);
    // The place in the list is taken before the states that follow, so that they get later numbers.
    const outcomes: { label: string; chance: Rational; state: number }[] = [];
    const moves: Move[] = kind === "event" ? [{ label: null, to: outcomes }] : [];
    states.push({ kind, id, day, turns, trail, moves, branch: null });
    ways.forEach(({ label, weight, tree }, n) => {
      const share = kind === "event" ? ratio(weight, all) : one;
      const state = add(tree, times(chance, share), items, [...trail, label], [...turns, n]);
      if (kind === "event") outcomes.push({ label, chance: share, state });
      else moves.push({ label, to: [{ label, chance: one, state }] });
    });
    return here;
  };
  add(plan.tree, one, [], [], []);
  return { plan, states };
}

/** How many policies there are: ways to pick one option at each choice, or one for each group of alike choices. */
export function policiesOf({ states }: Process, look: (choice: number) => number = (id) => id): bigint {
  const options = new Map<number, number>();
  for (const { kind, id, moves } of states) {
    if (kind === "choice") options.set(look(id!), Math.max(moves.length, options.get(look(id!)) ?? 0));
  }
  return [...options.values()].reduce((all, n) => all * BigInt(n), 1n);
}

/* ---------- Following a policy ---------- */

/** The move that a policy makes in a state. A number that is too large means the last option. */
const moveOf = ({ kind, id, moves }: State, picks: Picks): Move | undefined =>
  kind === "choice" ? moves[Math.min(picks(id!), moves.length - 1)] : moves[0];

/** The chance of coming to each state when the user follows a policy. */
export function follow({ states }: Process, picks: Picks): Rational[] {
  const chances = states.map((_, n) => (n === 0 ? one : zero));
  states.forEach((state, n) => {
    for (const { chance, state: next } of moveOf(state, picks)?.to ?? []) {
      chances[next] = plus(chances[next]!, times(chances[n]!, chance));
    }
  });
  return chances;
}

/** The expected reward at the end. With a reward of one where the money runs out, it is the chance of that. */
export const expected = ({ states }: Process, chances: readonly Rational[], reward: (b: Branch) => Rational): Rational =>
  states.reduce((sum, { branch }, n) => (branch ? plus(sum, times(chances[n]!, reward(branch))) : sum), zero);

/* ---------- Best policies ---------- */

/** What a user wants from the process. */
export type Objective = {
  /** What an end is worth, or `null` if it must not be possible. */
  readonly worth: (b: Branch) => Rational | null;
  /** What to make of chance: the average of the outcomes, or only the worst one, as if an opponent picked it. */
  readonly chance: "average" | "worst";
};

/** What a state is worth with the best moves from there on, and which moves those are. `null` if every way to choose may
 * lead to an end that must not be possible. */
export type Value = { readonly worth: Rational | null; readonly best: readonly number[] };

/** Solves Bellman's equation: a state is worth as much as its best move, and a move as much as what it leads to. Moves
 * only lead to states later in the list, so one pass from the last state to the first is enough. At choices that are
 * settled, only the move that the user picked counts. */
export function solve({ states }: Process, { worth, chance }: Objective, settled: Settled): Value[] {
  const values: Value[] = new Array(states.length);
  const worthOf = ({ to }: Move): Rational | null => {
    let all: Rational | null = null;
    for (const { chance: share, state } of to) {
      const next = values[state]!.worth;
      if (next === null) return null;
      const here = chance === "average" ? times(share, next) : next;
      if (all === null) all = here;
      else all = chance === "average" ? plus(all, here) : lower(all, here);
    }
    return all;
  };
  for (let n = states.length - 1; n >= 0; n -= 1) {
    const { kind, id, moves, branch } = states[n]!;
    if (branch) {
      values[n] = { worth: worth(branch), best: [] };
      continue;
    }
    const picked = kind === "choice" ? settled.get(id!) : undefined;
    let top: Rational | null = null;
    let best: number[] = [];
    moves.forEach((move, k) => {
      if (picked !== undefined && k !== Math.min(picked, moves.length - 1)) return;
      const here = worthOf(move);
      if (here === null) return;
      if (top === null || less(top, here)) [top, best] = [here, [k]];
      else if (equal(top, here)) best.push(k);
    });
    values[n] = { worth: top, best };
  }
  return values;
}

/* ---------- The process for a model checker ---------- */

/** Why a plan cannot be written for a model checker. Its whole numbers are too small for parts of a cent, and money is
 * kept within ten million, in cents. */
export type NoModel = "interest" | "tax-bands" | "too-large";

const mostMoney = 10n ** 9n;

function whyNoModel({ plan, states }: Process): NoModel | null {
  const branches = states.flatMap((s) => (s.branch ? [s.branch] : []));
  if (
    hasInterest(plan.bank) ||
    !isZero(plan.costBefore) ||
    !isZero(plan.earnedBefore) ||
    branches.some((b) => b.path.items.some(({ fact }) => fact.kind === "bank" && hasInterest(fact.bank)))
  ) {
    return "interest";
  }
  if (branches.some((b) => b.path.items.some(({ fact }) => fact.kind === "income" && fact.tax === null))) return "tax-bands";
  const size = (n: bigint): bigint => (n < 0n ? -n : n);
  const moved = (b: Branch): bigint =>
    b.run.moments.reduce((sum, m) => sum + m.out + m.in + m.late, size(b.run.begin.balance)) + size(b.debts);
  return branches.some((b) => moved(b) >= mostMoney) ? "too-large" : null;
}

/** Final money is moved up, because a model checker wants rewards that are not negative. */
export const shift = 10n ** 14n;
/** Going broke costs more than any plan can gain, however small its chance is. */
export const penalty = 10n ** 13n;

/** What is asked of the model checker: the lowest chance of going broke, the highest average of final money, and the
 * highest one of the policies that never go broke. */
export const questions = 'Pmin=? [F broke]; R{"final"}max=? [F done]; R{"careful"}max=? [F done]';

/** What a model checker should answer to these questions, in the same order. */
export function answersOf(process: Process, settled: Settled): Rational[] {
  const broke = (b: Branch): bigint => (b.firstShort === null ? 0n : 1n);
  const highest = (worth: (b: Branch) => bigint): Rational =>
    solve(process, { worth: (b) => whole(worth(b)), chance: "average" }, settled)[0]!.worth!;
  return [
    opposite(highest((b) => -broke(b))),
    highest((b) => shift + b.final),
    highest((b) => shift + b.final - penalty * broke(b)),
  ];
}

/** The plan in the PRISM language, or why it cannot be written. A constant `cN` holds the pick at each choice N, and at
 * -1 that choice is open. Each command is one day: payments out, late fees, payments in. */
export function modelOf(process: Process): { model: string } | { why: NoModel } {
  const why = whyNoModel(process);
  if (why) return { why };
  const { plan, states } = process;
  const branches = states.flatMap((s) => (s.branch ? [s.branch] : []));
  const afterStop = plan.stop - plan.start + 1;
  const moves: string[] = [];
  const ends: [place: number, owed: bigint][] = [];
  let count = 0;
  /** Writes the days until the next choice, event or end, and what follows. Gives the number of the place. */
  const place = (state: State, since: number): number => {
    const here = count;
    count += 1;
    const until = state.kind === "end" ? afterStop : state.day - plan.start;
    // What happens before the next choice or event is the same whatever comes after it.
    const branch = branches.find((b) => state.turns.every((turn, n) => b.path.turns[n] === turn))!;
    const moments = new Map<Day, Moment>(branch.run.moments.map((m) => [m.day, m]));
    let { overdraft } = plan.bank;
    for (const m of branch.run.moments) if (m.day < plan.start + since) overdraft = m.bank.overdraft;
    for (let n = since; n < until; n += 1) {
      const m = moments.get(plan.start + n);
      if (m) overdraft = m.bank.overdraft;
      const paid = `(money - ${m?.out ?? 0n})`;
      const low = `(${paid} - (${paid} + ${overdraft} < 0 ? ${m?.late ?? 0n} : 0))`;
      moves.push(
        `  [] place=${here} & day=${n} -> (day'=${n + 1}) & (money'=${low} + ${m?.in ?? 0n})` +
          ` & (broke'=broke | ${low} + ${overdraft} < ${plan.floor});`,
      );
    }
    const now = `place=${here} & day=${until}`;
    if (state.kind === "end") {
      moves.push(`  [end] ${now} & !done -> (done'=true);`);
      ends.push([here, branch.debts]);
      return here;
    }
    const below = state.moves.map((move) => move.to.map((next) => place(states[next.state]!, until)));
    if (state.kind === "event") {
      // The weights as they are in the plan: a fraction in lowest terms would be the same chance.
      const { ways } = eventAt(plan.tree, state.turns);
      const total = totalWeight(ways);
      const chances = below[0]!.map((to, n) => `${ways[n]!.weight}/${total} : (place'=${to})`);
      moves.push(`  [] ${now} -> ${chances.join(" + ")};`);
    } else {
      const pick = `c${state.id}`;
      below.forEach(([to], n) => moves.push(`  [] ${now} & (${pick}=-1 | ${pick}=${n}) -> (place'=${to});`));
    }
    return here;
  };
  place(states[0]!, 0);
  const rewards = (name: string, less: string): string =>
    [
      `rewards "${name}"`,
      ...ends.map(([here, owed]) => `  [end] place=${here} : ${shift} + money - ${owed}${less};`),
      "endrewards",
    ].join("\n");
  const model = [
    "mdp",
    ...choicesOf(plan.tree).map((id) => `const int c${id};`),
    "module plan",
    `  place : [0..${count}] init 0;`,
    `  day : [0..${afterStop}] init 0;`,
    `  money : [-${mostMoney}..${mostMoney}] init ${branches[0]!.run.begin.balance};`,
    "  broke : bool init false;",
    "  done : bool init false;",
    ...moves,
    "  [] done -> true;",
    "endmodule",
    rewards("final", ""),
    rewards("careful", ` - (broke ? ${penalty} : 0)`),
    "",
  ].join("\n");
  return { model };
}

/** The branching point that some turns lead to. */
function eventAt(tree: Tree, turns: Turns): Extract<Tree, { kind: "choice" | "event" }> {
  let t = tree;
  let n = 0;
  for (;;) {
    if (t.kind === "step") t = t.next;
    else if (t.kind === "stop") throw new Error("no turns lead past the end of a plan");
    else if (n === turns.length) return t;
    else {
      t = t.ways[turns[n]!]!.tree;
      n += 1;
    }
  }
}
