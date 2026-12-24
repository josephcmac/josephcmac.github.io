/** Reading and writing plans, against the original. Every spoiled document must get the same first error. READ_COUNT
 * and READ_SEED try other documents than the usual ones. */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { after, before, test } from "node:test";
import { isDeepStrictEqual } from "node:util";
import { parseDocument, printDocument } from "../engine/document.ts";
import { fitsSaved, readSaved, validPlan } from "../engine/read.ts";
import { InputError } from "../engine/saved.ts";
import { writeSaved } from "../engine/write.ts";
import {
  askAll, chance, choicesIn, missing, randomPlans, root, startOriginal, withAlike, withPicks, withRanges,
} from "./original.mjs";

const count = Number(process.env.READ_COUNT ?? 1500);
const seed = Number(process.env.READ_SEED ?? 1);

/** Our answer to the question `line` without turns: a plan that can be read still lacks them. */
function ours(text, more = ["turns"]) {
  try {
    const saved = readSaved(more, parseDocument(text));
    assert.ok(validPlan(saved.plan) && fitsSaved(saved));
    return { code: "missing", place: "turns", found: "" };
  } catch (error) {
    if (!(error instanceof InputError)) throw error;
    return { code: error.code, place: error.place, found: error.found };
  }
}

const theirs = ({ ok, problem }) => (ok ? { ok } : { found: "", place: "", ...problem });

/* Good documents */

/** Everything that the random plans may leave out. */
const everything = () => {
  const stop = { kind: "stop" };
  const item = (fields) => ({ what: "w \u0001 \"q\" \\ 😀", source: "s", sourceDay: "2027-01-02", ...fields });
  const items = [
    item({ kind: "income", day: "2027-03-01", until: "2027-05-01", amount: "1000", taxBands: true }),
    item({ kind: "income", day: "2027-03-01", amount: "10.5", currency: "USD", taxPercent: "12.5" }),
    item({ kind: "bill", day: "2027-03-02", amount: "5000", currency: "JPY" }),
    item({ kind: "help", who: "Mum", day: "2027-03-03", amount: "20", payBack: "2027-04-03" }),
    item({ kind: "loan", id: 3, day: "2027-03-04", amount: "900", setUpFee: "9", yearlyPercent: "7.25", payments: 12,
      first: "2027-04-04", instalment: "80", earlyPercent: "1", lateFee: "15" }),
    item({ kind: "loan-rate", loan: 3, day: "2027-03-05", yearlyPercent: "8" }),
    item({ kind: "repay-early", loan: 3, day: "2027-05-05" }),
    item({ kind: "exchange", day: "2027-03-06", currency: "USD", units: "1.09", feePercent: "0.5" }),
    item({ kind: "bank", day: "2027-03-07", overdraft: "100", overdraftPercent: "18", savingsAbove: "1000",
      savingsPercent: "2" }),
    item({ kind: "time", use: "study", place: "home", perWeek: "7.25", day: "2027-03-08", until: "2027-04-08" }),
  ];
  const way = (label, tree) => ({ label, tree });
  const choice = (id) => ({ kind: "choice", id, day: "2027-04-01", what: "c",
    options: [way("a", stop), way("b", stop)] });
  return {
    rainproof: 3,
    name: "Everything",
    plan: {
      start: "2027-03-01", stop: "2027-12-31", home: "EUR", opening: "-10.01", floor: "5",
      accounts: [{ amount: "3", currency: "USD" }, { amount: "4" }],
      bank: { overdraft: "50", overdraftPercent: "10", savingsAbove: "0", savingsPercent: "1/3", costBefore: "0.0042",
        earnedBefore: "1/7" },
      taxYear: { month: 4, day: 6, before: "100", bands: [{ above: "0", percent: "10" },
        { above: "500", percent: "40" }] },
      quotes: [{ currency: "USD", units: "1.0690", feePercent: "1", source: "bank", sourceDay: "2027-01-01" },
        { currency: "JPY", units: "160.5" }],
      rules: [{ what: "r", kind: "weekly", use: "rest", place: "bed", atLeast: true, perWeek: "2" },
        { kind: "help", who: "Mum", most: "30" }],
      tree: { kind: "step", items, next: { kind: "event", id: 1, day: "2027-04-01",
        outcomes: [{ label: "x", weight: 1, tree: choice(2) }, { label: "y", weight: 3, tree: choice(4) }] } },
    },
    picks: [{ choice: 2, option: 1 }, { choice: 4, option: 1 }],
    wishes: [{ what: "v", kind: "weekly", use: "people", day: "2027-03-01", until: "2027-04-01", atLeast: false,
      perWeek: "3", worth: "12" }, { kind: "help", most: "1" }],
    ranges: [{ rate: "exchange", currency: "USD", low: "1", high: "1.2" },
      { rate: "loan", loan: 3, low: "1", high: "9" }],
    alike: [[2, 4]],
  };
};

