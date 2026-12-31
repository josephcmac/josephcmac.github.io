// The parts of the page that only move text around, without a browser. Ported from the original's web/tests.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { calendarFile } from "../interface/calendar.ts";
import { moneyIn, typedAmount, typedDecimalIn } from "../interface/numbers.ts";
import { applyFix } from "../interface/fixes.ts";
import { begin, change, pause, redo, undo } from "../interface/history.ts";
import { layOut } from "../interface/layout.ts";
import { freshAnswers, nextDay, quickPlan, rowAt } from "../interface/quick.ts";
import { answer as engine } from "../engine/answer.ts";
import * as edit from "../interface/plan.ts";
import { template, templateNames } from "../interface/templates.ts";
import { amountOf, dayNumber, dayText, monthStarts, percent, roundSteps, shareOf, solid, units } from "../interface/scale.ts";

const read = (path) => JSON.parse(readFileSync(new URL(path, import.meta.url), "utf8"));
const words = read("../interface/text.en.json");
const ana = () => edit.newWork(edit.tidyPlan(read("../interface/example.json")), "Ana's plan");
const today = "2027-03-01";
const next = (work, turns = []) => edit.stretchAt(work.plan.tree, turns).next;
const labels = (work, turns = []) => edit.branchesOf(next(work, turns)).map((b) => b.label);
const numbers = (work) => {
  const [branchings, loans] = [[], []];
  edit.everyStretch(work.plan.tree, (s) => {
    if (s.next.kind !== "stop") branchings.push(s.next.id);
    for (const i of s.items) if (i.kind === "loan") loans.push(i.id);
  });
  return { branchings, loans };
};
const distinct = (list) => assert.equal(new Set(list).size, list.length, String(list));

test("a change leaves the old plan as it was", () => {
  const work = ana();
  const before = structuredClone(work);
  edit.changeItem(work, [], 0, { amount: "1" });
  edit.removeBranches(work, [], [0]);
  edit.copyBranch(work, [], 3, "Copy");
  assert.deepEqual(work, before);
});

test("a copy has numbers of its own, and its loan items follow", () => {
  let work = ana();
  const loan = { ...edit.newItem(work.plan, [3], "repay-early", today), day: "2027-05-01" };
  assert.equal(loan.loan, 1);
  work = edit.addItem(work, [3], loan);
  work = edit.copyBranch(work, [], 3, "Another loan");
  const { branchings, loans } = numbers(work);
  distinct(branchings);
  distinct(loans);
  assert.equal(branchings.length, 5);
  assert.deepEqual(
    edit.stretchAt(work.plan.tree, [4]).items.map((i) => i.id ?? i.loan),
    [2, 2],
  );
  assert.equal(labels(work).at(-1), "Another loan");
});

test("a pick follows its option when others move or go", () => {
  const work = edit.pick(ana(), 1, 2);
  const picked = (w) => labels(w)[w.picks[1]];
  const name = picked(work);
  assert.equal(picked(edit.moveBranch(work, [], 2, 0)), name);
  assert.equal(picked(edit.moveBranch(work, [], 0, 3)), name);
  assert.equal(picked(edit.removeBranches(work, [], [0, 1])), name);
  assert.deepEqual(edit.removeBranches(work, [], [2]).picks, {});
  assert.deepEqual(edit.removeNext(work, []).picks, {});
});

test("the last option cannot be removed", () => {
  const work = ana();
  assert.equal(edit.removeBranches(work, [], [0, 1, 2, 3]), work);
});

test("a choice that is put in between keeps what follows", () => {
  const work = edit.branchOut(ana(), [1], "choice", ["One", "Two"]);
  assert.deepEqual(labels(work, [1]), ["One", "Two"]);
  assert.deepEqual(labels(work, [1, 0]), ["The client pays", "The client does not pay"]);
  assert.equal(next(work, [1, 1]).kind, "stop");
  distinct(numbers(work).branchings);
});

test("an open choice reaches all its options, and a pick only one", () => {
  const work = ana();
  assert.ok([0, 1, 2, 3].every((n) => edit.isReached(work, [n])));
  const picked = edit.pick(work, 1, 1);
  assert.deepEqual([0, 1, 2, 3].map((n) => edit.isReached(picked, [n])), [false, true, false, false]);
  assert.ok(edit.isReached(picked, [1, 1]));
});

test("a foreign currency brings a rate to fill in, and an empty one goes again", () => {
  let work = edit.newWork(edit.emptyPlan("2027-01-01", "2027-12-31", "EUR"));
  work = edit.addItem(work, [], edit.newItem(work.plan, [], "income", today));
  work = edit.changeItem(work, [], 0, { currency: "USD" });
  assert.deepEqual(work.plan.quotes, [{ currency: "USD", units: "", feePercent: "0" }]);
  const typed = edit.changeQuote(work, "USD", { units: "1.0690" });
  assert.equal(edit.changeItem(typed, [], 0, { currency: null }).plan.quotes[0].units, "1.0690");
  assert.deepEqual(edit.changeItem(work, [], 0, { currency: null }).plan.quotes, []);
});

test("fixes change only what they name", () => {
  const work = edit.pick(ana(), 1, 1);
  const fixed = (fix) => applyFix(work, { rules: true, ...fix });
  const more = fixed({ kind: "add-money", amount: "400.01", opening: "1500.01" });
  assert.deepEqual(more, { ...work, plan: { ...work.plan, opening: "1500.01" } });
  assert.deepEqual(fixed({ kind: "pick", choice: 1, option: 0 }).picks, { 1: 0 });
  assert.equal(labels(fixed({ kind: "drop", choice: 1, options: [0, 2] })).length, 2);
  const moved = fixed({ kind: "move", turns: [], item: 0, day: "2027-03-02", until: "2027-05-02" });
  const [{ day, until }] = moved.plan.tree.items;
  assert.deepEqual([day, until], ["2027-03-02", "2027-05-02"]);
});

