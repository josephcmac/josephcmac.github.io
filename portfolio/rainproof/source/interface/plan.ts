/** The plan as the browser edits it. Everything here moves text around: amounts, rates and dates
 * stay exactly as typed, and Lean says what they mean. Every function returns a changed copy. */

export type Item = { kind: string; what: string; [field: string]: string | number | boolean };

/** A stretch of time: what happens in it, and what comes after it. */
export type Stretch = { kind: "step"; items: Item[]; next: Next };

export type Option = { label: string; tree: Stretch };
export type Outcome = { label: string; weight: number; tree: Stretch };
export type Choice = { kind: "choice"; id: number; day: string; what: string; options: Option[] };
export type Event = { kind: "event"; id: number; day: string; what: string; outcomes: Outcome[] };
export type Next = { kind: "stop" } | Choice | Event;

export type Quote = {
  currency: string;
  units: string;
  feePercent: string;
  source?: string;
  sourceDay?: string;
};
export type Account = { amount: string; currency: string };
/** What the bank does with the balance. A field that is left out is nothing. The last two come from the
 * monthly update: interest from before the plan that is not charged or paid yet. */
export type Bank = {
  overdraft?: string;
  overdraftPercent?: string;
  savingsAbove?: string;
  savingsPercent?: string;
  costBefore?: string;
  earnedBefore?: string;
};
export type Band = { above: string; percent: string };
/** The day on which the user's tax year starts, its bands and the income of this year so far. */
export type TaxYear = { month: number; day: number; before?: string; bands: Band[] };
/** A wish has the field `worth` as well. */
export type Rule = { kind: string; what: string; [field: string]: string | boolean };

export type Plan = {
  start: string;
  stop: string;
  home: string;
  opening: string;
  /** Empty for the smallest amount that there is. */
  floor: string;
  accounts: Account[];
  quotes: Quote[];
  bank?: Bank;
  taxYear?: TaxYear;
  rules: Rule[];
  tree: Stretch;
};

/** The option picked at each choice, by the number of the choice. One without a pick is open. */
export type Picks = Record<number, number>;

/** A rule that may be broken, with what keeping it is worth. */
export type Wish = Rule & { worth: string };

/** A rate that may turn out differently. Its two ends are written as the rate itself is. */
export type Range = { low: string; high: string } & (
  | { rate: "exchange"; currency: string }
  | { rate: "loan"; loan: number }
);

/** Everything that undo and redo step through, and everything that is saved. */
export type Work = {
  name: string;
  plan: Plan;
  picks: Picks;
  wishes: Wish[];
  ranges: Range[];
  /** Groups of choices that the user cannot tell apart, by their numbers. The functions here keep their days, their
   * options and their picks the same. */
  alike: number[][];
  /** While the end of the plan is changed: the end and the tree before that, and the tree as it is now. Not saved. */
  ends?: { stop: string; tree: Stretch; now: Stretch };
};

export const newWork = (plan: Plan, name = ""): Work => ({
  name,
  plan,
  picks: {},
  wishes: [],
  ranges: [],
  alike: [],
});

/** Where a stretch is: the option or outcome taken at each branching point before it. */
export type Turns = number[];

export const key = (turns: Turns): string => turns.join(".");
export const startsWith = (turns: Turns, first: Turns): boolean =>
  first.every((turn, n) => turns[n] === turn);

const stop: Next = { kind: "stop" };
const empty = (): Stretch => ({ kind: "step", items: [], next: stop });

/** The options of a choice, or the outcomes of an event. */
export function branchesOf(next: Next): (Option | Outcome)[] {
  if (next.kind === "choice") return next.options;
  if (next.kind === "event") return next.outcomes;
  return [];
}

function withBranches(next: Next, branches: (Option | Outcome)[]): Next {
  if (next.kind === "choice") {
    return { ...next, options: branches.map(({ label, tree }) => ({ label, tree })) };
  }
  if (next.kind === "event") {
    const outcomes = branches.map((b) => ({ weight: 1, ...b }));
    return { ...next, outcomes };
  }
  return next;
}

/* ---------- Finding and changing a part of the tree ---------- */

export function stretchAt(tree: Stretch, turns: Turns): Stretch | null {
  let here: Stretch | undefined = tree;
  for (const turn of turns) here = here && branchesOf(here.next)[turn]?.tree;
  return here ?? null;
}

/** The option or outcome that leads to a stretch. The first stretch has none. */
export function branchAt(tree: Stretch, turns: Turns): Option | Outcome | null {
  const before = stretchAt(tree, turns.slice(0, -1));
  const last = turns.at(-1);
  return (before && last !== undefined && branchesOf(before.next)[last]) || null;
}

/** The names of the options and outcomes that lead to a stretch. */
export const labelsTo = (tree: Stretch, turns: Turns): string[] =>
  turns.map((_, n) => branchAt(tree, turns.slice(0, n + 1))?.label ?? "");

export function changeStretch(
  tree: Stretch,
  turns: Turns,
  change: (stretch: Stretch) => Stretch,
): Stretch {
  const [turn, ...rest] = turns;
  if (turn === undefined) return change(tree);
  const branches = branchesOf(tree.next).map((b, n) =>
    n === turn ? { ...b, tree: changeStretch(b.tree, rest, change) } : b,
  );
  return { ...tree, next: withBranches(tree.next, branches) };
}

