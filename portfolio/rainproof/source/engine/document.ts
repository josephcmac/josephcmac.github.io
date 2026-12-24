/**
 * Documents: JSON in which every number is whole, as in `Rainproof/File/Doc.lean`, with `File.nesting` from
 * `Rainproof/File/Read.lean`.
 *
 * `JSON.parse` is not used. It rounds large numbers, drops repeated fields and accepts other texts than the original.
 * A character here is a Unicode character, as in Lean, and not a UTF-16 unit. Nothing here calls itself, so that text
 * that is nested deeply cannot fill the stack.
 */

import { InputError } from "./saved.ts";

export type Doc =
  | { readonly kind: "null" }
  | { readonly kind: "bool"; readonly value: boolean }
  | { readonly kind: "num"; readonly value: bigint }
  | { readonly kind: "str"; readonly value: string }
  | { readonly kind: "arr"; readonly items: readonly Doc[] }
  | { readonly kind: "obj"; readonly fields: readonly (readonly [string, Doc])[] };

/** JSON that is nested more deeply than this is refused before it is read. */
const maxNesting = 2000;

/** How deeply brackets are nested in some JSON text, at most. Brackets inside strings do not count. */
function nesting(text: string): number {
  let depth = 0;
  let most = 0;
  let inText = false;
  let escaped = false;
  for (let i = 0; i < text.length; i += 1) {
    const c = text[i];
    if (escaped) escaped = false;
    else if (inText) {
      inText = c !== '"';
      escaped = c === "\\";
    } else if (c === '"') inText = true;
    else if (c === "[" || c === "{") {
      depth += 1;
      most = Math.max(most, depth);
    } else if (c === "]" || c === "}") depth = Math.max(0, depth - 1);
  }
  return most;
}

const escapes = new Map([
  ['"', '"'], ["\\", "\\"], ["/", "/"], ["n", "\n"], ["t", "\t"], ["r", "\r"], ["b", "\b"], ["f", "\f"],
]);

const isDigit = (c: string | undefined): boolean => c !== undefined && c >= "0" && c <= "9";

/** A list or an object that is not closed yet. `name` is that of the field whose value is being read. */
type Open =
  | { readonly kind: "arr"; readonly items: Doc[] }
  | { readonly kind: "obj"; readonly fields: [string, Doc][]; name: string };