test("the places that Lean names are found", () => {
  const at = edit.readPlace;
  assert.deepEqual(at("plan.opening"), { at: "plan", field: "opening" });
  assert.deepEqual(at("plan.quotes[1].units"), { at: "quote", n: 1, field: "units" });
  assert.deepEqual(at("plan.tree.items[0].amount"), {
    at: "item", turns: [], item: 0, field: "amount",
  });
  assert.deepEqual(at("plan.tree.next.options[2].tree.next.outcomes[1].tree.items[3].day"), {
    at: "item", turns: [2, 1], item: 3, field: "day",
  });
  assert.deepEqual(at("plan.tree.next.options[2].tree.next.outcomes[1].weight"), {
    at: "branch", turns: [2, 1], field: "weight",
  });
  assert.deepEqual(at("plan.tree.next.options[2].tree.next.day"), {
    at: "next", turns: [2], field: "day",
  });
  assert.equal(at("picks[0]"), null);
});

test("the places of the bank's terms and the tax bands are found", () => {
  const at = edit.readPlace;
  assert.deepEqual(at("plan.bank.overdraft"), { at: "bank", field: "overdraft" });
  assert.deepEqual(at("plan.taxYear.day"), { at: "tax", field: "day" });
  assert.deepEqual(at("plan.taxYear.bands[2].above"), { at: "band", n: 2, field: "above" });
});

/* ---------- Choices that look alike ---------- */

/** Two identical choices on separate outcomes of an event. Keep this fixture in the test
 * so the editor tests can run without a separate checkout of the original program. */
const course = () => {
  const plan = read("../interface/example.json");
  const choice = (id) => ({
    kind: "choice", id, day: "2027-03-10", what: "Which course does Ana book?",
    options: ["A course in the north", "A course in the south"].map((label) => ({
      label, tree: { kind: "stop" },
    })),
  });
  plan.tree = {
    kind: "step", items: [],
    next: {
      kind: "event", id: 1, day: "2027-03-05", what: "Where will Ana live?",
      outcomes: [2, 3].map((id) => ({
        label: String(id), weight: 1,
        tree: { kind: "step", items: [], next: choice(id) },
      })),
    },
  };
  return { ...edit.newWork(edit.tidyPlan(plan)), alike: [[2, 3]] };
};
const sign = course;
const [north, south] = [2, 3];
const choices = (work) => edit.choicesOf(work.plan.tree).map((found) => found.choice);
const could = (work, id) => edit.couldBeAlike(work, id).map((found) => found.choice.id);

test("choices can look alike if they are the same, after an event", () => {
  const apart = { ...course(), alike: [] };
  assert.deepEqual([could(apart, north), could(apart, south)], [[south], [north]]);
  const other = [
    edit.changeNext(apart, [0], { day: "2027-03-02" }),
    edit.changeBranch(apart, [0, 1], { label: "A course in the west" }),
    edit.moveBranch(apart, [0], 0, 1),
    edit.addBranch(apart, [0], "No course"),
  ];
  for (const work of other) assert.deepEqual([could(work, north), could(work, south)], [[], []]);
  // What a choice is called and what comes after it are no reason to tell it from another one.
  assert.deepEqual(could(edit.changeNext(apart, [0], { what: "Where?" }), north), [south]);
  // After two options of one choice, the user knows where they are. After a choice, they know that it is over.
  const own = edit.copyBranch(edit.branchOut(ana(), [0], "choice", ["One", "Two"]), [], 0, "Copy");
  const [, first, copy] = choices(own).map((c) => c.id);
  assert.deepEqual([could(own, first), could(own, copy)], [[], []]);
  const twice = edit.branchOut(apart, [0, 0], "choice", labels(apart, [0]));
  const later = edit.changeNext(twice, [0, 0], { day: choices(apart)[0].day });
  assert.deepEqual(could(later, choices(later)[1].id), [south]);
  // Both of them could look like the one in the south, but not at the same time.
  const both = edit.setAlike(later, north, south, true);
  assert.deepEqual(could(both, choices(later)[1].id), []);
  assert.deepEqual(could(both, south), [north]);
});

test("a pick at one choice counts at all that look like it", () => {
  const apart = edit.pick({ ...course(), alike: [] }, south, 1);
  assert.deepEqual(apart.picks, { [south]: 1 });
  // The choice that is open in the form says what is picked.
  assert.deepEqual(edit.setAlike(apart, south, north, true).picks, { [north]: 1, [south]: 1 });
  assert.deepEqual(edit.setAlike(apart, north, south, true).picks, {});
  const alike = edit.pick(course(), south, 0);
  assert.deepEqual(alike.picks, { [north]: 0, [south]: 0 });
  assert.deepEqual(edit.pick(alike, north, null).picks, {});
  // They keep their pick when they look different again.
  const again = edit.setAlike(alike, north, south, false);
  assert.deepEqual([again.alike, again.picks], [[], alike.picks]);
});

test("groups of choices grow, join and fall apart", () => {
  const work = { ...course(), alike: [[1, 2], [5, 6], [8, 9]] };
  const set = (a, b, there) => edit.setAlike(work, a, b, there).alike;
  assert.deepEqual(set(2, 3, true), [[1, 2, 3], [5, 6], [8, 9]]);
  assert.deepEqual(set(9, 1, true), [[8, 9, 1, 2], [5, 6]]);
  assert.deepEqual(set(3, 4, true), [[1, 2], [5, 6], [8, 9], [3, 4]]);
  assert.deepEqual(set(1, 2, true), work.alike);
  assert.deepEqual(set(5, 6, false), [[1, 2], [8, 9]]);
  assert.deepEqual(edit.setAlike({ ...work, alike: [[1, 2, 3]] }, 1, 3, false).alike, [[1, 2]]);
  assert.deepEqual([1, 6, 9, 3].map((id) => edit.groupName(work, id)), ["A", "B", "C", null]);
  assert.equal(edit.groupName({ alike: [[1, 2]] }, 2), "");
  const many = { alike: Array.from({ length: 28 }, (_, n) => [2 * n, 2 * n + 1]) };
  assert.deepEqual([50, 52, 55].map((id) => edit.groupName(many, id)), ["Z", "AA", "BB"]);
});

