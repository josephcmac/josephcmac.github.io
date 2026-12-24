/** The lative logic of a plan: against the checks, against truth in every model, and with open ends.
 *
 * `lative.ts` works its answers out by rules of proof, without the modules of the checks. Lean proves that both ways
 * give the same, so a difference here is a mistake in the port. */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { Alike } from "../engine/alike.ts";
import { chanceBroke, averageFinal, clears, paidInPlan, rulesOn, searchAll, spareOn, finalOn, weeksIn } from "../engine/checks.ts";
import { writeDay } from "../engine/calendar.ts";
import { parseDocument } from "../engine/document.ts";
import * as L from "../engine/lative.ts";
import { minus, plus, ratio } from "../engine/rational.ts";
import { readSaved } from "../engine/read.ts";
import { settledOf } from "../engine/saved.ts";
import { branchesOf, picksOf, shapeOf } from "../engine/search.ts";
import { chance, choicesIn, missing, randomPlans, withAlike, withPicks } from "./original.mjs";

const seed = Number(process.env.SEED ?? 1);
const count = Number(process.env.PLANS ?? 60);

const read = (document) => readSaved([], parseDocument(JSON.stringify(document)));
const anasPlan = JSON.parse(readFileSync(new URL("../interface/example.json", import.meta.url), "utf8"));
const example = { rainproof: 3, name: "Ana", plan: anasPlan, picks: [], wishes: [], ranges: [], alike: [] };
const neverBroke = { kind: "never-broke" };
const neverOverdrawn = { kind: "never-overdrawn" };

/** The logic of a saved plan, and the plan as a term. */
const logicOf = ({ plan, ...saved }) => ({
  logic: { plan, words: L.items, settled: settledOf({ plan, ...saved }), given: [] },
  term: L.ofTree(plan.tree),
});

/** How far the truth value of a claim that is sure reaches, and of one that does not have to fail. */
const reach = (proof) => proof.truth.to;
const reachRight = (proof) => proof.truth.from - 1n;
const isProved = (proof) => proof !== null && L.contains(proof.truth, 0n);

test("Ana's four plans have the truth values of the acceptance table", () => {
  const found = [0, 1, 2, 3].map((option) => {
    const { logic, term } = logicOf(read({ ...example, picks: [{ choice: 1, option }] }));
    const { low, high } = L.boundsOf(logic, { kind: "final" }, L.nothing, term);
    assert.deepEqual(low, high);
    const risk = L.boundsOf(logic, { kind: "fails", claim: neverBroke }, L.nothing, term).low;
    return [reach(L.prove(logic, L.sure(neverBroke, term))), low, risk];
  });
  assert.deepEqual(found, [
    [59_999n, ratio(170_000n, 1n), ratio(0n, 1n)],
    [-40_001n, ratio(406_201n, 2n), ratio(1n, 4n)],
    [4_999n, ratio(428_701n, 2n), ratio(0n, 1n)],
    [5_841n, ratio(403_627n, 2n), ratio(0n, 1n)],
  ]);
});

