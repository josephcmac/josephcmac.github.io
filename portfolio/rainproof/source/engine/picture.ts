/**
 * What the page draws, as in `App/Picture.lean` and `Rainproof/Check/Chart.lean`: the end of every branch, the marks on
 * the tree, the chart with its random runs, and the answer to the question `line`.
 *
 * The answers for one branch come from the same functions as the checks. The rest only puts them in the right place. A
 * part of the tree is named by its turns: the option or outcome taken at each branching point. The random runs are the
 * ones that Lean draws, number for number, so that both pictures are the same.
 */

import type { Alike } from "./alike.ts";
import type { Branch, Point } from "./branch.ts";
import { homeMoney } from "./checks.ts";
import { type Day, writeDay } from "./calendar.ts";
import { type Rational, one, quotient, ratio, times, total } from "./rational.ts";
import type { Saved } from "./saved.ts";
import { type Shape, openChoices, openEnds } from "./search.ts";
import { type Plan, type Settled, type Tree, type Turns } from "./tree.ts";

type Write = (amount: bigint) => string;

/** A point as it is written. */
const pointsOut = (money: Write, points: readonly Point[]) =>
  points.map((p) => ({ day: writeDay(p.day), least: money(p.least), most: money(p.most) }));

const failureOut = (money: Write, b: Branch) => {
  const short = b.firstShort;
  return short && { day: writeDay(short.day), short: money(short.short) };
};

/* The tree. */

/** What is known of some part of the tree. */
type Seen = {
  /** The money lasts from here on, whatever the world picks, with the right open choices. */
  readonly lasts: boolean;
  /** It does so whatever the user picks at the choices that are tied to others. */
  readonly sure: boolean;
};

/** Looks at the whole tree. It gives the end of every branch, and after every option and outcome whether the money
 * lasts. There is no mark where that depends on a choice that looks like another one: what is right there may be wrong
 * at the other one, and the user cannot tell which of them it is. */
function seen(shape: Shape, settled: Settled, alike: Alike, money: Write) {
  const ends: {
    turns: Turns;
    reachable: boolean;
    final: string;
    failure: { day: string; short: string } | null;
  }[] = [];
  // A mark that is not known is left out at the end.
  const marks: { turns: Turns; lasts: boolean | null }[] = [];
  // The open choices that look like another one, among those that the user can still come to and among all of them.
  const tied = new Set(alike.tied);
  const anywhere = new Set(alike.tiedAnywhere);
  const look = (s: Shape, open: boolean): Seen => {
    if (s.kind === "end") {
      const b = s.branch;
      ends.push({ turns: b.path.turns, reachable: open, final: money(b.final), failure: failureOut(money, b) });
      const lasts = b.firstShort === null;
      return { lasts, sure: lasts };
    }
    const picked = s.kind === "choice" ? settled.get(s.id) : undefined;
    const isTied = s.kind === "choice" && (open ? tied : anywhere).has(s.id);
    const parts = s.ways.map((way, n) => {
      const turns = [...s.turns, n];
      // The mark comes before those inside, so its place is kept until it is known.
      const at = marks.push({ turns, lasts: null }) - 1;
      const here = look(way.shape, open && (picked === undefined || picked === n));
      if (here.lasts === here.sure) marks[at] = { turns, lasts: here.lasts };
      return here;
    });
    if (s.kind === "event") return { lasts: parts.every((p) => p.lasts), sure: parts.every((p) => p.sure) };
    if (picked !== undefined) return parts[picked] ?? { lasts: true, sure: true };
    return {
      lasts: parts.some((p) => p.lasts),
      sure: isTied ? parts.every((p) => p.sure) : parts.some((p) => p.sure),
    };
  };
  look(shape, true);
  return { ends, marks: marks.flatMap(({ turns, lasts }) => (lasts === null ? [] : [{ turns, lasts }])) };
}

/* The band. */

/** Leaves out points that change nothing. */
function withoutRepeats(points: readonly Point[]): Point[] {
  const kept: Point[] = [];
  for (const p of points) {
    const last = kept.at(-1);
    if (!last || last.least !== p.least || last.most !== p.most) kept.push(p);
  }
  return kept;
}