const inPlan = (work: Work, turns: Turns, change: (stretch: Stretch) => Stretch): Work => ({
  ...work,
  plan: { ...work.plan, tree: changeStretch(work.plan.tree, turns, change) },
});

/** Calls `visit` for every stretch, in order. */
export function everyStretch(
  tree: Stretch,
  visit: (stretch: Stretch, turns: Turns) => void,
  turns: Turns = [],
): void {
  visit(tree, turns);
  branchesOf(tree.next).forEach((b, n) => everyStretch(b.tree, visit, [...turns, n]));
}

/* ---------- Choices that look alike ---------- */

/** A choice, and the stretch that it ends. */
export type Found = { choice: Choice; turns: Turns };

/** Every choice, in order. */
export function choicesOf(tree: Stretch): Found[] {
  const found: Found[] = [];
  everyStretch(tree, ({ next }, turns) => {
    if (next.kind === "choice") found.push({ choice: next, turns });
  });
  return found;
}

/** The numbers of the choices that look like this one, with its own. */
export const groupOf = ({ alike }: Pick<Work, "alike">, choice: number): number[] =>
  alike.find((group) => group.includes(choice)) ?? [choice];

/** The choices that look like this one, with itself. */
const groupIn = (work: Work, choice: number): Found[] => {
  const group = groupOf(work, choice);
  return choicesOf(work.plan.tree).filter((found) => group.includes(found.choice.id));
};

/** The name of a choice, or the names of all that look like it. */
export const nameOf = (work: Work, { id, what }: Choice): string => {
  if (groupOf(work, id).length < 2) return what;
  const names = groupIn(work, id).map((found) => found.choice.what);
  return [...new Set(names)].filter(Boolean).join(" / ");
};

/** What the user sees of a choice. */
const faceOf = ({ day, options }: Choice): string => JSON.stringify([day, options.map((o) => o.label)]);

const isOnOneWay = (a: Turns, b: Turns): boolean => startsWith(a, b) || startsWith(b, a);

/** Whether two ways part at an event. The user may not know yet what happened, but knows what they chose. */
function partAtEvent(tree: Stretch, a: Turns, b: Turns): boolean {
  const n = a.findIndex((turn, k) => b[k] !== turn);
  return stretchAt(tree, a.slice(0, n))?.next.kind === "event";
}

/** The choices on other branches than this one. */
export const choicesElsewhere = ({ plan }: Work, turns: Turns): Found[] =>
  choicesOf(plan.tree).filter((found) => !isOnOneWay(found.turns, turns));

/** The other choices that look like this one or that could. Those have the same day and the same options, and lie on
 * branches that part at an event. No way through the tree may meet two that look alike. */
export function couldBeAlike(work: Work, choice: number): Found[] {
  const all = choicesOf(work.plan.tree);
  const group = groupOf(work, choice);
  const own = all.filter((found) => group.includes(found.choice.id));
  const here = own.find((found) => found.choice.id === choice);
  if (!here) return [];
  const face = faceOf(here.choice);
  return all.filter(({ choice: other, turns }) => {
    if (other.id === choice) return false;
    if (group.includes(other.id)) return true;
    if (faceOf(other) !== face || !partAtEvent(work.plan.tree, here.turns, turns)) return false;
    const theirs = groupOf(work, other.id);
    return !all.some(
      (found) =>
        theirs.includes(found.choice.id) && own.some((mine) => isOnOneWay(mine.turns, found.turns)),
    );
  });
}

/** Says that two choices look alike, or that the other one does not any more. What is picked at the first one then
 * counts at every choice that looks like it. */
export function setAlike(work: Work, choice: number, other: number, there: boolean): Work {
  const own = groupOf(work, choice);
  if (!there) {
    const left = own.filter((id) => id !== other);
    const alike = work.alike.map((group) => (group === own ? left : group));
    return { ...work, alike: alike.filter((group) => group.length > 1) };
  }
  const both = [...new Set([...own, ...groupOf(work, other)])];
  // The group keeps its place among the others.
  const place = work.alike.findIndex((group) => group.includes(choice) || group.includes(other));
  const alike = work.alike.flatMap((group, n) =>
    n === place ? [both] : group.some((id) => both.includes(id)) ? [] : [group],
  );
  return pick({ ...work, alike: place < 0 ? [...alike, both] : alike }, choice, work.picks[choice] ?? null);
}

/** Changes a stretch. If it ends with a choice that looks like others, the same change is made where those are. */
const whereAlike = (
  work: Work,
  turns: Turns,
  change: (work: Work, turns: Turns) => Work,
): Work => {
  const next = stretchAt(work.plan.tree, turns)?.next;
  const group = next?.kind === "choice" ? groupIn(work, next.id) : [];
  const places = group.length > 1 ? group.map((found) => found.turns) : [turns];
  return places.reduce(change, work);
};

/** A letter for the group of a choice that looks like others, and nothing for any other choice. It is empty if the
 * plan has only one group. */
export function groupName({ alike }: Pick<Work, "alike">, choice: number): string | null {
  const n = alike.findIndex((group) => group.includes(choice));
  if (n < 0) return null;
  return alike.length === 1 ? "" : String.fromCharCode(65 + (n % 26)).repeat(Math.floor(n / 26) + 1);
}

/** What the user knows of the way to a choice. If they cannot tell it from others, that is the way to all of those
 * that they can still come to, as far as it is the same. */
