/**
 * The whole tree, once.
 *
 * Each function here goes through a tree once, as in `Rainproof/Check/Search.lean` and `Rainproof/Check/Best.lean`, and
 * gives each branch a value at its end. At a choice that is still open it keeps the option that is best, and at an
 * event it puts the outcomes together. For a Markov decision process this is backward induction: what is picked after
 * one outcome does not matter after another, so the best policy can be put together from the ends.
 */

import type { Day } from "./calendar.ts";
import { Branch } from "./branch.ts";
import {
  type Rational,
  equal,
  less,
  lower,
  lowest,
  one,
  plus,
  ratio,
  times,
  zero,
} from "./rational.ts";
import type { Item, Picks, Plan, Settled, Tree, Turns } from "./tree.ts";
import { totalWeight, wayAt } from "./tree.ts";

/** A tree in which everything that happens has moved to the ends, so that only choices and events are left. */
export type Shape =
  | { readonly kind: "end"; readonly branch: Branch }
  | { readonly kind: "choice"; readonly id: number; readonly day: Day; readonly turns: Turns; readonly ways: readonly Limb[] }
  | { readonly kind: "event"; readonly id: number; readonly day: Day; readonly turns: Turns; readonly ways: readonly Limb[] };

/** One option or outcome. `share` is its chance after the event; an option has none. */
export type Limb = {
  readonly label: string;
  readonly weight: bigint;
  readonly share: Rational;
  readonly shape: Shape;
};

/** The shape of a plan, with one branch at each end. */
export function shapeOf(plan: Plan): Shape {
  const grow = (tree: Tree, chance: Rational, items: readonly Item[], trail: readonly string[], turns: Turns): Shape => {
    if (tree.kind === "stop") return { kind: "end", branch: new Branch(plan, { chance, items, trail, turns }) };
    if (tree.kind === "step") return grow(tree.next, chance, [...items, ...tree.items], trail, turns);
    const { kind, id, day, ways } = tree;
    const all = totalWeight(ways);
    const limbs = ways.map(({ label, weight, tree }, n): Limb => {
      const share = kind === "event" ? ratio(weight, all) : one;
      const shape = grow(tree, times(chance, share), items, [...trail, label], [...turns, n]);
      return { label, weight, share, shape };
    });
    return { kind, id, day, turns, ways: limbs };
  };
  return grow(plan.tree, one, [], [], []);
}

/** Every branch, from left to right. */
export function endsOf(shape: Shape): Branch[] {
  const ends: Branch[] = [];
  const walk = (s: Shape): void => {
    if (s.kind === "end") ends.push(s.branch);
    else for (const way of s.ways) walk(way.shape);
  };
  walk(shape);
  return ends;
}

/** Every branch that these picks can reach. A choice that is not settled counts with all its options. */
export function openEnds(shape: Shape, settled: Settled): Branch[] {
  const ends: Branch[] = [];
  const walk = (s: Shape): void => {
    if (s.kind === "end") ends.push(s.branch);
    else {
      const n = s.kind === "choice" ? settled.get(s.id) : undefined;
      // As in the original, a pick that is too large leads nowhere here. No plan that can be read has one.
      if (n !== undefined) s.ways.forEach((way, k) => k === n && walk(way.shape));
      else for (const way of s.ways) walk(way.shape);
    }
  };
  walk(shape);
  return ends;
}

/** Every branch that the user's picks can reach. */
export function branchesOf(shape: Shape, picks: Picks): Branch[] {
  if (shape.kind === "end") return [shape.branch];
  if (shape.kind === "choice") return branchesOf(wayAt(shape.ways, picks(shape.id)).shape, picks);
  return shape.ways.flatMap((way) => branchesOf(way.shape, picks));
}

/** The lowest value of any branch that the picks can reach. */
export const leastOf = (shape: Shape, picks: Picks, value: (b: Branch) => bigint): bigint =>
  branchesOf(shape, picks).map(value).reduce(lowest);

/** The average value of the branches that the picks can reach, weighted by chance. */
export function averageOf(shape: Shape, picks: Picks, value: (b: Branch) => Rational): Rational {
  if (shape.kind === "end") return value(shape.branch);
  if (shape.kind === "choice") return averageOf(wayAt(shape.ways, picks(shape.id)).shape, picks, value);
  return shape.ways.reduce((all, way) => plus(all, times(way.share, averageOf(way.shape, picks, value))), zero);
}

/** The picks at some choices, by the number of the choice. */
export type Found = readonly (readonly [choice: number, option: number])[];

/** How open choices are decided: by the user's right choices, or by the worst ones. */
export type Mode = "right" | "worst";

/** Decides the open choices, and gives the lowest value of any branch that can then be reached: the highest such value
 * when the mode is `right`, and the lowest when it is `worst`. Of two equal options, the earlier one is kept. */
export function search(
  shape: Shape,
  mode: Mode,
  settled: Settled,
  value: (b: Branch) => bigint,
): { value: bigint; picks: Found } {
  if (shape.kind === "end") return { value: value(shape.branch), picks: [] };
  if (shape.kind === "event") {
    const parts = shape.ways.map((way) => search(way.shape, mode, settled, value));
    return { value: parts.map((p) => p.value).reduce(lowest), picks: parts.flatMap((p) => p.picks) };
  }
  const settledAt = settled.get(shape.id);
  if (settledAt !== undefined) return search(wayAt(shape.ways, settledAt).shape, mode, settled, value);
  const parts = shape.ways.map((way) => search(way.shape, mode, settled, value));
  let best = 0;
  parts.forEach((part, n) => {
    const top = parts[best]!.value;
    if (mode === "right" ? part.value > top : part.value < top) best = n;
  });
  return { value: parts[best]!.value, picks: [[shape.id, best], ...parts[best]!.picks] };
}