test("the day and the options change at all choices that look alike", () => {
  const work = edit.pick(course(), north, 1);
  const name = (w, id) => choices(w).find((c) => c.id === id).options[w.picks[id]]?.label;
  const changed = [
    edit.changeNext(work, [1], { day: "2027-03-20" }),
    edit.changeBranch(work, [1, 1], { label: "A course by the sea" }),
    edit.moveBranch(work, [0], 0, 1),
    edit.addBranch(work, [1], "No course"),
    edit.copyBranch(work, [0], 1, "The same course again"),
    edit.removeBranches(work, [1], [0]),
  ];
  for (const w of changed) {
    const [a, b] = choices(w);
    assert.deepEqual([a.day, a.options.map((o) => o.label)], [b.day, b.options.map((o) => o.label)]);
    assert.notDeepEqual([a, b], choices(work));
    assert.deepEqual(w.alike, work.alike);
    assert.equal(name(w, north), name(w, south));
    assert.ok(name(w, north) !== "A course in the north");
    distinct(numbers(w).branchings);
  }
  // Without the option that was picked, both are open again.
  assert.deepEqual(edit.removeBranches(work, [0], [1]).picks, {});
  // Their names and what comes after them stay their own.
  const named = edit.changeNext(work, [1], { what: "Where to?" });
  assert.deepEqual(choices(named).map((c) => c.what), ["Which course does Ana book?", "Where to?"]);
  assert.equal(edit.nameOf(named, choices(named)[0]), "Which course does Ana book? / Where to?");
  const bill = edit.addItem(work, [0, 0], edit.newItem(work.plan, [0, 0], "bill", today));
  assert.deepEqual(edit.stretchAt(bill.plan.tree, [1, 0]).items, edit.stretchAt(work.plan.tree, [1, 0]).items);
  assert.equal(edit.stretchAt(bill.plan.tree, [0, 0]).items.length, 1);
});

test("a copy looks like its choice, and a choice that goes leaves its group", () => {
  const west = edit.copyBranch(edit.pick(course(), north, 1), [], 0, "She will live in the west");
  const copy = choices(west)[2].id;
  assert.deepEqual([west.alike, west.picks], [[[north, south, copy]], { [north]: 1, [south]: 1, [copy]: 1 }]);
  assert.deepEqual(edit.removeBranches(west, [], [0]).alike, [[south, copy]]);
  assert.deepEqual(edit.removeBranches(course(), [], [0]).alike, []);
  assert.deepEqual(edit.removeNext(course(), [1]).alike, []);
  assert.deepEqual(edit.removeNext(edit.pick(course(), north, 1), []).picks, {});
});

test("nothing tells the user where they are when choices look alike", () => {
  const work = course();
  const apart = { ...work, alike: [] };
  assert.deepEqual([[], [0], [1]].map((turns) => edit.isHidden(work, turns)), [true, false, false]);
  assert.equal(edit.isHidden(apart, []), false);
  assert.deepEqual([edit.knownTurns(work, north, [0]), edit.knownTurns(apart, north, [0])], [[], [0]]);
  // Her client pays only after she has made her choice, so she will see it.
  assert.equal(edit.isHidden(sign(), []), true);
  assert.equal(edit.isHidden(sign(), [0, 1]), false);
  // If both are after one outcome of another event, that outcome is known.
  const before = edit.branchOut(work, [], "event", ["Ana moves", "Ana stays"]);
  assert.deepEqual([edit.isHidden(before, []), edit.isHidden(before, [0])], [false, true]);
  assert.deepEqual(edit.knownTurns(before, south, [0, 1]), [0]);
  const all = edit.choicesOf(work.plan.tree);
  const once = (w) => edit.oncePerLook(w, [...all, { choice: { id: null } }], (f) => f.choice.id).length;
  assert.deepEqual([once(work), once(apart)], [2, 3]);
});

test("the places of choices that look alike are found", () => {
  for (const [place, n] of [["alike", 0], ["alike[2]", 2], ["alike[1][4]", 1]]) {
    assert.deepEqual(edit.readPlace(place), { at: "alike", n, field: "alike" });
  }
});

test("undo and redo go back and forth, and typing in one field is one change", () => {
  const [a, b, c, d] = ["1", "2", "3", "4"].map((opening) =>
    edit.changePlan(ana(), { opening }),
  );
  let h = begin(a);
  h = change(h, b, "plan/opening");
  h = change(h, c, "plan/opening");
  assert.equal(undo(h).now, a);
  assert.equal(redo(undo(h)).now, c);
  h = change(pause(h), d, "plan/opening");
  assert.equal(undo(h).now, c);
  assert.equal(undo(undo(undo(h))).now, a);
  assert.equal(redo(change(undo(h), b)).now, b, "a new change forgets what was undone");
});

/** A tree in which every second branching is a choice. */
const deep = (depth) => {
  let work = edit.newWork(edit.emptyPlan("2027-01-01", "2027-12-31", "EUR"));
  const grow = (turns) => {
    if (turns.length === depth) return;
    work = edit.branchOut(work, turns, turns.length % 2 ? "event" : "choice", ["A", "B"]);
    grow([...turns, 0]);
    grow([...turns, 1]);
  };
  grow([]);
  return work.plan;
};
const overlaps = ({ spots }) =>
  spots.flatMap((a, n) =>
    spots.slice(n + 1).filter(
      (b) =>
        a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height,
    ),
  );

test("no two parts of the drawing overlap", () => {
  for (const plan of [ana().plan, deep(1), deep(6)]) {
    assert.deepEqual(overlaps(layOut(plan, new Set(), {})), []);
    assert.deepEqual(overlaps(layOut(plan, new Set(["s1", "s0.0"]), {})), []);
  }
});

test("folding hides what follows and counts its ends", () => {
  const { spots } = layOut(ana().plan, new Set(["s1"]), {});
  assert.equal(spots.find((s) => s.id === "s1").hidden, 2);
  assert.ok(!spots.some((s) => s.id === "n1" || s.id.startsWith("s1.")));
  assert.equal(layOut(ana().plan, new Set(["s"]), {}).spots.length, 1);
});

test("whatever follows a part moves with it", () => {
  const [before, moved] = [{}, { s1: { x: 10, y: 5 } }].map((offsets) =>
    layOut(ana().plan, new Set(), offsets),
  );
  for (const [n, spot] of before.spots.entries()) {
    const along = spot.turns[0] === 1;
    assert.deepEqual(
      [moved.spots[n].x - spot.x, moved.spots[n].y - spot.y],
      along ? [10, 5] : [0, 0],
      spot.id,
    );
  }
});

test("the chart reads amounts exactly", () => {
  for (const [amount, value] of [["1100.50", 110050n], ["-0.01", -1n], ["7", 700n], ["0", 0n]]) {
    assert.equal(units(amount, 2), value);
  }
  assert.equal(units("90071992547409930.01", 2), 9007199254740993001n);
  for (const [value, amount] of [[110050n, "1100.50"], [-1n, "-0.01"], [70000n, "700"]]) {
    assert.equal(amountOf(value, 2), amount);
  }
  assert.equal(amountOf(-1234n, 0), "-1234");
});

