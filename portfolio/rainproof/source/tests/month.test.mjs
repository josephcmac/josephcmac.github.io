/** `engine/month.ts` against the original's answer to the question `month`. */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { after, before, test } from "node:test";

import { dayOf, monthLater, monthOf, monthStart, writeDay } from "../engine/calendar.ts";
import { parseDocument } from "../engine/document.ts";
import { monthAnswer } from "../engine/month.ts";
import { readSaved } from "../engine/read.ts";
import { InputError } from "../engine/saved.ts";
import { decimalsOf, parseDay, parseSigned } from "../engine/text.ts";
import { askAll, chance, missing, randomPlans, root, startOriginal, withAlike, withPicks, withRanges }
  from "./original.mjs";

function mine(request) {
  try {
    const saved = readSaved(["turns", "today", "opening"], parseDocument(JSON.stringify(request)));
    const places = decimalsOf(saved.plan.home) ?? 2;
    const opening = request.opening === undefined ? null : parseSigned(places, request.opening);
    return { ok: true, answer: monthAnswer(saved, request.turns, parseDay(request.today), opening) };
  } catch (e) {
    if (!(e instanceof InputError)) throw e;
    return { ok: false, problem: { code: e.code, place: e.place, found: e.found } };
  }
}

let original;
before(async () => {
  if (!missing) original = await startOriginal();
});
after(() => original?.stop());

async function same(requests) {
  const theirs = await askAll(original.ask, requests.map((r) => ["month", r]));
  requests.forEach((r, n) => assert.deepEqual(mine(r), theirs[n], JSON.stringify(r)));
  return theirs;
}

const dayIn = (text) => {
  const [year, month, day] = text.split("-").map(Number);
  return dayOf({ year, month, day });
};

const ways = (tree) => tree.options ?? tree.outcomes ?? [];

/** The turns of a random walk that stops at some point, the day of the last branching point there, and of the next. */
function walk(tree, random) {
  const turns = [];
  const length = random.below(4);
  let since = null;
  let here = tree;
  for (;;) {
    while (here.kind === "step") here = here.next;
    if (here.kind === "stop" || turns.length === length) return { turns, since, next: here.day ?? null };
    const n = random.below(ways(here).length);
    turns.push(n);
    since = here.day;
    here = ways(here)[n].tree;
  }
}

/** The days of a plan that are worth going on from: those that it names, the same days in later months, the days next
 * to them, the first of each month, and the first and the last day. */
function daysOf(plan) {
  const start = dayIn(plan.start);
  const stop = dayIn(plan.stop);
  const named = [...new Set(JSON.stringify(plan).match(/\d{4}-\d\d-\d\d/g))].map(dayIn);
  const days = [start, stop];
  for (const day of named) {
    for (const k of [0, 1, 3]) {
      const later = monthLater(day, k);
      days.push(later - 1, later, later + 1);
    }
  }
  for (let m = monthOf(start); monthStart(m) <= stop; m += 1) days.push(monthStart(m));
  return days;
}

/** A request to go on from some day of a plan. Most fit, and some do not. */
function requestFor(document, random) {
  const { turns, since, next } = walk(document.plan.tree, random);
  const start = dayIn(document.plan.start);
  const stop = dayIn(document.plan.stop);
  const all = [...daysOf(document.plan), start + random.below(stop - start + 1)];
  if (next) all.push(dayIn(next), dayIn(next), dayIn(next));
  const low = since ? dayIn(since) : start;
  const high = next ? dayIn(next) : stop;
  const fitting = all.filter((day) => day >= low && day <= high);
  let today = fitting.length > 0 && !random.yes(10) ? random.one(fitting) : random.one(all);
  if (random.yes(30)) today = random.yes(2) ? start - 1 : stop + 1;
  const request = { ...document, turns: random.yes(25) ? [...turns, random.below(6)] : turns, today: writeDay(today) };
  const kind = random.below(6);
  if (kind === 1) request.opening = String(random.below(3000));
  if (kind === 2) request.opening = `-${random.below(3000)}.${10 + random.below(89)}`;
  if (kind >= 3) request.opening = String(random.below(20_000));
  return request;
}

test("Ana's plan, on many days of every branch", { skip: missing }, async () => {
  const file = JSON.parse(readFileSync(join(root, "examples/ana.json"), "utf8"));
  const plan = file.plan ?? file;
  const requests = [];
  // Every way through the tree, and every part of such a way.
  const turnsIn = (tree) => {
    if (tree.kind === "step") return turnsIn(tree.next);
    return [[], ...ways(tree).flatMap((way, n) => turnsIn(way.tree).map((turns) => [n, ...turns]))];
  };
  const days = [...new Set(daysOf(plan))];
  turnsIn(plan.tree).forEach((turns, k) => {
    days.forEach((day, n) => {
      const opening = [undefined, "1000", "-250.55"][(k + n) % 3];
      requests.push({ plan, turns, today: writeDay(day), ...(opening && { opening }) });
    });
  });
  const answers = await same(requests);
  assert.ok(answers.filter((a) => a.ok && a.answer.saved).length > 50);
});

test("random plans, and the plans that come out of them", { skip: missing }, async () => {
  const random = chance(8404);
  let documents = randomPlans(500, 8405).map((d, n) => {
    const kind = n % 4;
    const e = kind === 1 ? withPicks(d, random) : kind === 2 ? withAlike(d, random) : d;
    return n % 3 === 0 ? withRanges(e, random) : e;
  });
  const met = new Set();
  // Each round goes on from the plans that the round before gave.
  for (let round = 0; round < 3; round += 1) {
    const answers = await same(documents.map((d) => requestFor(d, random)));
    documents = answers.flatMap((a) => (a.ok && a.answer.saved ? [a.answer.saved] : []));
    for (const a of answers) met.add(a.ok ? (a.answer.saved ? "carried" : "expected") : a.problem.code);
  }
  for (const kind of ["carried", "expected", "not-decided", "outside-plan", "unknown-branch"]) {
    assert.ok(met.has(kind), kind);
  }
});