export function knownTurns(work: Work, choice: number, turns: Turns): Turns {
  if (groupOf(work, choice).length < 2) return turns;
  const others = groupIn(work, choice).filter((found) => isReached(work, found.turns));
  const same = turns.findIndex((turn, n) => others.some((found) => found.turns[n] !== turn));
  return same < 0 ? turns : turns.slice(0, same);
}

/** Whether a stretch ends with an event, and choices look alike that come after different outcomes of it. The user
 * does not know yet what happened when they make them. */
export function isHidden(work: Work, turns: Turns): boolean {
  if (work.alike.length === 0 || stretchAt(work.plan.tree, turns)?.next.kind !== "event") return false;
  const after = choicesOf(work.plan.tree).filter(
    (found) => found.turns.length > turns.length && startsWith(found.turns, turns),
  );
  return work.alike.some((group) => {
    const outcomes = after.filter((found) => group.includes(found.choice.id));
    return new Set(outcomes.map((found) => found.turns[turns.length])).size > 1;
  });
}

/** Leaves out every choice that looks like an earlier one in the list. */
export const oncePerLook = <T>(work: Work, list: T[], idOf: (entry: T) => number | null): T[] => {
  const seen = new Set<number>();
  return list.filter((entry) => {
    const id = idOf(entry);
    if (id === null) return true;
    if (seen.has(id)) return false;
    for (const other of groupOf(work, id)) seen.add(other);
    return true;
  });
};

/* ---------- Days and loans ---------- */

/** The day of the last branching point before a stretch, or the first day of the plan. */
export function sinceDay(plan: Plan, turns: Turns): string {
  const next = turns.length > 0 && stretchAt(plan.tree, turns.slice(0, -1))?.next;
  return next && next.kind !== "stop" ? next.day : plan.start;
}

/** The loans that have been taken out by the end of a stretch. */
export function loansAt(plan: Plan, turns: Turns): Item[] {
  return Array.from({ length: turns.length + 1 }, (_, n) => n).flatMap(
    (n) => stretchAt(plan.tree, turns.slice(0, n))?.items.filter((i) => i.kind === "loan") ?? [],
  );
}

/** Whether a loan is a debt that the user has already: its lender keeps all of the money. */
export const isOwed = (item: Item): boolean =>
  item.kind === "loan" && item.setUpFee !== undefined && item.setUpFee === item.amount;

/** A plan with no item in any of its stretches. Choices and events may be there, with nothing in them. */
export function isEmpty(plan: Plan): boolean {
  let none = true;
  everyStretch(plan.tree, ({ items }) => {
    if (items.length > 0) none = false;
  });
  return none;
}

/** Whether anything can happen or be chosen somewhere in the tree. */
export function hasBranches(tree: Stretch): boolean {
  let found = false;
  everyStretch(tree, ({ next }) => {
    if (next.kind !== "stop") found = true;
  });
  return found;
}

/** Whether the least to keep, as the engine writes it with all its decimals, is the smallest amount there is: a cent, or
 * one yen. The plan then only has to stay above zero, and the page need not name the cent. */
export const isLeast = (floor: string): boolean => /^[0.]*1$/.test(floor);

/** What the box "What now?" suggests: the first of these that fits, in this order. */
export type Suggestion = "add" | "wait" | "compare" | "trouble" | "risk" | "done";

/** The facts about a plan and its answer that the box needs. `answered` is false while there is no answer at all. */
export function suggestionFor(facts: {
  empty: boolean;
  answered: boolean;
  choice: boolean;
  fails: boolean;
  branches: boolean;
}): Suggestion {
  if (facts.empty) return "add";
  if (!facts.answered) return "wait";
  if (facts.choice) return "compare";
  if (facts.fails) return "trouble";
  if (!facts.branches) return "risk";
  return "done";
}

/** Whether some item brings money in: income, help, or a loan that is not a debt the user already has. */
export function hasIncome(plan: Plan): boolean {
  let found = false;
  everyStretch(plan.tree, ({ items }) => {
    if (items.some((i) => i.kind === "income" || i.kind === "help" || (i.kind === "loan" && !isOwed(i)))) found = true;
  });
  return found;
}

/* ---------- The bank and the tax year ---------- */

const bankFields = ["overdraft", "overdraftPercent", "savingsAbove", "savingsPercent"] as const;

/** Leaves out the fields that are empty. */
const typedIn = <T extends object>(entry: T): T =>
  Object.fromEntries(Object.entries(entry).filter(([, value]) => value !== "")) as T;

/** Whether text says nothing at all: it is empty or a zero. */
const isNothing = (text: unknown): boolean => text === undefined || /^0*(\.0*)?$/.test(String(text));

/** Changes some of the bank's terms at the start of the plan. An empty field goes away. */
export function changeBank(work: Work, fields: Bank): Work {
  const { bank, ...rest } = work.plan;
  const now = typedIn({ ...bank, ...fields });
  return { ...work, plan: Object.keys(now).length > 0 ? { ...rest, bank: now } : rest };
}

const usualTaxYear: TaxYear = { month: 1, day: 1, bands: [] };
export const taxYearOf = (plan: Plan): TaxYear => plan.taxYear ?? usualTaxYear;

export const changeTaxYear = (work: Work, fields: Partial<TaxYear>): Work => ({
  ...work,
  plan: { ...work.plan, taxYear: typedIn({ ...taxYearOf(work.plan), ...fields }) },
});

