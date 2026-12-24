/**
 * Letting Rainproof choose, as in `Rainproof/Goals.lean`, `Rainproof/Check/Best.lean` and `App/Compare.lean`.
 *
 * Each goal gives every branch a score, and `bestOf` in `search.ts` finds the choices with the best score by backward
 * induction. In the words of decision processes, it finds an optimal policy. The goals differ in what they optimise:
 *
 * - *safest*: the lowest final money of any branch, so the world is taken to be an opponent;
 * - *richest*: the average of final money and of what the kept wishes are worth, among the policies that never run out;
 * - *freest*: the average hours of paid work and study, among the same policies;
 * - *least-risk*: the chance of running out.
 */

import { Alike, type AlikeAnswer, alikeAnswer } from "./alike.ts";
import type { Branch } from "./branch.ts";
import type { Week } from "./calendar.ts";
import { averageFinal, chanceBroke, finalOn, homeMoney, isBroke, theorems, weeksIn } from "./checks.ts";
import {
  type Rational,
  atMost,
  equal,
  higher,
  isZero,
  less,
  lower,
  minus,
  one,
  opposite,
  over,
  plus,
  times,
  whole,
  zero,
} from "./rational.ts";
import { type Saved, settledOf } from "./saved.ts";
import {
  type Join,
  type Shape,
  type Worth,
  averageOf,
  bestOf,
  branchesOf,
  fill,
  leastOf,
  shapeOf,
  tradesOf,
} from "./search.ts";
import { type Amount, decimalsOf, formatAverage, formatRational } from "./text.ts";
import { type Picks, type Plan, type Settled, type Wish, wayAt } from "./tree.ts";

/** What the user wants most. */
export type Goal = "safest" | "richest" | "freest" | "least-risk";
export const goals: readonly Goal[] = ["safest", "richest", "freest", "least-risk"];

/** How the scores after the outcomes of an event make one. */
export const joinOf = (goal: Goal): Join => (goal === "safest" ? "lowest" : "average");

/** What one branch is worth for a goal. Between choices that are equally good, those that leave more money on average
 * are taken, or those with more free time. */
export function worthOf(goal: Goal, weeks: readonly Week[], wishes: readonly Wish[]): Worth {
  return (b) => {
    if (b.breaks(weeks) !== null) return null;
    const broke = isBroke(b);
    const wealth = whole(b.final + b.wished(weeks, wishes));
    switch (goal) {
      case "richest":
        return broke ? null : { score: wealth, tie: opposite(b.busy) };
      case "least-risk":
        return { score: broke ? opposite(one) : zero, tie: wealth };
      case "safest":
        return { score: whole(b.final), tie: wealth };
      case "freest":
        return broke ? null : { score: opposite(b.busy), tie: wealth };
    }
  };
}

/** The best choices for a goal, keeping what is settled, or `null` if none are allowed. */
export function bestFor(goal: Goal, p: Plan, shape: Shape, wishes: readonly Wish[], settled: Settled): Picks | null {
  const best = bestOf(shape, joinOf(goal), settled, worthOf(goal, weeksIn(p), wishes));
  return best && fill(best.picks, settled);
}

/** The score of some choices for a goal, or `null` if they are not allowed. */
export function scoreOf(goal: Goal, p: Plan, shape: Shape, wishes: readonly Wish[], picks: Picks): Rational | null {
  const worth = worthOf(goal, weeksIn(p), wishes);
  const score = (s: Shape): Rational | null => {
    if (s.kind === "end") return worth(s.branch)?.score ?? null;
    if (s.kind === "choice") return score(wayAt(s.ways, picks(s.id)).shape);
    let all: Rational | null = null;
    for (const way of s.ways) {
      const part = score(way.shape);
      if (part === null) return null;
      const here = joinOf(goal) === "average" ? times(way.share, part) : part;
      if (all === null) all = here;
      else all = joinOf(goal) === "average" ? plus(all, here) : lower(all, here);
    }
    return all;
  };
  return score(shape);
}