/** Two lists of points as one, with the least and the most of both. */
function overlay(xs: readonly Point[], ys: readonly Point[]): Point[] {
  const found: Point[] = [];
  let x = xs[0]!;
  let y = ys[0]!;
  const both = (day: Day) => {
    found.push({ day, least: x.least < y.least ? x.least : y.least, most: x.most > y.most ? x.most : y.most });
  };
  both(x.day);
  let i = 1;
  let j = 1;
  while (i < xs.length || j < ys.length) {
    const a = xs[i];
    const b = ys[j];
    const day = a && (!b || a.day <= b.day) ? a.day : b!.day;
    if (a?.day === day) {
      x = a;
      i += 1;
    }
    if (b?.day === day) {
      y = b;
      j += 1;
    }
    both(day);
  }
  return found;
}

/** The band from the least to the most money that any of these lines has on each day. */
function band(lines: readonly (readonly Point[])[]): Point[] {
  let all: readonly Point[] = [];
  for (const line of lines) {
    if (all.length === 0) all = line;
    else if (line.length > 0) all = overlay(all, line);
  }
  return withoutRepeats(all);
}

/* Random runs.

The chart shows how likely each amount is by drawing many runs of the plan over each other. In a run the world picks
each outcome with the chance that the user gave it. A choice that is still open takes each of its options equally often,
because nobody said which is more likely. No check uses these. */

/** How many values Lean's standard generator has. */
const range = 2147483562;

/** Lean's `mkStdGen` and `stdNext`: two small generators whose difference is the number. Every product stays far below
 * 2^53, so a `number` is exact. */
function stdGen(seed: number): () => number {
  let s1 = (seed % range) + 1;
  let s2 = (Math.floor(seed / range) % 2147483398) + 1;
  return () => {
    const k = Math.floor(s1 / 53668);
    s1 = 40014 * (s1 - k * 53668) - k * 12211;
    if (s1 < 0) s1 += 2147483563;
    const l = Math.floor(s2 / 52774);
    s2 = 40692 * (s2 - l * 52774) - l * 3791;
    if (s2 < 0) s2 += 2147483399;
    const z = s1 - s2;
    return z < 1 ? z + range : z % range;
  };
}

/** Lean's `randNat g 0 (count - 1)`. It draws until it has a thousand times as many values as it needs. Weights have no
 * limit that matters here, so this counts in `bigint`. */
function randBelow(next: () => number, count: bigint): bigint {
  let wanted = count * 1000n;
  let value = 0n;
  while (wanted > 0n) {
    const x = next();
    value = value * BigInt(range) + BigInt(x > 0 ? x - 1 : 0);
    wanted = wanted / BigInt(range) - 1n;
  }
  return value % count;
}

/** How many runs the chart draws. */
const runCount = 500;

/** The order of Lean's lists of numbers. */
function inTurnOrder(a: Turns, b: Turns): number {
  for (let n = 0; n < a.length && n < b.length; n += 1) {
    if (a[n] !== b[n]) return a[n]! - b[n]!;
  }
  return a.length - b.length;
}

/** The ends of 500 random runs, each with how often it came up. The same plan always gives the same runs, so that the
 * picture changes only when the plan does. */
function randomRuns(shape: Shape, settled: Settled): { branch: Branch; times: number }[] {
  const next = stdGen(2028);
  const found = new Map<Branch, number>();
  for (let run = 0; run < runCount; run += 1) {
    let s = shape;
    while (s.kind !== "end") {
      let n: number;
      if (s.kind === "choice") n = settled.get(s.id) ?? Number(randBelow(next, BigInt(s.ways.length)));
      else {
        let r = randBelow(next, s.ways.reduce((all, way) => all + way.weight, 0n));
        for (n = 0; n < s.ways.length - 1 && r >= s.ways[n]!.weight; n += 1) r -= s.ways[n]!.weight;
      }
      s = s.ways[Math.min(n, s.ways.length - 1)]!.shape;
    }
    found.set(s.branch, (found.get(s.branch) ?? 0) + 1);
  }
  return [...found]
    .map(([branch, times]) => ({ branch, times }))
    .sort((a, b) => inTurnOrder(a.branch.path.turns, b.branch.path.turns));
}

