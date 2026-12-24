/** `engine/proof-file.ts` against the original's answer to the question `proof`, without Lean. */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { after, before, test } from "node:test";

import { Alike } from "../engine/alike.ts";
import { parseDocument } from "../engine/document.ts";
import { originalFile, originalProofs, planPart, proofAnswer } from "../engine/proof-file.ts";
import { readSaved } from "../engine/read.ts";
import { shapeOf } from "../engine/search.ts";
import { writeSaved } from "../engine/write.ts";
import {
  askAll, chance, choicesIn, itemsIn, missing, randomPlans, root, startOriginal, withAlike, withPicks, withRanges,
} from "./original.mjs";

const read = (document) => readSaved([], parseDocument(JSON.stringify(document)));

const text = JSON.parse(readFileSync(new URL("../interface/text.en.json", import.meta.url), "utf8"));
const example = JSON.parse(readFileSync(new URL("../interface/example.json", import.meta.url), "utf8"));
const ana = () => ({ rainproof: 3, name: "Ana", plan: example, picks: [], wishes: [], ranges: [], alike: [] });
const dollars = [{ rate: "exchange", currency: "USD", low: "1.00", high: "1.20" }];

/** The interface's sentence, with its gaps filled, as it must be for what Lean's comment says. */
function shown({ key, values }) {
  const sentence = text.proof.says[key];
  assert.ok(sentence, `no sentence for ${key}`);
  const filled = sentence.replace(/\{(\w+)\}/g, (_, gap) => {
    assert.ok(gap in values, `${key} has a gap {${gap}} with nothing to fill it`);
    return values[gap];
  });
  return values.counting ? `${filled} ${text.proof.says.counting}` : filled;
}

/** The interface does not say that somebody goes broke. It says that the money runs out. */
const runOut = (says) => says
  .replace(/the plan never goes broke, keeps every rule and ends with at least (.*)\.$/, "the money never runs out, every rule holds and at least $1 is left at the end.")
  .replace("the plan goes broke or breaks a rule", "the money runs out or a rule is broken")
  .replace("No way to choose keeps every must-have and never goes broke,", "With no way to choose is every must-have kept while the money never runs out,")
  .replace(/that never (goes|go) broke/, (_, word) => (word === "go" ? "with which the money never runs out" : "with which the money never runs out"))
  .replace("it ends with at least this amount", "at least this amount is left at the end")
  .replace("it may end with less than this amount", "less than this amount may be left at the end")
  .replaceAll("the plan never goes broke", "the money never runs out")
  .replaceAll("it never goes broke", "the money never runs out")
  .replaceAll("it may go broke", "the money may run out")
  .replaceAll("going broke", "running out");

const counts = new Map();
const count = (kind, n = 1) => counts.set(kind, (counts.get(kind) ?? 0) + n);

function note(document, names) {
  count("plans");
  const choices = choicesIn(document.plan.tree).length;
  const picks = document.picks.length;
  count(picks === 0 ? "no picks" : picks < choices ? "some picks" : "all picks");
  const items = itemsIn(document.plan.tree);
  if (document.ranges.length > 0) count("with ranges");
  if (document.alike.length > 0) count("with alike choices");
  if (document.wishes.length > 0) count("with wishes");
  if ((document.plan.rules ?? []).length > 0) count("with rules");
  if (items.some((i) => i.kind === "loan")) count("with loans");
  const overdraft = (bank) => Number(bank?.overdraft ?? 0) > 0;
  if (overdraft(document.plan.bank) || items.some((i) => i.kind === "bank" && overdraft(i))) count("with an overdraft");
  if (names === null) count("no file");
  for (const name of names ?? []) count(`theorem ${name.replace(/loan\d+/, "loanN")}`);
}

let original;
before(async () => {
  if (!missing) original = await startOriginal();
});
after(() => {
  original?.stop();
  console.log([...counts].map(([kind, n]) => `${kind}: ${n}`).join("\n"));
});