/** Picks that are the same for choices that look alike. */
function pickAlike(saved, random) {
  const picked = withPicks(saved, random);
  const picks = new Map(picked.picks.map((p) => [p.choice, p.option]));
  for (const [first, ...rest] of saved.alike) {
    for (const id of rest) {
      if (picks.has(first)) picks.set(id, picks.get(first));
      else picks.delete(id);
    }
  }
  const known = new Set(choicesIn(saved.plan.tree).map((c) => c.id));
  const kept = [...picks].filter(([id]) => known.has(id));
  return { ...saved, picks: kept.map(([choice, option]) => ({ choice, option })) };
}

function goodDocuments(plans) {
  const random = chance(seed);
  const ana = { plan: JSON.parse(readFileSync(`${root}/examples/ana.json`, "utf8")) };
  return [
    ana.plan.plan ? ana.plan : ana,
    everything(),
    ...randomPlans(plans, seed).flatMap((saved) => [
      saved,
      withPicks(saved, random),
      withRanges(saved, random),
      pickAlike(withAlike(saved, random), random),
    ]),
  ];
}

/* Spoiling */

/** A document as a tree that can hold a field twice. */
const toNode = (value) => {
  if (Array.isArray(value)) return { items: value.map(toNode) };
  if (value !== null && typeof value === "object") {
    return { fields: Object.entries(value).map(([name, inside]) => [name, toNode(inside)]) };
  }
  return { leaf: JSON.stringify(value) };
};

const toText = (node) => {
  if (node.items) return `[${node.items.map(toText).join(",")}]`;
  if (node.fields) return `{${node.fields.map(([n, v]) => `${JSON.stringify(n)}:${toText(v)}`).join(",")}}`;
  return node.leaf;
};

const words = [
  "", "1,100", "1e3", "-5", " 7 ", "\t7\n", "7\u00a0", "\u000b7", "1.005", "1.0005", "12345678901234",
  "1234567890123", "9999999999999.999", "0", "-0", "0.00", "0.01", "00", "1.", ".5", "+1", "100", "101", "100.5",
  "1/3", "1/0", "0/1", "3/", "/3", "1/2/3", `${"9".repeat(40)}/1`, `${"9".repeat(41)}/1`, `1/${"7".repeat(40)}`,
  "0.000000000001", "0.0000000000001", "１", "EUR", "USD", "JPY", "KWD", "GBP", "CHF", "XXX", "eur", "EUR ",
  "2027-02-30", "2028-02-29", "1899-12-31", "1900-01-01", "2199-12-31", "2200-01-01", "2027-3-1", "２027-03-01",
  "stop", "step", "choice", "event", "income", "bill", "help", "loan", "loan-rate", "repay-early", "exchange", "bank",
  "time", "weekly", "paid-work", "study", "people", "rest", "living", "x", "a", "b",
  "é".repeat(61), "😀".repeat(59), "😀".repeat(61), `${"a".repeat(59)}😀😀`, "\u0001\u001f\u007f\u2028", "\"\\/",
];

const numbers = [
  "0", "-0", "1", "2", "3", "4", "-1", "12", "13", "28", "29", "400", "1000", "1200", "1201", "9007199254740991",
  "9007199254740993", "18446744073709551616", "1".repeat(70), "-".concat("1".repeat(70)),
];

