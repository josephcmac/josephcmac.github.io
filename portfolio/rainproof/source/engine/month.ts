/**
 * Continuing from today, as in `App/Month.lean`, and the answer to the question `month`.
 *
 * Each month the user says what really happened and how much is in the bank. The plan is turned into one that starts
 * today: what is over is left out, and what goes on is carried over. So are this year's income, and the interest that
 * the plan expects so far.
 *
 * This is tested, not proved. A user who has exactly the money that the plan expected sees the same money on every
 * later day, and the same end, on every branch that is still possible, apart from the four cases that the original
 * lists.
 */

import { taxYearStart } from "./bank.ts";
import { Branch, type Change, type Standing, inForce, lowOf, nextOf } from "./branch.ts";
import { type Day, monthLater, monthly, writeDay } from "./calendar.ts";
import { homeMoney } from "./checks.ts";
import { type Loan, type Row, owedOn } from "./loan.ts";
import { type Rational, equal, one, orZero, zero } from "./rational.ts";
import { allItems, fitsSaved, knownRange, loanIds, validPlan } from "./read.ts";
import { InputError, type Saved } from "./saved.ts";
import { type Item, type Plan, type Rule, type Tree, type Turns, choicesOf } from "./tree.ts";
import { writeSaved } from "./write.ts";

/** What the plan says has happened by today, and what can still happen. */
type Past = {
  /** Everything on the way here, with what happens before the next branching point. */
  readonly items: readonly Item[];
  /** The next choice or event and everything after it. */
  readonly next: Tree;
};

/** Follows the turns that were taken. `null` if they do not fit the tree. */
function follow(tree: Tree, turns: Turns): Past | null {
  const items: Item[] = [];
  let here = tree;
  let taken = 0;
  for (;;) {
    if (here.kind === "step") {
      items.push(...here.items);
      here = here.next;
    } else if (taken === turns.length) return { items, next: here };
    else {
      if (here.kind === "stop") return null;
      const way = here.ways[turns[taken]!];
      if (!way) return null;
      here = way.tree;
      taken += 1;
    }
  }
}

/** The tree with only some of its items. */
function keepItems(tree: Tree, keep: (item: Item) => boolean): Tree {
  switch (tree.kind) {
    case "stop":
      return tree;
    case "step":
      return { ...tree, items: tree.items.filter(keep), next: keepItems(tree.next, keep) };
    default:
      return { ...tree, ways: tree.ways.map((way) => ({ ...way, tree: keepItems(way.tree, keep) })) };
  }
}

/** Writes some of the dates of a monthly item as monthly items again. What happens on the 31st happens on the 28th in
 * February, and must not stay there in March. */
function stretches(last: Day, days: readonly Day[]): [first: Day, last: Day][] {
  const found: [Day, Day][] = [];
  for (let n = 0; n < days.length; n += 1) {
    const first = days[n]!;
    const all = monthly(first, last);
    if (all.length === days.length - n && all.every((day, k) => day === days[n + k])) {
      found.push([first, all.length === 1 ? first : last]);
      break;
    }
    found.push([first, first]);
  }
  return found;
}

/** The loan that a loan-rate change or an early repayment is about. */
const about = ({ fact }: Item): number | null =>
  fact.kind === "loan-rate" || fact.kind === "repay-early" ? fact.loan : null;

/** Money that is owed already. The lender keeps the whole amount as a set-up fee, so nothing arrives. */
const owedAlready = (l: Loan, left: bigint): Loan => ({ ...l, amount: left, setUpFee: left });

/** The changes to a loan's rate before today, each with the item that brings it. */
function ratesBefore(b: Branch, today: Day, l: Loan): { item: Item; change: Change<Rational> }[] {
  return b.path.items.flatMap((item) => {
    const { fact } = item;
    if (fact.kind !== "loan-rate" || fact.loan !== l.id || fact.day >= today) return [];
    return [{ item, change: [fact.day, fact.yearly] as const }];
  });
}

/** The rate of a loan on a day, as far as it is known today. */
const rateOn = (b: Branch, today: Day, l: Loan, day: Day): Rational =>
  inForce(ratesBefore(b, today, l).map((r) => r.change), l.yearly, day);

/** Changes the rate of a loan today, if it is not `was` any more. */
function changeToday(b: Branch, today: Day, l: Loan, was: Rational): Item[] {
  const now = rateOn(b, today, l, today - 1);
  const last = ratesBefore(b, today, l).at(-1);
  if (equal(was, now) || !last) return [];
  return [{ ...last.item, fact: { kind: "loan-rate", loan: l.id, day: today, yearly: now } }];
}

/** What goes on of a loan that was taken out before today. `b` is the branch so far, and `later` holds everything that
 * can still happen. */
