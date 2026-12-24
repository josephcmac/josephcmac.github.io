/**
 * Changes that keep a plan from going broke, as in `Rainproof/Check/Fixes.lean`, and the answer to the question `show`,
 * as in the last part of `App/Picture.lean`.
 *
 * A fix is a small change to a plan or to the picks. Many are tried, and only those after which the plan passes check 1
 * are kept.
 */

import { Alike } from "./alike.ts";
import { Branch } from "./branch.ts";
import { type Day, monthLater, monthly, writeDay } from "./calendar.ts";
import { homeMoney, ruleIndex, rulesOn, spareOn, weeksIn } from "./checks.ts";
import { type Placed, itemsAt } from "./places.ts";
import { validPlan } from "./read.ts";
import { type Saved, settledOf } from "./saved.ts";
import { type Mode, type Shape, branchesOf, fill, search } from "./search.ts";
import { type Item, type Plan, type Settled, type Tree, type Turns, spend, wayAt } from "./tree.ts";

/** Whether every branch passes a test: with the right open choices when the mode is `right`, and whatever the user
 * chooses when it is `worst`. It stops as soon as the answer is clear. */
export function keeps(shape: Shape, mode: Mode, settled: Settled, passes: (b: Branch) => boolean): boolean {
  if (shape.kind === "end") return passes(shape.branch);
  const holds = (way: { readonly shape: Shape }): boolean => keeps(way.shape, mode, settled, passes);
  if (shape.kind === "event") return shape.ways.every(holds);
  const n = settled.get(shape.id);
  if (n !== undefined) return holds(wayAt(shape.ways, n));
  return mode === "right" ? shape.ways.some(holds) : shape.ways.every(holds);
}

/** A branch passes this if it never goes broke. */
export const lasting = (b: Branch): boolean => b.firstShort === null;

/** The end that some turns lead to. */
function endAt(shape: Shape, turns: Turns): Branch {
  let here = shape;
  for (let n = 0; here.kind !== "end"; n += 1) here = wayAt(here.ways, turns[n] ?? 0).shape;
  return here.branch;
}

/** The same shape with other branches at every end below some turns. All other branches are kept, with what is known of
 * them already. */
function reshaped(shape: Shape, turns: Turns, change: (b: Branch) => Branch, depth = 0): Shape {
  if (shape.kind === "end") return depth < turns.length ? shape : { kind: "end", branch: change(shape.branch) };
  const ways = shape.ways.map((way, n) => {
    if (depth < turns.length && n !== turns[depth]) return way;
    return { ...way, shape: reshaped(way.shape, turns, change, depth + 1) };
  });
  return { ...shape, ways };
}

/** A change that might stop a plan from going broke. */
type Change =
  /** Have this much more on the first day. */
  | { readonly kind: "add-money"; readonly amount: bigint }
  /** Pick another option. */
  | { readonly kind: "pick"; readonly choice: number; readonly option: number }
  /** Take some options away from a choice that is still open. */
  | { readonly kind: "drop"; readonly choice: number; readonly options: readonly number[] }
  /** Let something happen on another day. */
  | { readonly kind: "move"; readonly found: Placed; readonly day: Day };

/** The item on another first day. What happens every month still happens as many times. */
function movedItem(item: Item, day: Day): Item {
  const { fact } = item;
  const until = (first: Day, last: Day): Day => monthLater(day, monthly(first, last).length - 1);
  switch (fact.kind) {
    case "income":
    case "bill":
      return { ...item, fact: { ...fact, first: day, last: until(fact.first, fact.last) } };
    case "help":
      return { ...item, fact: { ...fact, day } };
    default:
      return item;
  }
}

/** The tree with one item on another day. */
function movedTree(tree: Tree, day: Day, turns: Turns, n: number): Tree {
  switch (tree.kind) {
    case "stop":
      return tree;
    case "step": {
      if (turns.length === 0 && n < tree.items.length) {
        return { ...tree, items: tree.items.map((item, k) => (k === n ? movedItem(item, day) : item)) };
      }
      const left = turns.length === 0 ? n - tree.items.length : n;
      return { ...tree, next: movedTree(tree.next, day, turns, left) };
    }
    default: {
      if (turns.length === 0) return tree;
      const [turn, ...rest] = turns;
      const ways = tree.ways.map((way, k) => (k === turn ? { ...way, tree: movedTree(way.tree, day, rest, n) } : way));
      return { ...tree, ways };
    }
  }
}