test("the lines of the chart are round and cover every amount", () => {
  const lows = [-41287n, 0n, 1n, 123456789n];
  for (const low of lows) {
    for (const size of [1n, 7n, 9999n, 384134n, 10n ** 20n]) {
      const steps = roundSteps(low, low + size, 4);
      assert.ok(steps[0] <= low && steps.at(-1) >= low + size);
      assert.ok(steps.length >= 2 && steps.length <= 7, `${low} ${size}: ${steps.length}`);
      assert.match(String(steps[1] - steps[0]), /^[125]0*$/);
    }
  }
});

test("more runs look more solid, and lines on each other add up", () => {
  assert.equal(solid(0), 0);
  assert.ok(solid(1) > 0 && solid(125) < solid(375) && solid(500) < 1);
  const both = 1 - (1 - solid(100)) * (1 - solid(25));
  assert.ok(Math.abs(both - solid(125)) < 1e-9);
});

test("percentages are exact, or say that they are not", () => {
  assert.deepEqual(
    [[3, 4], [1, 3], [2, 3], [1, 8], [1, 1], [0, 3], [1, 100000], [0, 0]].map(([a, b]) => percent(a, b)),
    ["75%", "≈33.3%", "≈66.7%", "12.5%", "100%", "0%", "≈0%", "–"],
  );
});

test("days and months on the chart", () => {
  assert.equal(dayNumber("2027-03-02") - dayNumber("2027-03-01"), 1);
  for (const day of ["2024-02-29", "2027-03-28", "2027-10-31"]) assert.equal(dayText(dayNumber(day)), day);
  assert.deepEqual(monthStarts("2027-03-01", "2027-05-31", 12), ["2027-03-01", "2027-04-01", "2027-05-01"]);
  assert.deepEqual(monthStarts("2027-03-02", "2027-05-31", 12), ["2027-04-01", "2027-05-01"]);
  const years = monthStarts("2027-02-10", "2057-02-10", 8);
  assert.ok(years.length <= 8 && years.every((d) => d.endsWith("-01-01")), String(years));
});

test("the interface uses none of the words that people should not have to know", () => {
  const words = [];
  const walk = (part) =>
    typeof part === "string" ? words.push(part) : Object.values(part).forEach(walk);
  // The screens about the proof and the mathematics are the places for them.
  const { proof: _, mathematics: __, ...plain } = read("../interface/text.en.json");
  walk(plain);
  assert.ok(words.length > 200);
  assert.deepEqual(words.filter((w) => /\b(nodes?|states?|polic(y|ies)|MDPs?|theorems?)\b/i.test(w)), []);
});

test("months are added as a calendar has them", () => {
  assert.equal(edit.monthsOn("2027-01-31", 1), "2027-02-28");
  assert.equal(edit.monthsOn("2028-01-31", 1), "2028-02-29");
  assert.equal(edit.monthsOn("2027-11-30", 3), "2028-02-29");
  assert.equal(edit.monthsOn("2027-03-01", -6), "2026-09-01");
  assert.equal(edit.monthsOn("2027-01-15", -1), "2026-12-15");
  assert.equal(edit.monthsOn("2026-12-23", 2, 31), "2027-02-28");
});

test("a number is old after six months, and one without a date is not", () => {
  const work = ana();
  assert.deepEqual(edit.oldNumbers(work.plan, "2027-09-01"), []);
  const old = edit.oldNumbers(work.plan, "2027-09-02");
  // All seven items come from the same day. Her exchange rate has no date.
  assert.equal(old.length, 7);
  assert.deepEqual(old[0], { at: "item", turns: [], item: 0, field: "sourceDay" });
  const dated = edit.changeQuote(work, "USD", { sourceDay: "2027-01-01" });
  assert.equal(edit.oldNumbers(dated.plan, "2027-08-01")[0].at, "quote");
});

test("a range goes when its rate does", () => {
  const dollars = { rate: "exchange", currency: "USD", low: "1", high: "1.2" };
  const loan = { rate: "loan", loan: 1, low: "10", high: "14" };
  let work = edit.setRange(edit.setRange(ana(), dollars), loan);
  assert.deepEqual(work.ranges, [dollars, loan]);
  work = edit.setRange(work, { ...dollars, high: "1.3" });
  assert.deepEqual(work.ranges.map((r) => r.high), ["1.3", "14"]);
  assert.deepEqual(edit.removeBranches(work, [], [3]).ranges.map((r) => r.rate), ["exchange"]);
  assert.deepEqual(edit.removeItem(work, [3], 0).ranges.map((r) => r.rate), ["exchange"]);
  assert.deepEqual(edit.changePlan(work, { home: "USD" }).ranges.map((r) => r.rate), ["loan"]);
  assert.deepEqual(edit.setRange(work, loan, false).ranges.map((r) => r.rate), ["exchange"]);
});

test("a plan comes back from its file as it was, finished or not", () => {
  const unfinished = edit.addItem(ana(), [0], edit.newItem(ana().plan, [0], "loan", today));
  const wish = { kind: "weekly", what: "Rest", use: "rest", atLeast: true, perWeek: "1", worth: "50" };
  const all = { ...edit.pick(unfinished, 1, 2), wishes: [wish] };
  for (const work of [all, edit.changePlan(all, { floor: "" }), course(), sign(), ...templates(today)]) {
    const file = JSON.parse(JSON.stringify(edit.documentOf(work)));
    assert.deepEqual(edit.workOf(file), work);
  }
});

test("the bank's terms and the tax bands come back too, and nothing stays nothing", () => {
  let work = edit.changeBank(ana(), { overdraft: "500", overdraftPercent: "18" });
  work = edit.changeTaxYear(work, { month: 4, day: 6, bands: [{ above: "0", percent: "20" }] });
  work = edit.addItem(work, [0], { ...edit.newItem(work.plan, [0], "bank", today), overdraft: "9" });
  work = edit.changeItem(work, [0], 0, { taxBands: true, taxPercent: null });
  const file = JSON.parse(JSON.stringify(edit.documentOf(work)));
  assert.equal(file.rainproof, 3);
  assert.deepEqual(edit.workOf(file), work);
  // Lean writes the fields that nobody filled in as well.
  const zeros = { overdraft: "0.00", overdraftPercent: "0", savingsAbove: "0.00", costBefore: "0" };
  const year = { month: 1, day: 1, before: "0.00", bands: [] };
  const written = { ...edit.documentOf(ana()).plan, bank: zeros, taxYear: year };
  assert.deepEqual(edit.tidyPlan(written), ana().plan);
});

