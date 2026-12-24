import type { Problem } from "./api";
import type { Selected } from "./Form";
import {
  type Place,
  type Plan,
  type Turns,
  type Work,
  documentOf,
  everyStretch,
  readPlace,
  sinceDay,
  stretchAt,
} from "./plan";
import { decimal, fill, longDay, text, word } from "./text";

/** What is wrong, in words. An empty field is not a mistake but something still to do. */
export function explain({ code, place, found }: Problem, where: Place | null, plan: Plan): string {
  const empty = ["not-money", "not-a-date", "not-a-percentage", "not-a-rate", "not-a-number"];
  if (found === "" && empty.includes(code)) {
    const isRate = code === "not-a-rate" && where?.at === "quote";
    if (!isRate || plan.quotes[where.n]?.units === "") return text.errors.missing;
  }
  const isDay = /^\d{4}-/.test(found);
  const known = code in text.errors && code !== "missing" && code !== "other";
  return fill(known ? word(text.errors, code) : text.errors.other, {
    code,
    place,
    found: isDay ? longDay(found) : /^-?\d+\.\d+$/.test(found) ? decimal(found) : found,
    since: longDay(where && "turns" in where ? sinceDay(plan, where.turns) : plan.start),
    stop: longDay(plan.stop),
  });
}

/** Whether a problem is only a field that is still empty, which is not a mistake yet. */
export function isMissing(problem: Problem, plan: Plan): boolean {
  return explain(problem, readPlace(problem.place), plan) === text.errors.missing;
}

/** The value at a place that the engine named, such as "plan.tree.items[0].amount". */
const valueAt = (work: Work, place: string): unknown =>
  place.split(/[.[\]]+/).filter(Boolean).reduce<unknown>(
    (at, name) => (typeof at === "object" && at !== null ? (at as Record<string, unknown>)[name] : undefined),
    documentOf(work),
  );

/** How the engine names a stretch. */
function placeOf(plan: Plan, turns: Turns): string {
  return turns.reduce((path, turn, n) => {
    const list = stretchAt(plan.tree, turns.slice(0, n))?.next.kind === "choice" ? "options" : "outcomes";
    return `${path}.next.${list}[${turn}].tree`;
  }, "plan.tree");
}

/** A field that the page can see is still empty, before the engine has said so. Without it, the headline would change
 * back and forth with every letter that is typed. The one that the engine named last comes first. */
export function stillEmpty(work: Work, last: Problem | null): Problem | null {
  const { plan } = work;
  if (last && isMissing(last, plan) && valueAt(work, last.place) === "") return last;
  if (plan.start === "" || plan.stop === "") return null;
  if (plan.opening === "") return { code: "not-money", place: "plan.opening", found: "" };
  let found: Problem | null = null;
  everyStretch(plan.tree, ({ items }, turns) => {
    const n = items.findIndex((item) => item.amount === "");
    if (n >= 0) found ??= { code: "not-money", place: `${placeOf(plan, turns)}.items[${n}].amount`, found: "" };
  });
  return found;
}

/** The form that has the field at a place. */
export function partOf(place: Place, { plan, ranges, alike }: Work): Selected {
  let start: Selected = { turns: [], part: "stretch" };
  switch (place.at) {
    case "alike": {
      // The first of these choices that is still in the tree.
      const group = alike[place.n] ?? [];
      everyStretch(plan.tree, ({ next }, turns) => {
        const found = next.kind === "choice" && group.includes(next.id);
        if (found && start.part === "stretch") start = { turns, part: "next" };
      });
      return start;
    }
    case "range": {
      // The range of a loan's rate is in the form of the loan.
      const range = ranges[place.n];
      everyStretch(plan.tree, ({ items }, turns) => {
        const item = items.findIndex((i) => range?.rate === "loan" && i.id === range.loan);
        if (item >= 0) start = { turns, part: "stretch", item };
      });
      return start;
    }
    case "item":
      return { turns: place.turns, part: "stretch", item: place.item };
    case "branch":
      return { turns: place.turns, part: "stretch" };
    case "next":
      return { turns: place.turns, part: "next" };
    default:
      return start;
  }
}

/** The name of a place, as the user knows it. In the form that is open, it keeps still while a name is typed. */
export function whereText(place: Place, plan: Plan, isOpen = false): string {
  const fields: Record<string, string> = {
    ...text.fields,
    start: text.forms.start,
    stop: text.forms.stop,
    opening: text.forms.opening,
    floor: text.forms.floor,
    most: text.rules.most,
    above: text.forms.bandAbove,
    percent: text.forms.bandPercent,
    month: text.forms.taxMonth,
    before: text.forms.taxBefore,
    ...(place.at === "tax" && { day: text.forms.taxDay }),
  };
  const field = fields[place.field];
  switch (place.at) {
    case "item": {
      const item = stretchAt(plan.tree, place.turns)?.items[place.item];
      const name = (!isOpen && item?.what) || word(text.items, item?.kind ?? "");
      return field ? fill(text.punctuation.field, { name, field }) : name;
    }
    case "quote": {
      const currency = plan.quotes[place.n]?.currency ?? "";
      return fill(text.fields.units, { foreign: currency, home: plan.home });
    }
    case "band":
      return fill(text.punctuation.field, { name: fill(text.forms.band, { n: place.n + 1 }), field: field ?? place.field });
    case "range":
      return text.forms.mayChange;
    case "alike":
      return text.forms.alike;
    case "account":
      return text.forms.accounts;
    case "rule":
    case "wish":
      return text.rules.title;
    case "branch":
      return text.forms.weight;
    case "next": {
      const next = stretchAt(plan.tree, place.turns)?.next;
      if (!next || next.kind === "stop") return text.tree.title;
      if (isOpen) return next.kind === "choice" ? text.tree.choice : text.tree.event;
      return next.what || text.tree.title;
    }
    default:
      return field ?? text.plan;
  }
}