/* The average. */

/** Every end that the picks so far can lead to, with its exact chance. A choice that is still open takes each option
 * with the same chance, as in the random runs. */
function shares(shape: Shape, settled: Settled): { branch: Branch; chance: Rational }[] {
  const found: { branch: Branch; chance: Rational }[] = [];
  const walk = (s: Shape, chance: Rational): void => {
    if (s.kind === "end") {
      found.push({ branch: s.branch, chance });
      return;
    }
    if (s.kind === "event") {
      for (const way of s.ways) if (way.weight !== 0n) walk(way.shape, times(chance, way.share));
      return;
    }
    const k = settled.get(s.id);
    if (k !== undefined) {
      const way = s.ways[k];
      if (way) walk(way.shape, chance);
      return;
    }
    const each = times(chance, ratio(1n, BigInt(s.ways.length)));
    for (const way of s.ways) walk(way.shape, each);
  };
  walk(shape, one);
  return found;
}

/** The average of the least money on each day, weighted by chance and rounded down to the cent. It adds up how much
 * each branch changes on a day, so that it goes through every branch once. The chances are first brought to one
 * denominator, so that the adding is in whole numbers. */
function averagePoints(lines: readonly { points: readonly Point[]; chance: Rational }[]): Point[] {
  let den = 1n;
  for (const { chance } of lines) den *= ratio(den, chance.den).den;
  const changes = new Map<Day, bigint>();
  for (const { points, chance } of lines) {
    const weight = chance.num * (den / chance.den);
    let before = 0n;
    for (const q of points) {
      if (q.least !== before) changes.set(q.day, (changes.get(q.day) ?? 0n) + weight * (q.least - before));
      before = q.least;
    }
  }
  let sum = 0n;
  const points = [...changes]
    .sort((a, b) => a[0] - b[0])
    .map(([day, change]) => {
      sum += change;
      const average = quotient(sum, den);
      return { day, least: average, most: average };
    });
  return withoutRepeats(points);
}

/* The middle of the runs, and the interval around the average.

The bootstrap: from the random runs, draw as many again, with repeats, and take their average. Do so many times. The
middle 95% of those averages is the interval on each day. It says how well this number of runs fixes the average, and
not how far the user's money can be from it. */

/** One line of the random runs, and how often it came up. */
type Line = { readonly points: readonly Point[]; readonly times: number };

/** How often the runs are drawn again. */
const bootstrapCount = 1000;

/** How many runs or averages are left out at each end: 2.5% of them. */
const runTail = Math.floor(runCount / 40);
const drawTail = bootstrapCount / 40;

/** Which run each draw takes: `bootstrapCount` times `runCount` numbers of a fixed sequence that looks random
 * (SplitMix64 from 2028), each as its rest by `runCount`. It does not depend on the plan, so it is worked out once.
 *
 * A 64-bit number is held as two halves of 32 bits, because `bigint` is too slow for half a million of them. */
let drawn: Uint16Array | null = null;

/** The upper half of the 64-bit product of two 32-bit numbers. No step passes 2^53, so each is exact. */
function upperHalf(a: number, b: number): number {
  const a0 = a & 0xffff;
  const a1 = a >>> 16;
  const b0 = b & 0xffff;
  const b1 = b >>> 16;
  const middle = a1 * b0 + Math.floor((a0 * b0) / 0x10000);
  const other = a0 * b1 + (middle % 0x10000);
  return (a1 * b1 + Math.floor(middle / 0x10000) + Math.floor(other / 0x10000)) >>> 0;
}