const names = [
  "kind", "what", "source", "sourceDay", "day", "until", "amount", "currency", "taxPercent", "taxBands", "who",
  "payBack", "id", "setUpFee", "yearlyPercent", "payments", "first", "instalment", "earlyPercent", "lateFee", "loan",
  "units", "feePercent", "use", "place", "perWeek", "atLeast", "most", "worth", "rate", "low", "high", "choice",
  "option", "options", "outcomes", "items", "next", "label", "weight", "tree", "start", "stop", "home", "opening",
  "accounts", "floor", "bank", "taxYear", "quotes", "rules", "month", "before", "bands", "above", "percent",
  "overdraft", "overdraftPercent", "savingsAbove", "savingsPercent", "costBefore", "earnedBefore", "rainproof", "name",
  "plan", "picks", "wishes", "ranges", "alike", "turns", "xyz", "a".repeat(70), "😀", "__proto__", "",
];

function* nodes(node, name) {
  yield { node, name };
  for (const item of node.items ?? []) yield* nodes(item, name);
  for (const [inside, value] of node.fields ?? []) yield* nodes(value, inside);
}

const leaf = (value) => ({ leaf: JSON.stringify(value) });

/** A day near the dates of the document. */
function nearby(random, days) {
  const day = new Date(`${days.length ? random.one(days) : "2027-03-01"}T00:00:00Z`);
  day.setUTCDate(day.getUTCDate() + random.one([0, 0, 1, -1, 7, -7, 31, -31, 400, -400]));
  return Number.isNaN(day.getTime()) ? "2027-03-01" : day.toISOString().slice(0, 10);
}

/** Changes one place of the document. */
function spoil(random, document) {
  const all = [...nodes(document, "")];
  const byName = new Map();
  for (const one of all) byName.set(one.name, [...(byName.get(one.name) ?? []), one.node]);
  // A name first, so that rare fields are spoiled as often as common ones.
  const name = random.one([...byName.keys()]);
  const target = random.yes(3) ? random.one(all).node : random.one(byName.get(name));
  const days = all.flatMap(({ node }) => (/^"\d{4}-\d\d-\d\d"$/.test(node.leaf ?? "") ? [JSON.parse(node.leaf)] : []));
  const ids = [...(byName.get("id") ?? []), ...(byName.get("loan") ?? [])];
  const other = () => structuredClone(random.one(all).node);
  const value = () =>
    random.one([
      () => ({ leaf: "null" }),
      () => ({ leaf: random.one(["true", "false"]) }),
      () => ({ leaf: random.one(numbers) }),
      () => leaf(random.one(words)),
      () => leaf(random.one(words)),
      () => leaf(nearby(random, days)),
      () => ({ items: [] }),
      () => ({ fields: [] }),
      other,
    ])();
  const become = (next) => {
    const copy = structuredClone(next);
    delete target.leaf;
    delete target.items;
    delete target.fields;
    Object.assign(target, copy);
  };
  const at = (list) => random.below(list.length);
  if (target.fields && random.yes(2)) {
    const fields = target.fields;
    const some = fields.length ? at(fields) : 0;
    const what = random.below(fields.length ? 6 : 1);
    if (what === 0) fields.splice(some, 0, [random.one(names), value()]);
    else if (what === 1) fields.splice(some, 1);
    else if (what === 2) fields.splice(at(fields), 0, [fields[some][0], random.yes(2) ? value() : fields[some][1]]);
    else if (what === 3) fields[some][0] = random.one(names);
    else if (what === 4) fields[some][1] = value();
    else fields.push(...fields.splice(some, 1));
  } else if (target.items && random.yes(2)) {
    const items = target.items;
    const some = items.length ? at(items) : 0;
    const what = random.below(items.length ? 6 : 1);
    if (what === 0) items.splice(some, 0, value());
    else if (what === 1) items.splice(some, 1);
    else if (what === 2) items.splice(at(items), 0, structuredClone(items[some]));
    else if (what === 3) items.length = 0;
    else if (what === 4) items.reverse();
    else items[some] = value();
  } else if (target.leaf?.startsWith('"') && random.yes(2)) {
    const written = JSON.parse(target.leaf);
    if (/^\d{4}-/.test(written)) become(leaf(nearby(random, days)));
    else if (/^[A-Z]{3}$/.test(written)) become(leaf(random.one(["EUR", "USD", "JPY", "KWD", "GBP", "XXX"])));
    else become(leaf(random.one([...words, `${written}0`, `-${written}`, ` ${written} `])));
  } else if (/^\d+$/.test(target.leaf ?? "") && random.yes(2)) {
    become(ids.length && random.yes(2) ? random.one(ids) : { leaf: random.one(numbers) });
  } else become(value());
}

