/**
 * Reading a plan, as in `Rainproof/File/Read.lean`, with `Plan.valid` from `Rainproof/Tree.lean`.
 *
 * An error says where it is, what kind it is and what was found there. Only the first one is told, so fields are
 * read in the same order as in the original.
 *
 * The original has whole numbers of any size. Here `nat` gives a `number`, and a number that is too large to be exact
 * becomes `Number.MAX_SAFE_INTEGER`. No list is that long, no loan has that many payments, and no choice, event or loan
 * may have a number that large. So a turn, a pick or a reference to such a number finds nothing, as it should. A plan
 * that *names* a choice, event or loan so large is refused with `does-not-fit`, although the original would take it.
 * Weights are `bigint`, of any size.
 */

import type { Bank, Money, Quote, TaxYear, Band } from "./bank.ts";
import { type Day, writeDay } from "./calendar.ts";
import { type Doc, printDocument } from "./document.ts";
import type { Loan } from "./loan.ts";
import { type Rational, atMost, less, one, times, whole, zero } from "./rational.ts";
import { InputError, type Moving, type Range, type Saved } from "./saved.ts";
import {
  decimalsOf,
  fitsAmount,
  fitsDay,
  fitsRate,
  formatAmount,
  formatPercent,
  inSmallest,
  parseAmount,
  parseDay,
  parsePercent,
  parseRate,
  parseSigned,
} from "./text.ts";
import {
  type Fact,
  type IncomeTax,
  type Item,
  type Plan,
  type Rule,
  type Tree,
  type Use,
  type Way,
  type Wish,
  choicesOf,
} from "./tree.ts";

/** Which version of the format is read. A file of a later version is refused. */
export const version = 3;

/** The most payments that a loan may have: a hundred years of them. */
const maxPayments = 1200;

/** The deepest tree that is read. */
const maxDepth = 400;

/* Fields */

/** Reads a value. The text says where it is. */
export type Reader<A> = (doc: Doc, place: string) => A;

const shorten = (text: string): string => {
  if (text.length <= 60) return text;
  const characters = Array.from(text.slice(0, 122));
  return characters.length <= 60 ? text : `${characters.slice(0, 60).join("")}…`;
};

function fail(code: string, place: string, found = ""): never {
  throw new InputError(code, place, shorten(found));
}

const get = (doc: Doc, name: string): Doc | undefined =>
  doc.kind === "obj" ? doc.fields.find(([other]) => other === name)?.[1] : undefined;

/** The place of a field: `plan.tree`, or just `plan` for a field of the whole file. */
const inside = (place: string, name: string): string => (place === "" ? name : `${place}.${name}`);

export function field<A>(read: Reader<A>, doc: Doc, place: string, name: string): A {
  const value = get(doc, name);
  return value ? read(value, inside(place, name)) : fail("missing", inside(place, name));
}

/** Reads a field if it is there and is not `null`, and uses `usual` if not. */
export function fieldOr<A, B = A>(usual: B, read: Reader<A>, doc: Doc, place: string, name: string): A | B {
  const value = get(doc, name);
  return value && value.kind !== "null" ? read(value, inside(place, name)) : usual;
}

export const optionalField = <A>(read: Reader<A>, doc: Doc, place: string, name: string): A | null =>
  fieldOr(null, read, doc, place, name);

/** Refuses a field that has none of these names, or that is there twice. It would otherwise be left out of the answer
 * without a word. */
export function only(names: readonly string[], doc: Doc, place: string): void {
  if (doc.kind !== "obj") fail("not-an-object", place, printDocument(doc));
  const unknown = doc.fields.find(([name]) => !names.includes(name));
  if (unknown) fail("unknown-field", inside(place, unknown[0]));
  if (new Set(doc.fields.map(([name]) => name)).size !== doc.fields.length) fail("repeated-field", place);
}

/* Values */

export const text: Reader<string> = (doc, place) =>
  doc.kind === "str" ? doc.value : fail("not-text", place, printDocument(doc));

/** A whole number that is not negative, of any size. */
const exact: Reader<bigint> = (doc, place) =>
  doc.kind === "num" && doc.value >= 0n ? doc.value : fail("not-a-whole-number", place, printDocument(doc));

const tooLarge = BigInt(Number.MAX_SAFE_INTEGER);

const clamped = (n: bigint): number => Number(n < tooLarge ? n : tooLarge);

export const nat: Reader<number> = (doc, place) => clamped(exact(doc, place));

/** The number of a choice, an event or a loan. It must not be taken for another one. */
const identity: Reader<number> = (doc, place) => {
  const n = exact(doc, place);
  return n < tooLarge ? Number(n) : fail("does-not-fit", place, String(n));
};

const flag: Reader<boolean> = (doc, place) =>
  doc.kind === "bool" ? doc.value : fail("not-yes-or-no", place, printDocument(doc));

/** Reads text that `parse` understands, or fails with this code. */
export const parsed =
  <A>(code: string, parse: (text: string) => A | null): Reader<A> =>
  (doc, place) => {
    const written = text(doc, place);
    const value = parse(written);
    return value === null ? fail(code, place, written) : value;
  };

export const day: Reader<Day> = parsed("not-a-date", parseDay);
export const percent: Reader<Rational> = parsed("not-a-percentage", parsePercent);
const amount = (places: number): Reader<bigint> => parsed("not-money", (s) => parseAmount(places, s));
const rate: Reader<Rational> = parsed("not-a-rate", parseRate);
/** Hours or days a week, with at most two decimals. */
const perWeek: Reader<bigint> = parsed("not-a-number", (s) => parseAmount(2, s));