/** Settles every open choice: as found, or else with the first option. */
export function fill(found: Found, settled: Settled): Picks {
  const all = new Map([...found].reverse());
  return (id) => settled.get(id) ?? all.get(id) ?? 0;
}

/** What is settled, as picks. An open choice counts as its first option. */
export const picksOf = (settled: Settled): Picks => (id) => settled.get(id) ?? 0;

/** The choices that are still open and can be reached, each with its day and the turns to it. */
export function openChoices(shape: Shape, settled: Settled): { id: number; day: Day; turns: Turns }[] {
  if (shape.kind === "end") return [];
  const n = shape.kind === "choice" ? settled.get(shape.id) : undefined;
  if (n !== undefined) {
    const way = shape.ways[n];
    return way ? openChoices(way.shape, settled) : [];
  }
  const after = shape.ways.flatMap((way) => openChoices(way.shape, settled));
  return shape.kind === "choice" ? [{ id: shape.id, day: shape.day, turns: shape.turns }, ...after] : after;
}

/** How the scores after the outcomes of an event make one score. */
export type Join = "average" | "lowest";

/** What was found: how good it is, and the picks at open choices that lead to it. `tie` decides between equal scores. */
export type Best = { readonly score: Rational; readonly tie: Rational; readonly picks: Found };

/** Whether the first is at least as good. */
export const beats = (b: Best, c: Best): boolean =>
  less(c.score, b.score) || (equal(c.score, b.score) && !less(b.tie, c.tie));

/** The score and the tie-break of a branch, or `null` if it is not allowed. */
export type Worth = (b: Branch) => { score: Rational; tie: Rational } | null;

/** The best that open choices can do. `null` means that nothing is allowed. */
export function bestOf(shape: Shape, join: Join, settled: Settled, worth: Worth): Best | null {
  if (shape.kind === "end") {
    const here = worth(shape.branch);
    return here && { ...here, picks: [] };
  }
  if (shape.kind === "event") {
    let score: Rational | null = null;
    let tie = zero;
    const picks: Found[] = [];
    for (const way of shape.ways) {
      const part = bestOf(way.shape, join, settled, worth);
      if (!part) return null;
      const here = join === "average" ? times(way.share, part.score) : part.score;
      if (score === null) score = here;
      else score = join === "average" ? plus(score, here) : lower(score, here);
      tie = plus(tie, times(way.share, part.tie));
      picks.push(part.picks);
    }
    return { score: score ?? zero, tie, picks: picks.flat() };
  }
  const settledAt = settled.get(shape.id);
  if (settledAt !== undefined) return bestOf(wayAt(shape.ways, settledAt).shape, join, settled, worth);
  let best: Best | null = null;
  // From the last option to the first, so that the earlier of two equal ones is kept.
  for (let n = shape.ways.length - 1; n >= 0; n -= 1) {
    const part = bestOf(shape.ways[n]!.shape, join, settled, worth);
    if (!part) continue;
    const here: Best = { ...part, picks: [[shape.id, n], ...part.picks] };
    if (best === null || beats(here, best)) best = here;
  }
  return best;
}

/** One trade-off between risk and money, and the picks that lead to it. */
export type Trade = { readonly risk: Rational; readonly score: Rational; readonly picks: Found };

/** Leaves out the trade-offs that are no better than another in both, and gives up if more than `most` are left. */
function pruned(all: readonly Trade[], most: number): Trade[] | null {
  const kept: Trade[] = [];
  let top: Rational | null = null;
  for (const trade of [...all].sort((a, b) => (less(a.risk, b.risk) ? -1 : less(b.risk, a.risk) ? 1 : 0))) {
    if (top !== null && !less(top, trade.score)) continue;
    top = trade.score;
    kept.push(trade);
  }
  return kept.length <= most ? kept : null;
}

/** The trade-offs that open choices give, or `null` if there are too many. */
export function tradesOf(
  shape: Shape,
  most: number,
  settled: Settled,
  worth: (b: Branch) => { risk: Rational; score: Rational } | null,
): Trade[] | null {
  if (shape.kind === "end") {
    const here = worth(shape.branch);
    return here ? [{ ...here, picks: [] }] : [];
  }
  const settledAt = shape.kind === "choice" ? settled.get(shape.id) : undefined;
  if (settledAt !== undefined) return tradesOf(wayAt(shape.ways, settledAt).shape, most, settled, worth);
  const parts: Trade[][] = [];
  for (const way of shape.ways) {
    const part = tradesOf(way.shape, most, settled, worth);
    if (!part) return null;
    parts.push(part);
  }
  if (shape.kind === "choice") {
    const { id } = shape;
    return pruned(
      parts.flatMap((part, n) => part.map((x) => ({ ...x, picks: [[id, n] as const, ...x.picks] }))),
      most,
    );
  }
  const shared = parts.map((part, n) => {
    const { share } = shape.ways[n]!;
    return part.map((x) => ({ ...x, risk: times(share, x.risk), score: times(share, x.score) }));
  });
  let all = shared.at(-1) ?? [];
  for (let n = shared.length - 2; n >= 0; n -= 1) {
    const both = shared[n]!.flatMap((x) =>
      all.map((y) => ({ risk: plus(x.risk, y.risk), score: plus(x.score, y.score), picks: [...x.picks, ...y.picks] })),
    );
    const kept = pruned(both, most);
    if (!kept) return null;
    all = kept;
  }
  return all;
}