async function same(documents) {
  const theirs = await askAll(original.ask, documents.map((d) => ["proof", d]), 3);
  documents.forEach((document, n) => {
    const saved = read(document);
    const shape = shapeOf(saved.plan);
    const about = JSON.stringify(document);
    assert.ok(theirs[n].ok, `${about}\n${JSON.stringify(theirs[n])}`);
    const { file, proved } = theirs[n].answer;
    const mine = proofAnswer(saved, shape, new Alike(saved, shape));
    note(document, file === null ? null : proved.map((x) => x.name));
    if (file === null) {
      assert.deepEqual(mine, { file: null, proved: [] }, about);
      return;
    }
    const proofs = originalProofs(saved, shape);
    for (const x of proofs) {
      const cuts = /settled \S+ (\d+)\n/.exec(x.lean);
      if (x.name === "anyRateInTheRanges") count(`ranges settled with ${cuts[1]} cuts`);
    }
    assert.deepEqual(proofs.map(({ name, says }) => ({ name, says })), proved, about);
    assert.equal(originalFile(saved, shape), file, about);

    // The page's part holds the original's theorems as they are, and ends with the plan.
    const part = planPart(saved, shape);
    assert.equal(mine.file, part, about);
    const theorems = file.slice(file.indexOf("def text "), file.indexOf("end Rainproof.ProofFile"));
    assert.ok(part.includes(theorems), about);
    assert.doesNotMatch(part, /^import /m);
    const last = /\n-- rainproof-plan ([A-Za-z0-9+/=]+)\n$/.exec(part);
    assert.ok(last, about);
    assert.equal(Buffer.from(last[1], "base64").toString("utf8"), writeSaved(saved), about);
    // Every theorem of the file is listed, in the order of the file and in the part that it is in.
    assert.deepEqual(mine.proved.map((x) => x.name), [...part.matchAll(/^theorem (\S+)/gm)].map((m) => m[1]).filter((name) => name !== "valid"), about);
    assert.deepEqual(mine.proved.filter((x) => x.part === "answers").map((x) => x.name), proofs.map((x) => x.name), about);
    for (const x of mine.proved) {
      if (x.part !== "answers") note2(x.name);
      assert.equal(x.part, /(^|_)lative_/.test(x.name) ? "logic" : /Policy(_best)?$/.test(x.name) ? "policies" : "answers", x.name);
      assert.equal(shown(x.words), runOut(x.says), `${x.name}\n${about}`);
    }
  });
}

const note2 = (name) => count(`added ${name.replace(/loan\d+/, "loanN")}`);

test("Ana's plan with every pick, with and without ranges", { skip: missing }, async () => {
  const picks = [[], ...[0, 1, 2, 3].map((option) => [{ choice: 1, option }])];
  await same(picks.flatMap((p) => [{ ...ana(), picks: p }, { ...ana(), picks: p, ranges: dollars }]));
});

test("the example of the original", { skip: missing }, async () => {
  const file = JSON.parse(readFileSync(join(root, "examples/ana.json"), "utf8"));
  const plan = file.plan ?? file;
  await same([{ ...ana(), plan }, { ...ana(), plan, ranges: dollars }]);
});

/** Names that would do harm if they were written as text. */
function renamed(document) {
  const odd = ["", "-/ #eval 1 /-", "Zoë \u{1F327}\n\"x\"", "a".repeat(300)];
  let n = 0;
  const tree = (t) => {
    if (t.kind === "step") {
      return { ...t, items: t.items.map((i) => ({ ...i, what: odd[n++ % 4] })), next: tree(t.next) };
    }
    if (t.kind === "stop") return t;
    const key = t.kind === "choice" ? "options" : "outcomes";
    return { ...t, [key]: t[key].map((way) => ({ ...way, label: odd[n++ % 4], tree: tree(way.tree) })) };
  };
  return { ...document, plan: { ...document.plan, tree: tree(document.plan.tree) } };
}

test("names that would do harm as text", { skip: missing }, async () => {
  await same([renamed(ana()), renamed({ ...ana(), picks: [{ choice: 1, option: 2 }] })]);
});

const many = Number(process.env.PLANS ?? 300);
const seed = Number(process.env.SEED ?? 7301);

test("random plans", { skip: missing }, async () => {
  const random = chance(seed);
  const documents = randomPlans(many, seed + 1).map((made, n) => {
    const d = n % 2 ? { ...made, plan: { ...made.plan, opening: String(random.below(1500)) } } : made;
    const kind = n % 6;
    const picked = kind === 4 ? withAlike(d, random) : kind > 1 ? withPicks(d, random, kind !== 2) : d;
    const alike = kind === 4 && n % 12 === 4 ? withPicks(picked, random, random.yes(2)) : picked;
    // Alike choices have to have the same pick, or the plan is refused.
    const usable = kind === 4 && n % 12 === 4 ? sameAtAlike(alike) : alike;
    return n % 5 === 0 ? withRanges(usable, random) : usable;
  });
  await same(documents);
});

