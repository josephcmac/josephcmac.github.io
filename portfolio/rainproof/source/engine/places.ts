/**
 * Finding one's way in a tree, as in `Rainproof/Check/Fixes.lean`.
 *
 * `turns` says which option or outcome is taken at each branching point, counting from 0. A number that is too large
 * means the last one.
 */

import type { Day } from "./calendar.ts";
import { type Shape, branchesOf } from "./search.ts";
import { type Item, type Picks, type Plan, type Tree, type Turns, wayAt } from "./tree.ts";

/** Where an item stands in a tree: the turns to it, and its number among the items after the last of them. */
export type Place = { readonly turns: Turns; readonly item: number };

/** An item, its place and the first day that it may have. */
export type Placed = { readonly place: Place; readonly since: Day; readonly item: Item };

/** The items along some turns, from the first day of the plan on. */
export function itemsAt(plan: Plan, turns: Turns): Placed[] {
  const found: Placed[] = [];
  let tree = plan.tree;
  let since = plan.start;
  let taken = 0;
  let n = 0;
  while (tree.kind !== "stop") {
    if (tree.kind === "step") {
      const before = turns.slice(0, taken);
      for (const item of tree.items) found.push({ place: { turns: before, item: n++ }, since, item });
      tree = tree.next;
    } else {
      since = tree.day;
      tree = wayAt(tree.ways, turns[taken] ?? 0).tree;
      // Past the end of `turns`, the first way is taken and the place does not grow.
      if (taken < turns.length) taken += 1;
      n = 0;
    }
  }
  return found;
}

/** The labels of the options and outcomes on the way to the end that some turns lead to. */
export function pathTrail(tree: Tree, turns: Turns): string[] {
  const trail: string[] = [];
  let here = tree;
  let taken = 0;
  while (here.kind !== "stop") {
    if (here.kind === "step") here = here.next;
    else {
      const way = wayAt(here.ways, turns[taken++] ?? 0);
      trail.push(way.label);
      here = way.tree;
    }
  }
  return trail;
}

/** The first branch that goes broke of those that the picks can reach, by its turns, with the day and the missing
 * amount. */
export function firstFailPlace(shape: Shape, picks: Picks): { turns: Turns; day: Day; short: bigint } | null {
  for (const branch of branchesOf(shape, picks)) {
    const short = branch.firstShort;
    if (short) return { turns: branch.path.turns, day: short.day, short: short.short };
  }
  return null;
}