/** How many items lie on the way to the branching point that some turns lead to, counting from it on. */
function itemsBefore(tree: Tree, turns: Turns): number {
  let here = tree;
  let count = 0;
  for (let taken = 0; taken < turns.length && here.kind !== "stop"; ) {
    if (here.kind === "step") {
      count += here.items.length;
      here = here.next;
    } else {
      here = wayAt(here.ways, turns[taken]!).tree;
      taken += 1;
    }
  }
  return count;
}

/** The tree without some options of a choice. */
function droppedTree(tree: Tree, choice: number, gone: readonly number[]): Tree {
  switch (tree.kind) {
    case "stop":
      return tree;
    case "step":
      return { ...tree, next: droppedTree(tree.next, choice, gone) };
    default: {
      if (tree.kind === "choice" && tree.id === choice) {
        return { ...tree, ways: tree.ways.filter((_, n) => !gone.includes(n)) };
      }
      return { ...tree, ways: tree.ways.map((way) => ({ ...way, tree: droppedTree(way.tree, choice, gone) })) };
    }
  }
}

function droppedShape(shape: Shape, choice: number, gone: readonly number[]): Shape {
  if (shape.kind === "end") return shape;
  const here = shape.kind === "choice" && shape.id === choice;
  const ways = here
    ? shape.ways.filter((_, n) => !gone.includes(n))
    : shape.ways.map((way) => ({ ...way, shape: droppedShape(way.shape, choice, gone) }));
  return { ...shape, ways };
}

/** A plan after a change, with its shape and the picks. */
type Changed = { readonly plan: Plan; readonly shape: Shape; readonly settled: Settled };

function changedBy(p: Plan, shape: Shape, settled: Settled, c: Change): Changed {
  switch (c.kind) {
    case "add-money": {
      const plan = spend(p, -c.amount);
      const all = reshaped(shape, [], (b) => new Branch(plan, b.path));
      return { plan, shape: all, settled };
    }
    case "pick":
      return { plan: p, shape, settled: new Map(settled).set(c.choice, c.option) };
    case "drop": {
      const plan = { ...p, tree: droppedTree(p.tree, c.choice, c.options) };
      return { plan, shape: droppedShape(shape, c.choice, c.options), settled };
    }
    case "move": {
      const { place, item } = c.found;
      const plan = { ...p, tree: movedTree(p.tree, c.day, place.turns, place.item) };
      const at = itemsBefore(p.tree, place.turns) + place.item;
      const moved = movedItem(item, c.day);
      const change = (b: Branch) => new Branch(plan, { ...b.path, items: b.path.items.with(at, moved) });
      const all = reshaped(shape, place.turns, change);
      return { plan, shape: all, settled };
    }
  }
}

/** The number of halvings that look for the shortest move. */
function bisect(good: (n: number) => boolean, steps: number, low: number, high: number): number {
  for (; steps > 0 && low < high; steps -= 1) {
    const middle = Math.floor((low + high) / 2);
    if (good(middle)) high = middle;
    else low = middle + 1;
  }
  return high;
}

/** The furthest that something is moved: four weeks if it happens every month, so that it stays in its month or the
 * next, and two months if it happens once. */
const reach = (first: Day, last: Day): number => (monthly(first, last).length <= 1 ? 61 : 27);

/** A branch that goes broke, and what would stop that. */
type Trouble = {
  /** What the fixes achieve: `right` if no choices keep the plan safe as it is. */
  readonly mode: Mode;
  readonly branch: Branch;
  readonly day: Day;
  readonly short: bigint;
};

/** The first branch that goes broke of those that the right or the worst choices lead to, and what can be spent today
 * with these choices. */