const decimals = (currency: string, place: string): number =>
  decimalsOf(currency) ?? fail("unknown-currency", place, currency);

export const list =
  <A>(read: Reader<A>): Reader<A[]> =>
  (doc, place) =>
    doc.kind === "arr"
      ? doc.items.map((item, i) => read(item, `${place}[${i}]`))
      : fail("not-a-list", place, printDocument(doc));

/* Items */

/** An amount and its currency, which is the home currency unless the entry says otherwise. */
function money(home: string, doc: Doc, place: string): Money {
  const currency = fieldOr(home, text, doc, place, "currency");
  const places = decimals(currency, `${place}.currency`);
  return { amount: field(amount(places), doc, place, "amount"), currency };
}

/** How the bank converts a currency. */
const quote =
  (home: string): Reader<Quote> =>
  (doc, place) => {
    const currency = field(text, doc, place, "currency");
    const foreign = decimals(currency, `${place}.currency`);
    const homePlaces = decimals(home, place);
    const units = field(rate, doc, place, "units");
    const fee = fieldOr(zero, percent, doc, place, "feePercent");
    const q = { currency, units: inSmallest(homePlaces, foreign, units), fee };
    return validQuote(q) ? q : fail("not-a-rate", `${place}.units`);
  };

/** The fields that say what the bank does with the balance. */
const bankNames = ["overdraft", "overdraftPercent", "savingsAbove", "savingsPercent"];

/** What the bank does with the balance, in home money. What is left out is nothing. */
const bank =
  (home: string): Reader<Bank> =>
  (doc, place) => {
    const places = decimals(home, place);
    return {
      overdraft: fieldOr(0n, amount(places), doc, place, "overdraft"),
      overdraftYearly: fieldOr(zero, percent, doc, place, "overdraftPercent"),
      savingsAbove: fieldOr(0n, amount(places), doc, place, "savingsAbove"),
      savingsYearly: fieldOr(zero, percent, doc, place, "savingsPercent"),
    };
  };

/** How income is taxed: by the bands of the tax year, or a share of it, which is nothing unless the entry says
 * otherwise. */
const incomeTax: Reader<IncomeTax> = (doc, place) => {
  if (!fieldOr(false, flag, doc, place, "taxBands")) return fieldOr(zero, percent, doc, place, "taxPercent");
  if (optionalField(percent, doc, place, "taxPercent") !== null) fail("two-taxes", `${place}.taxPercent`);
  return null;
};

const uses: readonly string[] = ["paid-work", "study", "people", "rest", "living"] satisfies readonly Use[];

const use: Reader<Use> = (doc, place) => {
  const written = text(doc, place);
  return uses.includes(written) ? (written as Use) : fail("unknown-kind", place, written);
};

function loan(home: string, doc: Doc, place: string): Loan {
  const currency = fieldOr(home, text, doc, place, "currency");
  const places = decimals(currency, `${place}.currency`);
  const l: Loan = {
    id: field(identity, doc, place, "id"),
    day: field(day, doc, place, "day"),
    currency,
    amount: field(amount(places), doc, place, "amount"),
    setUpFee: fieldOr(0n, amount(places), doc, place, "setUpFee"),
    yearly: field(percent, doc, place, "yearlyPercent"),
    payments: field(nat, doc, place, "payments"),
    first: field(day, doc, place, "first"),
    typed: optionalField(amount(places), doc, place, "instalment"),
    earlyFee: fieldOr(zero, percent, doc, place, "earlyPercent"),
    lateFee: fieldOr(0n, amount(places), doc, place, "lateFee"),
  };
  return l.payments > maxPayments ? fail("too-many-payments", `${place}.payments`) : l;
}

/** The fields that an item of some kind may have. */
function onlyItem(names: readonly string[], doc: Doc, place: string): void {
  only(["kind", "what", "source", "sourceDay", ...names], doc, place);
}

function fact(home: string, doc: Doc, place: string): Fact {
  const kind = field(text, doc, place, "kind");
  switch (kind) {
    case "income": {
      onlyItem(["day", "until", "amount", "currency", "taxPercent", "taxBands"], doc, place);
      const first = field(day, doc, place, "day");
      // Something that happens once ends on the day it starts.
      const last = fieldOr(first, day, doc, place, "until");
      return { kind, first, last, money: money(home, doc, place), tax: incomeTax(doc, place) };
    }
    case "bill": {
      onlyItem(["day", "until", "amount", "currency"], doc, place);
      const first = field(day, doc, place, "day");
      const last = fieldOr(first, day, doc, place, "until");
      return { kind, first, last, money: money(home, doc, place) };
    }
    case "help":
      onlyItem(["who", "day", "amount", "currency", "payBack"], doc, place);
      return {
        kind,
        who: field(text, doc, place, "who"),
        day: field(day, doc, place, "day"),
        money: money(home, doc, place),
        payBack: optionalField(day, doc, place, "payBack"),
      };
    case "loan":
      onlyItem(
        ["id", "day", "currency", "amount", "setUpFee", "yearlyPercent", "payments", "first", "instalment",
          "earlyPercent", "lateFee"],
        doc,
        place,
      );
      return { kind, loan: loan(home, doc, place) };
    case "loan-rate":
      onlyItem(["loan", "day", "yearlyPercent"], doc, place);
      return {
        kind,
        loan: field(nat, doc, place, "loan"),
        day: field(day, doc, place, "day"),
        yearly: field(percent, doc, place, "yearlyPercent"),
      };
    case "repay-early":
      onlyItem(["loan", "day"], doc, place);
      return { kind, loan: field(nat, doc, place, "loan"), day: field(day, doc, place, "day") };
    case "exchange":
      onlyItem(["day", "currency", "units", "feePercent"], doc, place);
      return { kind, day: field(day, doc, place, "day"), quote: quote(home)(doc, place) };
    case "bank":
      onlyItem(["day", ...bankNames], doc, place);
      return { kind, day: field(day, doc, place, "day"), bank: bank(home)(doc, place) };
    case "time":
      onlyItem(["use", "place", "perWeek", "day", "until"], doc, place);
      return {
        kind,
        use: field(use, doc, place, "use"),
        place: fieldOr("", text, doc, place, "place"),
        perWeek: field(perWeek, doc, place, "perWeek"),
        first: field(day, doc, place, "day"),
        last: field(day, doc, place, "until"),
      };
    default:
      return fail("unknown-kind", `${place}.kind`, kind);
  }
}

