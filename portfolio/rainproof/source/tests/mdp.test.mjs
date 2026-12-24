/** The plan as a Markov decision process: against the checks, against every policy, and against the Storm model checker.
 *
 * The original's evaluation wrote 1,000 random plans for Storm and kept what Storm answered, in exact arithmetic. Here
 * the same plans must give the same model, character by character, and the same answers. */
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { join } from "node:path";
import { test } from "node:test";
import { averageFinal, chanceBroke, isBroke, weeksIn } from "../engine/checks.ts";
import { bestFor, goals, joinOf, scoreOf, topScore, worthOf } from "../engine/compare.ts";
import { parseDocument } from "../engine/document.ts";
import { answersOf, expected, follow, modelOf, penalty, policiesOf, processOf, questions, shift, solve } from "../engine/mdp.ts";
import { less, minus, one, plus, whole, zero } from "../engine/rational.ts";
import { readSaved } from "../engine/read.ts";
import { settledOf } from "../engine/saved.ts";
import { shapeOf } from "../engine/search.ts";
import { chance, choicesIn, missing, randomPlans, root, withPicks } from "./original.mjs";

const seed = Number(process.env.SEED ?? 1);
const count = Number(process.env.PLANS ?? 60);

const read = (document) => readSaved([], parseDocument(JSON.stringify(document)));
const broke = (b) => (isBroke(b) ? one : zero);
const final = (b) => whole(b.final);
const objectiveOf = (goal, p, wishes) => {
  const worth = worthOf(goal, weeksIn(p), wishes);
  return { worth: (b) => worth(b)?.score ?? null, chance: joinOf(goal) === "lowest" ? "worst" : "average" };
};

test("the process gives the same chances, averages and best policies as the checks", { skip: missing }, () => {
  const random = chance(seed);
  let tried = 0;
  for (const plan of randomPlans(count, seed)) {
    for (const document of [plan, withPicks(plan, random), withPicks(plan, random, true)]) {
      const saved = read(document);
      const { plan: p, wishes } = saved;
      const settled = settledOf(saved);
      const shape = shapeOf(p);
      const process = processOf(p);
      const { states } = process;
      states.forEach(({ moves }, n) => {
        for (const { to } of moves) {
          assert.ok(to.every((next) => next.state > n), "a move leads to a later state");
          assert.deepEqual(to.reduce((sum, next) => plus(sum, next.chance), zero), one);
        }
      });
      const choices = choicesIn(document.plan.tree);
      assert.equal(policiesOf(process), choices.reduce((all, c) => all * BigInt(c.options), 1n));
      // Some policies, and all of them if there are few.
      const open = choices.filter((c) => !settled.has(c.id));
      const all = open.reduce((n, c) => n * c.options, 1) <= 40;
      let policies = [new Map(settled)];
      for (const { id, options } of open) {
        const numbers = Array.from({ length: options }, (_, n) => n);
        const some = all ? numbers : [random.one(numbers)];
        policies = policies.flatMap((picks) => some.map((n) => new Map(picks).set(id, n)));
      }
      const tops = new Map(goals.map((goal) => [goal, null]));
      for (const policy of policies) {
        const picks = (id) => policy.get(id) ?? 0;
        const chances = follow(process, picks);
        assert.deepEqual(expected(process, chances, broke), chanceBroke(shape, picks));
        assert.deepEqual(expected(process, chances, final), averageFinal(shape, picks));
        for (const goal of goals) {
          const score = scoreOf(goal, p, shape, wishes, picks);
          const top = tops.get(goal);
          if (score !== null && (top === null || less(top, score))) tops.set(goal, score);
          tried += 1;
        }
      }
      for (const goal of goals) {
        const values = solve(process, objectiveOf(goal, p, wishes), settled);
        assert.deepEqual(values[0].worth, topScore(goal, p, shape, wishes, settled), goal);
        if (all) assert.deepEqual(values[0].worth, tops.get(goal), `${goal}, against every policy`);
        const best = bestFor(goal, p, shape, wishes, settled);
        assert.equal(best === null, values[0].worth === null);
        if (!best) continue;
        // What the checks pick is one of the best moves in each state that they come to.
        follow(process, best).forEach((reached, n) => {
          const { kind, id, moves } = states[n];
          if (kind !== "choice" || !less(zero, reached)) return;
          assert.ok(values[n].best.includes(Math.min(best(id), moves.length - 1)), goal);
        });
      }
    }
  }
  assert.ok(tried > count * 10);
});

