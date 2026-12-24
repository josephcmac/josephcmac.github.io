/** A plan as a file of its own: the document, as the original program also writes it. */

import { download } from "./calendar.ts";
import { type Work, workOf } from "./plan.ts";

type Loose = Record<string, unknown>;

const isObject = (value: unknown): value is Loose => typeof value === "object" && value !== null && !Array.isArray(value);
const need = (holds: boolean) => {
  if (!holds) throw new Error("damaged");
};
const listOf = (value: unknown, check: (entry: Loose) => void) => {
  if (value === undefined || value === null) return;
  need(Array.isArray(value));
  for (const entry of value as unknown[]) {
    need(isObject(entry));
    check(entry as Loose);
  }
};
/** Every field is text, a number, a yes or no, or nothing: that is what the editor can show. */
const flat = (entry: Loose) =>
  need(Object.values(entry).every((v) => v === null || ["string", "number", "boolean"].includes(typeof v)));

/** A tree has the shape that the editor needs. An unfinished one has it too. */
function checkTree(tree: unknown, depth: number): void {
  need(depth < 200 && isObject(tree));
  const { kind, items, next, options, outcomes } = tree as Loose;
  if (kind === "step") {
    need(Array.isArray(items));
    listOf(items, (item) => {
      flat(item);
      need(typeof item.kind === "string");
    });
    checkTree(next, depth + 1);
  } else if (kind === "choice" || kind === "event") {
    const branches = kind === "choice" ? options : outcomes;
    need(Array.isArray(branches));
    listOf(branches, (branch) => {
      need(typeof branch.label === "string");
      checkTree(branch.tree, depth + 1);
    });
  } else need(kind === "stop");
}

/** The plan of a document that somebody else may have written. Throws if it is not a plan. */
export function workFrom(file: unknown): Work {
  need(isObject(file));
  // A plan by itself, without what was picked: the original program's examples are such files.
  const saved: unknown = (file as Loose).plan === undefined && (file as Loose).tree !== undefined ? { plan: file } : file;
  const { name, plan, picks, wishes, ranges, alike } = saved as Loose;
  need((name === undefined || typeof name === "string") && isObject(plan));
  const { tree, quotes, accounts, rules, bank, taxYear, ...rest } = plan as Loose;
  flat(rest);
  checkTree(tree, 0);
  for (const list of [quotes, accounts, rules, wishes, ranges]) listOf(list, flat);
  listOf(picks, flat);
  need(bank === undefined || bank === null || isObject(bank));
  if (isObject(taxYear)) listOf(taxYear.bands, flat);
  need(alike === undefined || (Array.isArray(alike) && alike.every(Array.isArray)));
  return workOf(saved);
}

/** Hands the user a copy of a plan. */
export const downloadPlan = (file: string, saved: unknown): void =>
  download(`${file}.json`, "application/json", `${JSON.stringify(saved)}\n`);