const item =
  (home: string): Reader<Item> =>
  (doc, place) => ({
    what: fieldOr("", text, doc, place, "what"),
    source: {
      text: fieldOr("", text, doc, place, "source"),
      day: optionalField(day, doc, place, "sourceDay"),
    },
    fact: fact(home, doc, place),
  });

/* What the program refuses */

const validQuote = (q: Quote): boolean => less(zero, q.units) && atMost(zero, q.fee) && less(q.fee, one);

const validLoan = (l: Loan): boolean =>
  l.day < l.first && l.payments > 0 && l.setUpFee <= l.amount && atMost(zero, l.yearly) && atMost(zero, l.earlyFee);

const validBank = (k: Bank): boolean => atMost(zero, k.overdraftYearly) && atMost(zero, k.savingsYearly);

const isShare = (q: Rational): boolean => atMost(zero, q) && atMost(q, one);

/** Bands start one after the other, and none takes more than everything. The tax year starts on a day that every year
 * has. */
const validTaxYear = (t: TaxYear): boolean =>
  t.month >= 1 && t.month <= 12 && t.day >= 1 && t.day <= 28 &&
  t.bands.every((b, i) => {
    const next = t.bands[i + 1];
    return isShare(b.share) && (next === undefined || b.above < next.above);
  });

/** What is known at some place in the tree. `since` is the day of the last branching point, and `loans` are the loans
 * taken out so far. */
type Here = {
  readonly home: string;
  readonly known: readonly string[];
  readonly stop: Day;
  readonly since: Day;
  readonly loans: readonly number[];
};

/** A decision or an event cannot change what happened before it. */
function validFact(h: Here, f: Fact): boolean {
  const inTime = (d: Day) => h.since <= d && d <= h.stop;
  const period = (first: Day, last: Day) => h.since <= first && first <= last && last <= h.stop;
  switch (f.kind) {
    case "income":
      return period(f.first, f.last) && h.known.includes(f.money.currency) && (f.tax === null || isShare(f.tax));
    case "bill":
      return period(f.first, f.last) && h.known.includes(f.money.currency);
    case "help":
      return inTime(f.day) && h.known.includes(f.money.currency) && (f.payBack === null || f.day < f.payBack);
    case "loan":
      return inTime(f.loan.day) && h.known.includes(f.loan.currency) && validLoan(f.loan);
    case "loan-rate":
      return inTime(f.day) && h.loans.includes(f.loan) && atMost(zero, f.yearly);
    case "repay-early":
      return inTime(f.day) && h.loans.includes(f.loan);
    case "exchange":
      return inTime(f.day) && h.known.includes(f.quote.currency) && f.quote.currency !== h.home && validQuote(f.quote);
    case "bank":
      return inTime(f.day) && validBank(f.bank);
    case "time":
      return period(f.first, f.last);
  }
}

const loansAfter = (loans: readonly number[], items: readonly Item[]): number[] => [
  ...loans,
  ...items.flatMap((i) => (i.fact.kind === "loan" ? [i.fact.loan.id] : [])),
];

const distinct = (all: readonly unknown[]): boolean => new Set(all).size === all.length;

/** Every date lies inside the plan and not before the last branching point, no path takes out two loans with one
 * number, and every choice and event has something to pick from, with positive weights. */
function validTree(tree: Tree, h: Here): boolean {
  switch (tree.kind) {
    case "stop":
      return true;
    case "step": {
      const after = { ...h, loans: loansAfter(h.loans, tree.items) };
      return distinct(after.loans) && tree.items.every((i) => validFact(after, i.fact)) && validTree(tree.next, after);
    }
    case "choice":
    case "event":
      return (
        h.since <= tree.day &&
        tree.day <= h.stop &&
        tree.ways.length > 0 &&
        tree.ways.every((way) => way.weight > 0n && validTree(way.tree, { ...h, since: tree.day }))
      );
  }
}

const knownCurrencies = (home: string, quotes: readonly Quote[]): string[] => [home, ...quotes.map((q) => q.currency)];

/** What the program checks before it answers any question about a plan. No two choices share a number, so a pick at one
 * of them never decides another. */