/** Whether the plan has an overdraft at some time, on some branch. */
export function hasOverdraft(plan: Plan): boolean {
  let found = !isNothing(plan.bank?.overdraft);
  everyStretch(plan.tree, ({ items }) => {
    found ||= items.some((i) => i.kind === "bank" && !isNothing(i.overdraft));
  });
  return found;
}

/** Whether the plan has interest on the balance or tax bands, which the list of dates leaves out. */
export function hasInterestOrBands(plan: Plan): boolean {
  let found = plan.bank !== undefined || (plan.taxYear?.bands.length ?? 0) > 0;
  everyStretch(plan.tree, ({ items }) => {
    found ||= items.some((i) => i.kind === "bank");
  });
  return found;
}

/** The bank's terms at the end of a stretch, as a new item starts with them. */
function bankAt(plan: Plan, turns: Turns): Bank {
  const changes = Array.from({ length: turns.length + 1 }, (_, n) => n).flatMap(
    (n) => stretchAt(plan.tree, turns.slice(0, n))?.items.filter((i) => i.kind === "bank") ?? [],
  );
  const now: Partial<Item> = changes.at(-1) ?? (plan.bank as Partial<Item> | undefined) ?? {};
  return Object.fromEntries(
    bankFields.flatMap((name) => (now[name] === undefined ? [] : [[name, now[name]]])),
  );
}

/* ---------- Items ---------- */

function largest(tree: Stretch, numbersOf: (stretch: Stretch) => number[]): number {
  let found = 0;
  everyStretch(tree, (s) => {
    for (const n of numbersOf(s)) found = Math.max(found, n);
  });
  return found;
}
const loanIds = (s: Stretch) => s.items.flatMap((i) => (i.kind === "loan" ? [Number(i.id)] : []));
const branchingIds = (s: Stretch) => (s.next.kind === "stop" ? [] : [s.next.id]);

/** A new item of a kind, with every field that Lean needs. Those left empty are for the user. */
export function newItem(plan: Plan, turns: Turns, kind: string, today: string): Item {
  const day = sinceDay(plan, turns);
  const item: Item = { kind, what: "", day, sourceDay: today };
  switch (kind) {
    case "income":
    case "bill":
      return { ...item, amount: "", until: plan.stop };
    case "help":
      return { ...item, who: "", amount: "" };
    case "loan":
      return {
        ...item,
        id: largest(plan.tree, loanIds) + 1,
        amount: "",
        yearlyPercent: "",
        payments: 12,
        first: "",
      };
    case "loan-rate":
      return { ...item, loan: Number(loansAt(plan, turns).at(-1)?.id ?? 0), yearlyPercent: "" };
    case "repay-early":
      return { ...item, loan: Number(loansAt(plan, turns).at(-1)?.id ?? 0) };
    case "exchange":
      return { ...item, currency: plan.quotes[0]?.currency ?? "", units: "", feePercent: "0" };
    case "bank":
      return { ...item, ...bankAt(plan, turns) };
    case "time":
      return { ...item, use: "paid-work", place: "", perWeek: "", until: plan.stop };
    default:
      return item;
  }
}

export const addItem = (work: Work, turns: Turns, item: Item): Work =>
  inPlan(work, turns, (s) => ({ ...s, items: [...s.items, item] }));

export const removeItem = (work: Work, turns: Turns, n: number): Work =>
  withoutLostRanges(
    inPlan(work, turns, (s) => ({ ...s, items: s.items.filter((_, k) => k !== n) })),
  );

/** Changes some fields of an item. `null` takes a field away. */
export function changeItem(
  work: Work,
  turns: Turns,
  n: number,
  fields: Record<string, string | number | boolean | null>,
): Work {
  const changed = inPlan(work, turns, (s) => ({
    ...s,
    items: s.items.map((item, k) => {
      if (k !== n) return item;
      const kept = Object.entries({ ...item, ...fields }).filter(([, value]) => value !== null);
      return Object.fromEntries(kept) as Item;
    }),
  }));
  return "currency" in fields ? withQuotes(changed) : changed;
}

/* ---------- Currencies ---------- */

function currenciesUsed(plan: Plan): Set<string> {
  const used = new Set(plan.accounts.map((a) => a.currency));
  everyStretch(plan.tree, (s) => {
    for (const { currency } of s.items) if (typeof currency === "string") used.add(currency);
  });
  used.delete(plan.home);
  used.delete("");
  return used;
}

/** Makes room for the rate of every foreign currency in the plan, and drops empty rates that
 * nothing needs. */
export function withQuotes(work: Work): Work {
  const { plan } = work;
  const used = currenciesUsed(plan);
  const kept = plan.quotes.filter(
    (q) => q.currency !== plan.home && (used.has(q.currency) || q.units !== ""),
  );
  const missing = [...used].filter((currency) => !kept.some((q) => q.currency === currency));
  const added = missing.map((currency) => ({ currency, units: "", feePercent: "0" }));
  return withoutLostRanges({ ...work, plan: { ...plan, quotes: [...kept, ...added] } });
}