test("an overdraft that is emptied again leaves nothing behind", () => {
  const work = edit.changeBank(ana(), { overdraft: "500" });
  assert.deepEqual([ana(), work].map((w) => edit.hasOverdraft(w.plan)), [false, true]);
  assert.deepEqual(edit.changeBank(work, { overdraft: "" }), ana());
  // New terms start as those that hold there, and count only if they have an overdraft.
  const item = edit.newItem(work.plan, [2, 1], "bank", today);
  assert.equal(item.overdraft, "500");
  const later = (overdraft) => edit.addItem(ana(), [2, 1], { ...item, overdraft });
  assert.equal(edit.hasOverdraft(later("500").plan), true);
  assert.equal(edit.hasOverdraft(later("0").plan), false);
  assert.equal(edit.newItem(later("70").plan, [2, 1], "bank", today).overdraft, "70");
  assert.equal(edit.newItem(later("70").plan, [2], "bank", today).overdraft, undefined);
});

const templates = (day) => templateNames.map((name) => template(name, words.templates, day));

test("every template has all its words, and numbers of its own", () => {
  for (const [n, work] of templates(today).entries()) {
    const text = words.templates[templateNames[n]];
    const used = new Set(Object.values(text));
    const { branchings, loans } = numbers(work);
    distinct(branchings);
    distinct(loans);
    edit.everyStretch(work.plan.tree, ({ items, next }) => {
      for (const item of items) assert.ok(used.has(item.what), item.what);
      if (next.kind === "stop") return;
      assert.ok(used.has(next.what), next.what);
      for (const { label } of edit.branchesOf(next)) assert.ok(used.has(label), label);
    });
  }
});

test("the plan from today on keeps the names that Lean leaves out", () => {
  let work = edit.changeNext(ana(), [], { what: "How does Ana live?" });
  work = edit.changeNext(work, [1], { what: "Does the client pay?" });
  work = edit.changeQuote(work, "USD", { source: "The bank", sourceDay: today });
  // What Lean writes has no names and says `null` where there is nothing.
  const said = JSON.parse(JSON.stringify(edit.documentOf(work)));
  said.plan.tree = said.plan.tree.next.options[1].tree;
  said.plan.tree.next.what = "";
  said.plan.quotes = [{ currency: "USD", units: "1.069", feePercent: "1" }];
  said.plan.floor = "0.01";
  const after = edit.continued(work, said);
  assert.equal(after.plan.tree.next.what, "Does the client pay?");
  assert.deepEqual(after.plan.quotes[0].source, "The bank");
  assert.equal(after.plan.floor, work.plan.floor);
});

test("a calendar file is one that calendar programs can read", () => {
  const entries = [
    { day: "2027-03-01", title: "Rent; food, and “more”: −€500", about: "Only if:\nA \\ B" },
    { day: "2027-03-01", title: "é".repeat(80), about: "" },
  ];
  const file = calendarFile(entries, "Ana", "ana-1", new Date("2027-03-01T10:00:00Z"));
  const lines = file.split("\r\n");
  assert.ok(file.endsWith("END:VCALENDAR\r\n"));
  assert.ok(!file.replaceAll("\r\n", "").includes("\n"), "every line ends in the same way");
  for (const line of lines) assert.ok(new TextEncoder().encode(line).length <= 75, line);
  const whole = file.replaceAll("\r\n ", "").split("\r\n");
  assert.ok(whole.includes("SUMMARY:Rent\\; food\\, and “more”: −€500"));
  assert.ok(whole.includes("DESCRIPTION:Only if:\\nA \\\\ B"));
  assert.ok(whole.includes(`SUMMARY:${"é".repeat(80)}`));
  assert.ok(whole.includes("DTSTAMP:20270301T100000Z"));
  assert.equal(new Set(whole.filter((l) => l.startsWith("UID:"))).size, 2);
});

test("a plan is empty until something comes in or goes out, and a choice alone does not make it less empty", () => {
  let work = edit.newWork(edit.emptyPlan("2027-01-01", "2027-12-31", "EUR"));
  assert.equal(edit.isEmpty(work.plan), true);
  work = edit.branchOut(work, [], "choice", ["Stall", "Shop"]);
  assert.equal(edit.isEmpty(work.plan), true);
  work = edit.addItem(work, [0], edit.newItem(work.plan, [0], "bill", today));
  assert.equal(edit.isEmpty(work.plan), false);
});

test("a plan has income when income, help or a loan that is not owed comes in, and an owed loan brings nothing", () => {
  let work = edit.newWork(edit.emptyPlan("2027-01-01", "2027-12-31", "EUR"));
  work = edit.addItem(work, [], edit.newItem(work.plan, [], "bill", today));
  assert.equal(edit.hasIncome(work.plan), false);
  work = edit.addItem(work, [], edit.newItem(work.plan, [], "loan", today));
  work = edit.changeItem(work, [], 1, { amount: "700", setUpFee: "700" });
  assert.equal(edit.hasIncome(work.plan), false, "a debt already owed brings nothing in");
  work = edit.changeItem(work, [], 1, { setUpFee: "0" });
  assert.equal(edit.hasIncome(work.plan), true, "a loan that brings money in counts");
  const helped = edit.addItem(work, [], edit.newItem(work.plan, [], "help", today));
  assert.equal(edit.hasIncome(helped.plan), true);
});

