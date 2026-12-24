/** Lean checks what `engine/proof-file.ts` writes: every theorem, its axioms, and the report that Lean works out. */
import assert from "node:assert/strict";
import { execFile, execFileSync } from "node:child_process";
import { copyFileSync, existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { delimiter, join } from "node:path";
import { after, before, test } from "node:test";
import { fileURLToPath } from "node:url";

import { checkAnswer } from "../engine/checks.ts";
import { compareAnswer, topScore } from "../engine/compare.ts";
import { writeDay } from "../engine/calendar.ts";
import { parseDocument } from "../engine/document.ts";
import { planPart } from "../engine/proof-file.ts";
import { floor } from "../engine/rational.ts";
import { readSaved } from "../engine/read.ts";
import { settledOf } from "../engine/saved.ts";
import { branchesOf, openChoices, picksOf, shapeOf } from "../engine/search.ts";
import { decimalsOf, formatAmount, formatAverage, formatRational } from "../engine/text.ts";
import { chance, endsIn, missing, randomPlans, withPicks, withRanges } from "./original.mjs";

const core = fileURLToPath(new URL("../../lean/rainproof-core.lean", import.meta.url));
const toolchain = /lean \+(\S+)/.exec(readFileSync(core, "utf8"))[1];
const env = { ...process.env, PATH: `${join(homedir(), ".elan/bin")}${delimiter}${process.env.PATH}`, LEAN_PATH: "." };

/** Why Lean cannot run here, or `false`. It is not asked for a version that is not there, so nothing is downloaded. */
function noLean() {
  const version = toolchain.split(":v")[1];
  try {
    const said = execFileSync("elan", ["toolchain", "list"], { env }).toString();
    return said.includes(toolchain) ? false : `Lean ${version} is not installed: elan toolchain install ${toolchain}`;
  } catch {
    try {
      const said = execFileSync("lean", ["--version"], { env }).toString();
      return said.includes(version) ? false : `there is a lean, but not version ${version}`;
    } catch {
      return "there is no lean";
    }
  }
}

const skip = noLean();
let folder;

const lean = (args) =>
  new Promise((resolve) => {
    execFile("lean", [`+${toolchain}`, ...args], { cwd: folder, env, maxBuffer: 1 << 26 }, (error, out, err) => {
      resolve({ code: error ? (error.code ?? error.signal) : 0, out: out + err });
    });
  });

before(async () => {
  if (skip) return;
  folder = mkdtempSync(join(tmpdir(), "rainproof-lean-"));
  copyFileSync(core, join(folder, "RainproofCore.lean"));
  const made = await lean(["-o", "RainproofCore.olean", "RainproofCore.lean"]);
  assert.equal(made.code, 0, made.out);
});
after(() => folder && rmSync(folder, { recursive: true, force: true }));

const read = (document) => readSaved([], parseDocument(JSON.stringify(document)));

/* What the report of Lean has to say, from the answers of the engine */

const cell = (width, s) => s + " ".repeat(Math.max(0, width - [...s].length));
const yes = (b) => (b ? "yes" : "no");
const shown = (s) =>
  [...s].filter((c) => c.codePointAt(0) >= 32 && !(c.codePointAt(0) >= 127 && c.codePointAt(0) < 160)).join("");
const mean = ({ amount, exact }) => (exact ? amount : `about ${amount}`);

function checkLines(saved, shape) {
  const answer = checkAnswer(saved, shape);
  const p = saved.plan;
  const line = (name, said) => cell(44, name) + said;
  if (!answer.settled) {
    const both = (name, whatever, right) => cell(44, name) + cell(24, whatever) + right;
    const { whatever: w, right: r } = answer;
    return [
      both("", "whatever you choose", "with the right choices"),
      both("The money never runs out", yes(w.neverBroke), yes(r.neverBroke)),
      both("Safe to spend", w.safe, r.safe),
      both("Safe to spend without the overdraft", w.safeOwn, r.safeOwn),
      both("Worst final money", w.worst, r.worst),
      ...(p.rules.length ? [both("Must-haves", yes(w.rules), yes(r.rules))] : []),
    ];
  }
  const loans = new Map();
  for (const b of branchesOf(shape, picksOf(settledOf(saved)))) {
    for (const { what, loan } of b.loans) loans.set(JSON.stringify([loan.id, shown(what)]), [loan.id, shown(what)]);
  }
  return [
    line(
      "The money never runs out",
      answer.neverBroke ? "yes" : `no, ${answer.failure.short} is missing on ${answer.failure.day}`,
    ),
    line("Safe to spend", answer.safe),
    line("Safe to spend without the overdraft", answer.safeOwn),
    line("Worst final money", answer.worst.final),
    line("Chance of running out", answer.chanceBroke),
    line("Average final money", mean(answer.average)),
    ...[...loans.values()].flatMap(([id, name]) => {
      const debt = answer.debts.find((d) => d.id === id);
      return [
        line(`“${name}”: paid on time`, yes(debt.paidInPlan)),
        line(`“${name}”: the last payment clears it`, yes(debt.clears)),
      ];
    }),
    ...(p.rules.length ? [line("Must-haves", yes(answer.rules.hold))] : []),
  ];
}

/** The day and the names of the options of every choice. */
function faces(tree, seen = new Map()) {
  if (tree.kind === "step") return faces(tree.next, seen);
  if (tree.kind === "stop") return seen;
  if (tree.kind === "choice") seen.set(tree.id, { day: tree.day, names: tree.ways.map((w) => w.label) });
  for (const way of tree.ways) faces(way.tree, seen);
  return seen;
}

function policyLines(saved, shape) {
  const p = saved.plan;
  const decimals = decimalsOf(p.home) ?? 2;
  const { plans } = compareAnswer(saved, null, shape);
  const face = faces(p.tree);
  const score = (goal) => topScore(goal, p, shape, saved.wishes, settledOf(saved));
  const goals = [
    ["safest", "The best worst case", (found) => found.worst],
    [
      "richest",
      saved.wishes.length ? "The same with wishes, never running out" : "The highest average, never running out",
      // The score counts the wishes, which the answer to `compare` gives apart from the money.
      (found) => {
        const written = mean(formatAverage(decimals, score("richest")));
        if (!saved.wishes.length) assert.equal(written, mean(found.average));
        return written;
      },
    ],
    ["freest", "The fewest hours a week, never running out", (found) => mean(found.hours)],
    ["least-risk", "The lowest chance of running out", (found) => found.chanceBroke],
  ];
  return goals.flatMap(([goal, name, write]) => {
    const found = plans.find((x) => x.goal === goal);
    if (!found.found) return [cell(44, name) + "no choices do this"];
    // The scores themselves, written as the report writes them.
    if (goal === "safest") assert.equal(found.worst, formatAmount(decimals, floor(score(goal))));
    if (goal === "least-risk") {
      assert.equal(found.chanceBroke, formatRational({ num: -score(goal).num, den: score(goal).den }));
    }
    return [
      cell(44, name) + write(found),
      ...found.picks.map(({ choice, option }) => {
        const { day, names } = face.get(choice);
        return `  choice ${choice}, ${writeDay(day)}: ${shown(names[option])}`;
      }),
    ];
  });
}

function report(saved, shape) {
  const answer = checkAnswer(saved, shape);
  const open = openChoices(shape, settledOf(saved)).length > 0;
  const safe = open ? answer.whatever.safe : answer.safe;
  const right = open ? answer.right.safe : answer.safe;
  const part = (title, lines) => ["", title, "", ...lines];
  return [
    `The answers about this plan, as Lean works them out. Amounts are in ${shown(saved.plan.home)}.`,
    ...part("The checks", checkLines(saved, shape)),
    ...part("Best policies of the decision process", policyLines(saved, shape)),
    ...part("The lative logic of the plan", [
      `“The money never runs out” is proved after spending any amount up to ${safe}.`,
      `“It may run out” is proved after spending any amount above ${right}.`,
    ]),
  ].join("\n");
}

/* One plan */

const usual = new Set(["propext", "Classical.choice", "Quot.sound"]);

/** Lets Lean check the part for one plan, and compares what it prints. */
async function checked(document, name) {
  const saved = read(document);
  const shape = shapeOf(saved.plan);
  const part = planPart(saved, shape);
  writeFileSync(join(folder, `${name}.lean`), `import RainproofCore\n\n${part}`);
  const { code, out } = await lean([`${name}.lean`]);
  const about = `${JSON.stringify(document)}\n${out}`;
  assert.equal(code, 0, about);
  assert.doesNotMatch(out, /^.*\b(error|warning)\b.*$/m, about);

  const theorems = [...part.matchAll(/^theorem (\S+)/gm)].map((m) => m[1]);
  const said = [...out.matchAll(
    /'Rainproof\.ProofFile\.([^']+)' (?:does not depend on any axioms|depends on axioms:\s*\[([^\]]*)\])/g,
  )];
  assert.deepEqual(said.map((m) => m[1]), theorems, about);
  for (const [, theorem, axioms = ""] of said) {
    const others = axioms.split(",").map((a) => a.trim()).filter((a) => a && !usual.has(a));
    assert.deepEqual(others, [], `${theorem}\n${about}`);
  }

  const expected = report(saved, shape);
  const from = out.indexOf("The answers about this plan");
  assert.equal(out.slice(from, from + expected.length), expected, about);
  // Nothing more follows the report before the axioms.
  assert.match(out.slice(from + expected.length), /^\n+'Rainproof/, about);
}