export function validPlan(p: Plan): boolean {
  const known = knownCurrencies(p.home, p.quotes);
  return (
    p.start <= p.stop &&
    p.floor >= 1n &&
    distinct(choicesOf(p.tree)) &&
    distinct(known) &&
    p.accounts.every((m) => known.includes(m.currency)) &&
    p.quotes.every(validQuote) &&
    validBank(p.bank) &&
    atMost(zero, p.costBefore) &&
    atMost(zero, p.earnedBefore) &&
    validTaxYear(p.taxYear) &&
    validTree(p.tree, { home: p.home, known, stop: p.stop, since: p.start, loans: [] })
  );
}

/* The tree */

/** Says what is wrong with an item that `validFact` refuses. */
function explain(h: Here, f: Fact, written: Doc, place: string): never {
  const days: [string, Day][] =
    f.kind === "income" || f.kind === "bill" || f.kind === "time"
      ? [["day", f.first], ["until", f.last]]
      : [["day", f.kind === "loan" ? f.loan.day : f.day]];
  for (const [name, d] of days) {
    if (d < h.since || h.stop < d) fail("wrong-day", `${place}.${name}`, writeDay(d));
  }
  switch (f.kind) {
    case "income":
    case "bill":
    case "time":
      if (f.last < f.first) fail("ends-before-start", `${place}.until`, writeDay(f.last));
      break;
    case "help":
      if (f.payBack !== null && f.payBack <= f.day) {
        fail("ends-before-start", `${place}.payBack`, writeDay(f.payBack));
      }
      break;
    case "loan":
      if (f.loan.first <= f.loan.day) fail("ends-before-start", `${place}.first`, writeDay(f.loan.first));
      if (f.loan.payments === 0) fail("no-payments", `${place}.payments`);
      if (f.loan.amount < f.loan.setUpFee) fail("fee-too-high", `${place}.setUpFee`);
      break;
    case "loan-rate":
    case "repay-early":
      if (!h.loans.includes(f.loan)) {
        fail("unknown-loan", `${place}.loan`, String(field(exact, written, place, "loan")));
      }
      break;
    default:
      break;
  }
  const currency =
    f.kind === "income" || f.kind === "bill" || f.kind === "help"
      ? f.money.currency
      : f.kind === "loan"
        ? f.loan.currency
        : f.kind === "exchange"
          ? f.quote.currency
          : null;
  if (currency !== null && !h.known.includes(currency)) fail("no-rate", `${place}.currency`, currency);
  return fail("does-not-fit", place);
}

/** Refuses items that `validTree` would refuse, and says why. */
function accept(h: Here, items: readonly Item[], written: Doc, place: string): void {
  if (!distinct(h.loans)) fail("repeated-loan", `${place}.items`);
  const n = items.findIndex((i) => !validFact(h, i.fact));
  if (n >= 0) {
    const list = get(written, "items");
    explain(h, items[n]!.fact, list?.kind === "arr" ? list.items[n]! : written, `${place}.items[${n}]`);
  }
}

/** Refuses a day before the last branching point or after the plan. */
function branchAt(h: Here, d: Day, place: string): Here {
  return h.since <= d && d <= h.stop ? { ...h, since: d } : fail("wrong-day", `${place}.day`, writeDay(d));
}

/** An option of a choice. Its weight is not used, and is 1. */
const option =
  (tree: Reader<Tree>): Reader<Way> =>
  (doc, place) => {
    only(["label", "tree"], doc, place);
    return { label: field(text, doc, place, "label"), weight: 1n, tree: field(tree, doc, place, "tree") };
  };

/** An outcome of an event. */
const outcome =
  (tree: Reader<Tree>): Reader<Way> =>
  (doc, place) => {
    only(["label", "weight", "tree"], doc, place);
    const weight = field(exact, doc, place, "weight");
    if (weight === 0n) fail("no-chance", `${place}.weight`);
    return { label: field(text, doc, place, "label"), weight, tree: field(tree, doc, place, "tree") };
  };

/** Reads a tree at most `depth` levels deep. */
const tree =
  (depth: number, h: Here): Reader<Tree> =>
  (doc, place) => {
    if (depth === 0) fail("too-deep", place);
    const kind = field(text, doc, place, "kind");
    switch (kind) {
      case "stop":
        only(["kind"], doc, place);
        return { kind };
      case "step": {
        only(["kind", "items", "next"], doc, place);
        const items = field(list(item(h.home)), doc, place, "items");
        const after = { ...h, loans: loansAfter(h.loans, items) };
        accept(after, items, doc, place);
        return { kind, items, next: field(tree(depth - 1, after), doc, place, "next") };
      }
      case "choice":
      case "event": {
        const name = kind === "choice" ? "options" : "outcomes";
        // `what` names a choice or an event for the reader. The answers do not use it.
        only(["kind", "id", "day", "what", name], doc, place);
        fieldOr("", text, doc, place, "what");
        const d = field(day, doc, place, "day");
        const next = tree(depth - 1, branchAt(h, d, place));
        const ways = field(list(kind === "choice" ? option(next) : outcome(next)), doc, place, name);
        if (ways.length === 0) fail("nothing-to-pick", `${place}.${name}`);
        return { kind, id: field(identity, doc, place, "id"), day: d, ways };
      }
      default:
        return fail("unknown-kind", `${place}.kind`, kind);
    }
  };

/* Rules and wishes */