function carryLoan(b: Branch, today: Day, stop: Day, later: readonly Item[], item: Item, l: Loan): Item[] {
  const rows = b.rows(l);
  const lastBefore = rows.filter((r) => r.day < today).at(-1);
  // The rate that the last instalment was worked out for, and the one that counts now.
  const was = lastBefore ? rateOn(b, today, l, lastBefore.day) : l.yearly;
  const now = rateOn(b, today, l, today - 1);
  const rateMoves = !equal(was, now) || later.some(({ fact }) => fact.kind === "loan-rate" && fact.loan === l.id);
  const moves = rateMoves || later.some((j) => about(j) === l.id);
  const bill = (r: Row): Item[] => {
    const amount = r.paid + r.fee;
    if (amount === 0n) return [];
    const money = { amount, currency: l.currency };
    return [{ ...item, fact: { kind: "bill", first: r.day, last: r.day, money } }];
  };
  const dueToday = rows.find((r) => r.day === today);
  const left = dueToday ? dueToday.left : owedOn(l, rows, today - 1);
  const over = rows.filter((r) => r.day <= today);
  const done = over.length;
  // How many times interest is charged before the month of the first payment.
  let wait = 0;
  while (l.day < monthLater(l.first, -(wait + 1))) wait += 1;
  const waiting = Math.max(0, wait - done);
  const payments = Math.max(0, rows.length - done - waiting);
  const paidLast = over.slice(wait).at(-1)?.paid ?? null;
  const typed = l.typed !== null || rateMoves ? l.typed : paidLast;
  const month = Math.max(0, done - wait);
  const first = monthLater(l.first, month);
  let same = true;
  for (let k = 0; k < payments; k += 1) same &&= monthLater(first, k) === monthLater(l.first, month + k);
  const go = (loan: Loan, amount: bigint): Item[] => [
    { ...item, fact: { kind: "loan", loan: owedAlready(loan, amount) } },
  ];
  const goesOn = (): Item[] => {
    if (left === 0n) return [];
    // The payments are over and something is still owed. It stays owed.
    if (payments === 0) {
      return go({ ...l, day: today, yearly: zero, payments: 1, first: today + 1, typed: 0n }, left);
    }
    const next: Loan = { ...l, day: today, yearly: was, payments, first, typed };
    const r = rows[done];
    if (!r || same || moves || stop < first) return go(next, left);
    if (r.left === 0n) return bill(r);
    const after: Loan = {
      ...next,
      day: first,
      payments: Math.max(0, payments - 1),
      typed: typed ?? r.paid,
      first: monthLater(l.first, month + 1),
    };
    return [...bill(r), ...go(after, r.left)];
  };
  return [...(dueToday ? bill(dueToday) : []), ...goesOn(), ...changeToday(b, today, l, was)];
}

/** What goes on of something that was known before today. `spare` is a number that no loan has. */
function carry(b: Branch, today: Day, stop: Day, later: readonly Item[], spare: number, item: Item): Item[] {
  const { fact } = item;
  switch (fact.kind) {
    case "income":
    case "bill": {
      if (today <= fact.first) return [item];
      const days = monthly(fact.first, fact.last).filter((day) => today <= day);
      return stretches(fact.last, days).map(([first, last]) => ({ ...item, fact: { ...fact, first, last } }));
    }
    case "help": {
      const { day, money, payBack } = fact;
      if (today <= day) return [item];
      if (payBack === null || payBack < today) return [];
      if (payBack <= stop) return [{ ...item, fact: { kind: "bill", first: payBack, last: payBack, money } }];
      const loan: Loan = {
        id: spare,
        day: today,
        currency: money.currency,
        amount: 0n,
        setUpFee: 0n,
        yearly: zero,
        payments: 1,
        first: payBack,
        typed: null,
        earlyFee: zero,
        lateFee: 0n,
      };
      return [{ ...item, fact: { kind: "loan", loan: owedAlready(loan, money.amount) } }];
    }
    case "loan": {
      const l = fact.loan;
      if (today <= l.day) return [item, ...changeToday(b, today, l, l.yearly)];
      return carryLoan(b, today, stop, later, item, l);
    }
    case "loan-rate":
    case "exchange":
    case "bank":
      return today <= fact.day ? [item] : [];
    case "repay-early":
      return today <= fact.day ? [item] : [{ ...item, fact: { ...fact, day: today } }];
    case "time":
      return fact.last < today ? [] : [{ ...item, fact: { ...fact, first: Math.max(fact.first, today) } }];
  }
}

/** What is left of a rule. A limit on help counts what has arrived already. */
function carryRule(b: Branch, today: Day, rule: Rule): Rule | null {
  const { limit } = rule;
  if (limit.kind === "weekly") {
    if (limit.last < today) return null;
    return { ...rule, limit: { ...limit, first: Math.max(limit.first, today) } };
  }
  const had = b.helped(limit.who, { first: b.plan.start, last: today - 1 });
  return { ...rule, limit: { ...limit, most: orZero(limit.most - had) } };
}