/** Runs some jobs, at most three at a time, because each loads Lean. */
async function together(jobs) {
  let next = 0;
  const failures = [];
  const work = async () => {
    while (next < jobs.length) {
      const job = jobs[next++];
      await job().catch((e) => failures.push(e));
    }
  };
  await Promise.all([work(), work(), work()]);
  if (failures.length) throw new AggregateError(failures, failures.map((e) => e.message).join("\n\n"));
}

/* The plans */

const example = JSON.parse(readFileSync(new URL("../interface/example.json", import.meta.url), "utf8"));
const ana = () => ({ rainproof: 3, name: "Ana", plan: example, picks: [], wishes: [], ranges: [], alike: [] });
const dollars = [{ rate: "exchange", currency: "USD", low: "1.00", high: "1.20" }];
const pick = (option) => [{ choice: 1, option }];

/** Ana's plan with names that would do harm if they were written as text, in the file or in the report. */
function renamed() {
  const odd = ["-/ #eval 1 /-", "Zoë \u{1F327}\n\"x\"", "\u001b[2J", ""];
  let n = 0;
  const tree = (t) => {
    if (t.kind === "step") {
      return { ...t, items: t.items.map((i) => ({ ...i, what: odd[n++ % 4] })), next: tree(t.next) };
    }
    if (t.kind === "stop") return t;
    const key = t.kind === "choice" ? "options" : "outcomes";
    return { ...t, [key]: t[key].map((way) => ({ ...way, label: odd[n++ % 4], tree: tree(way.tree) })) };
  };
  return { ...ana(), plan: { ...example, tree: tree(example.tree) } };
}