function sequence(): Uint16Array {
  if (drawn) return drawn;
  drawn = new Uint16Array(bootstrapCount * runCount);
  let high = 0;
  let low = 2028;
  const shift = 0x1_0000_0000 % runCount;
  for (let n = 0; n < drawn.length; n += 1) {
    // state += 0x9E3779B97F4A7C15
    const added = low + 0x7f4a7c15;
    low = added >>> 0;
    high = (high + 0x9e3779b9 + (added > 0xffffffff ? 1 : 0)) >>> 0;
    // z = (state ^ (state >>> 30)) * 0xBF58476D1CE4E5B9
    let l = (low ^ ((low >>> 30) | (high << 2))) >>> 0;
    let h = (high ^ (high >>> 30)) >>> 0;
    let zl = Math.imul(l, 0x1ce4e5b9) >>> 0;
    let zh = (upperHalf(l, 0x1ce4e5b9) + Math.imul(l, 0xbf58476d) + Math.imul(h, 0x1ce4e5b9)) >>> 0;
    // z = (z ^ (z >>> 27)) * 0x94D049BB133111EB
    l = (zl ^ ((zl >>> 27) | (zh << 5))) >>> 0;
    h = (zh ^ (zh >>> 27)) >>> 0;
    zl = Math.imul(l, 0x133111eb) >>> 0;
    zh = (upperHalf(l, 0x133111eb) + Math.imul(l, 0x94d049bb) + Math.imul(h, 0x133111eb)) >>> 0;
    // z ^ (z >>> 31)
    l = (zl ^ ((zl >>> 31) | (zh << 1))) >>> 0;
    h = (zh ^ (zh >>> 31)) >>> 0;
    drawn[n] = ((h % runCount) * shift + (l % runCount)) % runCount;
  }
  return drawn;
}

/** The days on which some line has a point, in order, and what changes on each: which line, and its new amount. A line
 * has nothing before its first point. */
function changesOf(lines: readonly Line[]) {
  const days = [...new Set(lines.flatMap(({ points }) => points.map((p) => p.day)))].sort((a, b) => a - b);
  const at = new Map(days.map((day, n) => [day, n]));
  const changes: { line: number; value: bigint; before: bigint }[][] = days.map(() => []);
  let largest = 0n;
  lines.forEach(({ points }, line) => {
    let before = 0n;
    for (const { day, least } of points) {
      changes[at.get(day)!]!.push({ line, value: least, before });
      before = least;
      const size = least < 0n ? -least : least;
      if (size > largest) largest = size;
    }
  });
  // A sum over all runs, and each step towards it, is at most `2 * runCount` times the largest amount. Below 2^53, a
  // `number` holds every one of them exactly.
  const small = largest * BigInt(2 * runCount) <= BigInt(Number.MAX_SAFE_INTEGER);
  return { days, changes, small };
}

/** Where the money is in the middle 95% of the runs, on each day by itself. At most 2.5% of the runs are below it, and
 * at most 2.5% above. */
function middleRuns(lines: readonly Line[]): Point[] {
  const { days, changes, small } = changesOf(lines);
  // The runs of one line are next to each other.
  const firsts: number[] = [];
  lines.reduce((n, line) => (firsts.push(n), n + line.times), 0);
  const count = total(lines.map((line) => BigInt(line.times)));
  const fast = small ? new Float64Array(Number(count)) : null;
  const slow: bigint[] = fast ? [] : new Array<bigint>(Number(count)).fill(0n);
  const sorted = new Float64Array(fast?.length ?? 0);
  return withoutRepeats(
    days.map((day, n) => {
      for (const { line, value } of changes[n]!) {
        const first = firsts[line]!;
        if (fast) fast.fill(Number(value), first, first + lines[line]!.times);
        else slow.fill(value, first, first + lines[line]!.times);
      }
      if (fast) {
        sorted.set(fast);
        sorted.sort();
        return { day, least: BigInt(sorted[runTail]!), most: BigInt(sorted[sorted.length - 1 - runTail]!) };
      }
      const all = [...slow].sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
      return { day, least: all[runTail]!, most: all[all.length - 1 - runTail]! };
    }),
  );
}