const bits = [
  "{", "}", "[", "]", ",", ":", '"', "\\", "n", "u", "t", "0", "1", "9", ".", "e", "E", "-", " ", "\n", "\t", "\u0001",
  "é", "😀", "null", "\\u", "\\u00e9", "\\ud800", "\\udc00", "\\ud83d\\ude00", "\\ud83d\\u0041", "\\x", "\\/", "\\b",
  "\\f", "\\u12", "\\u123g", "\ud800", "\ufeff", "x".repeat(50),
];

/** Changes a few characters of the text. */
function breakText(random, text) {
  let broken = text;
  for (let n = 1 + random.below(3); n > 0; n -= 1) {
    // Half of the time inside or next to a string, where the escapes are.
    let at = random.below(broken.length + 1);
    if (random.yes(2)) at = Math.max(0, broken.indexOf('"', at)) + random.below(2);
    const what = random.below(10);
    if (what === 0) broken = broken.slice(0, at);
    else if (what < 4) broken = broken.slice(0, at) + broken.slice(at + 1 + random.below(3));
    else if (what < 7) broken = broken.slice(0, at) + random.one(bits) + broken.slice(at);
    else broken = broken.slice(0, at) + random.one(bits) + broken.slice(at + 1);
  }
  return broken;
}

/** Choices one after another with the same day and options, so that they can be grouped in wrong ways. */
const inARow = () => {
  const stop = { kind: "stop" };
  const choice = (id, a, b = stop) => ({ kind: "choice", id, day: "2027-04-01",
    options: [{ label: "a", tree: a }, { label: "b", tree: b }] });
  return { plan: { start: "2027-03-01", stop: "2027-05-31", home: "EUR", opening: "1",
    tree: choice(1, choice(2, stop, choice(3, stop)), choice(4, stop)) }, picks: [], alike: [[2, 4]] };
};