/** A rule. `more` names the fields that a wish has as well. */
const rule =
  (home: string, start: Day, stop: Day, more: readonly string[]): Reader<Rule> =>
  (doc, place) => {
    const what = fieldOr("", text, doc, place, "what");
    const kind = field(text, doc, place, "kind");
    if (kind === "weekly") {
      only(["kind", "what", "use", "place", "day", "until", "atLeast", "perWeek", ...more], doc, place);
      const first = fieldOr(start, day, doc, place, "day");
      const last = fieldOr(stop, day, doc, place, "until");
      if (last < first) fail("ends-before-start", `${place}.until`, writeDay(last));
      const used = field(use, doc, place, "use");
      const where = optionalField(text, doc, place, "place");
      const atLeast = field(flag, doc, place, "atLeast");
      const hours = field(perWeek, doc, place, "perWeek");
      return { what, limit: { kind, use: used, place: where, first, last, atLeast, perWeek: hours } };
    }
    if (kind === "help") {
      only(["kind", "what", "who", "most", ...more], doc, place);
      const places = decimals(home, place);
      const who = optionalField(text, doc, place, "who");
      return { what, limit: { kind, who, most: field(amount(places), doc, place, "most") } };
    }
    return fail("unknown-kind", `${place}.kind`, kind);
  };

/** Something that the user would like, written as a rule with what it is worth. */
const wish =
  (p: Plan): Reader<Wish> =>
  (doc, place) => {
    const places = decimals(p.home, place);
    return {
      rule: rule(p.home, p.start, p.stop, ["worth"])(doc, place),
      worth: fieldOr(0n, amount(places), doc, place, "worth"),
    };
  };

/* What can be written again */

/** Whether a currency is known and something is true of its number of decimals. */
const inCurrency = (currency: string, fits: (places: number) => boolean): boolean => {
  const places = decimalsOf(currency);
  return places !== null && fits(places);
};

/** A rate that is written as a percentage can be read again. */
const fitsShare = (q: Rational): boolean => fitsRate(times(q, whole(100n)));

const moneyFits = (m: Money): boolean => inCurrency(m.currency, (d) => fitsAmount(d, m.amount));

const quoteFits = (home: string, q: Quote): boolean =>
  inCurrency(home, (h) =>
    inCurrency(q.currency, (f) => fitsRate(inSmallest(f, h, q.units)) && fitsShare(q.fee)),
  );

const bankFits = (home: string, k: Bank): boolean =>
  inCurrency(home, (d) => fitsAmount(d, k.overdraft) && fitsAmount(d, k.savingsAbove)) &&
  fitsShare(k.overdraftYearly) &&
  fitsShare(k.savingsYearly);

const taxYearFits = (home: string, t: TaxYear): boolean =>
  inCurrency(
    home,
    (d) => fitsAmount(d, t.before) && t.bands.every((b) => fitsAmount(d, b.above) && fitsShare(b.share)),
  );

/** Money that may have parts of a cent, such as interest that is not charged yet. */
const partFits = (home: string, q: Rational): boolean => inCurrency(home, (d) => fitsRate(inSmallest(d, 0, q)));

const loanFits = (l: Loan): boolean =>
  inCurrency(
    l.currency,
    (d) =>
      fitsAmount(d, l.amount) &&
      fitsAmount(d, l.setUpFee) &&
      (l.typed === null || fitsAmount(d, l.typed)) &&
      fitsAmount(d, l.lateFee),
  ) &&
  fitsDay(l.day) &&
  fitsDay(l.first) &&
  fitsShare(l.yearly) &&
  fitsShare(l.earlyFee) &&
  l.payments <= maxPayments;

function factFits(home: string, f: Fact): boolean {
  switch (f.kind) {
    case "income":
      return fitsDay(f.first) && fitsDay(f.last) && moneyFits(f.money) && (f.tax === null || fitsShare(f.tax));
    case "bill":
      return fitsDay(f.first) && fitsDay(f.last) && moneyFits(f.money);
    case "help":
      return fitsDay(f.day) && moneyFits(f.money) && (f.payBack === null || fitsDay(f.payBack));
    case "loan":
      return loanFits(f.loan);
    case "loan-rate":
      return fitsDay(f.day) && fitsShare(f.yearly);
    case "repay-early":
      return fitsDay(f.day);
    case "exchange":
      return fitsDay(f.day) && quoteFits(home, f.quote);
    case "bank":
      return fitsDay(f.day) && bankFits(home, f.bank);
    case "time":
      return fitsDay(f.first) && fitsDay(f.last) && fitsAmount(2, f.perWeek);
  }
}

const itemFits = (home: string, i: Item): boolean =>
  (i.source.day === null || fitsDay(i.source.day)) && factFits(home, i.fact);

/** Whether everything in a tree can be written, and it has at most `depth` levels. */
function treeFits(home: string, t: Tree, depth: number): boolean {
  if (depth === 0) return false;
  switch (t.kind) {
    case "stop":
      return true;
    case "step":
      return t.items.every((i) => itemFits(home, i)) && treeFits(home, t.next, depth - 1);
    case "choice":
    case "event":
      // Only the outcomes of an event have weights. The options of a choice all have the weight 1.
      return (
        fitsDay(t.day) &&
        t.ways.every((way) => (t.kind === "event" || way.weight === 1n) && treeFits(home, way.tree, depth - 1))
      );
  }
}

const ruleFits = (home: string, { limit }: Rule): boolean =>
  limit.kind === "weekly"
    ? fitsDay(limit.first) && fitsDay(limit.last) && limit.first <= limit.last && fitsAmount(2, limit.perWeek)
    : inCurrency(home, (d) => fitsAmount(d, limit.most));

/** True for a plan that can be written: its currencies are known, its dates lie between 1900 and 2199, and no amount or
 * rate is absurdly large. */