/** A plan whose money stays within a few cents of the floor at the worst rate, so the theorem about every rate in the
 * range needs the most cuts. `tests/proof-file.test.mjs` looks for more such plans. */
const edge = () => {
  const monthly = (kind, amount) =>
    ({ kind, what: "x", day: "2027-01-01", until: "2027-12-01", amount, currency: "USD" });
  return {
    rainproof: 3, name: "Edge", picks: [], wishes: [], alike: [],
    plan: {
      start: "2027-01-01", stop: "2027-12-31", home: "EUR", floor: "0.01", opening: "608.88",
      quotes: [{ currency: "USD", units: "1.0871", feePercent: "1" }],
      tree: { kind: "step", items: [monthly("income", "500.37"), monthly("bill", "499.81")], next: { kind: "stop" } },
    },
    ranges: dollars,
  };
};

const fixed = () => [
  ana(),
  ...[0, 1, 2, 3].map((option) => ({ ...ana(), picks: pick(option) })),
  { ...ana(), ranges: dollars },
  { ...ana(), ranges: dollars, picks: pick(1) },
  renamed(),
  edge(),
];

const many = Number(process.env.PLANS ?? 8);
const seed = Number(process.env.SEED ?? 4101);

/** The kinds of theorem that a plan's part has, and what the plan has in it. */
function kinds(document) {
  const part = planPart(read(document), shapeOf(read(document).plan));
  const names = [...part.matchAll(/^theorem (\S+)/gm)].map((m) => m[1].replace(/loan\d+/, "loanN"));
  const has = [".bands", ".loanRate", ".repayEarly", ".bank ", ".help ", ".time ", "def wishes : List Wish := [⟨"];
  return [...names, ...has.filter((h) => part.includes(h))];
}

/** Small random plans, open, partly and fully picked. Of many, those are taken that bring the most kinds of theorem
 * that have not been checked yet, so that a few plans check much. */