/** Where the money stands at the end of the day before `day`. */
function standingBefore(b: Branch, day: Day): Standing {
  const { moments, begin } = b.run;
  let s = begin;
  for (const m of moments) {
    if (m.day >= day) break;
    s = nextOf({ ...m, days: Math.min(m.days, day - m.day) }, s, lowOf(m, s));
  }
  return s;
}

/** The income of today's tax year before today that the tax bands apply to. */
function earnedSoFar(b: Branch, today: Day): bigint {
  const { start, taxYear } = b.plan;
  if (today === start) return taxYear.before;
  if (taxYearStart(taxYear, today) === today) return 0n;
  const first = taxYearStart(taxYear, today - 1);
  return b.path.items
    .flatMap((item) => b.flowsOf(item))
    .reduce((all, f) => (first <= f.day && f.day < today ? all + f.taxed : all), first <= start ? taxYear.before : 0n);
}

/** The branch as far as it has gone. */
const soFar = (p: Plan, items: readonly Item[]): Branch => new Branch(p, { chance: one, items, trail: [], turns: [] });

/** Finds where the user is on `today`, after these turns. */
function pastOf(p: Plan, turns: Turns, today: Day): Past {
  if (today < p.start || p.stop < today) throw new InputError("outside-plan", "today", writeDay(today));
  const past = follow(p.tree, turns);
  if (!past) throw new InputError("unknown-branch", "turns");
  const { next } = past;
  if ((next.kind === "choice" || next.kind === "event") && next.day < today) {
    throw new InputError("not-decided", "turns", writeDay(next.day));
  }
  return past;
}

/** The plan from today on, with this much home money in the bank before anything that is due today. */
function from(s: Saved, past: Past, today: Day, opening: bigint): Saved {
  const p = s.plan;
  const b = soFar(p, past.items);
  const coming = allItems(past.next);
  const later = [
    ...past.items.filter(
      ({ fact }) => (fact.kind === "loan-rate" || fact.kind === "repay-early") && today <= fact.day,
    ),
    ...coming,
  ];
  const spare = loanIds(p.tree).reduce((most, id) => Math.max(most, id), 0) + 1;
  const items = past.items.flatMap((item, n) => carry(b, today, p.stop, later, spare + n, item));
  // A loan that is paid off cannot change any more. Nor can one whose last payment is over and that still has something
  // left: that stays owed, whatever is decided later.
  const over = new Set(
    past.items.flatMap(({ fact }) =>
      fact.kind === "loan" && fact.loan.day < today && b.rows(fact.loan).every((r) => r.day <= today)
        ? [fact.loan.id]
        : [],
    ),
  );
  const ids = [...items, ...coming].flatMap(({ fact }) => (fact.kind === "loan" ? [fact.loan.id] : []));
  const loans = new Set(ids.filter((id) => !over.has(id)));
  const keep = (item: Item): boolean => {
    const id = about(item);
    return id === null || loans.has(id);
  };
  const standing = standingBefore(b, today);
  const bankChanges = past.items.flatMap(({ fact }): Change<Plan["bank"]>[] =>
    fact.kind === "bank" ? [[fact.day, fact.bank]] : [],
  );
  const plan: Plan = {
    ...p,
    start: today,
    opening,
    bank: inForce(bankChanges, p.bank, today - 1),
    costBefore: standing.cost,
    earnedBefore: standing.earned,
    taxYear: { ...p.taxYear, before: earnedSoFar(b, today) },
    accounts: [],
    quotes: p.quotes.map((q) => b.quoteOn(q.currency, today - 1)),
    rules: p.rules.flatMap((rule) => carryRule(b, today, rule) ?? []),
    tree: { kind: "step", items: items.filter(keep), next: keepItems(past.next, keep) },
  };
  const choices = new Set(choicesOf(plan.tree));
  const saved: Saved = {
    name: s.name,
    plan,
    picks: s.picks.filter(([id]) => choices.has(id)),
    wishes: s.wishes.flatMap((w) => {
      const rule = carryRule(b, today, w.rule);
      return rule ? [{ ...w, rule }] : [];
    }),
    ranges: s.ranges.filter((r) => knownRange(plan, r) && (r.rate.kind !== "loan" || loans.has(r.rate.loan))),
    // Choices that are over leave their group. A group needs at least two.
    alike: s.alike.map((group) => group.filter((id) => choices.has(id))).filter((group) => group.length > 1),
  };
  if (validPlan(saved.plan) && fitsSaved(saved)) return saved;
  throw new InputError("does-not-fit", "plan");
}

/** What the plan expected for today and, if the user says how much there is, the plan from today on. */
export function monthAnswer(saved: Saved, turns: Turns, today: Day, opening: bigint | null) {
  const past = pastOf(saved.plan, turns, today);
  const expected = homeMoney(saved.plan)(standingBefore(soFar(saved.plan, past.items), today).balance);
  const next: unknown = opening === null ? null : JSON.parse(writeSaved(from(saved, past, today, opening)));
  return { expected, saved: next };
}