/** The best score that any choices have, keeping what is settled. */
export const topScore = (
  goal: Goal,
  p: Plan,
  shape: Shape,
  wishes: readonly Wish[],
  settled: Settled,
): Rational | null => bestOf(shape, joinOf(goal), settled, worthOf(goal, weeksIn(p), wishes))?.score ?? null;

/** What a plan with every choice made gives. */
type Outcome = {
  worst: bigint;
  average: Rational;
  risk: Rational;
  /** Hours of paid work and study in an average week, in hundredths. */
  busy: Rational;
  /** What the kept wishes are worth, on average. */
  wished: Rational;
};

function outcomeOf(p: Plan, shape: Shape, wishes: readonly Wish[], picks: Picks): Outcome {
  const weeks = weeksIn(p);
  const days = whole(BigInt(p.stop - p.start + 1));
  return {
    worst: leastOf(shape, picks, finalOn),
    average: averageFinal(shape, picks),
    risk: chanceBroke(shape, picks),
    busy: over(times(averageOf(shape, picks, (b) => b.busy), whole(7n)), days),
    wished: averageOf(shape, picks, (b) => whole(b.wished(weeks, wishes))),
  };
}

/** The choices that these picks lead to, each with the option taken there. */
export function reachedPicks(shape: Shape, picks: Picks): { choice: number; option: number }[] {
  if (shape.kind === "end") return [];
  if (shape.kind === "event") return shape.ways.flatMap((way) => reachedPicks(way.shape, picks));
  const option = picks(shape.id);
  return [{ choice: shape.id, option }, ...reachedPicks(wayAt(shape.ways, option).shape, picks)];
}

/** What a branch is worth when a chance of running out has a price: its risk and its wealth. */
const riskOf = (weeks: readonly Week[], wishes: readonly Wish[]) => (b: Branch) =>
  b.breaks(weeks) === null
    ? { risk: isBroke(b) ? one : zero, score: whole(b.final + b.wished(weeks, wishes)) }
    : null;

/** The prices that are tried when there are too many trade-offs: none, and then each four times the last. */
const prices: readonly Rational[] = [zero, ...Array.from({ length: 16 }, (_, k) => whole(4n ** BigInt(k + 2)))];

/** The most trade-offs between risk and money that are listed. */
const mostTrades = 60;

/** The highest average when the chance of running out is at most `most`, and a bound that no other choices within the
 * limit pass. `null` means that none are within it. What is found is the best when its score is the bound. */
export function bestWithin(
  p: Plan,
  shape: Shape,
  wishes: readonly Wish[],
  most: Rational,
  settled: Settled,
): { picks: Picks; score: Rational; bound: Rational } | null {
  const weeks = weeksIn(p);
  const safest = bestFor("least-risk", p, shape, wishes, settled);
  if (!safest || less(most, chanceBroke(shape, safest))) return null;
  const worth = riskOf(weeks, wishes);
  const plans: Picks[] = [safest];
  let bound: Rational | null = null;
  const trades = tradesOf(shape, mostTrades, settled, worth);
  if (trades) {
    for (const trade of trades) {
      if (less(most, trade.risk)) continue;
      plans.push(fill(trade.picks, settled));
      bound = bound === null ? trade.score : higher(bound, trade.score);
    }
  } else {
    for (const price of prices) {
      const best = bestOf(shape, "average", settled, (b) => {
        const here = worth(b);
        return here && { score: minus(here.score, times(price, here.risk)), tie: opposite(here.risk) };
      });
      if (!best) continue;
      plans.push(fill(best.picks, settled));
      const here = plus(best.score, times(price, most));
      bound = bound === null ? here : lower(bound, here);
    }
  }
  let found: { picks: Picks; score: Rational } | null = null;
  for (const picks of plans) {
    if (!branchesOf(shape, picks).every((b) => b.breaks(weeks) === null)) continue;
    if (!atMost(chanceBroke(shape, picks), most)) continue;
    const score = averageOf(shape, picks, (b) => whole(b.final + b.wished(weeks, wishes)));
    if (found === null || less(found.score, score)) found = { picks, score };
  }
  return found && bound && { ...found, bound };
}