/** Changes what the document says, and not only its shape, to get at the later checks. */
function twist(random, document) {
  const { plan } = document;
  const inside = [];
  const walk = (value) => {
    if (value !== null && typeof value === "object") {
      inside.push(value);
      Object.values(value).forEach(walk);
    }
  };
  walk(plan.tree);
  const items = inside.filter((v) => "kind" in v && !("id" in v && "day" in v && ("options" in v || "outcomes" in v))
    && !["stop", "step"].includes(v.kind) && !("label" in v));
  const points = inside.filter((v) => v.options || v.outcomes);
  const ids = [...points.map((p) => p.id), 0, 99];
  const date = () => nearby(random, [plan.start, plan.stop, "2027-04-01"]);
  const currency = () => random.one(["EUR", "USD", "JPY", "GBP"]);
  const small = () => random.below(5);
  const share = () => random.one(["0", "1", "50", "100", "100.01", "250", "1/3"]);
  const money = () => random.one(["0", "1", "9", "900", "901", "1000000"]);
  const group = () => Array.from({ length: random.one([1, 2, 2, 2, 3]) }, () => random.one(ids));
  const changes = [
    () => {
      const banded = items.filter((item) => item.taxBands);
      if (banded.length) random.one(banded).taxPercent = share();
    },
    () => {
      if (!items.length) return;
      const item = random.one(items);
      const [name, value] = random.one([
        ["taxBands", random.yes(2)], ["taxPercent", share()], ["day", date()], ["until", date()],
        ["currency", currency()], ["loan", small()], ["id", small()], ["payments", random.one([0, 1, 1200, 1201])],
        ["setUpFee", money()], ["amount", money()], ["payBack", date()], ["first", date()], ["instalment", money()],
        ["units", random.one(["0", "1", "0.000000000001", `${"9".repeat(40)}/1`])], ["feePercent", share()],
        ["yearlyPercent", share()],
      ]);
      if (name in item || random.yes(8)) item[name] = value;
    },
    () => {
      const steps = inside.filter((v) => v.kind === "step" && v.items.length);
      if (!steps.length) return;
      const step = random.one(steps);
      step.items.splice(small(), 0, structuredClone(random.one(step.items)));
    },
    () => {
      if (!points.length) return;
      const point = random.one(points);
      if (random.yes(2)) point.day = date();
      else point.id = random.one(ids);
    },
    () => {
      plan.taxYear ??= { bands: [{ above: "0", percent: "1" }, { above: "5", percent: "2" }] };
      const t = plan.taxYear;
      if (random.yes(3)) t[random.one(["month", "day"])] = random.one([0, 1, 12, 13, 28, 29]);
      else if (t.bands?.length) random.one(t.bands)[random.one(["above", "percent"])] = share();
    },
    () => {
      document.alike = Array.from({ length: random.one([1, 1, 2, 3]) }, group);
    },
    () => {
      document.picks = Array.from({ length: 1 + random.below(3) },
        () => ({ choice: random.one(ids), option: random.below(4) }));
    },
    () => {
      document.ranges ??= [];
      const loan = () => ({ rate: "loan", loan: small(), low: share(), high: share() });
      const exchange = () => ({ rate: "exchange", currency: currency(), low: share(), high: share() });
      if (document.ranges.length && random.yes(2)) document.ranges.push(structuredClone(random.one(document.ranges)));
      else document.ranges.push(random.yes(2) ? loan() : exchange());
    },
    () => {
      plan[random.one(["floor", "opening", "stop", "start"])] = random.one(["0", "-1", "0.01", date(), date()]);
    },
    () => {
      plan.quotes ??= [];
      plan.quotes.push({ currency: currency(), units: random.one(["1", "0", `${"9".repeat(40)}/1`]) });
    },
  ];
  for (let n = random.one([1, 1, 2, 3]); n > 0; n -= 1) random.one(changes)();
}

/** Trees and brackets about as deep as they may be. */
function deep(random) {
  if (random.yes(2)) {
    const levels = 1996 + random.below(8);
    const open = random.one(["[", '{"a":']);
    const close = open === "[" ? "]" : "}";
    return `${open.repeat(levels)}${random.one(["", "1", '"[["', "x"])}${close.repeat(random.one([levels, 3]))}`;
  }
  let tree = { kind: "stop" };
  for (let n = 396 + random.below(8); n > 0; n -= 1) tree = { kind: "step", items: [], next: tree };
  return JSON.stringify({ plan: { start: "2027-01-01", stop: "2027-02-01", home: "EUR", opening: "1", tree } });
}

function spoiledTexts(good, howMany) {
  const random = chance(seed * 7919 + 5);
  const bases = good.map(toNode);
  const special = [good[1], inARow()];
  const texts = [];
  for (let n = 0; n < howMany; n += 1) {
    if (n % 500 === 499) texts.push(deep(random));
    else if (n % 4 === 0) {
      const document = structuredClone(random.yes(2) ? random.one(special) : random.one(good));
      twist(random, document);
      texts.push(JSON.stringify(document));
    } else {
      // The one with everything more often than the others.
      const base = random.yes(4) ? bases[1] : random.one(bases);
      if (random.yes(6)) texts.push(breakText(random, toText(base)));
      else {
        const document = structuredClone(base);
        for (let k = random.one([1, 1, 1, 2, 3]); k > 0; k -= 1) spoil(random, document);
        texts.push(toText(document));
      }
    }
  }
  return texts;
}

/** A plan that names a choice, event or loan with a number that is too large to be exact is refused on purpose. */
const onPurpose = (said) => said.code === "does-not-fit" && /^\d{16,}…?$/.test(said.found);

let original;
let raw = "";
const realFetch = globalThis.fetch;

before(async () => {
  if (missing) return;
  original = await startOriginal();
  // To compare texts character by character, the text of each answer is kept.
  globalThis.fetch = async (...request) => {
    const response = await realFetch(...request).catch(() => realFetch(...request));
    raw = await response.clone().text();
    return response;
  };
});
after(() => {
  globalThis.fetch = realFetch;
  original?.stop();
});

