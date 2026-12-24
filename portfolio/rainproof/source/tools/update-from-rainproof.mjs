/** Copies what this page takes over from the original program as it is: the example and the approved statements.
 *
 *     node tools/update-from-rainproof.mjs
 *
 * The original is looked for next to this repository, or where the variable RAINPROOF says. The Lean core is made by
 * `tools/join-lean.mjs`. */
import { copyFileSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const here = fileURLToPath(new URL("..", import.meta.url));
const root = process.env.RAINPROOF ?? join(here, "../../../../rainproof");

/** Every theorem in the file of statements: its name, what it says in plain words, and its Lean text. */
function statements() {
  const parts = readFileSync(join(root, "Statements.lean"), "utf8").split("\n/-- ").slice(1);
  const found = parts.flatMap((part) => {
    const [says, rest, ...more] = part.split(" -/\ntheorem ");
    if (rest === undefined || more.length > 0) return [];
    const lean = rest.split(" := ").slice(0, -1).join(" := ");
    return [[`Rainproof.${lean.split(" ")[0]}`, { says: says.replaceAll("\n", " ").replaceAll("**", ""), lean: `theorem ${lean}` }]];
  });
  return Object.fromEntries(found);
}

copyFileSync(join(root, "examples/ana.json"), join(here, "interface/example.json"));
writeFileSync(join(here, "interface/statements.en.json"), `${JSON.stringify(statements(), null, 2)}\n`);
