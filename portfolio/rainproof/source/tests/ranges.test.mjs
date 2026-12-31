/** `engine/ranges.ts` against the original's answer to the question `range`. */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { after, before, test } from "node:test";

import { parseDocument } from "../engine/document.ts";
import { lookAtAll, rangeAnswer, sureWithin, surely, surelyWithin } from "../engine/ranges.ts";
import { readSaved } from "../engine/read.ts";
import { settledOf } from "../engine/saved.ts";
import { askAll, chance, missing, randomPlans, root, startOriginal, withAlike, withPicks, withRanges }
  from "./original.mjs";

const read = (document) => readSaved([], parseDocument(JSON.stringify(document)));
const mine = (document) => ({ ok: true, answer: rangeAnswer(read(document)) });

const ana = () => {
  if (missing) return JSON.parse(readFileSync(new URL("../interface/example.json", import.meta.url), "utf8"));
  const file = JSON.parse(readFileSync(join(root, "examples/ana.json"), "utf8"));
  return file.plan ?? file;
};
const dollars = [{ rate: "exchange", currency: "USD", low: "1.00", high: "1.20" }];

let original;
before(async () => {
  if (!missing) original = await startOriginal();
});
after(() => original?.stop());

async function same(documents) {
  const theirs = await askAll(original.ask, documents.map((d) => ["range", d]), 3);
  documents.forEach((d, n) => assert.deepEqual(mine(d), theirs[n], JSON.stringify(d)));
  return theirs.map((said) => said.answer);
}

test("Ana's plan from 1.00 to 1.20 dollars for a euro", { skip: missing }, async () => {
  const picks = [[], ...[0, 1, 2, 3].map((option) => [{ choice: 1, option }])];
  const answers = await same(picks.map((p) => ({ plan: ana(), picks: p, ranges: dollars })));
  assert.deepEqual(answers.map((a) => a.answer), ["no", "yes", "no", "yes", "yes"]);
});

test("random plans with ranges", { skip: missing }, async () => {
  const random = chance(6202);
  const documents = randomPlans(220, 6203).map((made, n) => {
    const d = n % 2 ? { ...made, plan: { ...made.plan, opening: String(random.below(1500)) } } : made;
    const kind = n % 6;
    return withRanges(kind === 4 ? withAlike(d, random) : kind > 1 ? withPicks(d, random, kind === 3) : d, random);
  });
  const answers = await same(documents.filter((d) => d.ranges.length > 0));
  assert.ok(answers.some((a) => a.answer === "yes") && answers.some((a) => a.answer === "no"));
});

/** A plan in which money is earned and paid in dollars, so that the worst rate need not be at an end of its range, and
 * which may have a loan whose rate has a range too. */
function close(seed) {
  const random = chance(seed);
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
      payments: 6 + random.below(60), first: "2027-02-05", lateFee: "5", earlyPercent: "1",
    });
    if (random.yes(2)) items.push({ kind: "loan-rate", loan: 1, day: "2027-04-10", yearlyPercent: "7" });
    if (random.yes(3)) items.push({ kind: "repay-early", loan: 1, day: "2027-08-10" });
    ranges.push({ rate: "loan", loan: 1, low: "1", high: String(2 + random.below(20)) });
  }
  const plan = {
    start: "2027-01-01", stop: "2027-12-31", home: "EUR", opening: "100000", floor: "0.01",
    quotes: [{ currency: "USD", units: "1.0871", feePercent: random.one(["0", "1", "2.12"]) }],
    tree: { kind: "step", items, next: { kind: "stop" } },
  };
  return { plan, ranges };
}

test("answers that are close", { skip: missing }, async () => {
  // Each plan gets about as much money as it needs.
  const documents = [];
  for (let n = 0; n < 24; n += 1) {
    const d = close(7300 + n);
    const { answer } = await original.ask("check", d);
    const opening = Math.max(0, 100_000 - Number(answer.safe) + [0, 0.01, 0.5, 2][n % 4]);
    documents.push({ ...d, plan: { ...d.plan, opening: opening.toFixed(2) } });
  }
  await same(documents);
});

test("the quicker way says no more than the search", () => {
  const documents = [2, 3].map((option) => ({ plan: ana(), picks: [{ choice: 1, option }], ranges: dollars }));
  for (const document of documents) {
    const saved = read(document);
    const settled = settledOf(saved);
    const full = surely(lookAtAll(saved.plan, saved.ranges, settled));
    const quick = surelyWithin(saved.plan, saved.ranges, settled, 16);
    assert.ok(quick <= full);
    assert.ok(sureWithin(saved.plan, saved.ranges, settled, quick, 16));
    assert.ok(!sureWithin(saved.plan, saved.ranges, settled, full + 1n, 16));
  }
});
