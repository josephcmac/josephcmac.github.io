/**
 * Every date in a plan, as in `App/Dates.lean`, for the calendar and the printed summary: each payment, each choice and
 * each event, with the branch on which it happens. The amounts come from `branch.ts`.
 */

import type { Branch } from "./branch.ts";
import { type Day, monthly, writeDay } from "./calendar.ts";
import { moneyIn } from "./checks.ts";
import { itemsAt, pathTrail, type Placed } from "./places.ts";
import { orZero } from "./rational.ts";
import { type Saved, settledOf } from "./saved.ts";
import { type Shape, openEnds } from "./search.ts";
import type { Item, Settled, Turns } from "./tree.ts";

type Kind = "income" | "bill" | "help" | "pay-back" | "loan" | "loan-payment";

/** One payment. The amount is in the currency in which it is made. */
type Dated = { readonly day: Day; readonly kind: Kind; readonly amount: bigint; readonly currency: string };

/** What an item pays along a branch, up to the end of the plan. */
function datesOf(b: Branch, { fact }: Item): Dated[] {
  const all = ((): Dated[] => {
    switch (fact.kind) {
      case "income":
      case "bill":
        return monthly(fact.first, fact.last).map((day) => ({ day, kind: fact.kind, ...fact.money }));
      case "help": {
        const help: Dated = { day: fact.day, kind: "help", ...fact.money };
        return fact.payBack === null ? [help] : [help, { day: fact.payBack, kind: "pay-back", ...fact.money }];
      }
      case "loan": {
        const l = fact.loan;
        const { currency } = l;
        return [
          { day: l.day, kind: "loan", amount: orZero(l.amount - l.setUpFee), currency },
          ...b
            .rows(l)
            .filter((r) => r.paid + r.fee > 0n)
            .map((r): Dated => ({ day: r.day, kind: "loan-payment", amount: r.paid + r.fee, currency })),
        ];
      }
      default:
        return [];
    }
  })();
  return all.filter((x) => x.day <= b.plan.stop && x.amount > 0n);
}

const written = (item: Item, trail: readonly string[], x: Dated) => ({
  day: writeDay(x.day),
  kind: x.kind,
  what: item.what,
  trail,
  amount: moneyIn(x.currency, x.amount),
  currency: x.currency,
});

const keyOf = (x: Dated): string => `${x.day} ${x.kind} ${x.amount} ${x.currency}`;

/** A line of the calendar: when, and what to write. */
type Entry = readonly [Day, object];

/** The payments of one item. Those that every branch after it has are written once, and the others once for each branch
 * that has them. */
function entriesOf(item: Item, here: readonly string[], branches: readonly Branch[]): Entry[] {
  const all = branches.map((b) => {
    const dates = datesOf(b, item);
    return { trail: b.path.trail, dates, keys: new Set(dates.map(keyOf)) };
  });
  const [first, ...rest] = all;
  if (!first) return [];
  const common = first.dates.filter((x) => rest.every((other) => other.keys.has(keyOf(x))));
  const shared = new Set(common.map(keyOf));
  return [
    ...common.map((x): Entry => [x.day, written(item, here, x)]),
    ...all.flatMap(({ trail, dates }) =>
      dates.filter((x) => !shared.has(keyOf(x))).map((x): Entry => [x.day, written(item, trail, x)]),
    ),
  ];
}

type Branching = { readonly kind: "choice" | "event"; readonly id: number; readonly day: Day; readonly turns: Turns };

/** Every choice and event that can be reached: its kind, number, day and turns. */
function branchings(shape: Shape, settled: Settled): Branching[] {
  if (shape.kind === "end") return [];
  const only = shape.kind === "choice" ? settled.get(shape.id) : undefined;
  const { kind, id, day, turns } = shape;
  const after = shape.ways.flatMap((way, n) =>
    only === undefined || only === n ? branchings(way.shape, settled) : [],
  );
  return [{ kind, id, day, turns }, ...after];
}

/** The answer to `dates`: everything with a date that the picks so far can lead to, in order. */
export function datesAnswer(saved: Saved, shape: Shape) {
  const { plan } = saved;
  const settled = settledOf(saved);
  const places = new Map<string, Placed>();
  // The branches that go through each place in the tree, by the turns to it.
  const through = new Map<string, Branch[]>();
  for (const b of openEnds(shape, settled)) {
    const { turns } = b.path;
    for (const placed of itemsAt(plan, turns)) {
      const key = `${placed.place.turns.join()}/${placed.place.item}`;
      if (!places.has(key)) places.set(key, placed);
    }
    for (let n = 0; n <= turns.length; n += 1) {
      const key = turns.slice(0, n).join();
      const found = through.get(key);
      if (found) found.push(b);
      else through.set(key, [b]);
    }
  }
  // The labels up to a place, and not those after it.
  const trail = (turns: Turns) => pathTrail(plan.tree, turns).slice(0, turns.length);
  const decisions = branchings(shape, settled).map(({ kind, id, day, turns }): Entry => [
    day,
    { day: writeDay(day), kind, id, turns, trail: trail(turns) },
  ]);
  const payments = [...places.values()].flatMap(({ place, item }) =>
    entriesOf(item, trail(place.turns), through.get(place.turns.join()) ?? []),
  );
  return { dates: [...decisions, ...payments].sort((a, b) => a[0] - b[0]).map((entry) => entry[1]) };
}
