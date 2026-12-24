/**
 * Questions and answers, as in `App/Api.lean`.
 *
 * This is the only way into the engine. A question comes with the text of a document, which is the plan and everything
 * saved with it, and the answer is a plain object that can be written as JSON. Amounts, rates and chances in it are
 * text.
 */

import { Alike } from "./alike.ts";
import { checkAnswer } from "./checks.ts";
import { compareAnswer } from "./compare.ts";
import { datesAnswer } from "./dates.ts";
import { type Doc, parseDocument } from "./document.ts";
import { showAnswer } from "./fixes.ts";
import { mathematicsAnswer, modelAnswer, openAnswer } from "./mathematics.ts";
import { monthAnswer } from "./month.ts";
import { lineAnswer, pictureAnswer, reaches } from "./picture.ts";
import { proofAnswer } from "./proof-file.ts";
import { rangeAnswer } from "./ranges.ts";
import { day, field, list, nat, only, optionalField, parsed, percent, readSaved, text } from "./read.ts";
import { ratesAnswer } from "./reference.ts";
import { InputError, type Saved } from "./saved.ts";
import { type Shape, shapeOf } from "./search.ts";
import { decimalsOf, parseSigned } from "./text.ts";
import { type Tree, type Turns, isPlace } from "./tree.ts";

export type Problem = { code: string; place: string; found: string };
export type Result = { ok: true; answer: unknown } | { ok: false; problem: Problem };

/** Reads the turns to a place in the tree: the option or outcome at each branching point. */
const turnsOf = (doc: Doc): Turns => field(list(nat), doc, "", "turns");

/** The same, and refuses turns that do not lead to the end of a branch, or to any place in the tree. */
function wayTo({ plan }: Saved, doc: Doc, isThere: (tree: Tree, turns: Turns) => boolean): Turns {
  const turns = turnsOf(doc);
  if (!isThere(plan.tree, turns)) throw new InputError("unknown-branch", "turns");
  return turns;
}

/** A question about a saved plan, and the fields that it has besides those of the plan. */
type Asked = { more: readonly string[]; answer: (saved: Saved, doc: Doc, shape: Shape) => unknown };

const about: Record<string, Asked> = {
  /** Every check, and the picture. */
  check: {
    more: [],
    answer(saved, _, shape) {
      const alike = new Alike(saved, shape);
      return { ...checkAnswer(saved, shape, alike), ...pictureAnswer(saved, shape, alike) };
    },
  },
  /** A branch that fails, and changes that would help. */
  show: { more: [], answer: (saved, _, shape) => showAnswer(saved, shape, new Alike(saved, shape)) },
  /** How money changes along one branch. */
  line: { more: ["turns"], answer: (saved, doc, shape) => lineAnswer(saved.plan, shape, wayTo(saved, doc, reaches)) },
  /** Every rate in the ranges. */
  range: {
    more: [],
    answer(saved) {
      if (saved.ranges.length === 0) throw new InputError("missing", "ranges");
      return rangeAnswer(saved);
    },
  },
  /** The best way to choose for each goal. */
  compare: {
    more: ["most"],
    answer: (saved, doc, shape) => compareAnswer(saved, optionalField(percent, doc, "", "most"), shape),
  },
  /** Everything with a date. */
  dates: { more: [], answer: (saved, _, shape) => datesAnswer(saved, shape) },
  /** The plan from today on. */
  month: {
    more: ["turns", "today", "opening"],
    answer(saved, doc) {
      const today = field(day, doc, "", "today");
      const places = decimalsOf(saved.plan.home) ?? 2;
      const opening = optionalField(parsed("not-money", (s) => parseSigned(places, s)), doc, "", "opening");
      return monthAnswer(saved, turnsOf(doc), today, opening);
    },
  },
  /** The part of the proof file that is about this plan, and what is proved in it. */
  proof: { more: [], answer: (saved, _, shape) => proofAnswer(saved, shape, new Alike(saved, shape)) },
  // The last three are not in the original program.
  /** The plan as a Markov decision process, and its lative logic. */
  mathematics: { more: [], answer: (saved, _, shape) => mathematicsAnswer(saved, shape) },
  /** The process in the language of model checkers. */
  model: { more: [], answer: (saved) => modelAnswer(saved) },
  /** What has to be promised about a part of the plan that somebody else will write. */
  open: { more: ["turns"], answer: (saved, doc) => openAnswer(saved, wayTo(saved, doc, isPlace)) },
};

function find(question: string, body: string): unknown {
  const doc = parseDocument(body);
  if (question === "rates") {
    only(["home"], doc, "");
    return ratesAnswer(field(text, doc, "", "home"));
  }
  const asked = about[question];
  if (!asked) throw new InputError("unknown-question", "", question);
  const saved = readSaved(asked.more, doc);
  return asked.answer(saved, doc, shapeOf(saved.plan));
}

/** Answers a question. What cannot be used in the document comes back as a problem. */
export function answer(question: string, body: string): Result {
  try {
    if (question === "complete") return { ok: true, answer: { complete: isComplete(body) } };
    return { ok: true, answer: find(question, body) };
  } catch (e) {
    if (!(e instanceof InputError)) throw e;
    return { ok: false, problem: { code: e.code, place: e.place, found: e.found } };
  }
}

/** Whether a document holds a plan that can be checked. */
function isComplete(body: string): boolean {
  try {
    readSaved([], parseDocument(body));
    return true;
  } catch (e) {
    if (e instanceof InputError) return false;
    throw e;
  }
}
