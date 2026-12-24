/** The picture, `line` and `rates` against the original. */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { after, before, test } from "node:test";
import { Alike } from "../engine/alike.ts";
import { parseDocument } from "../engine/document.ts";
import { lineAnswer, pictureAnswer, reaches } from "../engine/picture.ts";
import { readSaved } from "../engine/read.ts";
import { ratesAnswer } from "../engine/reference.ts";
import { shapeOf } from "../engine/search.ts";
import { decimalsOf } from "../engine/text.ts";
import {
  askAll, chance, endsIn, missing, randomPlans, root, startOriginal, withAlike, withPicks,
} from "./original.mjs";

const seed = Number(process.env.SEED ?? 1);
const count = Number(process.env.PLANS ?? 60);

let original;
before(async () => {
  if (!missing) original = await startOriginal();
});
after(() => original?.stop());

const fields = ["floor", "ends", "marks", "band", "runs", "middle", "interval", "averageLine", "next"];
const only = (answer) => Object.fromEntries(fields.map((f) => [f, answer[f]]));
const plain = (value) => JSON.parse(JSON.stringify(value));

const read = (document) => readSaved([], parseDocument(JSON.stringify(document)));

const picture = (document) => {
  const saved = read(document);
  const shape = shapeOf(saved.plan);
  return plain(pictureAnswer(saved, shape, new Alike(saved, shape)));
};

async function samePictures(documents) {
  const said = await askAll(original.ask, documents.map((d) => ["check", d]));
  let compared = 0;
  said.forEach((s, n) => {
    if (!s.ok) return;
    compared += 1;
    assert.deepEqual(picture(documents[n]), only(s.answer), JSON.stringify(documents[n]));
  });
  assert.ok(compared > documents.length / 2, `only ${compared} of ${documents.length} plans were accepted`);
}

/** The plans, plain, with picks and with alike choices. */
function manyPlans() {
  const random = chance(seed);
  const plans = randomPlans(count, seed);
  return [
    ...plans,
    ...plans.map((p) => withPicks(p, random)),
    ...plans.map((p) => withPicks(p, random, true)),
    ...plans.map((p) => withAlike(p, random)),
    ...plans.map((p) => withPicks(withAlike(p, random), random)),
  ];
}

const ana = () => ({ plan: JSON.parse(readFileSync(join(root, "examples/ana.json"), "utf8")) });

// First, while no connection to the original has been left idle for long.
test("the reference rates", { skip: missing }, async () => {
  const letters = [..."ABCDEFGHIJKLMNOPQRSTUVWXYZ"];
  const codes = letters.flatMap((a) => letters.flatMap((b) => letters.map((c) => a + b + c)));
  const homes = [...codes.filter((c) => decimalsOf(c) !== null), "XXX", "eur", ""];
  const said = await askAll(original.ask, homes.map((home) => ["rates", { home }]));
  said.forEach((s, n) => assert.deepEqual({ ok: true, answer: plain(ratesAnswer(homes[n])) }, s, homes[n]));
});

test("Ana's picture, with every way to pick", { skip: missing }, async () => {
  const picks = [[], ...[0, 1, 2, 3].map((option) => [{ choice: 1, option }])];
  await samePictures(picks.map((p) => ({ ...ana(), picks: p })));
});

test("Amounts past 2^53 in the chart", { skip: missing }, async () => {
  const huge = ana();
  huge.plan.opening = "9999999999999.97";
  huge.plan.floor = "9999999999000.01";
  const mixed = ana();
  mixed.plan.tree.items[0].amount = "9999999999999.99";
  await samePictures([huge, mixed]);
});

test("the pictures of random plans", { skip: missing }, async () => {
  await samePictures(manyPlans());
});

test("one branch of a plan", { skip: missing }, async () => {
  const random = chance(seed + 1);
  const questions = [];
  for (const saved of [ana(), ...manyPlans()]) {
    const ends = endsIn(saved.plan.tree);
    const wrong = [[], [0], [99], [...ends[0], 0], ends.at(-1).slice(0, -1), ends[0].map(() => 7)];
    for (const turns of [...ends.filter(() => ends.length < 9 || random.yes(4)), random.one(wrong)]) {
      questions.push(["line", { ...saved, turns }]);
    }
  }
  const said = await askAll(original.ask, questions);
  let compared = 0;
  said.forEach((s, n) => {
    const { turns, ...document } = questions[n][1];
    if (!s.ok && s.problem.code !== "unknown-branch") return;
    compared += 1;
    const { plan } = read(document);
    assert.equal(reaches(plan.tree, turns), s.ok, JSON.stringify(questions[n][1]));
    const said = JSON.stringify(questions[n][1]);
    if (s.ok) assert.deepEqual(plain(lineAnswer(plan, shapeOf(plan), turns)), s.answer, said);
  });
  assert.ok(compared > questions.length / 2);
});