/** The plans of the original's evaluation with Storm, each with its model and with what Storm answered. */
function plansForStorm(from, to) {
  const script = `
import hashlib, json, math, random, sys
sys.path.insert(0, ${JSON.stringify(join(root, "eval"))})
from storm import all_steps, choices, markov, questions, recording, ways
from plans import Maker
kept = json.loads(recording.read_text())["answers"]
for n in range(${from}, ${to}):
    seed = 10**9 + 10**6 + n
    plan = Maker(seed, interest=False).plan()
    plan.pop("taxYear", None)
    plan["rules"] = []
    for step in all_steps(plan["tree"]):
        for item in step["items"]:
            item.pop("taxBands", None)
    model, found, asked = markov(plan), choices(plan["tree"]), []
    some = list(ways(found, {})) if math.prod(found.values()) <= 200 else []
    for picks in random.Random(seed).sample(some, min(3, len(some))):
        asked.append((",".join(f"c{c}={o}" for c, o in picks.items()), list(picks.items())))
    if found:
        asked.append((",".join(f"c{c}=-1" for c in found), None))
    answers = []
    for constants, picks in asked:
        # As in storm.py, where the constants are in quotation marks.
        key = hashlib.sha256((model + f"'{constants}'" + questions).encode()).hexdigest()[:24]
        answers.append({"picks": picks, "storm": kept.get(key)})
    print(json.dumps({"plan": plan, "model": model, "questions": questions, "answers": answers}))
`;
  const lines = execFileSync("python3", ["-B", "-c", script], { maxBuffer: 1 << 30 }).toString().trim().split("\n");
  return lines.map((line) => JSON.parse(line));
}

test("Storm gave the same answers for the same models", { skip: missing }, () => {
  const [from, to] = (process.env.STORM ?? "0-250").split("-").map(Number);
  let compared = 0;
  let never = 0;
  for (const { plan, model, questions: asked, answers } of plansForStorm(from, to)) {
    const saved = read({ rainproof: 3, name: "x", plan, picks: [], wishes: [], ranges: [], alike: [] });
    const own = processOf(saved.plan);
    assert.equal(modelOf(own).model, model);
    assert.equal(asked, questions);
    for (const { picks, storm } of answers) {
      assert.ok(storm, "the recording has this model");
      const [risk, average, careful] = storm.split(" ").map((x) => {
        const [num, den = "1"] = x.split("/");
        return { num: BigInt(num), den: BigInt(den) };
      });
      // The picks that Storm was given are settled. Without any, all choices are open.
      const settled = new Map(picks ?? []);
      assert.deepEqual(answersOf(own, settled), [risk, average, careful], "what the page says that Storm answers");
      const lowest = solve(own, { worth: (b) => minus(zero, broke(b)), chance: "average" }, settled)[0].worth;
      assert.deepEqual(minus(zero, lowest), risk);
      const highest = solve(own, { worth: final, chance: "average" }, settled)[0].worth;
      assert.deepEqual(plus(highest, whole(shift)), average);
      const safe = solve(own, { worth: (b) => (isBroke(b) ? null : final(b)), chance: "average" }, settled)[0].worth;
      if (safe !== null) assert.deepEqual(plus(safe, whole(shift)), careful);
      // Where no policy is safe, going broke costs at least a hundred thousandth of the penalty.
      else assert.ok(less(careful, whole(shift - penalty / 100_000n)));
      if (picks) {
        const chances = follow(own, (id) => settled.get(id));
        assert.deepEqual(expected(own, chances, broke), risk);
        assert.deepEqual(plus(expected(own, chances, final), whole(shift)), average);
      }
      never += safe !== null;
      compared += 1;
    }
  }
  assert.ok(compared > (to - from) && never > compared / 10 && never < compared, `${never} of ${compared}`);
});

test("a plan that a model checker cannot count exactly is refused", { skip: missing }, () => {
  const [plan] = plansForStorm(0, 1).map((x) => x.plan);
  const whyNot = (changes) =>
    modelOf(processOf(read({ rainproof: 3, name: "x", plan: { ...plan, ...changes }, picks: [], wishes: [], ranges: [], alike: [] }).plan)).why;
  assert.equal(whyNot({}), undefined);
  assert.equal(whyNot({ bank: { overdraft: "100", overdraftPercent: "10" } }), "interest");
  assert.equal(whyNot({ opening: "10000000" }), "too-large");
  const taxed = { kind: "income", what: "x", day: plan.start, amount: "10", taxBands: true };
  const tree = { kind: "step", items: [taxed], next: { kind: "stop" } };
  assert.equal(whyNot({ tree, taxYear: { bands: [{ above: "0", percent: "10" }] } }), "tax-bands");
});
