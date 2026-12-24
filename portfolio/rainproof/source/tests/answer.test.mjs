/** Every question, put to the engine and to the original program. Both get the same text and must give the same answer,
 * field by field. */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { after, before, test } from "node:test";
import { answer } from "../engine/answer.ts";
import { askAll, chance, endsIn, missing, randomPlans, startOriginal, withAlike, withPicks, withRanges } from "./original.mjs";

const seed = Number(process.env.SEED ?? 1);
const count = Number(process.env.PLANS ?? 40);

let original;
before(async () => {
  if (!missing) original = await startOriginal();
});
after(() => original?.stop());

const plain = (value) => JSON.parse(JSON.stringify(value));

/** Compares the answers to some questions, and says how many were answered and how many refused. */
async function compare(questions) {
  const said = await askAll(original.ask, questions);
  const counts = { answered: 0, refused: 0 };
  said.forEach((theirs, n) => {
    const [question, body] = questions[n];
    const own = plain(answer(question, typeof body === "string" ? body : JSON.stringify(body)));
    assert.deepEqual(own, theirs, `${question}: ${typeof body === "string" ? body : JSON.stringify(body)}`);
    counts[theirs.ok ? "answered" : "refused"] += 1;
  });
  return counts;
}

/** Random plans, each with no picks, some, all, and with alike choices. */
function documents(plans, random) {
  return plans.flatMap((p) => [p, withPicks(p, random), withPicks(p, random, true), withAlike(p, random)]);
}

test("the checks and the best ways to choose", { skip: missing }, async () => {
  const random = chance(seed);
  const asked = documents(randomPlans(count, seed), random).flatMap((d) => [
    ["check", d],
    ["compare", random.yes(3) ? d : { ...d, most: random.one(["0", "5", "12.5", "33", "50", "100"]) }],
  ]);
  const { answered, refused } = await compare(asked);
  assert.equal(refused, 0);
  assert.equal(answered, count * 8);
});

test("every other question", { skip: missing }, async () => {
  const random = chance(seed + 1);
  const some = documents(randomPlans(Math.ceil(count / 4), seed + 1), random);
  const asked = some.flatMap((d) => [
    ["show", d],
    ["dates", d],
    ["line", { ...d, turns: random.one(endsIn(d.plan.tree)) }],
    ["range", d.alike.length > 0 ? d : withRanges(d, random)],
    ["month", { ...d, turns: random.one(endsIn(d.plan.tree)), today: d.plan.start }],
    ["rates", { home: random.one(["EUR", "USD", "GBP", "JPY", "XYZ"]) }],
  ]);
  const { answered } = await compare(asked);
  assert.ok(answered > asked.length / 2, `${answered} of ${asked.length}`);
});

test("what cannot be used is refused in the same way", { skip: missing }, async () => {
  const [d] = randomPlans(1, seed + 2);
  const far = [9, 9, 9];
  await compare([
    ["check", "{"],
    ["check", ""],
    ["check", "[]"],
    ["check", { ...d, most: "5" }],
    ["check", { ...d, plan: undefined }],
    ["compare", { ...d, most: "a lot" }],
    ["line", d],
    ["line", { ...d, turns: far }],
    ["line", { ...d, turns: ["1"] }],
    ["range", d],
    ["month", { ...d, turns: far, today: d.plan.start }],
    ["month", { ...d, turns: [], today: "tomorrow" }],
    ["month", { ...d, turns: [], today: d.plan.start, opening: "much" }],
    ["rates", {}],
    ["rates", { home: "EUR", more: 1 }],
    ["check", "[".repeat(3000)],
  ]);
  assert.equal(answer("nothing", "{}").problem.code, "unknown-question");
  assert.deepEqual(answer("complete", JSON.stringify(d)), { ok: true, answer: { complete: true } });
  assert.deepEqual(answer("complete", JSON.stringify({ ...d, plan: 1 })), { ok: true, answer: { complete: false } });
  assert.equal(answer("open", JSON.stringify({ ...d, turns: far })).problem.code, "unknown-branch");
});

test("the screen Mathematics says what the checks say", { skip: missing }, () => {
  const random = chance(seed + 3);
  const example = JSON.parse(readFileSync(new URL("../interface/example.json", import.meta.url), "utf8"));
  const ana = { rainproof: 3, name: "Ana", plan: example, picks: [], wishes: [], ranges: [], alike: [] };
  let partial = 0;
  for (const d of [...documents([ana, ...randomPlans(count, seed + 3)], random)]) {
    const ask = (question, more = {}) => {
      const said = answer(question, JSON.stringify({ ...d, ...more }));
      assert.ok(said.ok, JSON.stringify(said));
      return said.answer;
    };
    const [math, check, best] = [ask("mathematics"), ask("check"), ask("compare")];
    const said = (verdict, claim) => math.logic.sentences.find((s) => s.verdict === verdict && s.claim === claim);
    const whatever = check.settled ? check : check.whatever;
    assert.equal(math.logic.isOpen, !check.settled);
    assert.equal(said("sure", "never-broke").isProved, whatever.neverBroke);
    assert.equal(said("sure", "never-broke").upTo, whatever.safe);
    assert.equal(said("sure", "never-overdrawn").upTo, whatever.safeOwn);
    assert.equal(said("sure", "ends-with").about, check.settled ? check.worst.final : whatever.worst);
    assert.ok(said("sure", "ends-with").isProved);
    if (d.plan.rules?.length > 0) {
      assert.equal(said("sure", "keeps").isProved, check.settled ? check.rules.hold : whatever.rules);
    }
    if (check.settled) {
      assert.equal(said("average", "never-broke").about, check.chanceBroke);
      assert.equal(said("average", "final").about, check.average.amount);
      assert.ok(said("average", "never-broke").isProved && said("average", "final").isProved);
      // Following the policy from state to state gives the chance of each end.
      const ends = math.process.states.filter((s) => s.kind === "end" && s.chance !== "0");
      if (math.process.counts.states === math.process.states.length) {
        assert.deepEqual(ends.map((s) => s.trail), check.branches.map((b) => b.trail));
        assert.deepEqual(ends.map((s) => [s.chance, s.final]), check.branches.map((b) => [b.chance, b.final]));
      }
    } else if (check.right) {
      assert.equal(said("risk", "never-broke").isProved, !check.right.neverBroke);
      assert.equal(said("risk", "never-broke").above, check.right.safe);
    }
    partial += math.process.partial;
    // The value of the first state is the value of the plan.
    if (best.plans) {
      for (const { goal, values } of math.process.goals) {
        const chosen = best.plans.find((p) => p.goal === goal);
        const { worth } = values[0];
        assert.equal(worth !== null, chosen.found);
        if (goal === "safest" && worth) assert.equal(worth.amount, chosen.worst);
        if (goal === "least-risk" && worth) assert.equal(worth.amount, chosen.chanceBroke);
        if (goal === "richest" && worth && d.wishes.length === 0) assert.deepEqual(worth, chosen.average);
      }
    } else assert.ok(math.process.goals.every((g) => g.values === null));
    // Whatever part is left open, the plan as a whole says the same as the check.
    const turns = random.one(endsIn(d.plan.tree)).slice(0, 1 + random.below(3));
    const open = ask("open", { turns });
    assert.equal(open.whole.isProved, whatever.neverBroke);
    assert.equal(open.whole.upTo, whatever.safe);
    if (whatever.neverBroke) assert.ok(open.promises.every((p) => p.isOpen || p.holds));
  }
  assert.ok(partial > count / 4, `${partial} are partially observable`);
});