function failureOf(shape: Shape, mode: Mode, settled: Settled): (Trouble & { spare: bigint }) | null {
  if (mode === "worst" && keeps(shape, "worst", settled, lasting)) return null;
  const found = search(shape, mode, settled, spareOn(false));
  for (const branch of branchesOf(shape, fill(found.picks, settled))) {
    const short = branch.firstShort;
    if (short) return { mode, branch, day: short.day, short: short.short, spare: found.value };
  }
  return null;
}

/** The fixes for a branch that goes broke, of those that are tried. */
function fixesFor(p: Plan, shape: Shape, settled: Settled, t: Trouble & { spare: bigint }) {
  const { mode, branch, day: broke } = t;
  const turns = branch.path.turns;
  const known = new Map<Change, Changed | null>();
  /** The changed plan if it can be used and never goes broke, and `null` if not. */
  const works = (c: Change): Changed | null => {
    let found = known.get(c);
    if (found === undefined) {
      const changed = changedBy(p, shape, settled, c);
      found = validPlan(changed.plan) && keeps(changed.shape, mode, changed.settled, lasting) ? changed : null;
      known.set(c, found);
    }
    return found;
  };

  /** Other picks at the choices along the branch, and options to do without. */
  const choices = (): Change[] => {
    const tries: Change[] = [];
    let here = shape;
    for (let n = 0; here.kind !== "end"; n += 1) {
      const taken = turns[n] ?? 0;
      if (here.kind === "choice") {
        const { id } = here;
        const all = here.ways.map((_, k) => k);
        if (settled.has(id)) {
          for (const option of all) if (option !== taken) tries.push({ kind: "pick", choice: id, option });
        } else {
          // With the right choices, a pick at an open choice works only if the plan is safe already.
          const bad = all.filter((option) => !works({ kind: "pick", choice: id, option }));
          if (bad.length < all.length) tries.push({ kind: "drop", choice: id, options: bad });
        }
      }
      here = wayAt(here.ways, taken).shape;
    }
    return tries;
  };

  /** The shortest move of an item, of at most `most` days, that keeps this branch and then the whole plan from going
   * broke. Moving something further never makes it worse, except when exchange rates change, so halving finds the
   * shortest. The result is checked again in any case. */
  const shortestMove = (found: Placed, most: number, day: (n: number) => Day): Change[] => {
    if (most === 0) return [];
    const tried = new Map<number, Change>();
    const change = (n: number): Change => {
      let c = tried.get(n);
      if (!c) tried.set(n, (c = { kind: "move", found, day: day(n) }));
      return c;
    };
    const good = (n: number): boolean => {
      const changed = changedBy(p, shape, settled, change(n));
      if (!lasting(endAt(changed.shape, turns)) || !validPlan(changed.plan)) return false;
      const passes = keeps(changed.shape, mode, changed.settled, lasting);
      known.set(change(n), passes ? changed : null);
      return passes;
    };
    return good(most) ? [change(bisect(good, 6, 0, most))] : [];
  };

  /** Moves that might help: a payment out that is made later, or money that comes in earlier. */
  const moves = (): Change[] =>
    itemsAt(p, turns).flatMap((found) => {
      const { since, item } = found;
      const { fact } = item;
      const earlier = (first: Day, last: Day): Change[] =>
        shortestMove(found, Math.min(reach(first, last), Math.max(0, first - since)), (n) => first - n);
      switch (fact.kind) {
        case "bill": {
          const { first, last } = fact;
          if (broke < first) return [];
          const times = monthly(first, last).length - 1;
          let most = reach(first, last);
          while (most > 0 && monthLater(first + most, times) > p.stop) most -= 1;
          return shortestMove(found, most, (n) => first + n);
        }
        case "income":
          return earlier(fact.first, fact.last);
        case "help":
          return earlier(fact.day, fact.day);
        default:
          return [];
      }
    });

  const tries: Change[] = [...choices(), { kind: "add-money", amount: -t.spare }, ...moves()];
  return tries.flatMap((change) => {
    const changed = works(change);
    return changed ? [{ change, changed }] : [];
  });
}