const planFits = (p: Plan): boolean =>
  inCurrency(
    p.home,
    (d) => fitsAmount(d, p.opening < 0n ? -p.opening : p.opening) && fitsAmount(d, p.floor < 0n ? 0n : p.floor),
  ) &&
  fitsDay(p.start) &&
  fitsDay(p.stop) &&
  p.accounts.every(moneyFits) &&
  p.quotes.every((q) => quoteFits(p.home, q)) &&
  p.rules.every((r) => ruleFits(p.home, r)) &&
  bankFits(p.home, p.bank) &&
  partFits(p.home, p.costBefore) &&
  partFits(p.home, p.earnedBefore) &&
  taxYearFits(p.home, p.taxYear) &&
  treeFits(p.home, p.tree, maxDepth);

/* The plan */

/** A rate of the plan. Where it comes from is kept for the reader. The answers do not use it. */
const planQuote =
  (home: string): Reader<Quote> =>
  (doc, place) => {
    only(["currency", "units", "feePercent", "source", "sourceDay"], doc, place);
    fieldOr("", text, doc, place, "source");
    optionalField(day, doc, place, "sourceDay");
    return quote(home)(doc, place);
  };

/** Money in the bank in some currency. */
const account =
  (home: string): Reader<Money> =>
  (doc, place) => {
    only(["amount", "currency"], doc, place);
    return money(home, doc, place);
  };

/** Money in home units that may have parts of a cent. */
const part =
  (home: string): Reader<Rational> =>
  (doc, place) => {
    const places = decimals(home, place);
    return inSmallest(0, places, parsed("not-a-number", parseRate)(doc, place));
  };

type PlanBank = { readonly bank: Bank; readonly costBefore: Rational; readonly earnedBefore: Rational };

/** The bank at the start of the plan, with the interest that is not charged or paid yet. */
const planBank =
  (home: string): Reader<PlanBank> =>
  (doc, place) => {
    only([...bankNames, "costBefore", "earnedBefore"], doc, place);
    return {
      bank: bank(home)(doc, place),
      costBefore: fieldOr(zero, part(home), doc, place, "costBefore"),
      earnedBefore: fieldOr(zero, part(home), doc, place, "earnedBefore"),
    };
  };

/** No overdraft, no interest, and none left over. */
const noPlanBank: PlanBank = {
  bank: { overdraft: 0n, overdraftYearly: zero, savingsAbove: 0n, savingsYearly: zero },
  costBefore: zero,
  earnedBefore: zero,
};

const band =
  (home: string): Reader<Band> =>
  (doc, place) => {
    only(["above", "percent"], doc, place);
    const places = decimals(home, place);
    return { above: field(amount(places), doc, place, "above"), share: field(percent, doc, place, "percent") };
  };

/** Says what is wrong with a tax year that `validTaxYear` refuses. */
function explainTax(t: TaxYear, month: bigint, onDay: bigint, place: string): never {
  if (month < 1n || month > 12n) fail("not-a-month", `${place}.month`, String(month));
  if (onDay < 1n || onDay > 28n) fail("not-in-every-month", `${place}.day`, String(onDay));
  t.bands.forEach((b, i) => {
    if (less(one, b.share)) fail("more-than-all", `${place}.bands[${i}].percent`, formatPercent(b.share));
    const next = t.bands[i + 1];
    if (next && next.above <= b.above) fail("bands-not-rising", `${place}.bands[${i + 1}].above`);
  });
  return fail("does-not-fit", place);
}

const taxYear =
  (home: string): Reader<TaxYear> =>
  (doc, place) => {
    only(["month", "day", "before", "bands"], doc, place);
    const places = decimals(home, place);
    const month = fieldOr(1n, exact, doc, place, "month");
    const onDay = fieldOr(1n, exact, doc, place, "day");
    const before = fieldOr(0n, amount(places), doc, place, "before");
    const bands = fieldOr([], list(band(home)), doc, place, "bands");
    const t = { month: clamped(month), day: clamped(onDay), bands, before };
    return validTaxYear(t) ? t : explainTax(t, month, onDay, place);
  };

/** A tax year with no bands, from 1 January. */
const noTaxYear: TaxYear = { month: 1, day: 1, bands: [], before: 0n };

/** Reads a plan and refuses one that `validPlan` does not accept. */
const plan: Reader<Plan> = (doc, place) => {
  only(
    ["start", "stop", "home", "opening", "accounts", "floor", "bank", "taxYear", "quotes", "rules", "tree"],
    doc,
    place,
  );
  const start = field(day, doc, place, "start");
  const stop = field(day, doc, place, "stop");
  if (stop < start) fail("ends-before-start", `${place}.stop`, writeDay(stop));
  const home = field(text, doc, place, "home");
  const places = decimals(home, `${place}.home`);
  const quotes = fieldOr([], list(planQuote(home)), doc, place, "quotes");
  const known = knownCurrencies(home, quotes);
  if (!distinct(known)) fail("repeated-currency", `${place}.quotes`);
  const accounts = fieldOr([], list(account(home)), doc, place, "accounts");
  accounts.forEach((m, i) => {
    if (!known.includes(m.currency)) fail("no-rate", `${place}.accounts[${i}].currency`, m.currency);
  });
  const floor = fieldOr(1n, amount(places), doc, place, "floor");
  if (floor < 1n) fail("floor-too-low", `${place}.floor`, formatAmount(places, floor));
  const opening = field(parsed("not-money", (s) => parseSigned(places, s)), doc, place, "opening");
  const atStart = fieldOr(noPlanBank, planBank(home), doc, place, "bank");
  const tax = fieldOr(noTaxYear, taxYear(home), doc, place, "taxYear");
  const rules = fieldOr([], list(rule(home, start, stop, [])), doc, place, "rules");
  const here: Here = { home, known, stop, since: start, loans: [] };
  const read: Plan = {
    start,
    stop,
    home,
    opening,
    accounts,
    floor,
    bank: atStart.bank,
    costBefore: atStart.costBefore,
    earnedBefore: atStart.earnedBefore,
    taxYear: tax,
    quotes,
    rules,
    tree: field(tree(maxDepth, here), doc, place, "tree"),
  };
  if (!distinct(choicesOf(read.tree))) fail("repeated-choice", `${place}.tree`);
  return validPlan(read) && planFits(read) ? read : fail("does-not-fit", `${place}.tree`);
};

