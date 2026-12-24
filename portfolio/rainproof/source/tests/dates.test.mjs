/** `dates` against the original. */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { after, before, test } from "node:test";
import { datesAnswer } from "../engine/dates.ts";
import { parseDocument } from "../engine/document.ts";
import { readSaved } from "../engine/read.ts";
import { shapeOf } from "../engine/search.ts";
import { askAll, chance, missing, randomPlans, root, startOriginal, withAlike, withPicks } from "./original.mjs";

const seed = Number(process.env.SEED ?? 1);
const count = Number(process.env.PLANS ?? 100);

let original;
before(async () => {
  if (!missing) original = await startOriginal();
});
after(() => original?.stop());

async function sameDates(documents) {
  const said = await askAll(original.ask, documents.map((d) => ["dates", d]));
  let compared = 0;
  said.forEach((s, n) => {
    if (!s.ok) return;
    compared += 1;
    const saved = readSaved([], parseDocument(JSON.stringify(documents[n])));
    const mine = JSON.parse(JSON.stringify(datesAnswer(saved, shapeOf(saved.plan))));
    assert.deepEqual(mine, s.answer, JSON.stringify(documents[n]));
  });
  assert.ok(compared > documents.length / 2, `only ${compared} of ${documents.length} plans were accepted`);
}

test("the dates of Ana's plan, with every way to pick", { skip: missing }, async () => {
  const plan = JSON.parse(readFileSync(join(root, "examples/ana.json"), "utf8"));
  const picks = [[], ...[0, 1, 2, 3].map((option) => [{ choice: 1, option }])];
  await sameDates(picks.map((p) => ({ plan, picks: p })));
});

test("the dates of random plans", { skip: missing }, async () => {
  const random = chance(seed);
  const plans = randomPlans(count, seed);
  await sameDates([
    ...plans,
    ...plans.map((p) => withPicks(p, random)),
    ...plans.map((p) => withPicks(p, random, true)),
    ...plans.map((p) => withAlike(p, random)),
    ...plans.map((p) => withPicks(withAlike(p, random), random)),
  ]);
});
