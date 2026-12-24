/**
 * Writing a plan, as in `Rainproof/File/Write.lean`. A field that is not used is written as `null`.
 */

import type { Bank, Band, Quote, TaxYear } from "./bank.ts";
import { type Day, writeDay } from "./calendar.ts";
import { type Doc, printDocument } from "./document.ts";
import type { Rational } from "./rational.ts";
import { version } from "./read.ts";
import type { Range, Saved } from "./saved.ts";
import { decimalsOf, formatAmount, formatPercent, formatRate, inSmallest } from "./text.ts";
import type { Fact, IncomeTax, Item, Plan, Rule, Tree, Wish } from "./tree.ts";

type Fields = [string, Doc][];

const none: Doc = { kind: "null" };
const str = (value: string): Doc => ({ kind: "str", value });
const num = (value: number | bigint): Doc => ({ kind: "num", value: BigInt(value) });
const bool = (value: boolean): Doc => ({ kind: "bool", value });
const arr = (items: Doc[]): Doc => ({ kind: "arr", items });
const obj = (fields: Fields): Doc => ({ kind: "obj", fields });

const optional = <A>(write: (value: A) => Doc, value: A | null): Doc => (value === null ? none : write(value));

const dayDoc = (d: Day): Doc => str(writeDay(d));
const percentDoc = (q: Rational): Doc => str(formatPercent(q));
const perWeekDoc = (hours: bigint): Doc => str(formatAmount(2, hours));

const placesOf = (currency: string): number => decimalsOf(currency) ?? 2;

/** An amount in the main unit of its currency. */
const amountDoc = (currency: string, n: bigint): Doc => str(formatAmount(placesOf(currency), n));

/** `inSmallest` the other way round: a rate as banks and newspapers write it. */
const unitsDoc = (home: string, foreign: string, units: Rational): Doc =>
  str(formatRate(inSmallest(placesOf(foreign), placesOf(home), units)));

/** The last day of something that happens every month, unless it happens only once. */
const untilDoc = (first: Day, last: Day): Doc => (last === first ? none : dayDoc(last));

const quoteFields = (home: string, q: Quote): Fields => [
  ["currency", str(q.currency)],
  ["units", unitsDoc(home, q.currency, q.units)],
  ["feePercent", percentDoc(q.fee)],
];

const bankFields = (home: string, k: Bank): Fields => [
  ["overdraft", amountDoc(home, k.overdraft)],
  ["overdraftPercent", percentDoc(k.overdraftYearly)],
  ["savingsAbove", amountDoc(home, k.savingsAbove)],
  ["savingsPercent", percentDoc(k.savingsYearly)],
];

/** The share that is taken, and whether the bands apply instead. */
const taxFields = (tax: IncomeTax): Fields => [
  ["taxPercent", optional(percentDoc, tax)],
  ["taxBands", bool(tax === null)],
];

function factFields(home: string, f: Fact): Fields {
  switch (f.kind) {
    case "income":
      return [
        ["kind", str(f.kind)],
        ["day", dayDoc(f.first)],
        ["until", untilDoc(f.first, f.last)],
        ["amount", amountDoc(f.money.currency, f.money.amount)],
        ["currency", str(f.money.currency)],
        ...taxFields(f.tax),
      ];
    case "bill":
      return [
        ["kind", str(f.kind)],
        ["day", dayDoc(f.first)],
        ["until", untilDoc(f.first, f.last)],
        ["amount", amountDoc(f.money.currency, f.money.amount)],
        ["currency", str(f.money.currency)],
      ];
    case "help":
      return [
        ["kind", str(f.kind)],
        ["who", str(f.who)],
        ["day", dayDoc(f.day)],
        ["amount", amountDoc(f.money.currency, f.money.amount)],
        ["currency", str(f.money.currency)],
        ["payBack", optional(dayDoc, f.payBack)],
      ];
    case "loan": {
      const l = f.loan;
      return [
        ["kind", str(f.kind)],
        ["id", num(l.id)],
        ["day", dayDoc(l.day)],
        ["currency", str(l.currency)],
        ["amount", amountDoc(l.currency, l.amount)],
        ["setUpFee", amountDoc(l.currency, l.setUpFee)],
        ["yearlyPercent", percentDoc(l.yearly)],
        ["payments", num(l.payments)],
        ["first", dayDoc(l.first)],
        ["instalment", optional((n) => amountDoc(l.currency, n), l.typed)],
        ["earlyPercent", percentDoc(l.earlyFee)],
        ["lateFee", amountDoc(l.currency, l.lateFee)],
      ];
    }
    case "loan-rate":
      return [["kind", str(f.kind)], ["loan", num(f.loan)], ["day", dayDoc(f.day)],
        ["yearlyPercent", percentDoc(f.yearly)]];
    case "repay-early":
      return [["kind", str(f.kind)], ["loan", num(f.loan)], ["day", dayDoc(f.day)]];
    case "exchange":
      return [["kind", str(f.kind)], ["day", dayDoc(f.day)], ...quoteFields(home, f.quote)];
    case "bank":
      return [["kind", str(f.kind)], ["day", dayDoc(f.day)], ...bankFields(home, f.bank)];
    case "time":
      return [
        ["kind", str(f.kind)],
        ["use", str(f.use)],
        ["place", str(f.place)],
        ["perWeek", perWeekDoc(f.perWeek)],
        ["day", dayDoc(f.first)],
        ["until", dayDoc(f.last)],
      ];
  }
}

