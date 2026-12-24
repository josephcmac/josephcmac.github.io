// Keeps the translations of the words in step with English.
//
//     node tools/words.mjs            # fix the files: add missing keys, remove extra ones
//     node tools/words.mjs --check    # change nothing; exit 1 if a key is off or a ⟦en⟧ mark is left
//     node tools/words.mjs some/dir   # the same, for another folder of text.*.json files
//
// A key that a translation lacks gets the English text, marked with ⟦en⟧ in front, so it can be found later. Keys are
// kept in English's order, and existing translations are never changed. Arrays are leaves: a missing array is copied
// from English with each of its strings marked.
import { readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const mark = "⟦en⟧ ";
const names = ["pt", "fr", "es", "it", "de", "he", "ar", "zh", "ja"];
const isObject = (value) => value !== null && typeof value === "object" && !Array.isArray(value);

/** The translation of one part, in English's order. `counts` collects what was added and removed. */
function sync(english, other, counts, path) {
  if (isObject(english)) {
    const have = isObject(other) ? other : {};
    for (const key of Object.keys(have)) if (!(key in english)) counts.removed.push(`${path}${key}`);
    return Object.fromEntries(
      Object.keys(english).map((key) => [key, sync(english[key], have[key], counts, `${path}${key}.`)]),
    );
  }
  if (Array.isArray(english)) {
    if (Array.isArray(other)) return other;
    counts.added.push(path.slice(0, -1));
    return english.map((item) => (typeof item === "string" ? mark + item : item));
  }
  if (typeof english === "string") {
    if (typeof other === "string") return other;
    counts.added.push(path.slice(0, -1));
    return mark + english;
  }
  return english;
}

/** Everything that is wrong with one translation, as a list of problems. */
function problems(english, other, path = "") {
  if (isObject(english)) {
    if (!isObject(other)) return [`${path || "(top)"} is missing`];
    return [
      ...Object.keys(english).flatMap((key) => (key in other ? problems(english[key], other[key], `${path}${key}.`) : [`${path}${key} is missing`])),
      ...Object.keys(other).filter((key) => !(key in english)).map((key) => `${path}${key} is extra`),
    ];
  }
  if (other === undefined) return [`${path.slice(0, -1)} is missing`];
  if (JSON.stringify(other).includes(mark.trim())) return [`${path.slice(0, -1)} still has ${mark.trim()}`];
  return [];
}

const folder = resolve(process.cwd(), process.argv.slice(2).find((arg) => arg !== "--check") ?? join(fileURLToPath(new URL(".", import.meta.url)), "../interface"));
const check = process.argv.includes("--check");
const read = (name) => JSON.parse(readFileSync(join(folder, `text.${name}.json`), "utf8"));
const english = read("en");
let failed = false;

for (const name of names) {
  const file = join(folder, `text.${name}.json`);
  const text = readFileSync(file, "utf8");
  const other = JSON.parse(text);
  if (check) {
    const found = problems(english, other);
    for (const line of found) console.log(`${name}: ${line}`);
    if (found.length) failed = true;
    continue;
  }
  const counts = { added: [], removed: [] };
  const value = sync(english, other, counts, "");
  const next = JSON.stringify(value, null, 2) + "\n";
  for (const key of counts.added) console.log(`${name}: added ${key}`);
  for (const key of counts.removed) console.log(`${name}: removed ${key}`);
  if (next === text) continue;
  writeFileSync(file, next);
  console.log(`${name}: written`);
}

if (check) {
  console.log(failed ? "words: not in step" : "words: in step");
  process.exitCode = failed ? 1 : 0;
}