/** Reads JSON text. Nothing but spaces may follow the document. */
export function parseDocument(text: string): Doc {
  if (nesting(text) > maxNesting) throw new InputError("too-deep");
  // Text on its way to the original becomes UTF-8, and half of a surrogate pair does not survive that.
  const cs = Array.from(text.replace(/\p{Surrogate}/gu, "\uFFFD"));
  let at = 0;

  const from = (start: number): string => cs.slice(start, start + 40).join("");
  const broken = (found: string): never => {
    throw new InputError("not-json", "", found);
  };
  const skip = (): void => {
    while (cs[at] === " " || cs[at] === "\n" || cs[at] === "\r" || cs[at] === "\t") at += 1;
  };
  const word = (name: string): boolean => {
    for (let i = 0; i < name.length; i += 1) if (cs[at + i] !== name[i]) return false;
    at += name.length;
    return true;
  };

  /** The number behind `\u`, in the four characters from `start` on, or `null`. */
  const hex4 = (start: number): number | null => {
    const digits = cs.slice(start, start + 4).join("");
    return /^[0-9a-fA-F]{4}$/.test(digits) ? parseInt(digits, 16) : null;
  };
  const four = (start: number): string => cs.slice(start, start + 4).join("");
  /** Whether `\u` and four more characters start here. */
  const isLong = (start: number): boolean => cs[start] === "\\" && cs[start + 1] === "u" && start + 6 <= cs.length;

  /** The rest of a string, after its opening quote. */
  const readChars = (): string => {
    const done: string[] = [];
    for (;;) {
      const c = cs[at];
      if (c === undefined) return broken("");
      if (c === '"') {
        at += 1;
        return done.join("");
      }
      if (isLong(at)) {
        const n = hex4(at + 2);
        if (n === null) return broken(four(at + 2));
        if (n >= 0xd800 && n < 0xdc00) {
          if (!isLong(at + 6)) return broken(four(at + 2));
          const m = hex4(at + 8);
          if (m === null || m < 0xdc00 || m >= 0xe000) return broken(four(at + 8));
          done.push(String.fromCodePoint(0x10000 + (n - 0xd800) * 0x400 + (m - 0xdc00)));
          at += 12;
        } else {
          if (n >= 0xdc00 && n < 0xe000) return broken(four(at + 2));
          done.push(String.fromCodePoint(n));
          at += 6;
        }
      } else if (c === "\\" && at + 1 < cs.length) {
        const meant = escapes.get(cs[at + 1]!);
        if (meant === undefined) return broken(cs[at + 1]!);
        done.push(meant);
        at += 2;
      } else {
        if (c.codePointAt(0)! < 32) return broken(c);
        done.push(c);
        at += 1;
      }
    }
  };

  /** A whole number without zeros in front. */
  const readNumber = (): Doc => {
    const negative = cs[at] === "-";
    if (negative) at += 1;
    const start = at;
    while (isDigit(cs[at])) at += 1;
    if (at === start || (cs[start] === "0" && at > start + 1)) return broken(from(start));
    if (cs[at] === "." || cs[at] === "e" || cs[at] === "E") {
      throw new InputError("not-a-whole-number", "", from(start));
    }
    const n = BigInt(cs.slice(start, at).join(""));
    return { kind: "num", value: negative ? -n : n };
  };

  /** The name of a field and the colon behind it. */
  const readName = (): string => {
    skip();
    if (cs[at] !== '"') return broken(from(at));
    at += 1;
    const name = readChars();
    skip();
    if (cs[at] !== ":") return broken(from(at));
    at += 1;
    return name;
  };

  const open: Open[] = [];
  for (;;) {
    // Read the start of a document. A list or an object with something in it is left open.
    skip();
    let value: Doc;
    if (word("null")) value = { kind: "null" };
    else if (word("true")) value = { kind: "bool", value: true };
    else if (word("false")) value = { kind: "bool", value: false };
    else if (cs[at] === '"') {
      at += 1;
      value = { kind: "str", value: readChars() };
    } else if (cs[at] === "[") {
      at += 1;
      skip();
      if (cs[at] !== "]") {
        open.push({ kind: "arr", items: [] });
        continue;
      }
      at += 1;
      value = { kind: "arr", items: [] };
    } else if (cs[at] === "{") {
      at += 1;
      skip();
      if (cs[at] !== "}") {
        open.push({ kind: "obj", fields: [], name: readName() });
        continue;
      }
      at += 1;
      value = { kind: "obj", fields: [] };
    } else value = readNumber();

    // Put it where it belongs, and close everything that ends here.
    for (;;) {
      const inside = open.at(-1);
      if (!inside) {
        skip();
        return at === cs.length ? value : broken(from(at));
      }
      if (inside.kind === "arr") inside.items.push(value);
      else inside.fields.push([inside.name, value]);
      skip();
      if (cs[at] === ",") {
        at += 1;
        if (inside.kind === "obj") inside.name = readName();
        break;
      }
      if (cs[at] !== (inside.kind === "arr" ? "]" : "}")) return broken(from(at));
      at += 1;
      open.pop();
      value = inside.kind === "arr" ? { kind: "arr", items: inside.items } : { kind: "obj", fields: inside.fields };
    }
  }
}

/** A string in quotes. Quotes, backslashes and control characters need an escape. */
const quoted = (text: string): string =>
  `"${text.replace(/["\\\u0000-\u001f]/g, (c) =>
    c === '"' || c === "\\" ? `\\${c}` : `\\u00${c.charCodeAt(0).toString(16).padStart(2, "0")}`,
  )}"`;

/** The document as JSON text. */
export function printDocument(doc: Doc): string {
  const out: string[] = [];
  // What is still to be written, last first: documents, and text that goes between them.
  const left: (Doc | string)[] = [doc];
  for (let next = left.pop(); next !== undefined; next = left.pop()) {
    if (typeof next === "string") out.push(next);
    else if (next.kind === "null") out.push("null");
    else if (next.kind === "bool" || next.kind === "num") out.push(String(next.value));
    else if (next.kind === "str") out.push(quoted(next.value));
    else if (next.kind === "arr") {
      out.push("[");
      left.push("]");
      for (let i = next.items.length - 1; i >= 0; i -= 1) {
        left.push(next.items[i]!);
        if (i > 0) left.push(",");
      }
    } else {
      out.push("{");
      left.push("}");
      for (let i = next.fields.length - 1; i >= 0; i -= 1) {
        const [name, value] = next.fields[i]!;
        left.push(value, `${i > 0 ? "," : ""}${quoted(name)}:`);
      }
    }
  }
  return out.join("");
}