/** Compares every check with the sentence that it is about. */
function compareWithChecks(document) {
  const saved = read(document);
  const { plan: p } = saved;
  const { logic, term } = logicOf(saved);
  const { settled } = logic;
  const shape = shapeOf(p);
  const alike = new Alike(saved, shape);
  const prove = (sentence) => L.proveAlike(logic, saved.alike, sentence);
  const whatever = searchAll(p, shape, settled, "worst");
  const right = (value) => alike.search(value).value;
  // Whatever the user chooses: proved. With the right choices: the failure is not proved.
  assert.equal(reach(prove(L.sure(neverBroke, term))), whatever.safe.value);
  assert.equal(reach(prove(L.sure(neverOverdrawn, term))), whatever.safeOwn);
  assert.equal(reachRight(prove(L.risk(neverBroke, term))), right(spareOn(false)));
  assert.equal(reachRight(prove(L.risk(neverOverdrawn, term))), right(spareOn(true)));
  const ends = (least) => ({ kind: "ends-with", least });
  assert.ok(isProved(prove(L.sure(ends(whatever.worst), term))));
  assert.ok(!isProved(prove(L.sure(ends(whatever.worst + 1n), term))));
  assert.ok(!isProved(prove(L.risk(ends(right(finalOn)), term))));
  assert.ok(isProved(prove(L.risk(ends(right(finalOn) + 1n), term))));
  const keeps = { kind: "keeps", rules: p.rules };
  assert.equal(isProved(prove(L.sure(keeps, term))), whatever.rules);
  assert.equal(isProved(prove(L.risk(keeps, term))), right(rulesOn(weeksIn(p))) === 0n);
  // What a goal asks for is one claim, and it is sure when all its parts are.
  assert.equal(
    isProved(prove(L.sure({ kind: "both", first: neverBroke, second: keeps }, term))),
    whatever.safe.value >= 0n && whatever.rules,
  );
  if (L.openIn(logic, term).length > 0) return "open";
  const picks = picksOf(settled);
  const averages = [
    [{ kind: "fails", claim: neverBroke }, chanceBroke(shape, picks)],
    [{ kind: "final" }, averageFinal(shape, picks)],
  ];
  const little = ratio(1n, 10n ** 12n);
  for (const [amount, average] of averages) {
    const says = (low, high) => ({ before: L.nothing, verdict: { kind: "average", amount, low, high }, term });
    assert.ok(isProved(L.prove(logic, says(average, average))));
    assert.ok(!isProved(L.prove(logic, says(plus(average, little), plus(average, little)))));
    assert.ok(!isProved(L.prove(logic, says(minus(average, little), minus(average, little)))));
    assert.ok(isProved(L.prove(logic, says(minus(average, little), plus(average, little)))));
  }
  const branches = branchesOf(shape, picks);
  for (const loan of new Set(branches.flatMap((b) => b.loans.map((l) => l.loan.id)))) {
    assert.equal(isProved(prove(L.sure({ kind: "paid", loan }, term))), paidInPlan(branches, loan));
    assert.equal(isProved(prove(L.sure({ kind: "clears", loan }, term))), clears(branches, loan));
  }
  return "settled";
}

test("the rules of proof say what the checks say", { skip: missing }, () => {
  const random = chance(seed);
  const kinds = { open: 0, settled: 0 };
  for (const plan of randomPlans(count, seed)) {
    for (const d of [plan, withPicks(plan, random), withPicks(plan, random, true), withAlike(plan, random)]) {
      kinds[compareWithChecks(d)] += 1;
    }
  }
  assert.ok(kinds.open > count / 2 && kinds.settled > count, JSON.stringify(kinds));
});

/** Every way to pick at some choices, or `null` if there are too many. */
function everyPick(choices, most = 60) {
  if (choices.reduce((all, c) => all * c.options, 1) > most) return null;
  return choices.reduce((all, { id, options }) => all.flatMap((picks) => Array.from({ length: options }, (_, n) => new Map(picks).set(id, n))), [new Map()]);
}