/** The 95% interval of the average on each day. */
function bootstrap(lines: readonly Line[]): Point[] {
  const { days, changes, small } = changesOf(lines);
  // How often each draw takes each line. The draws of one line are next to each other, as the sums go through them.
  const follows = lines.flatMap((line, n) => new Array<number>(line.times).fill(n));
  const count = follows.length;
  const width = lines.length;
  const taken = new Uint16Array(bootstrapCount * width);
  const picked = sequence();
  for (let draw = 0, k = 0; draw < bootstrapCount; draw += 1) {
    for (let run = 0; run < count; run += 1, k += 1) {
      const cell = follows[picked[k]!]! * bootstrapCount + draw;
      taken[cell] = taken[cell]! + 1;
    }
  }
  const whole = BigInt(count);
  // The sum of each draw on the day. From one day to the next, only the lines that change are added.
  const fast = small ? new Float64Array(bootstrapCount) : null;
  const slow: bigint[] = fast ? [] : new Array<bigint>(bootstrapCount).fill(0n);
  const sorted = new Float64Array(fast ? bootstrapCount : 0);
  return withoutRepeats(
    days.map((day, n) => {
      for (const { line, value, before } of changes[n]!) {
        if (fast) {
          const change = Number(value - before);
          for (let draw = 0, k = line * bootstrapCount; draw < bootstrapCount; draw += 1, k += 1) {
            fast[draw] = fast[draw]! + taken[k]! * change;
          }
        } else {
          for (let draw = 0, k = line * bootstrapCount; draw < bootstrapCount; draw += 1, k += 1) {
            slow[draw] = slow[draw]! + BigInt(taken[k]!) * (value - before);
          }
        }
      }
      let low: bigint;
      let high: bigint;
      if (fast) {
        sorted.set(fast);
        sorted.sort();
        low = BigInt(sorted[drawTail]!);
        high = BigInt(sorted[bootstrapCount - 1 - drawTail]!);
      } else {
        const all = [...slow].sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
        low = all[drawTail]!;
        high = all[bootstrapCount - 1 - drawTail]!;
      }
      // Rounded away from the middle, to the cent.
      return { day, least: quotient(low, whole), most: -quotient(-high, whole) };
    }),
  );
}

/* The answers. */

/** What the picture adds to the answer of `check`, for a plan and the picks so far. */
export function pictureAnswer(saved: Saved, shape: Shape, alike: Alike) {
  const p = saved.plan;
  const { settled } = alike;
  const money = homeMoney(p);
  const kept = new Map<Branch, Point[]>();
  const pointsOf = (b: Branch): Point[] => {
    let points = kept.get(b);
    if (!points) kept.set(b, (points = b.points));
    return points;
  };
  const { ends, marks } = seen(shape, settled, alike, money);
  const runs = randomRuns(shape, settled).map(({ branch, times }) => ({
    points: withoutRepeats(pointsOf(branch).map(({ day, least }) => ({ day, least, most: least }))),
    times,
  }));
  // Of the open choices on the earliest day, the first from the left.
  const next = openChoices(shape, settled).reduce<{ id: number; day: Day; turns: Turns } | null>(
    (best, c) => (best === null || c.day < best.day ? c : best),
    null,
  );
  return {
    floor: money(p.floor),
    ends,
    marks,
    band: pointsOut(money, band(openEnds(shape, settled).map(pointsOf))),
    runs: runs.map(({ points, times }) => ({ times, points: pointsOut(money, points) })),
    middle: pointsOut(money, middleRuns(runs)),
    interval: pointsOut(money, bootstrap(runs)),
    averageLine: pointsOut(
      money,
      averagePoints(shares(shape, settled).map(({ branch, chance }) => ({ points: pointsOf(branch), chance }))),
    ),
    next: next && { id: next.id, day: writeDay(next.day), turns: next.turns },
  };
}

/** Whether some turns lead exactly to the end of a branch. */
export function reaches(tree: Tree, turns: Turns): boolean {
  let here = tree;
  let taken = 0;
  while (here.kind !== "stop") {
    if (here.kind === "step") here = here.next;
    else {
      const way = taken < turns.length ? here.ways[turns[taken]!] : undefined;
      if (!way) return false;
      here = way.tree;
      taken += 1;
    }
  }
  return taken === turns.length;
}

/** The answer to `line`: how the money of one branch changes, and how it ends. The turns must reach an end. */
export function lineAnswer(plan: Plan, shape: Shape, turns: Turns) {
  const money = homeMoney(plan);
  let s = shape;
  for (let n = 0; s.kind !== "end"; n += 1) s = s.ways[Math.min(turns[n] ?? 0, s.ways.length - 1)]!.shape;
  const b = s.branch;
  return {
    turns,
    trail: b.path.trail,
    points: pointsOut(money, b.points),
    final: money(b.final),
    failure: failureOut(money, b),
  };
}