function changeJson(p: Plan, change: Change, changed: Changed) {
  const money = homeMoney(p);
  const weeks = weeksIn(p);
  const kept = rulesOn(weeks);
  const rules = keeps(changed.shape, "right", changed.settled, (b) => kept(b) === 1n);
  switch (change.kind) {
    case "add-money":
      return { rules, kind: change.kind, amount: money(change.amount), opening: money(changed.plan.opening) };
    case "pick":
      return { rules, kind: change.kind, choice: change.choice, option: change.option };
    case "drop":
      return { rules, kind: change.kind, choice: change.choice, options: [...change.options] };
    case "move": {
      const { place, item } = change.found;
      const { fact } = movedItem(item, change.day);
      return {
        rules,
        kind: change.kind,
        turns: [...place.turns],
        item: place.item,
        day: writeDay(change.day),
        until: fact.kind === "income" || fact.kind === "bill" ? writeDay(fact.last) : null,
      };
    }
  }
}

/** A branch that goes broke and one that breaks a rule, as far as there are such branches, and the fixes. */
export function showAnswer(saved: Saved, shape: Shape, alike: Alike) {
  const p = saved.plan;
  const settled = settledOf(saved);
  const money = homeMoney(p);
  const weeks = weeksIn(p);
  const kept = rulesOn(weeks);
  const keepsRules = (b: Branch): boolean => kept(b) === 1n;
  const tied = saved.alike.length > 0;

  /** Of the ways to pick, one that leaves the most to spend with the right choices after it. */
  let best: Settled | undefined;
  const bestTry = (): Settled => (best ??= alike.seen(alike.search(spareOn(false)).settled));

  const where = (t: Trouble) => ({
    turns: [...t.branch.path.turns],
    trail: [...t.branch.path.trail],
    day: writeDay(t.day),
    short: money(t.short),
  });

  /** A branch that goes broke. When the right choices would keep the plan safe, it is one that other choices lead to.
   * For choices that look alike there are no fixes, because those are found for a user who can tell all choices apart.
   * If there are too many branches to go through, it is one that some choices lead to. */
  const trouble = () => {
    if (!tied) {
      const mode: Mode = keeps(shape, "right", settled, lasting) ? "worst" : "right";
      const found = failureOf(shape, mode, settled);
      return (
        found && {
          whatever: mode === "worst",
          ...where(found),
          fixes: fixesFor(p, shape, settled, found).map((x) => changeJson(p, x.change, x.changed)),
          theorem: "Rainproof.fixes_work",
        }
      );
    }
    const safe = alike.work === null || alike.tries.some((t) => keeps(shape, "right", alike.seen(t), lasting));
    const mode: Mode = safe ? "worst" : "right";
    const found = failureOf(shape, mode, safe ? settled : bestTry());
    return found && { whatever: mode === "worst", ...where(found), fixes: null, theorem: null };
  };

  /** A branch that breaks a rule. If the right choices would keep every rule, other choices lead to it. */
  const brokenRule = () => {
    let mode: Mode = "worst";
    let seen = settled;
    if (!tied) {
      if (!keeps(shape, "right", settled, keepsRules)) mode = "right";
    } else if (alike.work !== null && !alike.tries.some((t) => keeps(shape, "right", alike.seen(t), keepsRules))) {
      // No way to pick keeps every rule, so any of them will do.
      mode = "right";
      seen = bestTry();
    }
    if (mode === "worst" && keeps(shape, "worst", seen, keepsRules)) return null;
    const picks = fill(search(shape, mode, seen, kept).picks, seen);
    for (const b of branchesOf(shape, picks)) {
      const broken = b.breaks(weeks);
      if (!broken) continue;
      return {
        turns: [...b.path.turns],
        trail: [...b.path.trail],
        week: { first: writeDay(broken.week.first), last: writeDay(broken.week.last) },
        rule: ruleIndex(p, broken.index),
        what: broken.rule.what,
      };
    }
    return null;
  };

  return { money: trouble(), rules: brokenRule() };
}