test("what is proved is true in every model, and what is true in every model is proved", { skip: missing }, () => {
  const random = chance(seed + 1);
  let compared = 0;
  for (const document of randomPlans(count, seed + 1)) {
    const saved = read(withPicks(document, random));
    const { logic, term } = logicOf(saved);
    const open = choicesIn(document.plan.tree).filter((c) => !logic.settled.has(c.id));
    const ways = everyPick(open);
    if (!ways) continue;
    const models = ways.map((picks) => ({ picks: (id) => logic.settled.get(id) ?? picks.get(id) ?? 0, ends: () => assert.fail() }));
    const least = BigInt(random.below(400_000)) - 100_000n;
    const claims = [neverBroke, neverOverdrawn, { kind: "ends-with", least }, { kind: "keeps", rules: saved.plan.rules }];
    for (const claim of claims) {
      for (const sentence of [L.sure(claim, term), L.risk(claim, term)]) {
        const truth = L.prove(logic, sentence)?.truth ?? null;
        // At the ends of the truth value, next to them, and when nothing is spent.
        const edges = truth ? [truth.from, truth.to].filter((x) => x !== null).flatMap((x) => [x - 1n, x, x + 1n]) : [];
        for (const x of new Set([0n, ...edges])) {
          const everywhere = models.every((model) => L.isTrue(logic.plan, L.items, model, sentence, x));
          assert.equal(L.contains(truth, x), everywhere, `${claim.kind} ${sentence.verdict.kind} after spending ${x}`);
          compared += 1;
        }
      }
    }
    // The lowest and the highest average are the best bounds that hold however the user picks.
    const { low, high } = L.boundsOf(logic, { kind: "final" }, L.nothing, term);
    const about = (low, high) => ({ before: L.nothing, verdict: { kind: "average", amount: { kind: "final" }, low, high }, term });
    const little = ratio(1n, 10n ** 9n);
    assert.ok(isProved(L.prove(logic, about(low, high))));
    assert.ok(models.every((model) => L.isTrue(logic.plan, L.items, model, about(low, high))));
    assert.ok(!models.every((model) => L.isTrue(logic.plan, L.items, model, about(plus(low, little), high))));
    assert.ok(!models.every((model) => L.isTrue(logic.plan, L.items, model, about(low, minus(high, little)))));
  }
  assert.ok(compared > count * 10, `only ${compared} sentences were compared`);
});

/** Cuts a tree after some branching points. What is cut off is kept, and an open end takes its place. */
function cut(tree, depth, rest) {
  if (tree.kind === "stop") return L.app({ op: "stop" });
  if (tree.kind === "step") return L.app({ op: "step", entries: tree.items }, cut(tree.next, depth, rest));
  if (depth === 0) {
    rest.push(tree);
    return L.openEnd(rest.length - 1);
  }
  const ways = tree.ways.reduceRight(
    (others, { label, weight, tree: t }) => L.app({ op: "cons", label, weight }, cut(t, depth - 1, rest), others),
    L.app({ op: "nil" }),
  );
  return L.app({ op: tree.kind, id: tree.id, day: tree.day }, ways);
}

test("a claim is sure for a whole plan exactly when every promise about its parts is kept", { skip: missing }, () => {
  const random = chance(seed + 2);
  let safe = 0;
  let promises = 0;
  const plans = randomPlans(count, seed + 2);
  plans.forEach((document, n) => {
    const saved = read(withPicks(document, random));
    const { logic, term: whole } = logicOf(saved);
    const rest = [];
    const part = cut(saved.plan.tree, n % 3, rest);
    // Closing the open ends gives the plan back, in both ways: by putting terms in their place, and by closing them.
    assert.deepEqual(L.close(part, L.items, (x) => rest[x]), saved.plan.tree);
    assert.deepEqual(L.fill(part, (item) => item, (x) => L.ofTree(rest[x])), whole);
    const needed = L.needs(logic, neverBroke, part);
    // Each promise by itself: what has happened, and then the part that takes the place of the open end.
    const kept = needed.every(({ before, verdict, term }) =>
      isProved(L.prove(logic, { before, verdict, term: L.fill(term, (item) => item, (x) => L.ofTree(rest[x])) })),
    );
    const sure = isProved(L.prove(logic, L.sure(neverBroke, whole)));
    assert.equal(kept, sure);
    // From the promises, the rules prove the claim about the part with its open ends.
    const given = needed.filter((s) => s.term.kind === "var");
    const own = needed.filter((s) => s.term.kind !== "var").every((s) => isProved(L.prove(logic, s)));
    promises += given.length;
    // `needs` and `prove` make their own lists of what has happened, and those are compared by what is in them.
    assert.equal(isProved(L.prove({ ...logic, given }, L.sure(neverBroke, part))), own);
    // Without the promises nothing is proved about a plan with an open end that can be reached.
    if (given.length > 0) assert.equal(L.prove(logic, L.sure(neverBroke, part)), null);
    safe += sure;
  });
  assert.ok(safe > plans.length / 10 && safe < (9 * plans.length) / 10, `${safe} of ${plans.length} are safe`);
  assert.ok(promises > plans.length / 2);
});