// What a visitor types in a field of money, and what the engine is given. A thing that is not clearly an amount is kept
// as it was typed, so that the page explains it. It must never silently become another amount.
test("an amount typed the usual way is read as the engine reads it, and anything else is kept as typed", () => {
  const cases = [
    // English, in pounds
    ["1,100", "en-GB", "GBP", "1100"],
    ["£1,100.50", "en-GB", "GBP", "1100.50"],
    ["1 100", "en-GB", "GBP", "1100"],
    ["1,100,000", "en-GB", "GBP", "1100000"],
    ["1'100", "en-GB", "CHF", "1100"],
    ["1,10", "en-GB", "GBP", "1,10"],
    ["1.100,50", "en-GB", "GBP", "1.100,50"],
    ["10 50", "en-GB", "GBP", "10 50"],
    ["$1100", "en-GB", "EUR", "$1100"],
    ["1,1000", "en-GB", "GBP", "1,1000"],
    ["1 100,50", "en-GB", "GBP", "1 100,50"],
    ["--5", "en-GB", "GBP", "--5"],
    ["a lot", "en-GB", "GBP", "a lot"],
    ["", "en-GB", "GBP", ""],
    ["1 100 ", "en-GB", "GBP", "1100"],
    ["1,100 1", "en-GB", "GBP", "1,100 1"],
    // A minus sign before or after the currency sign, or as the minus of mathematics
    ["-€100", "en-GB", "EUR", "-100"],
    ["€-100", "en-GB", "EUR", "-100"],
    ["−100", "en-GB", "EUR", "-100"],
    ["€1100", "en-GB", "EUR", "1100"],
    ["EUR 100", "en-GB", "EUR", "100"],
    ["100 EUR", "en-GB", "EUR", "100"],
    ["-$100", "en-GB", "USD", "-100"],
    // Portuguese, in euros, with a decimal comma
    ["1.100", "pt-PT", "EUR", "1100"],
    ["1.100,50", "pt-PT", "EUR", "1100.50"],
    ["1100,50", "pt-PT", "EUR", "1100.50"],
    ["1100.50", "pt-PT", "EUR", "1100.50"],
    ["1100 €", "pt-PT", "EUR", "1100"],
    ["1.10", "pt-PT", "EUR", "1.10"],
    ["1,5", "pt-PT", "EUR", "1.5"],
    ["1.10.0", "pt-PT", "EUR", "1.10.0"],
    ["1,100.50", "pt-PT", "EUR", "1,100.50"],
    // German, in euros
    ["1.100", "de-DE", "EUR", "1100"],
    ["1.100,50", "de-DE", "EUR", "1100.50"],
    ["1100 €", "de-DE", "EUR", "1100"],
    // French, with a space of any kind for the thousands
    ["1 100,50", "fr-FR", "EUR", "1100.50"],
    ["1\u00a0100,50", "fr-FR", "EUR", "1100.50"],
    ["1\u202f100,50", "fr-FR", "EUR", "1100.50"],
    // Other digits, and Japanese
    ["١١٠٠", "ar", "EUR", "1100"],
    ["１１００", "ja-JP", "JPY", "1100"],
    // The Arabic signs for thousands and for decimals
    ["١٬١٠٠٫٥٠", "ar", "EUR", "1100.50"],
    ["1٬10", "ar", "EUR", "1٬10"],
    // Nobody writes thousands with a zero in front: these are fractions, and must not become 500 or 100
    ["0.500", "pt-PT", "EUR", "0.500"],
    ["0,100", "en-GB", "EUR", "0,100"],
    // A damaged currency code is no reason to stop
    ["1,100", "en-GB", "ZZ", "1100"],
    ["1,100", "en-GB", "EU", "1100"],
  ];
  for (const [typed, locale, currency, engine] of cases) {
    assert.equal(typedAmount(typed, locale, currency), engine, `${JSON.stringify(typed)} in ${locale}, ${currency}`);
  }
});

test("every amount is read back from the way that the page itself writes it", () => {
  const places = ["en-GB", "pt-PT", "fr-FR", "es-ES", "it-IT", "de-DE", "he-IL", "ar", "zh-CN", "ja-JP"];
  for (const locale of places) {
    for (const currency of ["EUR", "GBP", "USD", "JPY", "CHF", "BRL"]) {
      for (const amount of ["0", "-5", "1100", "1100.50", "-1100.50", "12345.6", "1234567.89"]) {
        const shown = moneyIn(locale, amount, currency).replace(/[\u2066\u2069]/g, "");
        assert.equal(typedAmount(shown, locale, currency), amount, `${shown} in ${locale}`);
      }
    }
  }
});

test("a rate such as 1.069 in German stays 1.069", () => {
  assert.equal(typedDecimalIn("1.069", "de-DE"), "1.069");
  assert.equal(typedDecimalIn("1,069", "de-DE"), "1.069");
  assert.equal(typedDecimalIn("1.069", "en-GB"), "1.069");
});

test("the least to keep is nothing only if it is the smallest amount of its currency", () => {
  for (const floor of ["0.01", "1"]) assert.equal(edit.isLeast(floor), true, floor);
  for (const floor of ["1.00", "0.10", "0.11", "100.01", "10", "50.00"]) assert.equal(edit.isLeast(floor), false, floor);
});

test("a chance is a share to a tenth, and at the edges it says under or over", () => {
  for (const [chance, share] of [
    ["1/4", "25%"],
    ["1/3", "33.3%"],
    ["1/8", "12.5%"],
    ["1/16", "6.3%"],
    ["1/5000", "under 0.1%"],
    ["1/2000", "0.1%"],
    ["4999/5000", "over 99.9%"],
    ["1999/2000", "over 99.9%"],
    ["999/1000", "99.9%"],
    ["123456789012345678901234567891/400000000000000000000000000007", "30.9%"],
  ]) {
    const { percent: tenth, side } = shareOf(chance);
    assert.equal(`${side ? `${side} ` : ""}${tenth}%`, share, chance);
  }
  assert.deepEqual(shareOf("1/2000"), { percent: "0.1", side: null });
  assert.deepEqual(shareOf("1/5000"), { percent: "0.1", side: "under" });
  assert.deepEqual(shareOf("1999/2000"), { percent: "99.9", side: "over" });
});

// The quicker entry: repeats follow the end of the plan, and the next branch to go on to.
const rentWork = (stop = "2027-08-31") => {
  const work = edit.newWork(edit.emptyPlan(today, stop, "EUR"));
  const rent = { ...edit.newItem(work.plan, [], "bill", today), what: "Rent", amount: "650" };
  return edit.addItem(work, [], rent);
};
const untilsOf = (work) => {
  const found = [];
  edit.everyStretch(work.plan.tree, (s) => s.items.forEach((i) => found.push(i.until)));
  return found;
};