/** A plan in which money is earned and paid in dollars, with amounts that nearly cancel, so that a few cuts of a range
 * are often not enough. A long loan makes the file start with fewer cuts. */
function close(random) {
  const cents = () => String(10 + random.below(89));
  const base = 200 + random.below(800);
  const dated = (kind, amount, day, until) => ({ kind, what: "x", day, until, amount, currency: "USD" });
  const items = [
    dated("income", String(base), "2027-01-31", "2027-06-28"),
    dated("bill", `${base - random.below(3)}.${cents()}`, "2027-02-01", "2027-09-30"),
  ];
  const ranges = [{ rate: "exchange", currency: "USD", low: "1.00", high: random.one(["1.01", "1.20", "2.00"]) }];
  if (random.yes(2)) {
    items.push({
      kind: "loan", id: 1, what: "l", day: "2027-01-05", currency: random.one(["USD", "EUR"]),
      amount: `${random.below(900)}.${cents()}`, yearlyPercent: String(random.below(20)),
      payments: random.one([6, 24, 360]), first: "2027-02-05", lateFee: "5", earlyPercent: "1",
    });
    ranges.push({ rate: "loan", loan: 1, low: "1", high: String(2 + random.below(20)) });
  }
  const plan = {
    start: "2027-01-01", stop: "2027-12-31", home: "EUR", floor: "0.01",
    opening: random.one(["100000", "900", "40", "0.01"]),
    quotes: [{ currency: "USD", units: "1.0871", feePercent: random.one(["0", "1", "2.12"]) }],
    tree: { kind: "step", items, next: { kind: "stop" } },
  };
  return { rainproof: 3, name: "Close", plan, picks: [], wishes: [], ranges, alike: [] };
}

test("plans in which a range is hard to settle", { skip: missing }, async () => {
  const random = chance(seed + 2);
  await same(Array.from({ length: Math.ceil(many / 15) }, () => close(random)));
});

/** A plan whose money comes within a few cents of the floor at the worst rate in the range: the least opening at which
 * the plan is sure to last is looked for. There a bound over a box settles only after many cuts. With a long loan, the
 * file starts with fewer. */
function edges(random) {
  const amount = (units) => `${units}.${10 + random.below(89)}`;
  const base = 200 + random.below(800);
  const dated = (kind, text) => ({ kind, what: "x", day: "2027-01-01", until: "2027-12-01", amount: text,
    currency: "USD" });
  const items = [dated("income", amount(base)), dated("bill", amount(base - random.below(3)))];
  if (random.yes(3)) {
    items.push({ kind: "loan", id: 1, what: "l", day: "2027-01-05", currency: "EUR", amount: "90", payments: 360,
      yearlyPercent: "1", first: "2027-02-05" });
  }
  const at = (cents) => ({
    rainproof: 3, name: "Edge", picks: [], wishes: [], alike: [],
    plan: {
      start: "2027-01-01", stop: "2027-12-31", home: "EUR", floor: "0.01", opening: (cents / 100).toFixed(2),
      quotes: [{ currency: "USD", units: "1.0871", feePercent: "1" }],
      tree: { kind: "step", items, next: { kind: "stop" } },
    },
    ranges: [{ rate: "exchange", currency: "USD", low: "1.00", high: "1.20" }],
  });
  const settles = (cents) => {
    const saved = read(at(cents));
    return originalProofs(saved, shapeOf(saved.plan)).some((x) => x.name === "anyRateInTheRanges");
  };
  let low = 1;
  let high = 10_000_000;
  while (low < high) {
    const middle = Math.floor((low + high) / 2);
    if (settles(middle)) high = middle;
    else low = middle + 1;
  }
  return [-1, 0, 3].map((more) => at(Math.max(1, low + more)));
}

test("plans at the edge of what a range allows", { skip: missing }, async () => {
  const random = chance(seed + 3);
  await same(Array.from({ length: Math.ceil(many / 30) }, () => edges(random)).flat());
});

/** Picks that agree at choices that look alike. */
function sameAtAlike(document) {
  const picks = new Map(document.picks.map((p) => [p.choice, p.option]));
  for (const group of document.alike) {
    const chosen = group.map((id) => picks.get(id)).find((option) => option !== undefined);
    if (chosen !== undefined) for (const id of group) picks.set(id, chosen);
  }
  return { ...document, picks: [...picks].map(([choice, option]) => ({ choice, option })) };
}
