/** The original program, written in Lean, to compare the engine with. It has to be built. It is looked for next to
 * this repository, or where the variable RAINPROOF says. */
import { execFileSync, spawn } from "node:child_process";
import { existsSync, mkdtempSync, rmSync } from "node:fs";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

export const root =
  process.env.RAINPROOF ?? fileURLToPath(new URL("../../../../../rainproof", import.meta.url));
const program = join(root, ".lake/build/bin/rainproof");

/** Why the comparison cannot run here, or `false`. Tests take it as their `skip`. */
export const missing = existsSync(program) ? false : `the original program is not at ${program}`;

const freePort = () =>
  new Promise((resolve, reject) => {
    const probe = createServer().on("error", reject);
    probe.listen(0, "127.0.0.1", () => {
      const { port } = probe.address();
      probe.close(() => resolve(port));
    });
  });

/** Starts the original on a free port, with an empty folder of its own for plans. `ask(question, body)` gives its
 * answer in the form of `answer` in `engine/answer.ts`. `body` may be text or something to write as JSON. */
export async function startOriginal() {
  const port = await freePort();
  const home = mkdtempSync(join(tmpdir(), "rainproof-page-"));
  const running = spawn(program, ["--port", String(port), "--plans", join(home, "plans")], {
    cwd: root,
    stdio: ["ignore", "pipe", "inherit"],
  });
  await new Promise((resolve, reject) => {
    const late = setTimeout(() => reject(new Error("the original did not start")), 10_000);
    running.stdout.on("data", (text) => {
      if (!String(text).includes("running")) return;
      clearTimeout(late);
      resolve();
    });
    running.on("exit", (code) => reject(new Error(`the original stopped with code ${code}`)));
  });
  const send = (question, body) =>
    fetch(`http://127.0.0.1:${port}/api/${question}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: typeof body === "string" ? body : JSON.stringify(body),
    });
  const ask = async (question, body) => {
    // The original closes a connection that was not used for a while. A test that has worked for some seconds then sends
    // its next question into a closed one, so it asks once more. No question changes anything.
    const response = await send(question, body).catch(() => send(question, body));
    const said = await response.json();
    return response.ok ? { ok: true, answer: said } : { ok: false, problem: said.error };
  };
  const stop = () => {
    running.kill();
    rmSync(home, { recursive: true, force: true });
  };
  return { ask, stop };
}

/** Asks many questions, a few at a time, and gives the answers in the same order. */
export async function askAll(ask, questions, atOnce = 6) {
  const answers = new Array(questions.length);
  let next = 0;
  const work = async () => {
    while (next < questions.length) {
      const n = next;
      next += 1;
      answers[n] = await ask(...questions[n]);
    }
  };
  await Promise.all(Array.from({ length: atOnce }, work));
  return answers;
}

/** Random plans that use everything Rainproof knows, from the original's evaluation. The same seed always gives the
 * same plans. Each is a document as the page sends it, with no picks made. */
export function randomPlans(count, seed = 1) {
  const script = `
import json, sys
sys.path.insert(0, ${JSON.stringify(join(root, "eval"))})
from plans import Maker
for n in range(${count}):
    maker = Maker(${seed} * 10**6 + n)
    print(json.dumps({"plan": maker.plan(), "wishes": maker.wishes()}))
`;
  const lines = execFileSync("python3", ["-B", "-c", script], { maxBuffer: 1 << 28 }).toString().trim().split("\n");
  return lines.map((line, n) => ({
    rainproof: 3,
    name: `Random plan ${n}`,
    picks: [],
    ranges: [],
    alike: [],
    ...JSON.parse(line),
  }));
}

/** A small generator, so that what is random in a test is the same every time. */
export function chance(seed) {
  let state = seed >>> 0;
  const next = () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let z = Math.imul(state ^ (state >>> 15), state | 1);
    z ^= z + Math.imul(z ^ (z >>> 7), z | 61);
    return (z ^ (z >>> 14)) >>> 0;
  };
  /** A whole number from 0 up to, and without, `n`. */
  const below = (n) => next() % n;
  return { below, one: (list) => list[below(list.length)], yes: (outOf) => below(outOf) === 0 };
}

const ways = (tree) => tree.options ?? tree.outcomes ?? [];

/** Every choice of a tree: its number and how many options it has. */
export function choicesIn(tree) {
  if (tree.kind === "step") return choicesIn(tree.next);
  const inside = ways(tree).flatMap((way) => choicesIn(way.tree));
  return tree.kind === "choice" ? [{ id: tree.id, options: tree.options.length }, ...inside] : inside;
}

/** The same document with a pick at some of its choices. */
export function withPicks(saved, random, every = false) {
  const picks = choicesIn(saved.plan.tree)
    .filter(() => every || random.yes(2))
    .map(({ id, options }) => ({ choice: id, option: random.below(options) }));
  return { ...saved, picks };
}

/** The turns to every end of a tree. */
export function endsIn(tree) {
  if (tree.kind === "step") return endsIn(tree.next);
  if (tree.kind === "stop") return [[]];
  return ways(tree).flatMap((way, n) => endsIn(way.tree).map((turns) => [n, ...turns]));
}

/** Every item of a tree. */
export function itemsIn(tree) {
  if (tree.kind === "step") return [...tree.items, ...itemsIn(tree.next)];
  return ways(tree).flatMap((way) => itemsIn(way.tree));
}

/** The same document with a range for up to two of its rates. */
export function withRanges(saved, random) {
  const ranges = [];
  for (const { currency, units } of saved.plan.quotes ?? []) {
    if (!random.yes(2)) continue;
    const middle = Math.round(Number(units) * 10_000);
    const wide = random.below(1500);
    const text = (n) => `${Math.trunc(n / 10_000)}.${String(n % 10_000).padStart(4, "0")}`;
    ranges.push({ rate: "exchange", currency, low: text(middle - wide), high: text(middle + random.below(1500)) });
  }
  const loans = [...new Set(itemsIn(saved.plan.tree).flatMap((i) => (i.kind === "loan" ? [i.id] : [])))];
  if (loans.length > 0 && (ranges.length === 0 || random.yes(3))) {
    const low = random.below(12);
    ranges.push({ rate: "loan", loan: random.one(loans), low: String(low), high: `${low + random.below(6)}.5` });
  }
  return { ...saved, ranges: ranges.slice(0, 2) };
}

/** A plan with some groups of choices that look alike: an event decides something, and the user has to choose without
 * knowing what. What comes after the options differs. The numbers come from a random plan. */
export function withAlike(saved, random) {
  let last = Math.max(0, ...choicesIn(saved.plan.tree).map((c) => c.id)) + 1000;
  const { start } = saved.plan;
  const bill = (amount) => ({ kind: "bill", what: "x", day: saved.plan.stop, amount: String(amount) });
  const income = (amount) => ({ kind: "income", what: "x", day: saved.plan.stop, amount: String(amount) });
  const step = (items, next = { kind: "stop" }) => ({ kind: "step", items, next });
  const alike = [];
  const group = (depth) => {
    const outcomes = 2 + random.below(2);
    const options = 2 + random.below(2);
    const ids = Array.from({ length: outcomes }, () => (last += 1));
    if (!random.yes(5)) alike.push(ids);
    const id = (last += 1);
    return {
      kind: "event",
      id,
      day: start,
      outcomes: ids.map((choice, n) => ({
        label: `outcome ${n}`,
        weight: 1 + random.below(4),
        tree: {
          kind: "choice",
          id: choice,
          day: start,
          options: Array.from({ length: options }, (_, k) => ({
            label: `option ${k}`,
            tree: step(
              [random.yes(2) ? bill(random.below(900)) : income(random.below(900))],
              depth > 0 && random.yes(2) ? group(depth - 1) : k === 0 && n === 0 ? saved.plan.tree : { kind: "stop" },
            ),
          })),
        },
      })),
    };
  };
  const tree = group(1);
  // The numbers of the random plan may come twice now, so every branching point gets a new one.
  let number = 0;
  const names = new Map();
  const renumber = (t) => {
    if (t.kind === "step") return { ...t, next: renumber(t.next) };
    if (t.kind === "stop") return t;
    number += 1;
    const id = number;
    if (t.kind === "choice") names.set(t.id, [...(names.get(t.id) ?? []), id]);
    const key = t.kind === "choice" ? "options" : "outcomes";
    return { ...t, id, [key]: t[key].map((way) => ({ ...way, tree: renumber(way.tree) })) };
  };
  const plan = { ...saved.plan, tree: renumber(tree) };
  return { ...saved, plan, alike: alike.map((ids) => ids.flatMap((id) => names.get(id) ?? [])) };
}