function chosen(count) {
  const random = chance(seed);
  const small = randomPlans(1500, seed + 1).filter((d) => endsIn(d.plan.tree).length <= 12).slice(0, 500);
  const pool = small.map((made, n) => {
    const d = n % 2 ? { ...made, plan: { ...made.plan, opening: String(random.below(1500)) } } : made;
    const picked = n % 3 === 0 ? d : withPicks(d, random, n % 3 === 2);
    return n % 7 === 0 ? withRanges(picked, random) : picked;
  }).map((document) => ({ document, kinds: kinds(document) }));
  const seen = new Map();
  const taken = [];
  while (taken.length < count && pool.length > 0) {
    // A kind counts for less each time that it has been checked.
    const worth = (x) => x.kinds.reduce((all, k) => all + 4 ** -(seen.get(k) ?? 0), 0);
    let best = 0;
    pool.forEach((x, n) => {
      if (worth(x) > worth(pool[best])) best = n;
    });
    const [x] = pool.splice(best, 1);
    for (const k of x.kinds) seen.set(k, (seen.get(k) ?? 0) + 1);
    taken.push(x.document);
  }
  console.log(`theorems in the random plans:\n${[...seen].map(([k, n]) => `  ${k}: ${n}`).join("\n")}`);
  return taken;
}

/* The theorems that the page names */

const statements = JSON.parse(readFileSync(new URL("../interface/statements.en.json", import.meta.url), "utf8"));

/** The names of theorems in the engine and in the interface. */
function named() {
  const ends = "iff|spec|proved|branches|some|none|sound|complete|open|exact|best|work|print|encode|fits";
  const name = new RegExp(`"(?:Rainproof\\.)?([A-Za-z]\\w*_(?:${ends}))"`, "g");
  const files = ["checks", "ranges", "fixes", "mathematics", "picture"].map((f) => `../engine/${f}.ts`);
  files.push("../interface/Proof.tsx", "../interface/Mathematics.tsx");
  return files.flatMap((file) =>
    [...readFileSync(new URL(file, import.meta.url), "utf8").matchAll(name)].map((m) => m[1]),
  );
}

test("the core has every theorem that the page names, as the page states it", { skip }, async () => {
  const shown = Object.keys(statements).map((name) => name.replace("Rainproof.", ""));
  const all = [...new Set([...named(), ...shown])];
  assert.ok(named().length > 40 && shown.length >= 65, `${named().length} and ${shown.length} names`);
  // Each statement of the page is stated once more, without a proof, and Lean compares it with the theorem of that name.
  const text = `import Lean
import RainproofCore

namespace Rainproof.Shown
open Lative

${Object.values(statements).map(({ lean: said }) => `${said} := sorry`).join("\n\n")}

end Rainproof.Shown

run_meta do
  for name in [${shown.map((name) => `\`${name}`).join(", ")}] do
    let there \u2190 Lean.getConstInfo (\`Rainproof ++ name)
    let here \u2190 Lean.getConstInfo (\`Rainproof.Shown ++ name)
    -- Each "match" gets a definition of its own, so those two are compared by what they mean.
    unless there.type == here.type || (\u2190 Lean.Meta.isDefEq there.type here.type) do
      throwError "{name} is stated in another way"

${all.map((name) => `#print axioms Rainproof.${name}`).join("\n")}
`;
  writeFileSync(join(folder, "Named.lean"), text);
  const { code, out } = await lean(["Named.lean"]);
  assert.equal(code, 0, out);
  assert.doesNotMatch(out, /error/, out);
  const found = [...out.matchAll(/^'Rainproof\.(\S+)' (?:depends on axioms: \[([^\]]*)\]|does not depend on any axioms)$/gm)];
  assert.deepEqual(found.map((m) => m[1]), all);
  for (const [, name, axioms = ""] of found) {
    assert.deepEqual(axioms.split(/,\s*/).filter((a) => a && !usual.has(a)), [], name);
  }
});

test("Lean checks Ana's plan, open, with each pick, with ranges, and two more", { skip }, async () => {
  await together(fixed().map((document, n) => () => checked(document, `ana${n}`)));
});

test("Lean checks random plans", { skip: skip || missing }, async () => {
  await together(chosen(many).map((document, n) => () => checked(document, `random${n}`)));
});