test("good documents are read by both, and what is written is read again", { skip: missing }, async () => {
  const good = goodDocuments(60).map((d) => JSON.stringify(d));
  const said = await askAll(original.ask, good.map((text) => ["line", text]));
  good.forEach((text, n) => {
    assert.deepEqual(theirs(said[n]), { code: "missing", place: "turns", found: "" }, text);
    assert.deepEqual(ours(text), theirs(said[n]), text);
    const written = writeSaved(readSaved([], parseDocument(text)));
    assert.equal(writeSaved(readSaved([], parseDocument(written))), written);
  });
});

/** The original writes a plan with `encode` when it is asked to go on from a day. What we read in that text and write
 * again must be the same text. */
async function sameEncoding(document) {
  const body = { ...document, today: document.plan.start, turns: [], opening: document.plan.opening };
  const said = await original.ask("month", body);
  if (!said.ok) return false;
  const written = raw.slice(raw.indexOf('"saved":') + 8, -1);
  assert.equal(writeSaved(readSaved([], parseDocument(written))), written);
  return true;
}

test("plans are written as the original writes them", { skip: missing }, async () => {
  let compared = 0;
  for (const document of goodDocuments(40)) compared += (await sameEncoding(document)) ? 1 : 0;
  assert.ok(compared > 100, `only ${compared} were compared`);
});

test("documents are printed as the original prints them", { skip: missing }, async () => {
  for (const document of goodDocuments(5)) {
    const odd = [null, true, false, 0, -12, "\u0000\u0001\n\t\u001f\u007f\u2028 \"\\/ é😀", [], {}, [[1, {}]]];
    const saved = { ...document, rainproof: 3, odd };
    const kept = await original.ask("save", { today: "2027-01-01", saved });
    assert.ok(kept.ok);
    assert.ok((await original.ask("open", { file: kept.answer.file })).ok);
    const printed = printDocument(parseDocument(JSON.stringify(saved, null, 1)));
    assert.equal(raw.slice(raw.indexOf('"saved":') + 8, -1), printed);
  }
});

test("spoiled documents get the same first error", { skip: missing }, async () => {
  const texts = spoiledTexts(goodDocuments(25), count);
  const codes = new Map();
  const wrong = [];
  for (let done = 0; done < texts.length; done += 200) {
    const part = texts.slice(done, done + 200);
    const said = await askAll(original.ask, part.map((text) => ["line", text]));
    part.forEach((text, n) => {
      const mine = ours(text);
      codes.set(mine.code, (codes.get(mine.code) ?? 0) + 1);
      const same = isDeepStrictEqual(mine, theirs(said[n]));
      if (!same && !onPurpose(mine)) wrong.push({ text: text.slice(0, 3000), mine, theirs: theirs(said[n]) });
    });
  }
  assert.deepEqual(wrong.slice(0, 5), []);
  assert.ok(codes.size > 40, `only ${codes.size} kinds of answer`);
});

/** The words that FRIENDLY-PLAN.md, Task 8, replaced. The proof and the mathematics keep "final money" on purpose. */
const replaced = [
  "Tree", "Compare", "Checks", "Worst final money", "Average final money", "Average final money, rounded down",
  "You can pay every bill on every branch.", "The money can last, with the right choices.",
  "No choice makes the money last.", "From the worst to the best branch",
];

test("the plain words replace the old ones, outside the proof and the mathematics", () => {
  const english = JSON.parse(readFileSync(new URL("../interface/text.en.json", import.meta.url), "utf8"));
  const { proof, mathematics, ...rest } = english;
  const left = [];
  const walk = (value, path) => {
    if (typeof value === "string") {
      for (const old of replaced) if (value === old || value.includes(old)) left.push(`${path}: ${value}`);
    } else if (value && typeof value === "object") {
      for (const [key, inner] of Object.entries(value)) walk(inner, path ? `${path}.${key}` : key);
    }
  };
  walk(rest, "");
  assert.deepEqual(left, []);
});