/* Picks */

/** Every choice in a tree, with the number of its options. */
function optionCounts(t: Tree, counts = new Map<number, number>()): Map<number, number> {
  if (t.kind === "step") return optionCounts(t.next, counts);
  if (t.kind === "stop") return counts;
  if (t.kind === "choice") counts.set(t.id, t.ways.length);
  for (const way of t.ways) optionCounts(way.tree, counts);
  return counts;
}

type Pick = readonly [choice: number, option: number];

/** Reads the user's picks. The engine takes a number that is too large to mean the last option, so a mistaken one is
 * refused here. */
const picks =
  (p: Plan): Reader<Pick[]> =>
  (doc, place) => {
    const pairs = list((pick: Doc, at: string) => {
      only(["choice", "option"], pick, at);
      return [field(exact, pick, at, "choice"), field(exact, pick, at, "option")] as const;
    })(doc, place);
    const counts = optionCounts(p.tree);
    const read = pairs.map(([choice, option], i): Pick => {
      const count = counts.get(clamped(choice));
      if (count === undefined) fail("unknown-choice", `${place}[${i}].choice`, String(choice));
      if (option >= BigInt(count)) fail("unknown-option", `${place}[${i}].option`, String(option));
      return [Number(choice), Number(option)];
    });
    return distinct(read.map(([choice]) => choice)) ? read : fail("repeated-pick", place);
  };

/** Whether these picks can be read again. */
function picksFit(p: Plan, pairs: readonly Pick[]): boolean {
  const counts = optionCounts(p.tree);
  return pairs.every(([choice, option]) => option < (counts.get(choice) ?? 0)) && distinct(pairs.map(([c]) => c));
}

/* Choices that look alike */

/** What the user sees of every choice in a tree: its day and the names of its options. */
type Face = { readonly day: Day; readonly names: readonly string[] };

function faces(t: Tree, seen = new Map<number, Face>()): Map<number, Face> {
  if (t.kind === "step") return faces(t.next, seen);
  if (t.kind === "stop") return seen;
  if (t.kind === "choice") seen.set(t.id, { day: t.day, names: t.ways.map((way) => way.label) });
  for (const way of t.ways) faces(way.tree, seen);
  return seen;
}

const sameNames = (a: readonly string[] | undefined, b: readonly string[] | undefined): boolean =>
  a?.length === b?.length && (a ?? []).every((name, i) => name === b![i]);

/** Whether no way through a tree meets two choices that look the same. A choice looks like the first of its group. */
function neverTwice(t: Tree, groups: readonly (readonly number[])[]): boolean {
  const looks = new Map<number, number>();
  for (const group of groups) {
    for (const id of group) if (!looks.has(id)) looks.set(id, group[0]!);
  }
  const above = new Set<number>();
  const walk = (at: Tree): boolean => {
    if (at.kind === "step") return walk(at.next);
    if (at.kind === "stop") return true;
    if (at.kind === "event") return at.ways.every((way) => walk(way.tree));
    const look = looks.get(at.id) ?? at.id;
    if (above.has(look)) return false;
    above.add(look);
    const fine = at.ways.every((way) => walk(way.tree));
    above.delete(look);
    return fine;
  };
  return walk(t);
}

/** Whether these groups of alike choices can be used. A group has at least two choices of the plan, and no choice is in
 * two groups. Alike choices have the same day and the same options, in the same order. They have the same pick, or none
 * of them has one. No way through the plan meets two of them. */
function alikeFit(p: Plan, pairs: readonly Pick[], groups: readonly (readonly number[])[]): boolean {
  const seen = faces(p.tree);
  const picked = new Map(pairs);
  return (
    groups.every((group) => {
      // It is enough to compare each with the first.
      const first = seen.get(group[0]!);
      return (
        group.length >= 2 &&
        group.every((id) => {
          const face = seen.get(id);
          return (
            face !== undefined &&
            face.day === first?.day &&
            sameNames(face.names, first.names) &&
            picked.get(id) === picked.get(group[0]!)
          );
        })
      );
    }) &&
    distinct(groups.flat()) &&
    neverTwice(p.tree, groups)
  );
}

