import { ask as engine } from "./engine-client";
import { type Document, type Turns, type Work, documentOf } from "./plan";
import * as shelf from "./shelf";
import type { mathematicsAnswer, modelAnswer, openAnswer } from "../engine/mathematics.ts";
import type { proofAnswer } from "../engine/proof-file.ts";
import english from "./statements.en.json";
import french from "./statements.fr.json";
import portuguese from "./statements.pt.json";
import spanish from "./statements.es.json";
import italian from "./statements.it.json";
import german from "./statements.de.json";
import hebrew from "./statements.he.json";
import arabic from "./statements.ar.json";
import chinese from "./statements.zh.json";
import japanese from "./statements.ja.json";
import { language } from "./text";

/** The questions that the interface asks the engine, and the answers. Amounts, rates and chances are text
 * throughout. `Rainproof/File/Read.lean` says which fields each kind of item has. */

export type Point = { day: string; least: string; most: string };
export type Short = { day: string; short: string };

export type Debt = {
  id: number;
  what: string;
  currency: string;
  instalment: string;
  lastPayment: string | null;
  lastDay: string | null;
  total: string;
  /** The user owed this already when the plan started. */
  owed: boolean;
  paidInPlan: boolean;
  clears: boolean;
};

type Week = { first: string; last: string };

export type Run = { times: number; points: Point[] };

/** What the picture needs, whether or not choices are open. */
type Seen = {
  /** The least that the user wants to keep. */
  floor: string;
  ends: { turns: Turns; reachable: boolean; final: string; failure: Short | null }[];
  marks: { turns: Turns; lasts: boolean }[];
  band: Point[];
  /** Random runs of the plan, those along the same branch together. `times` is how many. */
  runs: Run[];
  /** The exact average of all branches by their chances, rounded down to the cent. */
  averageLine: Point[];
  /** Where the money is in the middle 95% of the random runs, on each day. */
  middle: Point[];
  /** The 95% interval of the average, by the bootstrap from the random runs. */
  interval: Point[];
  next: { id: number; day: string; turns: Turns } | null;
};

/** The answers when every choice has been made. */
export type Settled = Seen & {
  settled: true;
  neverBroke: boolean;
  failure: (Short & { trail: string[] }) | null;
  safe: string;
  /** The same without ever using the overdraft. */
  safeOwn: string;
  worst: { final: string; trail: string[] | null };
  chanceBroke: string;
  average: { amount: string; exact: boolean };
  debts: Debt[];
  rules: { hold: boolean; broken: { trail: string[]; week: Week; what: string } | null };
  branches: { trail: string[]; chance: string; final: string }[];
  theorems: Record<string, string>;
};

type Outlook = {
  neverBroke: boolean;
  safe: string;
  safeOwn: string;
  worst: string;
  rules: boolean;
  theorems: Record<string, string>;
};

/** Said while an open choice looks like another one. `branches` is how many Lean goes through to try every way to
 * pick, or `null` if there are more than `most`. It then does not look for the right choices. */
export type Alike = { branches: number | null; most: number };

/** The answers when some choices are open: whatever the user chooses, and with the right ones. */
export type Open = Seen & {
  settled: false;
  alike: Alike | null;
  whatever: Outlook;
  right: Outlook | null;
};

export type Answer = Settled | Open;

export type Fix = { rules: boolean } & (
  | { kind: "add-money"; amount: string; opening: string }
  | { kind: "pick"; choice: number; option: number }
  | { kind: "drop"; choice: number; options: number[] }
  | { kind: "move"; turns: Turns; item: number; day: string; until: string | null }
);

/** A branch that fails, for each kind of check that can fail on one. No fixes are looked for in a plan with
 * choices that look alike. */
export type Shown = {
  money:
    | (Short & {
        whatever: boolean;
        turns: Turns;
        trail: string[];
        fixes: Fix[] | null;
        theorem: string | null;
      })
    | null;
  rules: { turns: Turns; trail: string[]; week: Week; rule: number; what: string } | null;
};

/** How money changes along one branch. */
export type Along = {
  turns: Turns;
  trail: string[];
  points: Point[];
  final: string;
  failure: Short | null;
};

/** An exact number, or one that is rounded down. */
export type Amount = { amount: string; exact: boolean };

type Bounds = { sure: string; reached: string; rates: string[] };

/** What happens at every rate in the ranges. `rates` has one rate for each range, in order. */
export type Ranged = {
  answer: "yes" | "no" | "unsettled";
  least: string;
  rates?: string[];
  failure?: Short & { trail: string[] };
  rule?: { trail: string[]; what: string; week: Week };
  branches: { trail: string[]; lasts: boolean; low: Bounds; high: Bounds }[];
  theorems: Record<string, string>;
};