test("a new bill or money in repeats every month to the end of the plan, and a once one has no end", () => {
  const plan = edit.emptyPlan(today, "2027-08-31", "EUR");
  assert.equal(edit.newItem(plan, [], "bill", today).until, "2027-08-31");
  assert.equal(edit.newItem(plan, [], "income", today).until, "2027-08-31");
  assert.equal(edit.newItem(plan, [], "time", today).until, "2027-08-31");
  assert.equal(edit.newItem(plan, [], "help", today).until, undefined);
});

test("a longer plan keeps the rent of the new months, and a shorter one stops it", () => {
  assert.deepEqual(untilsOf(edit.changePlan(rentWork(), { stop: "2027-10-31" })), ["2027-10-31"]);
  assert.deepEqual(untilsOf(edit.changePlan(rentWork(), { stop: "2027-05-31" })), ["2027-05-31"]);
});

test("the repeats follow the end through an empty date, as a date is typed bit by bit", () => {
  const emptied = edit.changePlan(rentWork(), { stop: "" });
  assert.deepEqual(untilsOf(emptied), ["2027-08-31"], "nothing moves while the date is empty");
  assert.deepEqual(untilsOf(edit.changePlan(emptied, { stop: "2027-11-30" })), ["2027-11-30"]);
});

test("an item that ends on another day stays where it is", () => {
  let work = rentWork();
  const other = { ...edit.newItem(work.plan, [], "bill", today), what: "Gym", amount: "30", until: "2027-06-30" };
  work = edit.addItem(work, [], other);
  assert.deepEqual(untilsOf(edit.changePlan(work, { stop: "2027-10-31" })), ["2027-10-31", "2027-06-30"]);
});

test("a repeat that ends on a day that the end only passes is not taken along", () => {
  const work = rentWork("2027-12-31");
  const course = { ...edit.newItem(work.plan, [], "bill", today), what: "Course", amount: "90", until: "2027-06-30" };
  let now = edit.addItem(work, [], course);
  for (const stop of ["2027-06-30", "", "2028-06-30", "2028-12-31"]) now = edit.changePlan(now, { stop });
  assert.deepEqual(untilsOf(now), ["2028-12-31", "2027-06-30"]);
  // Something else is changed while the end is empty: the rent still follows.
  now = edit.changeItem(edit.changePlan(now, { stop: "" }), [], 1, { amount: "95" });
  assert.deepEqual(untilsOf(edit.changePlan(now, { stop: "2029-01-31" })), ["2029-01-31", "2027-06-30"]);
  // It is not a part of the plan that is saved.
  assert.ok(!JSON.stringify(edit.documentOf(now)).includes("ends"));
});

test("the repeats in every branch follow the end, and so do the time items", () => {
  let work = rentWork();
  work = edit.branchOut(work, [], "choice", ["Stall", "Shop"]);
  const sales = { ...edit.newItem(work.plan, [0], "income", today), what: "Sales", amount: "850" };
  work = edit.addItem(work, [0], sales);
  const use = { ...edit.newItem(work.plan, [1], "time", today), what: "Teaching", perWeek: "4" };
  work = edit.addItem(work, [1], use);
  const moved = edit.changePlan(work, { stop: "2027-10-31" });
  assert.deepEqual(untilsOf(moved), ["2027-10-31", "2027-10-31", "2027-10-31"]);
  assert.equal(moved.plan.stop, "2027-10-31");
});

test("the next branch to go on to is the next empty one below, then the one above, and never the same", () => {
  let work = edit.newWork(edit.emptyPlan(today, "2027-08-31", "EUR"));
  work = edit.branchOut(work, [], "choice", ["A", "B"]);
  work = edit.addBranch(work, [], "C");
  const bill = (w, turns) => edit.addItem(w, turns, { ...edit.newItem(w.plan, turns, "bill", today), what: "X", amount: "1" });
  work = bill(work, [0]);
  assert.deepEqual(edit.nextEmpty(work.plan, [0]), [1]);
  assert.deepEqual(edit.nextEmpty(work.plan, [1]), [2]);
  assert.deepEqual(edit.nextEmpty(work.plan, [2]), [1], "none below: the first one above");
  work = bill(work, [2]);
  assert.deepEqual(edit.nextEmpty(work.plan, [0]), [1]);
  assert.equal(edit.nextEmpty(bill(work, [1]).plan, [0]), null, "every branch has an item, so none is left");
  assert.equal(edit.nextEmpty(work.plan, [1]), null, "the only empty branch is the given one, so none");
});

// The four questions of the quick start. Every plan that they make must pass the engine's `complete`.
const complete = (work) =>
  assert.deepEqual(engine("complete", JSON.stringify(edit.documentOf(work))), { ok: true, answer: { complete: true } });
const quickNames = { first: "First branch", second: "Second branch" };
const asked = (over, day = "2027-03-01") => ({ ...freshAnswers(day, "EUR"), months: 6, opening: "1000", ...over });
const itemsOf = (stretch) => stretch.items.map(({ kind, what, amount, day, until }) => [kind, what, amount, day, until]);

test("a row starts on its day of the month from today on, and today counts", () => {
  assert.equal(nextDay("2027-01-31", 1), "2027-02-01");
  assert.equal(nextDay("2027-01-31", 28), "2027-02-28", "a short February");
  assert.equal(nextDay("2027-03-28", 28), "2027-03-28", "today's own day");
  assert.equal(nextDay("2027-03-01", 28), "2027-03-28");
  assert.equal(nextDay("2027-03-28", 1), "2027-04-01");
});

test("a plan from today runs for the months asked, and money in comes before the bills, every month", () => {
  for (const months of [6, 12, 24]) {
    const work = quickPlan(asked({ opening: "1100", months }), "2027-03-01", quickNames);
    assert.equal(work.plan.stop, edit.monthsOn("2027-03-01", months));
    assert.equal(work.plan.start, "2027-03-01");
  }
  const work = quickPlan(
    asked({
      opening: "1100",
      income: [{ what: "Wages", amount: "900", date: 28 }],
      bills: [{ what: "Rent", amount: "500", date: 1 }],
    }),
    "2027-03-01",
    quickNames,
  );
  assert.deepEqual(itemsOf(work.plan.tree), [
    ["income", "Wages", "900", "2027-03-28", "2027-09-01"],
    ["bill", "Rent", "500", "2027-03-01", "2027-09-01"],
  ]);
  assert.equal(work.plan.opening, "1100");
  complete(work);
});