/** Says what is wrong with groups that `alikeFit` refuses. */
function explainAlike(p: Plan, pairs: readonly Pick[], written: readonly (readonly bigint[])[], place: string): never {
  const seen = faces(p.tree);
  const picked = new Map(pairs);
  const groups = written.map((group) => group.map(clamped));
  groups.forEach((group, i) => {
    const here = `${place}[${i}]`;
    if (group.length < 2) fail("alike-to-none", here);
    group.forEach((id, n) => {
      if (!seen.has(id)) fail("unknown-choice", `${here}[${n}]`, String(written[i]![n]));
    });
    // The first pair that differs is one with the first choice, so only those pairs are looked at.
    const first = group[0]!;
    for (const id of group) {
      if (seen.get(id)!.day !== seen.get(first)!.day) fail("different-days", here);
      if (!sameNames(seen.get(id)!.names, seen.get(first)!.names)) fail("different-options", here);
      if (picked.get(id) !== picked.get(first)) fail("different-picks", here);
    }
  });
  if (!distinct(groups.flat())) fail("repeated-alike", place);
  groups.forEach((group, i) => {
    if (!neverTwice(p.tree, [group])) fail("alike-in-a-row", `${place}[${i}]`);
  });
  return fail("does-not-fit", place);
}

/** Reads the groups of choices that look alike. */
const alike =
  (p: Plan, pairs: readonly Pick[]): Reader<number[][]> =>
  (doc, place) => {
    const written = list(list(exact))(doc, place);
    const groups = written.map((group) => group.map(clamped));
    return alikeFit(p, pairs, groups) ? groups : explainAlike(p, pairs, written, place);
  };

/* Ranges */

/** Every item in a tree. */
export function allItems(t: Tree): Item[] {
  if (t.kind === "stop") return [];
  if (t.kind === "step") return [...t.items, ...allItems(t.next)];
  return t.ways.flatMap((way) => allItems(way.tree));
}

/** The numbers of all the loans in a tree. */
export const loanIds = (t: Tree): number[] => loansAfter([], allItems(t));

/** A range is about a rate that the plan has. */
export function knownRange(p: Plan, { rate: moving }: Range): boolean {
  return moving.kind === "exchange"
    ? p.quotes.some((q) => q.currency === moving.currency)
    : loanIds(p.tree).includes(moving.loan);
}

/** What the program checks before it uses a range. */
export const validRange = (r: Range): boolean =>
  atMost(r.low, r.high) && (r.rate.kind === "exchange" ? less(zero, r.low) : atMost(zero, r.low));

/** Reads a range. Exchange rates are written as in a quote, and loan rates as a percentage. */
const range =
  (p: Plan): Reader<Range> =>
  (doc, place) => {
    const kind = field(text, doc, place, "rate");
    let r: Range;
    if (kind === "exchange") {
      only(["rate", "currency", "low", "high"], doc, place);
      const currency = field(text, doc, place, "currency");
      const foreign = decimals(currency, `${place}.currency`);
      const home = decimals(p.home, place);
      const low = field(rate, doc, place, "low");
      const high = field(rate, doc, place, "high");
      r = {
        rate: { kind, currency },
        low: inSmallest(home, foreign, low),
        high: inSmallest(home, foreign, high),
      };
    } else if (kind === "loan") {
      only(["rate", "loan", "low", "high"], doc, place);
      const id = field(nat, doc, place, "loan");
      const low = field(percent, doc, place, "low");
      const high = field(percent, doc, place, "high");
      r = { rate: { kind, loan: id }, low, high };
    } else return fail("unknown-kind", `${place}.rate`, kind);
    if (!knownRange(p, r)) fail("unknown-rate", place);
    return validRange(r) ? r : fail("not-a-range", `${place}.high`);
  };

function rangeFits(p: Plan, r: Range): boolean {
  if (!knownRange(p, r) || !validRange(r)) return false;
  if (r.rate.kind === "loan") return fitsShare(r.low) && fitsShare(r.high);
  const { currency } = r.rate;
  return inCurrency(p.home, (h) =>
    inCurrency(currency, (f) => fitsRate(inSmallest(f, h, r.low)) && fitsRate(inSmallest(f, h, r.high))),
  );
}

const rateName = (moving: Moving): string =>
  moving.kind === "exchange" ? `exchange ${moving.currency}` : `loan ${moving.loan}`;

/* A whole file */

/** Whether everything that is saved can be written and read again. */
export const fitsSaved = (s: Saved): boolean =>
  planFits(s.plan) &&
  picksFit(s.plan, s.picks) &&
  s.wishes.every((w) => ruleFits(s.plan.home, w.rule) && inCurrency(s.plan.home, (d) => fitsAmount(d, w.worth))) &&
  s.ranges.every((r) => rangeFits(s.plan, r)) &&
  distinct(s.ranges.map((r) => rateName(r.rate))) &&
  alikeFit(s.plan, s.picks, s.alike);

/** Reads a plan with everything that is saved with it. `more` names the other fields that a request may have. */
export function readSaved(more: readonly string[], doc: Doc): Saved {
  only(["rainproof", "name", "plan", "picks", "wishes", "ranges", "alike", ...more], doc, "");
  const written = fieldOr(BigInt(version), exact, doc, "", "rainproof");
  if (written === 0n || written > BigInt(version)) fail("other-version", "rainproof", String(written));
  const name = fieldOr("", text, doc, "", "name");
  const p = field(plan, doc, "", "plan");
  const pairs = fieldOr([], picks(p), doc, "", "picks");
  const wishes = fieldOr([], list(wish(p)), doc, "", "wishes");
  const ranges = fieldOr([], list(range(p)), doc, "", "ranges");
  const groups = fieldOr([], alike(p, pairs), doc, "", "alike");
  const saved: Saved = { name, plan: p, picks: pairs, wishes, ranges, alike: groups };
  if (!distinct(ranges.map((r) => rateName(r.rate)))) fail("repeated-range", "ranges");
  return validPlan(p) && fitsSaved(saved) ? saved : fail("does-not-fit", "plan");
}
