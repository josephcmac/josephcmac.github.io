/** The four questions of the quick start, as the person answers them, and the plan that they make. No browser code is
 * here. The plan is built only with the functions of plan.ts, so it is the plan that a person would build by hand. */
import type { Place } from "./plan.ts";
import {
  type Item,
  type Work,
  addItem,
  branchOut,
  changeBranch,
  changeNext,
  emptyPlan,
  monthsOn,
  newItem,
  newWork,
} from "./plan.ts";

export type Row = { what: string; amount: string; date: number };
/** What each answer to a choice or an event means for the money. With `none`, the amount and how often do not count. */
export type Answer = { label: string; flow: "none" | "in" | "out"; amount: string; often: "once" | "monthly" };
export type Answers = {
  opening: string;
  currency: string;
  months: 6 | 12 | 24;
  income: Row[];
  bills: Row[];
  open: "none" | "choice" | "event";
  what: string;
  /** The last day to choose, or the day that the event is known. */
  day: string;
  /** The chance of the first outcome of an event, from 1 to 9 in 10. */
  likely: number;
  answers: [Answer, Answer];
};
/** The names of the branches that are left without one. */
export type Names = { first: string; second: string };

/** Where a problem of the engine belongs in the questions: the step, the row or answer, and the field. */
export type Spot = { step: 1 | 2 | 3 | 4; list?: "income" | "bills" | "answers"; n?: number; field: string };

/** Nothing typed: the amount and the name are both empty. Such a row is dropped. */
const blank = (text: string): boolean => text.trim() === "";
const dropped = (row: Row): boolean => blank(row.what) && blank(row.amount);

/** The numbers of the rows that are kept, in order. */
const keptRows = (rows: Row[]): number[] => rows.flatMap((row, n) => (dropped(row) ? [] : [n]));

/** The day of the month, from today on, that is `date`. Today counts. */
export function nextDay(today: string, date: number): string {
  const day = Number(today.slice(8, 10));
  return day <= date ? monthsOn(today, 0, date) : monthsOn(today, 1, date);
}

export function freshAnswers(today: string, currency: string): Answers {
  const empty = (): Row => ({ what: "", amount: "", date: 1 });
  const answer = (): Answer => ({ label: "", flow: "none", amount: "", often: "once" });
  return {
    opening: "",
    currency,
    months: 12,
    income: [empty()],
    bills: [empty()],
    open: "none",
    what: "",
    day: monthsOn(today, 1),
    likely: 5,
    answers: [answer(), answer()],
  };
}

/** A row of the plan: money in or a bill, on its day of the month, every month to the end of the plan. */
function rowItem(work: Work, kind: "income" | "bill", row: Row, today: string): Item {
  return { ...newItem(work.plan, [], kind, today), what: row.what, amount: row.amount, day: nextDay(today, row.date) };
}

/** The plan that the answers make. Money in comes first in the first stretch, then the bills. A choice or an event
 * follows that stretch, and each answer that moves money is one item in its branch, also while its amount is empty: a cost that disappears
 * in silence would make the plan look safer than it is. */
export function quickPlan(answers: Answers, today: string, names: Names): Work {
  const stop = monthsOn(today, answers.months);
  let work = newWork({ ...emptyPlan(today, stop, answers.currency), opening: answers.opening });
  for (const row of answers.income) if (!dropped(row)) work = addItem(work, [], rowItem(work, "income", row, today));
  for (const row of answers.bills) if (!dropped(row)) work = addItem(work, [], rowItem(work, "bill", row, today));
  if (answers.open === "none") return work;

  const kind = answers.open;
  const [first, second] = answers.answers;
  const labels: [string, string] = [
    blank(first.label) ? names.first : first.label,
    blank(second.label) ? names.second : second.label,
  ];
  work = branchOut(work, [], kind, labels);
  work = changeNext(work, [], { what: answers.what, day: answers.day });
  if (kind === "event") {
    work = changeBranch(work, [0], { weight: answers.likely });
    work = changeBranch(work, [1], { weight: 10 - answers.likely });
  }
  answers.answers.forEach((answer, n) => {
    if (answer.flow === "none") return;
    const fresh = newItem(work.plan, [n], answer.flow === "in" ? "income" : "bill", today);
    // Paid once: the item has no end. Otherwise it repeats to the end of the plan, as a row does.
    const { until: _, ...once } = fresh;
    const item = answer.often === "once" ? once : fresh;
    work = addItem(work, [n], { ...item, what: answer.label, amount: answer.amount });
  });
  return work;
}

/** Where the engine's problem is, in the questions. Empty rows are not counted, as in `quickPlan`. A problem with no
 * place in the questions gives `null`: the plan then explains it. */
export function rowAt(answers: Answers, place: Place): Spot | null {
  if (place.at === "plan") {
    if (place.field === "opening") return { step: 1, field: "opening" };
    if (place.field === "home") return { step: 1, field: "currency" };
    return null;
  }
  if (place.at === "item" && place.turns.length === 0) {
    const income = keptRows(answers.income);
    const bills = keptRows(answers.bills);
    const fields: Record<string, string | undefined> = { amount: "amount", what: "what", day: "date" };
    const field = fields[place.field];
    if (field === undefined) return null;
    if (place.item < income.length) {
      const n = income[place.item];
      return n === undefined ? null : { step: 2, list: "income", n, field };
    }
    const n = bills[place.item - income.length];
    return n === undefined ? null : { step: 3, list: "bills", n, field };
  }
  if (place.at === "item" && place.turns.length === 1) {
    // The one item of an answer is in its branch. A problem with its day is a problem with the day of the choice.
    if (place.field === "day") return { step: 4, field: "day" };
    const answerFields: Record<string, string | undefined> = { amount: "amount", what: "label", kind: "flow", until: "often" };
    const field = answerFields[place.field];
    return field === undefined ? null : { step: 4, list: "answers", n: place.turns[0] ?? 0, field };
  }
  if (place.at === "next" && place.turns.length === 0) {
    if (place.field === "day") return { step: 4, field: "day" };
    if (place.field === "what" || place.field === "") return { step: 4, field: "what" };
    return null;
  }
  if (place.at === "branch" && place.turns.length === 1) {
    if (place.field === "label") return { step: 4, list: "answers", n: place.turns[0] ?? 0, field: "label" };
    if (place.field === "weight") return { step: 4, field: "likely" };
  }
  return null;
}