const itemDoc = (home: string, i: Item): Doc =>
  obj([
    ["what", str(i.what)],
    ["source", str(i.source.text)],
    ["sourceDay", optional(dayDoc, i.source.day)],
    ...factFields(home, i.fact),
  ]);

function treeDoc(home: string, t: Tree): Doc {
  switch (t.kind) {
    case "stop":
      return obj([["kind", str(t.kind)]]);
    case "step":
      return obj([
        ["kind", str(t.kind)],
        ["items", arr(t.items.map((i) => itemDoc(home, i)))],
        ["next", treeDoc(home, t.next)],
      ]);
    case "choice":
    case "event": {
      const ways = t.ways.map((way) => {
        const weight: Fields = t.kind === "event" ? [["weight", num(way.weight)]] : [];
        return obj([["label", str(way.label)], ...weight, ["tree", treeDoc(home, way.tree)]]);
      });
      return obj([
        ["kind", str(t.kind)],
        ["id", num(t.id)],
        ["day", dayDoc(t.day)],
        [t.kind === "choice" ? "options" : "outcomes", arr(ways)],
      ]);
    }
  }
}

function ruleFields(home: string, { what, limit }: Rule): Fields {
  const rest: Fields =
    limit.kind === "weekly"
      ? [
          ["kind", str(limit.kind)],
          ["use", str(limit.use)],
          ["place", optional(str, limit.place)],
          ["day", dayDoc(limit.first)],
          ["until", dayDoc(limit.last)],
          ["atLeast", bool(limit.atLeast)],
          ["perWeek", perWeekDoc(limit.perWeek)],
        ]
      : [["kind", str(limit.kind)], ["who", optional(str, limit.who)], ["most", amountDoc(home, limit.most)]];
  return [["what", str(what)], ...rest];
}

/** Home money that may have parts of a cent, in the main unit. */
const partDoc = (home: string, q: Rational): Doc => str(formatRate(inSmallest(placesOf(home), 0, q)));

const planBankDoc = (p: Plan): Doc =>
  obj([
    ...bankFields(p.home, p.bank),
    ["costBefore", partDoc(p.home, p.costBefore)],
    ["earnedBefore", partDoc(p.home, p.earnedBefore)],
  ]);

const bandDoc = (home: string, b: Band): Doc =>
  obj([["above", amountDoc(home, b.above)], ["percent", percentDoc(b.share)]]);

const taxYearDoc = (home: string, t: TaxYear): Doc =>
  obj([
    ["month", num(t.month)],
    ["day", num(t.day)],
    ["before", amountDoc(home, t.before)],
    ["bands", arr(t.bands.map((b) => bandDoc(home, b)))],
  ]);

const planDoc = (p: Plan): Doc =>
  obj([
    ["start", dayDoc(p.start)],
    ["stop", dayDoc(p.stop)],
    ["home", str(p.home)],
    ["opening", str(formatAmount(placesOf(p.home), p.opening))],
    ["floor", amountDoc(p.home, p.floor < 0n ? 0n : p.floor)],
    ["bank", planBankDoc(p)],
    ["taxYear", taxYearDoc(p.home, p.taxYear)],
    ["accounts", arr(p.accounts.map((m) =>
      obj([["amount", amountDoc(m.currency, m.amount)], ["currency", str(m.currency)]])))],
    ["quotes", arr(p.quotes.map((q) => obj(quoteFields(p.home, q))))],
    ["rules", arr(p.rules.map((r) => obj(ruleFields(p.home, r))))],
    ["tree", treeDoc(p.home, p.tree)],
  ]);

const wishDoc = (home: string, w: Wish): Doc =>
  obj([["worth", amountDoc(home, w.worth)], ...ruleFields(home, w.rule)]);

const rangeDoc = (home: string, { rate, low, high }: Range): Doc =>
  rate.kind === "exchange"
    ? obj([
        ["rate", str(rate.kind)],
        ["currency", str(rate.currency)],
        ["low", unitsDoc(home, rate.currency, low)],
        ["high", unitsDoc(home, rate.currency, high)],
      ])
    : obj([["rate", str(rate.kind)], ["loan", num(rate.loan)], ["low", percentDoc(low)], ["high", percentDoc(high)]]);

export const savedDocument = (s: Saved): Doc =>
  obj([
    ["rainproof", num(version)],
    ["name", str(s.name)],
    ["plan", planDoc(s.plan)],
    ["picks", arr(s.picks.map(([choice, option]) => obj([["choice", num(choice)], ["option", num(option)]])))],
    ["wishes", arr(s.wishes.map((w) => wishDoc(s.plan.home, w)))],
    ["ranges", arr(s.ranges.map((r) => rangeDoc(s.plan.home, r)))],
    ["alike", arr(s.alike.map((group) => arr(group.map(num))))],
  ]);

/** Saves a plan with everything that belongs to it. */
export const writeSaved = (s: Saved): string => printDocument(savedDocument(s));
