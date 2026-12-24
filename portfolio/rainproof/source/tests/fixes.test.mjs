/** `engine/fixes.ts` against the original's answer to the question `show`. */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { after, before, test } from "node:test";

import { Alike } from "../engine/alike.ts";
import { parseDocument } from "../engine/document.ts";
import { showAnswer } from "../engine/fixes.ts";
import { readSaved } from "../engine/read.ts";
import { shapeOf } from "../engine/search.ts";
import { askAll, chance, missing, randomPlans, root, startOriginal, withAlike, withPicks } from "./original.mjs";

const mine = (document) => {
  const saved = readSaved([], parseDocument(JSON.stringify(document)));
  const shape = shapeOf(saved.plan);
  return { ok: true, answer: showAnswer(saved, shape, new Alike(saved, shape)) };
};

let original;
before(async () => {
  if (!missing) original = await startOriginal();
});
after(() => original?.stop());

async function same(documents) {
  const theirs = await askAll(original.ask, documents.map((d) => ["show", d]));
  documents.forEach((d, n) => assert.deepEqual(mine(d), theirs[n], `${d.name} ${JSON.stringify(d)}`));
  return theirs.map((said) => said.answer);
}

test("Ana's plan, open and with each option picked", { skip: missing }, async () => {
  const ana = JSON.parse(readFileSync(join(root, "examples/ana.json"), "utf8"));
  const picks = [[], ...[0, 1, 2, 3].map((option) => [{ choice: 1, option }])];
  await same(picks.map((p) => ({ plan: ana.plan ?? ana, picks: p })));
});

/** Random plans, with and without picks and alike choices. Every other one has less money on the first day, so that
 * more of them come close to going broke. */
function variants(count, seed) {
  const random = chance(seed);
  return randomPlans(count, seed).map((made, n) => {
    const d = n % 2 ? { ...made, plan: { ...made.plan, opening: String(random.below(1500)) } } : made;
    const kind = Math.floor(n / 2) % 4;
    if (kind === 0) return d;
    if (kind === 1) return withPicks(d, random);
    return kind === 2 ? withAlike(d, random) : withPicks(d, random, true);
  });
}

test("random plans", { skip: missing }, async () => {
  const answers = await same(variants(600, 5101));
  const kinds = new Set(answers.flatMap((a) => a.money?.fixes?.map((f) => f.kind) ?? []));
  assert.deepEqual([...kinds].sort(), ["add-money", "drop", "move", "pick"]);
  assert.ok(answers.some((a) => a.money && a.money.fixes === null));
  assert.ok(answers.some((a) => a.rules));
});