test("Ana's aunt writes her part in her own words, and €400.01 is enough", () => {
  // Plan C without its last part: the client pays, or the aunt says how it goes on.
  const { plan } = read(example);
  const open = new Map([[1, 2]]);
  const part = L.leaveOpen(plan.tree, { turns: [2, 1], name: "aunt" });
  const instead = plan.tree.next.ways[2].tree.ways[1].tree;
  assert.deepEqual(L.close(part, L.items, () => instead), plan.tree);
  const logic = { plan, words: L.items, settled: open, given: [] };
  const needed = L.needs(logic, neverBroke, part);
  assert.deepEqual(needed.map((s) => s.end?.name ?? null), [null, "aunt"]);
  assert.ok(isProved(L.prove(logic, needed[0])), "Ana can check the first way alone");
  // The aunt's words: an amount in cents and a day.
  const auntsWords = {
    read: ({ cents, day }) => ({
      what: "Help from her aunt",
      source: { text: "", day: null },
      fact: { kind: "help", who: "Aunt", day, money: { amount: cents, currency: plan.home }, payBack: null },
    }),
  };
  const { day } = instead.items[0].fact;
  assert.equal(writeDay(day), "2027-04-30");
  for (const [cents, enough] of [[40_000n, false], [40_001n, true], [45_000n, true]]) {
    const aunts = L.app({ op: "step", entries: [{ cents, day }] }, L.app({ op: "stop" }));
    const alone = L.prove({ ...logic, words: auntsWords }, { ...needed[1], term: aunts });
    assert.equal(isProved(alone), enough, `her part with ${cents} cents`);
    const whole = L.fill(part, (item) => item, () => L.fill(aunts, auntsWords.read, () => assert.fail()));
    const proof = L.prove(logic, L.sure(neverBroke, whole));
    assert.equal(isProved(proof), enough, `the whole plan with ${cents} cents`);
    if (cents === 45_000n) assert.equal(reach(proof), 4_999n);
  }
});

test("only the rules make proofs", () => {
  const { logic, term } = logicOf(read(example));
  const says = { about: "tree", before: L.nothing, verdict: { kind: "sure", claim: neverBroke } };
  // No rule fits when its premises are missing, about something else, or from another logic.
  for (const rule of ["given", "stop", "step", "settled", "unsettled", "sure", "risk", "average", "first", "everyNil"]) {
    assert.equal(L.Proof.infer(logic, rule, says, term), null, rule);
  }
  const proof = L.prove(logic, L.sure(neverBroke, term));
  const [premise] = proof.from;
  assert.ok(L.Proof.infer(logic, proof.rule, says, term, [premise]));
  assert.equal(L.Proof.infer({ ...logic }, proof.rule, says, term, [premise]), null, "another logic");
  const other = { ...says, verdict: { kind: "sure", claim: neverOverdrawn } };
  assert.equal(L.Proof.infer(logic, proof.rule, other, term, [premise]), null, "another claim");
  assert.equal(L.Proof.infer(logic, proof.rule, says, term, [premise, premise]), null, "a premise too many");
  // Terms are built from terms of the right sort, and never from sentences.
  assert.throws(() => L.app({ op: "step", entries: [] }, L.app({ op: "nil" })));
  assert.throws(() => L.app({ op: "cons", label: "x", weight: 1n }, L.app({ op: "nil" }), L.app({ op: "nil" })));
  // The rule by cases needs a case for every option.
  const at = (n) => L.prove(L.withPick(logic, [1], n), L.risk(neverOverdrawn, term));
  const cases = [0, 1, 2, 3].map(at);
  assert.ok(L.Proof.byCases(logic, [1], cases));
  assert.equal(L.Proof.byCases(logic, [1], cases.slice(0, 3)), null, "a case too few");
  assert.equal(L.Proof.byCases(logic, [1], [cases[1], cases[0], cases[2], cases[3]]), null, "in the wrong order");
});