/** Forgets the ranges of rates that are no longer in the plan. */
function withoutLostRanges(work: Work): Work {
  if (work.ranges.length === 0) return work;
  const loans = new Set<number>();
  everyStretch(work.plan.tree, (s) => {
    for (const id of loanIds(s)) loans.add(id);
  });
  const known = (r: Range) =>
    r.rate === "loan" ? loans.has(r.loan) : work.plan.quotes.some((q) => q.currency === r.currency);
  return { ...work, ranges: work.ranges.filter(known) };
}

const sameRate = (a: Range, b: Range) =>
  a.rate === "loan"
    ? b.rate === "loan" && a.loan === b.loan
    : b.rate === "exchange" && a.currency === b.currency;

/** The range of the same rate, if the user gave one. */
export const rangeOf = ({ ranges }: Pick<Work, "ranges">, rate: Range): Range | undefined =>
  ranges.find((r) => sameRate(r, rate));

/** Adds or changes the range of a rate, or takes it away. */
export function setRange(work: Work, range: Range, there = true): Work {
  const old = work.ranges.findIndex((r) => sameRate(r, range));
  if (!there) return { ...work, ranges: work.ranges.filter((_, n) => n !== old) };
  if (old < 0) return { ...work, ranges: [...work.ranges, range] };
  return { ...work, ranges: work.ranges.map((r, n) => (n === old ? range : r)) };
}

/** Every repeat that ends on `from` ends on `to` instead, in this stretch and all after it. */
function untilMoved(s: Stretch, from: string, to: string): Stretch {
  const items = s.items.map((item) => (item.until === from ? { ...item, until: to } : item));
  const next: Next =
    s.next.kind === "stop"
      ? s.next
      : s.next.kind === "choice"
        ? { ...s.next, options: s.next.options.map((o) => ({ ...o, tree: untilMoved(o.tree, from, to) })) }
        : { ...s.next, outcomes: s.next.outcomes.map((o) => ({ ...o, tree: untilMoved(o.tree, from, to) })) };
  return { ...s, items, next };
}

/** When the end of the plan changes, the repeats that ended on the old end follow it. Someone who types or steps through
 * a date passes other days on the way, and none at all. So as long as nothing else in the tree changes, the repeats are
 * worked out from how things were before, and one that ends on a day in passing is not taken along. */
function movedRepeats(work: Work, stop: string): Work {
  const { tree } = work.plan;
  const from = work.ends?.now === tree ? work.ends : { stop: work.plan.stop || work.ends?.stop || "", tree };
  const now = stop === "" || from.stop === "" ? from.tree : untilMoved(from.tree, from.stop, stop);
  return { ...work, plan: { ...work.plan, tree: now }, ends: { stop: from.stop, tree: from.tree, now } };
}

export function changePlan(work: Work, fields: Partial<Plan>): Work {
  const moved = typeof fields.stop === "string" ? movedRepeats(work, fields.stop) : work;
  const changed = { ...moved, plan: { ...moved.plan, ...fields } };
  return "home" in fields || "accounts" in fields ? withQuotes(changed) : changed;
}

/** The branch to go on to from `turns`: the next one in the tree, from top to bottom, that has no items and nothing
 * after it. If none comes after, the first one before it. Never the given one. Null if there is none. */
export function nextEmpty(plan: Plan, turns: Turns): Turns | null {
  const after: Turns[] = [];
  const before: Turns[] = [];
  let passed = false;
  everyStretch(plan.tree, (s, t) => {
    if (key(t) === key(turns)) {
      passed = true;
      return;
    }
    if (t.length === 0 || s.items.length > 0 || s.next.kind !== "stop") return;
    (passed ? after : before).push(t);
  });
  return after[0] ?? before[0] ?? null;
}

export const changeQuote = (work: Work, currency: string, fields: Partial<Quote>): Work =>
  changePlan(work, {
    quotes: work.plan.quotes.map((q) => {
      if (q.currency !== currency) return q;
      const { source, sourceDay, ...rate } = { ...q, ...fields };
      // Where the rate comes from may be left out, but not empty.
      return { ...rate, ...(source && { source }), ...(sourceDay && { sourceDay }) };
    }),
  });

/* ---------- Choices and events ---------- */

/** Ends a stretch with a choice or an event with two empty branches. If something follows the
 * stretch already, it goes on after the first of them. */
export function branchOut(
  work: Work,
  turns: Turns,
  kind: "choice" | "event",
  labels: [string, string],
): Work {
  return inPlan(work, turns, (s) => {
    const id = largest(work.plan.tree, branchingIds) + 1;
    const day = sinceDay(work.plan, turns);
    const first: Stretch = { ...empty(), next: s.next };
    const options = [
      { label: labels[0], tree: first },
      { label: labels[1], tree: empty() },
    ];
    const next: Next =
      kind === "choice"
        ? { kind, id, day, what: "", options }
        : { kind, id, day, what: "", outcomes: options.map((o) => ({ ...o, weight: 1 })) };
    return { ...s, next };
  });
}

/** Changes the name or the day of the choice or event that ends a stretch. */
export const changeNext = (
  work: Work,
  turns: Turns,
  fields: { what?: string; day?: string },
): Work => {
  const change = (now: Work, place: Turns) =>
    inPlan(now, place, (s) =>
      s.next.kind === "stop" ? s : { ...s, next: { ...s.next, ...fields } },
    );
  // Choices that look alike may have different names.
  return "day" in fields ? whereAlike(work, turns, change) : change(work, turns);
};