/** What one way to choose gives, and how much less that is than the best of those shown. */
export type Chosen = {
  picks: { choice: number; option: number }[];
  neverBroke: boolean;
  worst: string;
  average: Amount;
  chanceBroke: string;
  hours: Amount;
  wished: Amount;
  less: { worst: string; average: Amount; chanceBroke: string; hours: Amount };
};
export type Goal = "safest" | "richest" | "freest" | "least-risk";
/** `plans` is `null` if there are too many ways to pick, and `limited` is while open choices look alike. */
export type Compared = {
  alike: Alike | null;
  plans: ({ goal: Goal } & ({ found: false } | ({ found: true } & Chosen)))[] | null;
  limited:
    | null
    | { found: false }
    | ({ found: true; best: boolean; score: Amount; bound: Amount } & Chosen);
  theorems: Record<string, string>;
};

type OnDay = { day: string; trail: string[] };
export type Payment = OnDay & {
  kind: "income" | "bill" | "help" | "pay-back" | "loan" | "loan-payment";
  what: string;
  amount: string;
  currency: string;
};
export type Branching = OnDay & { kind: "choice" | "event"; id: number; turns: Turns };
/** A payment, a choice or an event, and its day. */
export type Dated = Payment | Branching;

/** What the plan expected for today, and the plan that goes on from today. */
export type Month = { expected: string; saved: Document | null };

/** There is no file while open choices look alike. */
/** The engine's own answer: the part of the file about this plan, and each theorem in it. */
export type ProofFile = ReturnType<typeof proofAnswer>;
export type Statements = Record<string, { says: string; lean: string }>;

/** The European Central Bank's rates that the page carries, for one home currency. */
export type Reference = {
  day: string;
  source: string;
  rates: { currency: string; units: string }[];
};

export type Shelf = {
  files: { file: string; name: string; day: string; complete: boolean }[];
};
export type Kept = { file: string; version: string };

export type Problem = { code: string; place: string; found: string };
export type Result<A> = { ok: true; answer: A } | { ok: false; problem: Problem };

const ask = async <A>(question: string, body: object, signal?: AbortSignal): Promise<Result<A>> =>
  (await engine(question, JSON.stringify(body), signal)) as Result<A>;

export const check = (work: Work, signal: AbortSignal) =>
  ask<Answer>("check", documentOf(work), signal);

export const show = (work: Work) => ask<Shown>("show", documentOf(work));

export const along = (work: Work, turns: Turns, signal: AbortSignal) =>
  ask<Along>("line", { ...documentOf(work), turns }, signal);

export const ranged = (work: Work, signal: AbortSignal) =>
  ask<Ranged>("range", documentOf(work), signal);

/** `most` is the highest chance of running out that the user accepts, as a percentage. */
export const compare = (work: Work, most: string | null, signal: AbortSignal) =>
  ask<Compared>("compare", { ...documentOf(work), most }, signal);

export const dates = (work: Work, signal: AbortSignal) =>
  ask<{ dates: Dated[] }>("dates", documentOf(work), signal);

export const month = (work: Work, turns: Turns, today: string, opening: string | null) =>
  ask<Month>("month", { ...documentOf(work), turns, today, opening });

/** `document` is a plan as text of the document, such as the one in a proof file. */
export const proofOf = (document: string, signal?: AbortSignal) =>
  engine("proof", document, signal) as Promise<Result<ProofFile>>;

export const proof = (work: Work, signal: AbortSignal) =>
  proofOf(JSON.stringify(documentOf(work)), signal);

/** The plan as a decision process and as a term of a logic. The engine is a part of this page, so its own types say what
 * it answers. */
export type Mathematics = ReturnType<typeof mathematicsAnswer>;
export type Model = ReturnType<typeof modelAnswer>;
export type OpenPart = ReturnType<typeof openAnswer>;

export const mathematics = (work: Work, signal: AbortSignal) =>
  ask<Mathematics>("mathematics", documentOf(work), signal);

export const model = (work: Work, signal: AbortSignal) => ask<Model>("model", documentOf(work), signal);

/** What has to be promised if somebody else plans what comes after these turns. */
export const openPart = (work: Work, turns: Turns, signal: AbortSignal) =>
  ask<OpenPart>("open", { ...documentOf(work), turns }, signal);

const translated: Record<typeof language, Record<string, string>> = {
  en: {},
  pt: portuguese,
  fr: french,
  es: spanish,
  it: italian,
  de: german,
  he: hebrew,
  ar: arabic,
  zh: chinese,
  ja: japanese,
};

/** The statements that are behind the answers: what each says in plain words, in the language of the page, and its
 * Lean text. */
export function statements(): Statements {
  const plain: Record<string, string> = translated[language];
  return Object.fromEntries(
    Object.entries(english).map(([name, { says, lean }]) => [name, { says: plain[name] ?? says, lean }]),
  );
}

export const rates = (home: string) => ask<Reference>("rates", { home });

export const files = () => shelf.files();

export const openFile = (file: string) => shelf.openFile(file);

export const saveFile = (work: Work, kept: Kept | null, today: string) =>
  shelf.saveFile(documentOf(work), kept, today);

export const deleteFile = (file: string) => shelf.deleteFile(file);
