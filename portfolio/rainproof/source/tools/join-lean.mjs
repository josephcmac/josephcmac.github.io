/** Joins Rainproof's Lean modules into one file that needs nothing but Lean itself.
 *
 *     node tools/join-lean.mjs [WHERE RAINPROOF IS]
 *
 * It writes `../lean/rainproof-core.lean`: every module that the theorems of a proof file need, in an order in which each
 * comes after those that it imports, and then `lean/Page.lean`, which holds what the page adds. The text of a module is
 * not changed. Only its `import` lines are left out, and it is put in a section, so that what it opens ends with it.
 *
 * `../lean/core.js` has the same text as a script, because a page that is opened from the disk may not read files.
 * `../lean/rainproof-ana.lean` is what the page writes for its example, Ana's plan, while her choice is open. */
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { answer } from "../engine/answer.ts";
import { documentOf, newWork, tidyPlan, withNames } from "../interface/plan.ts";

const source = fileURLToPath(new URL("..", import.meta.url));
const root = process.argv[2] ?? process.env.RAINPROOF ?? join(source, "../../../../rainproof");
const target = join(source, "../lean");

const toolchain = readFileSync(join(root, "lean-toolchain"), "utf8").trim();
const isImport = /^import\s+(\S+)\s*$/;

/** Modules in the order in which they are needed, each once. */
const order = [];
const outside = new Set();
const seen = new Set();
function add(name) {
  if (seen.has(name)) return;
  seen.add(name);
  const file = name === "Page" ? join(source, "lean/Page.lean") : join(root, `${name.replaceAll(".", "/")}.lean`);
  if (!existsSync(file)) {
    outside.add(name);
    return;
  }
  const lines = readFileSync(file, "utf8").trimEnd().split("\n");
  for (const line of lines) {
    const found = isImport.exec(line);
    if (found) add(found[1]);
  }
  const text = lines.filter((line) => !isImport.test(line)).join("\n").trim();
  order.push({ name, text });
}
add("Page");

const version = execFileSync("git", ["-C", root, "rev-parse", "--short", "HEAD"]).toString().trim();
const modules = order.filter((m) => m.name !== "Page");
const head = `/-
Rainproof in one file: definitions and theorems about plans of money and life.

Check it with Lean and nothing else:

    lean +${toolchain} THIS-FILE.lean

If Lean prints no error, every theorem in it is proved. It uses only what comes with Lean, and none of its theorems
is taken for granted: there is no \`sorry\` and no axiom besides the three usual ones of Lean.

This file was joined from ${modules.length} modules of Rainproof (version ${version}). Their text is unchanged. Each one is in a
section that has its name in front. The last section is what the page adds.

This file gives no financial, tax or legal advice and comes with no warranty. A proof is about the definitions and the
numbers in the file, not about what will happen. The terms are at https://josephcmac.github.io/terms/.

Licensed under the Apache License, Version 2.0. You may not use this file except in compliance with the License, which
is at http://www.apache.org/licenses/LICENSE-2.0.
-/
${[...outside].map((name) => `import ${name}\n`).join("")}`;

const line = `/- ${"=".repeat(74)} -/`;
const core = `${head}
${order
  .map(({ name, text }) => {
    const title = name === "Page" ? "What the page adds" : `${name.replaceAll(".", "/")}.lean`;
    return `${line}\n/- ${title} -/\n\nsection\n\n${text}\n\nend\n`;
  })
  .join("\n")}`;

mkdirSync(target, { recursive: true });
writeFileSync(join(target, "rainproof-core.lean"), core);
writeFileSync(
  join(target, "core.js"),
  `// The text of rainproof-core.lean, for the page. Made by source/tools/join-lean.mjs.\nwindow.rainproofCore = ${JSON.stringify(core)};\n`,
);
// As in `interface/Start.tsx`, so that this file and the one that the page writes for its example are the same.
const [plan, words] = ["example.json", "text.en.json"].map((file) =>
  JSON.parse(readFileSync(join(source, "interface", file), "utf8")),
);
const work = newWork(withNames(tidyPlan(plan), (next) => words.example[next.kind]), words.start.example);
const example = answer("proof", JSON.stringify(documentOf(work)));
if (!example.ok) throw new Error(`the example cannot be used: ${JSON.stringify(example.problem)}`);
writeFileSync(join(target, "rainproof-ana.lean"), core + example.answer.file);

console.log(`${order.length} modules, ${core.split("\n").length} lines, ${(core.length / 1024).toFixed(0)} KB`);