/** Changes the label or the weight of the option or outcome that leads to a stretch. */
export function changeBranch(
  work: Work,
  turns: Turns,
  fields: { label?: string; weight?: number },
): Work {
  const last = turns.at(-1);
  return whereAlike(work, turns.slice(0, -1), (now, place) =>
    inPlan(now, place, (s) => ({
      ...s,
      next: withBranches(
        s.next,
        branchesOf(s.next).map((b, n) => (n === last ? { ...b, ...fields } : b)),
      ),
    })),
  );
}

/** Makes every outcome of an event equally likely: the discrete uniform distribution. */
export const makeEqual = (work: Work, turns: Turns): Work =>
  inPlan(work, turns, (s) =>
    s.next.kind === "event"
      ? { ...s, next: { ...s.next, outcomes: s.next.outcomes.map((o) => ({ ...o, weight: 1 })) } }
      : s,
  );

/** Puts the branches of a choice or an event in a new order. `order` names the old places. Those
 * left out are removed, and picks follow the options they were made for. */
const rearrange = (work: Work, turns: Turns, order: number[]): Work =>
  whereAlike(work, turns, (now, place) => rearrangeOne(now, place, order));

function rearrangeOne(work: Work, turns: Turns, order: number[]): Work {
  const next = stretchAt(work.plan.tree, turns)?.next;
  if (!next || next.kind === "stop") return work;
  const changed = inPlan(work, turns, (s) => {
    const branches = branchesOf(s.next);
    return { ...s, next: withBranches(s.next, order.flatMap((n) => branches[n] ?? [])) };
  });
  const picks = { ...work.picks };
  const picked = next.kind === "choice" ? picks[next.id] : undefined;
  if (picked !== undefined) {
    const place = order.indexOf(picked);
    if (place < 0) delete picks[next.id];
    else picks[next.id] = place;
  }
  return withoutLostPicks({ ...changed, picks });
}

/** Forgets the picks at choices that are no longer in the tree and what looked like them, and ranges of
 * loans that are not. */
function withoutLostPicks(work: Work): Work {
  const ids = new Set<number>();
  everyStretch(work.plan.tree, (s) => {
    if (s.next.kind === "choice") ids.add(s.next.id);
  });
  const kept = Object.entries(work.picks).filter(([id]) => ids.has(Number(id)));
  const alike = work.alike.map((group) => group.filter((id) => ids.has(id)));
  return withoutLostRanges({
    ...work,
    picks: Object.fromEntries(kept),
    alike: alike.filter((group) => group.length > 1),
  });
}

const placesOf = (work: Work, turns: Turns): number[] =>
  branchesOf(stretchAt(work.plan.tree, turns)?.next ?? stop).map((_, n) => n);

/** Removes some options or outcomes. The last one cannot be removed this way. */
export function removeBranches(work: Work, turns: Turns, gone: number[]): Work {
  const order = placesOf(work, turns).filter((n) => !gone.includes(n));
  return order.length === 0 ? work : rearrange(work, turns, order);
}

/** Moves an option or outcome up or down among the others. */
export function moveBranch(work: Work, turns: Turns, from: number, to: number): Work {
  const order = placesOf(work, turns);
  if (order[from] === undefined || order[to] === undefined) return work;
  order.splice(to, 0, ...order.splice(from, 1));
  return rearrange(work, turns, order);
}

/** Ends the plan where a stretch branches out, and forgets everything after that. */
export const removeNext = (work: Work, turns: Turns): Work =>
  withoutLostPicks(inPlan(work, turns, (s) => ({ ...s, next: stop })));

export const addBranch = (work: Work, turns: Turns, label: string): Work =>
  whereAlike(work, turns, (now, place) =>
    inPlan(now, place, (s) => ({
      ...s,
      next: withBranches(s.next, [...branchesOf(s.next), { label, tree: empty() }]),
    })),
  );

/** Adds a copy of an option or outcome after the others. Its choices, events and loans get numbers
 * of their own. A copy of a choice that looks like others looks like them too. */
export const copyBranch = (work: Work, turns: Turns, n: number, label: string): Work =>
  whereAlike(work, turns, (now, place) => copyOne(now, place, n, label));

function copyOne(work: Work, turns: Turns, n: number, label: string): Work {
  let id = largest(work.plan.tree, branchingIds);
  /** The numbers of the copies, by the number of what was copied. */
  const copies = new Map<number, number>();
  let loan = largest(work.plan.tree, loanIds);
  const copy = (s: Stretch, loans: ReadonlyMap<number, number>): Stretch => {
    const known = new Map(loans);
    for (const old of loanIds(s)) known.set(old, ++loan);
    const items = s.items.map((item) => {
      if (item.kind === "loan") return { ...item, id: known.get(Number(item.id)) ?? 0 };
      if (item.loan === undefined) return item;
      return { ...item, loan: known.get(Number(item.loan)) ?? item.loan };
    });
    if (s.next.kind === "stop") return { ...s, items };
    const next = { ...s.next, id: ++id };
    copies.set(s.next.id, id);
    return {
      ...s,
      items,
      next: withBranches(
        next,
        branchesOf(next).map((b) => ({ ...b, tree: copy(b.tree, known) })),
      ),
    };
  };
  const changed = inPlan(work, turns, (s) => {
    const branches = branchesOf(s.next);
    const old = branches[n];
    if (!old) return s;
    const added = { ...old, label, tree: copy(old.tree, new Map()) };
    return { ...s, next: withBranches(s.next, [...branches, added]) };
  });
  const picks = { ...work.picks };
  const alike = work.alike.map((group) => {
    const more = group.flatMap((old) => copies.get(old) ?? []);
    const picked = picks[group[0] ?? -1];
    if (picked !== undefined) for (const copied of more) picks[copied] = picked;
    return more.length > 0 ? [...group, ...more] : group;
  });
  return { ...changed, picks, alike };
}