test("a row for today's day, and rows on the 1st and the 28th after a 31st in January", () => {
  const work = quickPlan(
    asked({ bills: [{ what: "A", amount: "1", date: 1 }, { what: "B", amount: "2", date: 28 }] }, "2027-01-31"),
    "2027-01-31",
    quickNames,
  );
  assert.deepEqual(
    itemsOf(work.plan.tree).map(([, , , day]) => day),
    ["2027-02-01", "2027-02-28"],
  );
  assert.equal(work.plan.stop, "2027-07-31");
  complete(work);
});

test("an empty row is dropped, but a named row without an amount stays, and an amount without a name keeps its place", () => {
  const work = quickPlan(
    asked({
      bills: [
        { what: "", amount: "", date: 5 },
        { what: "Phone", amount: "", date: 6 },
        { what: "", amount: "20", date: 7 },
      ],
    }),
    "2027-03-01",
    quickNames,
  );
  assert.deepEqual(
    itemsOf(work.plan.tree).map(([kind, what, amount]) => [kind, what, amount]),
    [
      ["bill", "Phone", ""],
      ["bill", "", "20"],
    ],
  );
});

test("a choice has its name, its day and two branches, and an answer with an amount is one item in its branch", () => {
  const work = quickPlan(
    asked({
      open: "choice",
      what: "Where to stay?",
      day: "2027-04-15",
      answers: [
        { label: "Go", flow: "in", amount: "100", often: "once" },
        { label: "", flow: "out", amount: "300", often: "monthly" },
      ],
    }),
    "2027-03-01",
    quickNames,
  );
  const next = work.plan.tree.next;
  assert.equal(next.kind, "choice");
  assert.equal(next.what, "Where to stay?");
  assert.equal(next.day, "2027-04-15");
  assert.deepEqual(next.options.map((o) => o.label), ["Go", "Second branch"]);
  assert.deepEqual(itemsOf(next.options[0].tree), [["income", "Go", "100", "2027-04-15", undefined]]);
  assert.deepEqual(itemsOf(next.options[1].tree), [["bill", "", "300", "2027-04-15", "2027-09-01"]]);
  complete(work);
});

test("an event has the chance of its first outcome, and 10 minus that for the second: 3 and 7", () => {
  const work = quickPlan(
    asked({
      open: "event",
      what: "Is the summer rainy?",
      day: "2027-06-01",
      likely: 3,
      answers: [
        { label: "Rainy", flow: "in", amount: "100", often: "monthly" },
        { label: "Dry", flow: "none", amount: "850", often: "monthly" },
      ],
    }),
    "2027-03-01",
    quickNames,
  );
  const next = work.plan.tree.next;
  assert.equal(next.kind, "event");
  assert.deepEqual(next.outcomes.map((o) => [o.label, o.weight]), [
    ["Rainy", 3],
    ["Dry", 7],
  ]);
  assert.equal(next.outcomes[1].tree.items.length, 0, "an answer that changes nothing gets no item");
  complete(work);
});

test("an answer that moves money stays while its amount is empty, so that the engine asks for it", () => {
  const answers = asked({
    open: "choice",
    what: "Study or stay?",
    answers: [
      { label: "Stay", flow: "none", amount: "", often: "once" },
      { label: "Study", flow: "out", amount: "", often: "monthly" },
    ],
  });
  const work = quickPlan(answers, "2027-03-01", quickNames);
  assert.deepEqual(work.plan.tree.next.options.map((o) => o.tree.items.length), [0, 1]);
  const { ok, problem } = engine("check", JSON.stringify(edit.documentOf(work)));
  assert.deepEqual([ok, problem.found], [false, ""]);
  assert.deepEqual(rowAt(answers, edit.readPlace(problem.place)), { step: 4, list: "answers", n: 1, field: "amount" });
});

test("neither a choice nor an event: the plan is one stretch with nothing after it", () => {
  const work = quickPlan(asked({ opening: "5", open: "none", what: "ignored" }), "2027-03-01", quickNames);
  assert.equal(work.plan.tree.next.kind, "stop");
  complete(work);
});

test("a choice that is paid once has no end, and one that repeats runs to the end of the plan", () => {
  const work = quickPlan(
    asked({
      open: "choice",
      what: "Pick",
      day: "2027-04-10",
      answers: [
        { label: "A", flow: "out", amount: "10", often: "once" },
        { label: "B", flow: "out", amount: "20", often: "monthly" },
      ],
    }),
    "2027-03-01",
    quickNames,
  );
  const [a, b] = work.plan.tree.next.options;
  assert.equal(a.tree.items[0].until, undefined);
  assert.equal(b.tree.items[0].until, "2027-09-01");
  complete(work);
});

test("rowAt names the question of a problem, and counts the empty rows as the plan does", () => {
  const answers = asked({
    opening: "100",
    bills: [
      { what: "", amount: "", date: 1 },
      { what: "Rent", amount: "a lot", date: 1 },
    ],
  });
  const work = quickPlan(answers, "2027-03-01", quickNames);
  const at = (place) => rowAt(answers, edit.readPlace(place));
  assert.deepEqual(at("plan.tree.items[0].amount"), { step: 3, list: "bills", n: 1, field: "amount" });
  assert.deepEqual(at("plan.opening"), { step: 1, field: "opening" });
  assert.equal(at("plan.stop"), null, "a problem with no place in the questions never blocks");
  assert.equal(work.plan.tree.items.length, 1);
});

test("rowAt finds money in and the parts of a choice, and an event's weight", () => {
  const answers = asked({
    income: [{ what: "Wages", amount: "x", date: 2 }],
    open: "event",
    day: "2027-05-05",
    likely: 4,
    answers: [
      { label: "Rain", flow: "in", amount: "1", often: "once" },
      { label: "Dry", flow: "in", amount: "1", often: "once" },
    ],
  });
  const at = (place) => rowAt(answers, edit.readPlace(place));
  assert.deepEqual(at("plan.tree.items[0].amount"), { step: 2, list: "income", n: 0, field: "amount" });
  assert.deepEqual(at("plan.tree.next.day"), { step: 4, field: "day" });
  assert.deepEqual(at("plan.tree.next.outcomes[1].tree.items[0].amount"), { step: 4, list: "answers", n: 1, field: "amount" });
  assert.deepEqual(at("plan.tree.next.outcomes[0].label"), { step: 4, list: "answers", n: 0, field: "label" });
  assert.deepEqual(at("plan.tree.next.outcomes[0].weight"), { step: 4, field: "likely" });
});