/** What one way to choose gives, and how much less that is than the best of those that are shown. */
type Chosen = {
  picks: { choice: number; option: number }[];
  neverBroke: boolean;
  worst: string;
  average: Amount;
  chanceBroke: string;
  hours: Amount;
  wished: Amount;
  less: { worst: string; average: Amount; chanceBroke: string; hours: Amount };
};

/** The best way to choose for each goal among the choices that are open, and the best one with a limit on the chance of
 * running out if there is one. While open choices look alike, there is none with a limit, and there are no plans at all
 * if there are too many branches to go through. */
export function compareAnswer(saved: Saved, most: Rational | null, shape: Shape = shapeOf(saved.plan)) {
  const { plan: p, wishes } = saved;
  const settled = settledOf(saved);
  const alike = new Alike(saved, shape);
  const isTied = alike.tied.length > 0;
  const tooMany = alike.work === null;
  const weeks = weeksIn(p);
  const found = (tooMany ? [] : goals).map((goal) => {
    const picks = alike.any
      ? alike.best(joinOf(goal), worthOf(goal, weeks, wishes))
      : bestFor(goal, p, shape, wishes, settled);
    return { goal, chosen: picks && { picks, outcome: outcomeOf(p, shape, wishes, picks) } };
  });
  // What each one gives up is measured against the best of those that are shown.
  const top = found
    .flatMap(({ chosen }) => (chosen ? [chosen.outcome] : []))
    .reduce<Outcome | null>(
      (top, o) =>
        top === null
          ? o
          : {
              worst: top.worst > o.worst ? top.worst : o.worst,
              average: higher(top.average, o.average),
              risk: lower(top.risk, o.risk),
              busy: lower(top.busy, o.busy),
              wished: top.wished,
            },
      null,
    );
  const decimals = decimalsOf(p.home) ?? 2;
  const money = homeMoney(p);
  const write = (picks: Picks, o: Outcome): Chosen => {
    const best = top ?? o;
    return {
      picks: reachedPicks(shape, picks),
      neverBroke: isZero(o.risk),
      worst: money(o.worst),
      average: formatAverage(decimals, o.average),
      chanceBroke: formatRational(o.risk),
      hours: formatAverage(2, o.busy),
      wished: formatAverage(decimals, o.wished),
      less: {
        worst: money(best.worst - o.worst),
        average: formatAverage(decimals, minus(best.average, o.average)),
        chanceBroke: formatRational(minus(o.risk, best.risk)),
        hours: formatAverage(2, minus(o.busy, best.busy)),
      },
    };
  };
  const limited = () => {
    if (most === null || isTied) return null;
    const within = bestWithin(p, shape, wishes, most, settled);
    if (!within) return { found: false as const };
    return {
      found: true as const,
      ...write(within.picks, outcomeOf(p, shape, wishes, within.picks)),
      best: equal(within.score, within.bound),
      score: formatAverage(decimals, within.score),
      bound: formatAverage(decimals, within.bound),
    };
  };
  return {
    alike: alikeAnswer(alike) satisfies AlikeAnswer,
    plans: tooMany
      ? null
      : found.map(({ goal, chosen }) =>
          chosen ? { goal, found: true as const, ...write(chosen.picks, chosen.outcome) } : { goal, found: false as const },
        ),
    limited: limited(),
    theorems: theorems({
      ...(alike.any ? { alike: "alike_best" } : { found: "best_some", none: "best_none" }),
      ...(!isTied && { limited: "bestWithin_some", limitedNone: "bestWithin_none" }),
    }),
  };
}