/* ---------- Picks ---------- */

/** Picks an option at a choice and at every choice that looks like it, or leaves them open. */
export function pick(work: Work, choice: number, option: number | null): Work {
  const picks = { ...work.picks };
  for (const id of groupOf(work, choice)) {
    if (option === null) delete picks[id];
    else picks[id] = option;
  }
  return { ...work, picks };
}

export const pickList = (picks: Picks): { choice: number; option: number }[] =>
  Object.entries(picks).map(([choice, option]) => ({ choice: Number(choice), option }));

/** Whether the picks lead to a stretch. An open choice leads to all its options. */
export function isReached(work: Work, turns: Turns): boolean {
  return turns.every((turn, n) => {
    const next = stretchAt(work.plan.tree, turns.slice(0, n))?.next;
    return next?.kind !== "choice" || (work.picks[next.id] ?? turn) === turn;
  });
}

/* ---------- Whole plans ---------- */

export function emptyPlan(start: string, stop: string, home: string): Plan {
  return {
    start,
    stop,
    home,
    opening: "",
    floor: "",
    accounts: [],
    quotes: [],
    rules: [],
    tree: empty(),
  };
}

type Loose = { kind: string; [field: string]: unknown };

/** Leaves out the fields that are `null`, which mean the same as no field. */
const filled = <T extends object>(entry: T): T =>
  Object.fromEntries(Object.entries(entry).filter(([, value]) => value !== null)) as T;

/** An item from a file. Income that no band taxes needs no word about bands. */
function tidyItem(item: Item): Item {
  const { taxBands, ...rest } = filled(item);
  return taxBands === true ? { ...rest, taxBands } : (rest as Item);
}

/** A tree as the files have it: steps may follow each other, or be left out. */
function tidyTree(tree: Loose): Stretch {
  if (tree.kind === "step") {
    const rest = tidyTree(tree.next as Loose);
    return { ...rest, items: [...(tree.items as Item[]).map(tidyItem), ...rest.items] };
  }
  if (tree.kind === "stop") return empty();
  const next = { what: "", ...tree } as Choice | Event;
  const branches = branchesOf(next).map((b) => ({ ...b, tree: tidyTree(b.tree) }));
  return { kind: "step", items: [], next: withBranches(next, branches) };
}

/** Gives names to choices and events that have none. */
export const withNames = (plan: Plan, nameOf: (next: Choice | Event) => string): Plan => {
  const name = (s: Stretch): Stretch => {
    if (s.next.kind === "stop") return s;
    const next = { ...s.next, what: s.next.what || nameOf(s.next) };
    return {
      ...s,
      next: withBranches(next, branchesOf(next).map((b) => ({ ...b, tree: name(b.tree) }))),
    };
  };
  return { ...plan, tree: name(plan.tree) };
};

/** Leaves out what is nothing. Lean writes every field, also those that nobody filled in. */
const something = <T extends object>(entry: T): T =>
  Object.fromEntries(Object.entries(filled(entry)).filter(([, value]) => !isNothing(value))) as T;

/** A plan from a file, in the shape that the editor needs. */
export function tidyPlan(plan: unknown): Plan {
  const loose = plan as Omit<Plan, "tree"> & { tree: Loose };
  const { bank, taxYear, ...rest } = filled(loose);
  const tidy = { ...emptyPlan("", "", ""), ...rest, tree: tidyTree(loose.tree) };
  const terms = something(bank ?? {});
  const { before, ...year } = { ...usualTaxYear, ...filled(taxYear ?? {}) };
  const isUsual = year.month === 1 && year.day === 1 && year.bands.length === 0;
  return {
    ...tidy,
    rules: tidy.rules.map(filled),
    quotes: tidy.quotes.map(filled),
    ...(Object.keys(terms).length > 0 && { bank: terms }),
    ...((!isUsual || !isNothing(before)) && {
      taxYear: { ...year, ...(before !== undefined && !isNothing(before) && { before }) },
    }),
  };
}

/* ---------- Files ---------- */

/** What is saved, and what every question to Lean is about. */
export type Document = {
  rainproof: 3;
  name: string;
  plan: object;
  picks: { choice: number; option: number }[];
  wishes: Wish[];
  ranges: Range[];
  alike: number[][];
};

/** An empty floor means the smallest amount there is, which Lean uses if it hears nothing. */
export const documentOf = ({ name, plan, picks, wishes, ranges, alike }: Work): Document => {
  const { floor, ...rest } = plan;
  return {
    rainproof: 3,
    name,
    plan: floor === "" ? rest : plan,
    picks: pickList(picks),
    wishes,
    ranges,
    alike,
  };
};

/** A saved document as the editor needs it. Fails if it is not a plan at all. */
export function workOf(saved: unknown): Work {
  const { name, plan, picks, wishes, ranges, alike } = saved as Partial<Document>;
  return {
    name: name ?? "",
    plan: tidyPlan(plan),
    picks: Object.fromEntries((picks ?? []).map((p) => [p.choice, p.option])),
    wishes: (wishes ?? []).map(filled),
    ranges: ranges ?? [],
    alike: alike ?? [],
  };
}

/** The plan that goes on from today, as Lean wrote it. Lean leaves out what no answer uses: the
 * names of choices and events, and where the exchange rates come from. */
export function continued(before: Work, saved: unknown): Work {
  const after = workOf(saved);
  const names = new Map<number, string>();
  everyStretch(before.plan.tree, ({ next }) => {
    if (next.kind !== "stop") names.set(next.id, next.what);
  });
  const quotes = after.plan.quotes.map((quote) => {
    const old = before.plan.quotes.find((q) => q.currency === quote.currency);
    const { source, sourceDay } = old ?? {};
    return { ...quote, ...(source && { source }), ...(sourceDay && { sourceDay }) };
  });
  const plan = withNames(after.plan, (next) => names.get(next.id) ?? "");
  return { ...after, plan: { ...plan, floor: before.plan.floor, quotes } };
}

/* ---------- Dates and old numbers ---------- */

const pad = (n: number, width: number) => String(n).padStart(width, "0");

/** A day some months later, or the last day of that month if it is too short. */
export function monthsOn(day: string, months: number, dayOfMonth?: number): string {
  const [year = 0, month = 1, date = 1] = day.split("-").map(Number);
  const all = year * 12 + (month - 1) + months;
  const [y, m] = [Math.floor(all / 12), all % 12];
  const last = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
  return `${pad(y, 4)}-${pad(m + 1, 2)}-${pad(Math.min(dayOfMonth ?? date, last), 2)}`;
}

/** After so many months, the user should look at a number again. */
export const oldAfter = 6;

/** Whether a number was last true a long time before some day. */
export const isOld = (sourceDay: unknown, today: string): boolean =>
  typeof sourceDay === "string" && sourceDay !== "" && sourceDay < monthsOn(today, -oldAfter);

/** Every number that has not been looked at for a long time. */
export function oldNumbers(plan: Plan, today: string): Place[] {
  const found: Place[] = plan.quotes.flatMap((q, n) =>
    isOld(q.sourceDay, today) ? [{ at: "quote" as const, n, field: "units" }] : [],
  );
  everyStretch(plan.tree, (s, turns) => {
    s.items.forEach((item, n) => {
      if (isOld(item.sourceDay, today)) {
        found.push({ at: "item", turns, item: n, field: "sourceDay" });
      }
    });
  });
  return found;
}

/* ---------- Where Lean found a mistake ---------- */

export type Place =
  | { at: "plan"; field: string }
  | { at: "bank"; field: string }
  | { at: "tax"; field: string }
  | { at: "band"; n: number; field: string }
  | { at: "quote"; n: number; field: string }
  | { at: "account"; n: number; field: string }
  | { at: "rule"; n: number; field: string }
  | { at: "wish"; n: number; field: string }
  | { at: "range"; n: number; field: string }
  | { at: "alike"; n: number; field: string }
  | { at: "item"; turns: Turns; item: number; field: string }
  | { at: "branch"; turns: Turns; field: string }
  | { at: "next"; turns: Turns; field: string };

/** Reads a place such as `plan.tree.next.options[2].tree.items[0].amount`. */
export function readPlace(place: string): Place | null {
  const list = /^(?:plan\.)?(quotes|accounts|rules|wishes|ranges)\[(\d+)\]\.?(\w*)$/.exec(place);
  if (list) {
    const names = {
      quotes: "quote",
      accounts: "account",
      rules: "rule",
      wishes: "wish",
      ranges: "range",
    } as const;
    return { at: names[list[1] as keyof typeof names], n: Number(list[2]), field: list[3] ?? "" };
  }
  const alike = /^alike(?:\[(\d+)\](?:\[\d+\])?)?$/.exec(place);
  if (alike) return { at: "alike", n: Number(alike[1] ?? 0), field: "alike" };
  const band = /^plan\.taxYear\.bands\[(\d+)\]\.?(\w*)$/.exec(place);
  if (band) return { at: "band", n: Number(band[1]), field: band[2] ?? "" };
  const inside = /^plan\.(bank|taxYear)\.(\w+)$/.exec(place);
  if (inside) return { at: inside[1] === "bank" ? "bank" : "tax", field: inside[2] ?? "" };
  if (!place.startsWith("plan.tree")) {
    const field = /^plan\.(\w+)$/.exec(place)?.[1];
    return field ? { at: "plan", field } : null;
  }
  const turns: Turns = [];
  let rest = place.slice("plan.tree".length);
  for (;;) {
    const turn = /^\.next\.(?:options|outcomes)\[(\d+)\]/.exec(rest);
    if (!turn) break;
    turns.push(Number(turn[1]));
    rest = rest.slice(turn[0].length);
    const inside = /^\.tree/.exec(rest);
    if (!inside) return { at: "branch", turns, field: rest.slice(1) };
    rest = rest.slice(inside[0].length);
  }
  const item = /^\.items\[(\d+)\]\.?(\w*)$/.exec(rest);
  if (item) return { at: "item", turns, item: Number(item[1]), field: item[2] ?? "" };
  if (rest.startsWith(".next")) return { at: "next", turns, field: rest.slice(".next.".length) };
  return { at: "next", turns, field: "" };
}
