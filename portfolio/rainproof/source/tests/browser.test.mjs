// The page in a real Chrome, ported from the original's web/tests. The first test builds Ana's tree by hand from an
// empty screen, and the others go on from there. Every request must stay on the server of the tests.
import assert from "node:assert/strict";
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, afterEach, before, beforeEach, describe, test } from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";
import { chromium } from "playwright-core";
import { answer } from "../engine/answer.ts";
import { tidyPlan } from "../interface/plan.ts";
import { root as original } from "./original.mjs";
import { barePage, realEngine, site, start } from "./site-server.mjs";

const here = fileURLToPath(new URL("..", import.meta.url));
const shots = process.env.RAINPROOF_SHOTS ?? join(tmpdir(), "rainproof-test-output/");
const json = (path) => JSON.parse(readFileSync(join(here, path), "utf8"));
// The examples are in the original repository, next to this one. Where it is missing, the tests that read them are skipped.
const missingExample = ["examples/ana.json", "examples/alike/course.json", "examples/alike/sign.json"].find(
  (path) => !existsSync(join(original, path)),
);
const skipExamples = missingExample && `the example ${join(original, missingExample)} is missing`;
const example = json("interface/example.json");
const locales = { pt: "pt-PT", fr: "fr-FR", es: "es-ES", it: "it-IT", de: "de-DE", he: "he-IL", ar: "ar", zh: "zh-CN", ja: "ja-JP" };
const words = Object.fromEntries(Object.keys(locales).map((name) => [name, json(`interface/text.${name}.json`)]));
const outside = [];
const complaints = [];
let server;
let browser;
let shared;
let page;
let built = false;

/** A browser of its own, which notes every request elsewhere and every error. */
async function newContext(options = {}, origin = server.origin) {
  const context = await browser.newContext({
    viewport: { width: 1360, height: 900 },
    locale: "en-GB",
    reducedMotion: "reduce",
    acceptDownloads: true,
    ...options,
  });
  context.on("request", (r) => {
    if (!r.url().startsWith(origin) && !/^(blob|data):/.test(r.url())) outside.push(r.url());
  });
  context.on("console", (m) => m.type() === "error" && complaints.push(m.text()));
  context.on("weberror", (e) => complaints.push(String(e.error())));
  return context;
}

/** A picture of the whole page. It is no check, so a busy computer may take its time over it. */
// Only what is on the screen: a full-page picture makes the window 1 px wide for a moment, and a sheet takes that
// for a change of width.
const picture = (on, name) => on.screenshot({ path: join(shots, `${name}.png`), timeout: 30_000 });

/** Closes a sheet, with Escape, so that the page behind it can be used. */
const closeSheet = async (on) => {
  if ((await on.locator("dialog[open]").count()) === 0) return;
  await on.keyboard.press("Escape");
  await on.waitForFunction(() => !document.querySelector("dialog[open]"));
};

/** The text of every cell of every row, one by one. A table of checks is a grid, whose rows have no tabs in them. */
const cellsOf = (rows) =>
  rows.evaluateAll((all) => all.map((row) => [...row.querySelectorAll("th, td")].map((cell) => cell.innerText.trim())));

/** Opens the fold of the chart "More on this chart", unless it is open already. */
const openMore = (on) =>
  on.locator(".chart details", { hasText: "More on this chart" }).evaluate((fold) => {
    if (!fold.open) fold.querySelector("summary").click();
  });

/** Opens the folds of the form that hide a button, such as "More kinds", so that the button can be pressed. */
const openHidden = (on, name) =>
  on.evaluate((name) => {
    for (const fold of document.querySelectorAll(".form details:not([open])")) {
      // The sign "+" in front of a button is not part of its name.
      if ([...fold.querySelectorAll("button")].some((b) => b.textContent.includes(name))) fold.open = true;
    }
  }, name);

/** The plans that the page keeps, the newest first. */
const keptOn = (on) =>
  on.evaluate(() =>
    Object.entries(localStorage)
      .filter(([key]) => key.startsWith("rainproof:plan:"))
      .map(([key, value]) => ({ file: key.slice("rainproof:plan:".length), ...JSON.parse(value) }))
      .sort((a, b) => b.changed - a.changed),
  );

/** Puts plans into the browser's storage, as if they had been saved, and loads the page again. */
async function seed(on, plans) {
  await on.evaluate((plans) => {
    for (const [file, saved] of Object.entries(plans)) {
      const stored = { version: "1", day: "2027-03-01", changed: 1, saved };
      localStorage.setItem(`rainproof:plan:${file}`, JSON.stringify(stored));
    }
  }, plans);
  await on.reload();
}

/** A plan with some pairs of choices that look alike. Each job leads to one of two towns, and in both of them to a
 * choice between the same two courses. Travelling to the wrong one costs more than there is. */
function jobs(count) {
  const day = "2027-03-01";
  const stop = { kind: "stop" };
  const travelling = { kind: "bill", what: "Travelling", day: "2027-04-01", amount: "2000" };
  const course = (id, right) => ({
    kind: "choice",
    id,
    what: "Which course?",
    day,
    options: ["North", "South"].map((label, n) => ({
      label,
      tree: n === right ? stop : { kind: "step", items: [travelling], next: stop },
    })),
  });
  const event = (id, what, branches) => ({
    kind: "event",
    id,
    what,
    day,
    outcomes: branches.map(([label, tree]) => ({ label, weight: 1, tree })),
  });
  const alike = Array.from({ length: count }, (_, n) => [3 * n + 2, 3 * n + 3]);
  const towns = ([north, south]) =>
    event(south + 1, "Which town?", [["The north", course(north, 0)], ["The south", course(south, 1)]]);
  const tree = event(1, "Which job?", alike.map((pair, n) => [`Job ${n + 1}`, towns(pair)]));
  const plan = { start: day, stop: "2027-05-31", home: "EUR", opening: "1100", tree };
  return { rainproof: 3, name: "Jobs", plan, picks: [], wishes: [], ranges: [], alike };
}

before(async () => {
  mkdirSync(shots, { recursive: true });
  server = await start();
  browser = await chromium.launch(
    process.env.RAINPROOF_BROWSER ? { executablePath: process.env.RAINPROOF_BROWSER } : { channel: "chrome" },
  );
});
after(async () => {
  await browser?.close();
  server?.stop();
});

describe("Ana's tree, from an empty screen", () => {
  async function open(day = "2027-03-01") {
    const opened = await shared.newPage();
    opened.setDefaultTimeout(5000);
    await opened.clock.setFixedTime(new Date(`${day}T10:00:00`));
    await opened.goto(server.url);
    return opened;
  }
  const kept = () => keptOn(page);

  before(async () => {
    shared = await newContext();
    page = await open();
  });
  after(async () => shared?.close());

  const safe = "Whatever happens, you can pay every bill.";
  const risky = "This plan can run out of money.";
  const nothing = "Add what comes in and what goes out, and see whether your money lasts.";
  /** Goes to another screen. */
  const visit = (name, on = page) =>
    on.locator(".rainproof nav").getByRole("button", { name, exact: true }).click();
  const heading = (name, on = page) =>
    on.locator(".verdict").getByRole("heading", { name, exact: true }).waitFor();
  const form = () => page.locator(".form");
  const press = async (name) => {
    await openHidden(page, name);
    await form().getByRole("button", { name, exact: true }).click();
  };
  /** Types in a field. A radio button may have the same name as a field: "Option 1", for example. */
  const fill = (label, value, n = 0) =>
    form()
      .getByLabel(label, { exact: true })
      .and(page.locator(":not([type=radio])"))
      .nth(n)
      .fill(value);
  /** Selects a part of the tree: `s` and the turns to it, or `n` for the choice or event after it. */
  const go = (part) => page.locator(`[data-spot="${part}"]`).click();
  const shot = (name, on = page) => picture(on, name);

  /** The checks on the screen, by name, once Lean has answered. */
  async function checks() {
    await page.waitForFunction(() => !document.querySelector(".checks .working, .checks .old"));
    const rows = await page.locator(".checks .list > li").evaluateAll((items) =>
      items.map((li) => [
        li.querySelector(".name").textContent,
        { status: li.querySelector(".status").textContent.trim(), value: li.querySelector(".value")?.textContent },
      ]),
    );
    return Object.fromEntries(rows);
  }

  /* ---------- Building Ana's tree ---------- */

  /** What a plan means, without what the editor adds or leaves out: numbers of choices, their names,
   * and where the amounts come from. */
  function meaning(plan) {
    const { tree, ...rest } = tidyPlan(plan);
    const plain = (s) => ({
      items: s.items.map(({ id, source, sourceDay, ...item }) => item),
      ...(s.next.kind !== "stop" && {
        kind: s.next.kind,
        day: s.next.day,
        branches: (s.next.options ?? s.next.outcomes).map((b) => [b.label, b.weight, plain(b.tree)]),
      }),
    });
    return { ...rest, floor: rest.floor || "0.01", tree: plain(tree) };
  }

  test("Ana's tree can be built from an empty screen", async () => {
    await page.getByRole("button", { name: "Start with an empty plan", exact: true }).waitFor();
    await page.getByRole("button", { name: "Start with an empty plan", exact: true }).click();
    await heading("Your answer will appear here.");
    await fill("The plan ends on", "2027-05-31");
    await fill("Money in the bank on that day", "1100");
    // Only the bank balance is in the plan, so there is still no answer to give.
    await heading(nothing);

    await press("Bill");
    await fill("What is it?", "Rent and food");
    await fill("How much?", "500");
    await form().getByRole("radio", { name: "Every month" }).check();
    await fill("Until", "2027-05-01");
    await press("Done");

    await press("Add a choice of yours");
    await fill("What do you choose?", "How does Ana earn her living?");
    await fill("Option 1", "A steady job");
    await fill("Option 2", "Freelance work");
    await press("What happens then? A steady job");
    await press("Money in");
    await fill("What is it?", "Wages");
    await fill("How much?", "700");
    await form().getByRole("radio", { name: "Every month" }).check();
    await fill("First time", "2027-03-31");
    await press("Done");

    await go("s1");
    await press("Add something that can happen");
    await fill("What can happen?", "Does the client pay?");
    await fill("The day you will know", "2027-04-15");
    await fill("Outcome 1", "The client pays");
    // Nobody has said how likely each is, so they are equally likely.
    const shares = () => form().locator(".share").allInnerTexts();
    assert.deepEqual(await shares(), ["50%", "50%"]);
    await fill("How likely?", "3", 0);
    assert.deepEqual(await shares(), ["75%", "25%"]);
    await press("Make all equally likely");
    assert.deepEqual(await shares(), ["50%", "50%"]);
    await fill("How likely?", "3", 0);
    await fill("Outcome 2", "The client does not pay");
    await press("What happens then? The client pays");
    await press("Money in");
    await fill("What is it?", "The client's payment");
    await fill("How much?", "3500");
    // Paid once: a money in repeats every month unless the form says otherwise.
    await form().getByRole("radio", { name: "Once", exact: true }).check();
    await form().getByLabel("In which currency?").selectOption("USD");
    await fill("How many USD for 1 EUR?", "1.0690");
    await fill("The bank keeps, in %", "1");
    await press("Done");

    // The other two plans start as copies of this one.
    await go("s1");
    await press("Copy");
    await fill("What is this branch called?", "Freelance work, with her aunt's help");
    await go("s2.1");
    await press("Help from someone");
    await fill("What is it?", "Help from her aunt");
    await fill("Who helps?", "Her aunt");
    await fill("How much?", "450");
    await fill("When?", "2027-04-30");
    await press("Done");

    await go("s1");
    await press("Copy");
    await fill("What is this branch called?", "Freelance work, with a loan");
    await press("Loan");
    await fill("What is it?", "A loan");
    await fill("How much?", "700");
    await fill("Interest a year, in %", "12");
    await fill("Number of monthly payments", "6");
    await fill("First payment on", "2027-04-01");
    await press("Done");
    await press("Close");

    await heading("Your money lasts if you choose well.");
    await saved();
    assert.deepEqual(meaning((await kept())[0].saved.plan), meaning(example));
    await shot("built");
    built = true;
  });

  test("on an empty plan, a new bill is not reported until its amount is left, and a word is explained at once", async () => {
    const own = await newContext();
    try {
      const on = await own.newPage();
      on.setDefaultTimeout(5000);
      await on.clock.setFixedTime(new Date("2027-03-01T10:00:00"));
      await on.goto(server.url);
      await on.getByRole("button", { name: "Start with an empty plan", exact: true }).click();
      // The bank balance is the first thing that the engine asks for, so it comes first.
      await on.locator(".form").getByLabel("Money in the bank on that day", { exact: true }).fill("1600");
      await on.locator(".form").getByRole("button", { name: "Bill", exact: true }).click();
      // Typing has begun: nothing scolds, and the headline does not report a fault.
      assert.equal(await on.getByText("Fill this in.").count(), 0);
      await on.locator(".verdict h2.risky").waitFor({ state: "detached" });
      await on.locator(".verdict").getByRole("heading", { name: "Your answer will appear here.", exact: true }).waitFor();
      // Leaving the amount empty is when it is reported.
      await on.locator(".form").getByLabel("How much?", { exact: true }).focus();
      await on.keyboard.press("Tab");
      await on.getByText("Fill this in.").waitFor();
      // A word is explained within a second and a half.
      await on.locator(".form").getByLabel("How much?", { exact: true }).fill("a lot");
      await on.locator(".form small.error", { hasText: "“a lot” is not an amount." }).waitFor({ timeout: 1500 });
    } finally {
      await own.close();
    }
  });

  test("the headline keeps still while the name of a bill is typed, and an empty amount is never good news", async () => {
    const { own, on } = await fresh();
    const form = on.locator(".form");
    /** Everything that the headline says from now on, and what it said since the last time. */
    const watch = () =>
      on.evaluate(() => {
        window.said = [];
        let last;
        const look = () => {
          const now = document.querySelector(".verdict")?.innerText.replace(/\n+/g, " / ");
          if (now !== undefined && now !== last) window.said.push((last = now));
          requestAnimationFrame(look);
        };
        look();
      });
    const said = async () => {
      // Longer than the engine needs to answer.
      await on.waitForTimeout(600);
      return on.evaluate(() => window.said.splice(0));
    };
    try {
      await watch();
      await on.getByRole("button", { name: "Start with an empty plan", exact: true }).click();
      assert.deepEqual(await said(), ["Your answer will appear here. / First, fill in: Money in the bank on that day."]);
      await field(on, "Money in the bank on that day").fill("1600");
      await said();
      await form.getByRole("button", { name: "Bill", exact: true }).click();
      // Slower than the engine, so that it answers after every letter.
      await field(on, "What is it?").pressSequentially("Rent", { delay: 250 });
      assert.deepEqual(await said(), ["Your answer will appear here. / First, fill in: Bill, “How much?”."]);
      await field(on, "How much?").fill("50");
      await heading(safe, on);
      await said();
      await form.getByRole("button", { name: "Bill", exact: true }).click();
      await field(on, "What is it?").pressSequentially("Phone", { delay: 250 });
      const second = await said();
      assert.equal(second.length, 1, second.join("\n"));
      assert.match(second[0], /To update this, fill in: Bill, “How much\?”\.$/);
    } finally {
      await own.close();
    }
  });

  test("a plan that is opened never shows the answer of the plan before it", async () => {
    const own = await newContext();
    try {
      const on = await own.newPage();
      on.setDefaultTimeout(5000);
      await on.goto(server.url);
      const begin = on.getByRole("button", { name: "Start with an empty plan", exact: true });
      const inForm = on.locator(".form");
      await begin.click();
      await inForm.getByLabel("Money in the bank on that day", { exact: true }).fill("1600");
      await inForm.getByRole("button", { name: "Bill", exact: true }).click();
      await inForm.getByRole("radio", { name: "Once", exact: true }).check();
      await inForm.getByLabel("How much?", { exact: true }).fill("650");
      await heading(safe, on);
      await visit("Your plans", on);
      await begin.click();
      await on.locator(".verdict").getByRole("heading", { name: "Your answer will appear here." }).or(
        on.locator(".verdict").getByRole("heading", { name: nothing }),
      ).waitFor();
      // Long enough for an answer that was still on its way.
      await on.waitForTimeout(1000);
      assert.doesNotMatch(await on.locator(".verdict").innerText(), /pay every bill|never falls/);
      assert.equal(await on.locator(".checks").count(), 0);
    } finally {
      await own.close();
    }
  });

  /* ---------- The box “What now?” ---------- */

  /** A new page on an empty plan, the day of the first test. */
  async function fresh() {
    const own = await newContext();
    const on = await own.newPage();
    on.setDefaultTimeout(5000);
    await on.clock.setFixedTime(new Date("2027-03-01T10:00:00"));
    await on.goto(server.url);
    return { own, on };
  }
  const field = (on, label) => on.locator(".form").getByLabel(label, { exact: true }).and(on.locator(":not([type=radio])"));

  test("a bill comes every month to the end of the plan, and a longer plan keeps it", async () => {
    const { own, on } = await fresh();
    try {
      await on.getByRole("button", { name: "Start with an empty plan", exact: true }).click();
      await field(on, "The plan ends on").fill("2027-05-31");
      await field(on, "Money in the bank on that day").fill("2100");
      await on.locator(".form").getByRole("button", { name: "Bill", exact: true }).click();
      await field(on, "What is it?").fill("Rent");
      await field(on, "How much?").fill("500");
      assert.equal(await field(on, "Until").inputValue(), "2027-05-31");
      // Three rents fit in 2100. Six do not, and nobody has to remember to make the rent longer.
      await heading(safe, on);
      await on.locator(".form").getByRole("button", { name: "Done", exact: true }).click();
      await field(on, "The plan ends on").fill("2027-08-31");
      await on.locator(".verdict").getByText("You are €400.01 short on 1 July 2027.").waitFor();
      const untils = async () => (await keptOn(on))[0].saved.plan.tree.items.map((i) => i.until);
      await on.getByRole("status").getByText("Saved in this browser").waitFor();
      assert.deepEqual(await untils(), ["2027-08-31"]);
      // One Undo takes back the end of the plan and that of the rent.
      await on.getByRole("button", { name: "Undo", exact: true }).click();
      await heading(safe, on);
      await on.getByRole("status").getByText("Saved in this browser").waitFor();
      assert.deepEqual(await untils(), ["2027-05-31"]);
    } finally {
      await own.close();
    }
  });

  test("Enter in a field means Done, but not while a word is composed, and a bill leads to the next one", async () => {
    const { own, on } = await fresh();
    const form = on.locator(".form");
    const press = (name) => form.getByRole("button", { name, exact: true }).click();
    const title = (name) => form.getByRole("heading", { name, exact: true, level: 2 }).waitFor();
    try {
      await on.getByRole("button", { name: "Start with an empty plan", exact: true }).click();
      await field(on, "Money in the bank on that day").fill("2000");
      await press("Bill");
      await field(on, "What is it?").fill("Dentist");
      // Someone who writes Japanese or Chinese confirms a word with Enter.
      await field(on, "What is it?").evaluate((e) =>
        e.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true, isComposing: true })),
      );
      await title("Bill");
      await field(on, "How much?").fill("80");
      await form.getByRole("radio", { name: "Once", exact: true }).check();
      // The next bill is paid once too. Money in comes every month, whatever the bill before it did.
      await press("Bill");
      assert.equal(await field(on, "What is it?").inputValue(), "");
      assert.equal(await form.getByRole("radio", { name: "Once", exact: true }).isChecked(), true);
      await field(on, "How much?").fill("20");
      await press("Money in");
      assert.equal(await form.getByRole("radio", { name: "Every month", exact: true }).isChecked(), true);
      await field(on, "How much?").fill("300");
      await on.keyboard.press("Enter");
      await title("Where you stand");
      assert.equal(await form.locator(".rows li").count(), 3);
    } finally {
      await own.close();
    }
  });

  test("a branch leads on to the next one that is empty, and the path leads back", async () => {
    const { own, on } = await fresh();
    const form = on.locator(".form");
    const press = (name) => form.getByRole("button", { name, exact: true }).click();
    const path = form.getByRole("navigation", { name: "Where you are" });
    try {
      await on.getByRole("button", { name: "Start with an empty plan", exact: true }).click();
      await field(on, "Money in the bank on that day").fill("2000");
      await press("Add a choice of yours");
      await field(on, "What do you choose?").fill("Where to live?");
      assert.equal(await path.count(), 0);
      await field(on, "Option 1").fill("Town");
      await field(on, "Option 2").fill("Village");
      await press("What happens then? Town");
      await press("Bill");
      await field(on, "How much?").fill("50");
      await press("Go on with “Village”");
      assert.equal(await path.locator("[aria-current]").innerText(), "Village");
      // Town is not empty any more, and nobody is sent to the branch where they are.
      assert.equal(await form.getByRole("button", { name: /^Go on with/ }).count(), 0);
      await path.getByRole("button", { name: "Where to live?", exact: true }).click();
      await form.getByRole("heading", { name: "A choice of yours", exact: true }).waitFor();
      // A branch without a name is not called a choice.
      await field(on, "Option 1").fill("");
      await form.getByRole("button", { name: /^What happens then\?/ }).first().click();
      assert.equal(await path.locator("[aria-current]").innerText(), "On this branch");
    } finally {
      await own.close();
    }
  });

  test("the box says what to add first, on an empty plan, and its button opens the first form", async () => {
    const { own, on } = await fresh();
    try {
      await on.getByRole("button", { name: "Start with an empty plan", exact: true }).click();
      const next = on.locator(".next");
      await next.getByRole("heading", { name: "What now?", exact: true }).waitFor();
      assert.equal(await next.locator("p").innerText(), "Add a bill or money coming in.");
      // The first form is on the screen already, so there is no button for it.
      assert.equal(await next.getByRole("button").count(), 0);
      await on.locator(".form").getByRole("button", { name: "Close", exact: true }).click();
      await next.getByRole("button", { name: "Add one", exact: true }).click();
      await on.locator(".form").getByLabel("Money in the bank on that day", { exact: true }).waitFor();
    } finally {
      await own.close();
    }
  });

  test("with one bill and one income, the box points at what might happen, and its button gives the keyboard to that", async () => {
    const { own, on } = await fresh();
    try {
      const form = on.locator(".form");
      await on.getByRole("button", { name: "Start with an empty plan", exact: true }).click();
      await field(on, "Money in the bank on that day").fill("1100");
      await form.getByRole("button", { name: "Bill", exact: true }).click();
      await field(on, "What is it?").fill("Rent and food");
      await field(on, "How much?").fill("500");
      await form.getByRole("radio", { name: "Every month" }).check();
      await field(on, "Until").fill("2027-05-01");
      await form.getByRole("button", { name: "Done", exact: true }).click();
      await form.getByRole("button", { name: "Money in", exact: true }).click();
      await field(on, "What is it?").fill("Wages");
      await field(on, "How much?").fill("700");
      await form.getByRole("radio", { name: "Every month" }).check();
      await field(on, "First time").fill("2027-03-31");
      await form.getByRole("button", { name: "Done", exact: true }).click();

      const next = on.locator(".next");
      await next.getByRole("heading", { name: "What now?", exact: true }).waitFor();
      assert.equal(
        await next.locator("p").innerText(),
        "What might go wrong? Add it, and see whether your money still lasts.",
      );
      await next.getByRole("button", { name: "Add what might happen", exact: true }).click();
      // The button has a “+” in front of its words, which is not read out.
      await on.waitForFunction(() => document.activeElement?.textContent.endsWith("Add something that can happen"));
    } finally {
      await own.close();
    }
  });

  test("on Ana's example, the box names the choice that is open and goes to Compare", async () => {
    const own = await newContext();
    try {
      const on = await own.newPage();
      on.setDefaultTimeout(8000);
      await on.goto(server.url);
      await openExample(on);
      await safeToo(on, "Your money lasts if you choose well.");
      const next = on.locator(".next");
      assert.match(await next.locator("p").innerText(), /^By 1 March 2027: How does Ana earn her living\?$/);
      await next.getByRole("button", { name: "See which is best", exact: true }).click();
      await on.getByRole("heading", { name: "Let Rainproof choose", exact: true }).waitFor();
    } finally {
      await own.close();
    }
  });

  test("a finished plan that lasts says to print it, and its button goes to the summary, where the box is not repeated", async () => {
    const own = await newContext();
    try {
      const on = await own.newPage();
      on.setDefaultTimeout(8000);
      await on.goto(server.url);
      await openExample(on);
      await safeToo(on, "Your money lasts if you choose well.");
      await on.locator('[data-spot="n"]').click();
      await on.locator(".form").getByRole("radio", { name: "A steady job", exact: true }).check();
      await on.locator(".verdict").getByRole("heading", { name: "Whatever happens, you can pay every bill.", exact: true }).waitFor();
      const next = on.locator(".next");
      assert.equal(await next.locator("p").innerText(), "Print your plan, or put its dates in your calendar.");
      await next.getByRole("button", { name: "Go to the summary", exact: true }).click();
      await on.locator(".screen.summary .dates tbody tr").first().waitFor();
      assert.equal(await on.locator(".next").count(), 0);
    } finally {
      await own.close();
    }
  });

  test("“Show me” is in the verdict once on a plan that fails, and what it shows is under the verdict, not in the checks", async () => {
    const own = await newContext();
    try {
      const on = await own.newPage();
      on.setDefaultTimeout(8000);
      await on.goto(server.url);
      await openExample(on);
      await safeToo(on, "Your money lasts if you choose well.");
      await on.locator('[data-spot="n"]').click();
      await on.locator(".form").getByRole("radio", { name: "Freelance work", exact: true }).check();
      await on.locator(".verdict").getByRole("heading", { name: "This plan can run out of money.", exact: true }).waitFor();
      assert.equal(await on.getByRole("button", { name: "Show me", exact: true }).count(), 1);
      assert.equal(await on.locator(".checks").getByRole("button", { name: "Show me" }).count(), 0);
      assert.equal(await on.locator(".next p").innerText(), "Something has to change. “Show me” finds what goes wrong.");
      assert.equal(await on.locator(".next button").count(), 0);
      await on.getByRole("button", { name: "Show me", exact: true }).click();
      await on.locator(".trouble").getByRole("heading", { name: "What goes wrong" }).waitFor();
      assert.equal(await on.locator(".checks .trouble").count(), 0);
      assert.equal(await on.locator(".verdict .trouble").count(), 0);
      assert.equal(await on.locator(".verdict").getByRole("button", { name: "Stop showing", exact: true }).count(), 1);
    } finally {
      await own.close();
    }
  });

  /** The other tests need the tree, so there is no point in waiting for them without it. */
  const onceBuilt = (name, run) =>
    test(name, (t) => (built ? run(t) : t.skip("the tree was not built")));

  /* ---------- The answers ---------- */

  onceBuilt("with the choice open, the screen has both answers", async () => {
    await checks();
    const rows = await cellsOf(page.locator(".checks tbody tr"));
    assert.deepEqual(
      rows,
      [
        ["The money never runs out", "✕ No", "✓ Yes"],
        ["Safe to spend today", "€400.01 short", "€599.99"],
        ["Left at the end, at worst", "−€412.87", "€1,700.00"],
      ],
    );
    assert.match(
      await page.locator(".next").innerText(),
      /By 1 March 2027: How does Ana earn her living\?/,
    );
  });

  const table = [
    ["A steady job", safe, "€599.99", "€1,700.00", "€1,700.00", "None"],
    ["Freelance work", risky, "€400.01", "€2,031.005", "−€400.00", "25% (1/4)"],
    ["Freelance work, with her aunt's help", safe, "€49.99", "€2,143.505", "€50.00", "None"],
    ["Freelance work, with a loan", safe, "€58.41", "€2,018.135", "−€412.87", "None"],
  ];
  for (const [n, [option, verdict, spare, average, worst, chance]] of table.entries()) {
    const letter = "ABCD"[n];
    onceBuilt(`the screen shows the acceptance answers for plan ${letter}`, async () => {
      await go("n");
      await form().getByRole("radio", { name: option, exact: true }).check();
      await heading(verdict);
      const shown = await checks();
      const name = verdict === safe ? "Safe to spend today" : "Needed today, to be safe";
      assert.equal(shown["The money never runs out"].status, verdict === safe ? "✓ Holds" : "✕ Fails");
      assert.deepEqual(shown[name], { status: "✓ Holds", value: spare });
      assert.equal(shown["Left at the end, on average"].value, average);
      assert.equal(shown["Left at the end, at worst"].value, worst);
      assert.equal(shown["Chance of running out"].value, chance);
      // With a plan that fails, the box points at “Show me”. Otherwise the plan is finished, and the summary is next.
      assert.equal(
        await page.locator(".next p").innerText(),
        verdict === risky
          ? "Something has to change. “Show me” finds what goes wrong."
          : "Print your plan, or put its dates in your calendar.",
      );
      await shot(`plan-${letter.toLowerCase()}`);
    });
  }

  onceBuilt("plan D shows what the loan costs", async () => {
    assert.equal((await checks())["A loan: paid on time"].value, "€724.73");
    const words = await page.locator(".checks .list").innerText();
    assert.match(words, /€120\.79 a month and a last payment of €120\.78 on 1 September 2027/);
  });

  /* ---------- "Show me" ---------- */

  onceBuilt("“Show me” points at the branch and the day, and its fixes work", async () => {
    await go("n");
    await form().getByRole("radio", { name: "Freelance work", exact: true }).check();
    await heading(risky);
    await checks();
    await page.getByRole("button", { name: "Show me" }).click();
    const trouble = page.locator(".trouble");
    assert.match(
      await trouble.innerText(),
      /Freelance work, then The client does not pay\. You are €400\.01 short on 1 May 2027\./,
    );
    await page.locator(".failure").waitFor();
    assert.equal(await page.locator(".failure text").textContent(), "1 May: €400.01 short");
    // Only what leads to that branch stands out.
    const bright = await page
      .locator("[data-spot]")
      .evaluateAll((all) =>
        all.filter((b) => !b.parentElement.classList.contains("aside")).map((b) => b.dataset.spot),
      );
    assert.deepEqual(bright.sort(), ["n", "n1", "s", "s1", "s1.1"]);
    await shot("show-me");

    const fixes = await trouble.locator(".fixes li").count();
    assert.ok(fixes >= 2, String(fixes));
    for (let n = 0; n < fixes; n++) {
      // Undoing a fix brings back the list of fixes.
      if (n > 0) await page.getByRole("button", { name: "Undo" }).click();
      await trouble.locator(".fixes button").nth(n).click();
      await heading(safe);
    }
    await page.getByRole("button", { name: "Undo" }).click();
    await heading(risky);
  });

  onceBuilt("the tree shows how likely each branch is, but not for the start", async () => {
    await go("n");
    await form().getByRole("radio", { name: "Decide later" }).check();
    const share = (id) => page.locator(`[data-spot="${id}"] .share`).allInnerTexts();
    const all = await Promise.all(["s", "s0", "s1", "s1.0", "s1.1"].map(share));
    assert.deepEqual(all, [[], ["25%"], ["25%"], ["75%"], ["25%"]]);
    await form().getByRole("radio", { name: "Freelance work", exact: true }).check();
    assert.deepEqual(await share("s1"), []);
    // The next tests go on with freelance work, as it was before.
    await heading(risky);
  });

  onceBuilt("the chart draws random runs, and says that they are not a proof", async () => {
    // The random runs are not shown at the start, so the fold is opened and everything is shown.
    await openMore(page);
    await page.locator(".chart").getByRole("button", { name: "Show everything" }).click();
    await page.locator(".chart").getByText(/^500 random runs of your plan/).waitFor();
    const seen = await page.locator(".runs path").evaluateAll((all) =>
      all.map((e) => Number(getComputedStyle(e).opacity)),
    );
    assert.ok(seen.length > 1 && seen.every((o) => o > 0 && o < 1), String(seen));
  });

  onceBuilt("each part of the chart can be hidden and shown, and stays so", async () => {
    const chart = page.locator(".chart");
    await openMore(page);
    await chart.getByRole("button", { name: "Show everything" }).click();
    const box = (name) => chart.getByRole("checkbox", { name });
    const top = () => chart.locator(".plot svg g:has(> .grid) text").last().textContent();
    const before = await top();
    for (const [name, drawn] of [
      [/^Random runs/, ".runs path"], [/^Where your money/, "path.middle"], [/^95%/, "path.interval"], [/^Average/, "path.average"],
      // This plan has no floor, so its line says “Nothing left”.
      [/^Nothing left$/, "line.floor"], [/^From the worst/, ".edge"],
    ]) {
      assert.ok((await chart.locator(drawn).count()) > 0, drawn);
      await box(name).uncheck();
      assert.equal(await chart.locator(drawn).count(), 0, drawn);
    }
    assert.equal(await chart.locator(".area").count(), 0);
    // With the keyboard, and only what is shown is read out.
    await box(/^Average/).focus();
    await page.keyboard.press("Space");
    await chart.locator(".plot").focus();
    await page.keyboard.press("End");
    const tip = await chart.locator(".tip").innerText();
    assert.ok(tip.includes("Average") && !tip.includes("Best branch"), tip);
    assert.equal(await page.evaluate(() => localStorage.getItem("rainproof-chart-hidden")), "band runs middle interval floor");
    await chart.getByRole("button", { name: "Show nothing" }).click();
    assert.equal(await chart.getByRole("checkbox", { checked: true }).count(), 0);
    await chart.getByText("Tick something below to see it here.").waitFor();
    assert.equal(await chart.locator(".plot path").count(), 0);
    // One thing can then be shown by itself.
    await box(/^Average/).check();
    assert.equal(await chart.getByText("Tick something below").count(), 0);
    assert.ok((await chart.locator("path.average").count()) === 1);
    await chart.getByRole("button", { name: "Show everything" }).click();
    assert.equal(await chart.getByRole("checkbox", { checked: false }).count(), 0);
    assert.equal(await top(), before);
  });

  onceBuilt("the chart gives the same amounts as a table", async () => {
    await go("s1.1");
    await page.getByText("Show as a table").click();
    await page.getByRole("columnheader", { name: "This branch" }).waitFor();
    const rows = await page.locator(".chart tbody tr").allInnerTexts();
    assert.deepEqual(rows.map((r) => r.split("\t")), [
      ["1 March 2027", "€600.00", "€600.00", "€600.00", "€600.00", "€600.00", "€600.00"],
      ["1 April 2027", "€100.00", "€100.00", "€100.00", "€100.00", "€100.00", "€100.00"],
      ["15 April 2027", "€100.00", "€100.00", "€100.00", "€100.00", "€3,341.34", "€100.00"],
      ["16 April 2027", "€100.00", "€100.00 to €3,341.34", "€2,531.00", "€2,466.17 to €2,699.56", "€3,341.34", "€100.00"],
      ["1 May 2027", "−€400.00", "−€400.00 to €2,841.34", "€2,031.00", "€1,966.17 to €2,199.56", "€2,841.34", "−€400.00"],
    ]);
    await page.getByText("Show as a table").click();
  });

  /* ---------- Changing the plan ---------- */

  onceBuilt("one cent decides, and undo takes it back", async () => {
    await go("n");
    await form().getByRole("radio", { name: /aunt's help/ }).check();
    await go("s2.1");
    await form().getByRole("button", { name: /Help from her aunt/ }).click();
    for (const [help, verdict] of [["400.01", safe], ["400", risky]]) {
      await fill("How much?", help);
      await heading(verdict);
    }
    await page.keyboard.press("Control+z");
    await heading(safe);
    assert.equal(await form().getByLabel("How much?").inputValue(), "450");
    await page.keyboard.press("Control+Shift+z");
    await heading(risky);
    await page.keyboard.press("Control+z");
    await heading(safe);
  });

  onceBuilt("a mistake is explained at its field, and “Go there” leads to it", async () => {
    await go("s");
    await form().getByRole("button", { name: /Rent and food/ }).click();
    await fill("How much?", "5,00");
    await heading("Rainproof cannot use part of this plan.");
    assert.match(await page.locator(".verdict").innerText(), /Rent and food.*“5,00” is not an amount/);
    assert.match(await page.locator(".checks").innerText(), /from before your last change/);
    await press("Done");
    await press("Close");
    await page.getByRole("button", { name: "Go there" }).click();
    const field = form().getByLabel("How much?");
    await page.waitForFunction(() => document.activeElement?.getAttribute("aria-invalid") === "true");
    assert.equal(await field.inputValue(), "5,00");
    await page.keyboard.press("Control+z");
    await heading(safe);
  });

  onceBuilt("a part can be folded, dragged and tidied up", async () => {
    await page.getByRole("button", { name: "Fold away what comes after: Freelance work", exact: true }).click();
    assert.equal(await page.locator('[data-spot="n1"]').count(), 0);
    assert.match(await page.locator('[data-spot="s1"]').innerText(), /2 ends folded away/);
    const part = page.locator('[data-spot="s3"]');
    await part.scrollIntoViewIfNeeded();
    const [from, follows] = [await part.boundingBox(), await page.locator('[data-spot="n3"]').boundingBox()];
    await page.mouse.move(from.x + 20, from.y + 10);
    await page.mouse.down();
    await page.mouse.move(from.x + 60, from.y - 20, { steps: 5 });
    await page.mouse.up();
    const [to, followed] = [await part.boundingBox(), await page.locator('[data-spot="n3"]').boundingBox()];
    // The first few pixels only show that it is a drag and not a click.
    const [right, up] = [to.x - from.x, from.y - to.y];
    assert.ok(right > 28 && right < 42 && up > 20 && up < 32, `${right} right, ${up} up`);
    assert.ok(Math.abs(followed.x - follows.x - right) < 1, "what follows moves along");
    await page.getByRole("button", { name: "Tidy up" }).click();
    await page.locator('[data-spot="n1"]').waitFor();
  });

  /* ---------- The bank and the tax bands ---------- */

  /** Takes back the last changes. Typing in one field is one change. */
  const undo = async (times) => {
    for (let n = 0; n < times; n++) await page.getByRole("button", { name: "Undo" }).click();
  };

  onceBuilt("with an overdraft, the screen shows two amounts that are safe to spend", async () => {
    await go("n");
    await form().getByRole("radio", { name: "Freelance work", exact: true }).check();
    await heading(risky);
    await go("s");
    await form().getByText("Overdraft and interest").click();
    await fill("Overdraft: how far below zero?", "500");
    await fill("Interest on it a year, in %", "18");
    await heading(safe);
    const shown = await checks();
    assert.equal(shown["Safe to spend today"].value, "€99.99");
    assert.equal(shown["Needed on the first day, to never use the overdraft"].value, "€400.01");
    assert.equal(shown["Left at the end, at worst"].value, "−€406.12");
    assert.match(await page.locator(".checks").innerText(), /An overdraft is not your money/);
    // The plan has no floor, so the engine uses the smallest amount above zero, and the sentence says only that money is left.
    assert.match(await page.locator(".verdict").innerText(), /With your overdraft, there is always money left from 1 March 2027 to 31 May 2027/);
    await page.locator(".chart").getByText("What is left of the overdraft counts as money here.").waitFor();
    await shot("overdraft");
    await go("n");
    await form().getByRole("radio", { name: "Decide later" }).check();
    await heading("The money lasts, whatever you choose.");
    await checks();
    const rows = await cellsOf(page.locator(".checks tbody tr"));
    assert.deepEqual(
      rows.slice(1, 3),
      [
        ["Safe to spend today", "€99.99", "€1,099.99"],
        ["The same, without using the overdraft", "€400.01 short", "€599.99"],
      ],
    );
    await undo(3);
    await heading(risky);
  });

  onceBuilt("an overdraft on one branch is an option like any other", async () => {
    await go("s1");
    await press("New overdraft or interest");
    await fill("Overdraft: how far below zero?", "500");
    await heading(safe);
    assert.match(await page.locator('[data-spot="s1"]').innerText(), /overdraft €500/);
    await undo(2);
    await heading(risky);
  });

  onceBuilt("income can be taxed by bands", async () => {
    await go("n");
    await form().getByRole("radio", { name: "A steady job", exact: true }).check();
    await heading(safe);
    await go("s");
    await form().getByText("Tax bands", { exact: true }).click();
    await press("Add a band");
    await heading(safe);
    await fill("Tax, in %", "10");
    await press("Add a band");
    await fill("On yearly income above", "1000", 1);
    await fill("Tax, in %", "30", 1);
    // Bands change nothing until an income uses them.
    await heading(safe);
    assert.equal((await checks())["Left at the end, at worst"].value, "€1,700.00");
    await go("s0");
    await form().getByRole("button", { name: /Wages/ }).click();
    await form().getByRole("radio", { name: "By my tax bands" }).check();
    await heading(safe);
    // Three wages of €700: 10% of the first €1,000 and 30% of the other €1,100.
    assert.equal((await checks())["Left at the end, at worst"].value, "€1,270.00");
    await go("s");
    await form().getByText(/^Tax bands \(2\)$/).click();
    await shot("bands");
    await fill("On yearly income above", "0", 1);
    await page.locator(".verdict").getByText("Each band must start above the one before.").waitFor();
    await undo(7);
    await heading(safe);
    assert.equal((await checks())["Left at the end, at worst"].value, "€1,700.00");
    assert.equal(await form().getByText("Tax bands", { exact: true }).count(), 1);
  });

  /* ---------- Rates, goals, files and months ---------- */

  const saved = () => page.getByRole("status").getByText("Saved in this browser").waitFor();
  /** Picks one of Ana's four plans. */
  const choose = async (option) => {
    await visit("This plan");
    await go("n");
    await form().getByRole("radio", { name: option, exact: true }).check();
  };

  onceBuilt("Ana's plan C holds at every rate from 1.00 to 1.20", async () => {
    await choose("Freelance work, with her aunt's help");
    await go("s");
    await form().getByText("More about your start").click();
    await form().getByLabel("This rate may turn out differently").check();
    await fill("At its lowest", "1.00");
    await fill("At its highest", "1.20");
    const row = page.locator(".checks .list > li").filter({ hasText: "At any rate in your ranges" });
    await row.getByText("Every branch ends with at least €50.00").waitFor();
    assert.match(await row.innerText(), /✓ Holds/);
    await row.getByText("How each branch ends").click();
    const rows = await row.locator("tbody tr").allInnerTexts();
    assert.deepEqual(rows.map((r) => r.split("\t")), [
      ["Freelance work, with her aunt's help, then The client pays", "€2,487.50", "€3,065.00"],
      ["Freelance work, with her aunt's help, then The client does not pay", "€50.00", "€50.00"],
    ]);
    await shot("range");
    // Without the aunt it fails, at any rate.
    await choose("Freelance work");
    await row.getByText(/You are €400\.01 short on 1 May 2027/).waitFor();
    assert.match(await row.innerText(), /✕ Fails/);
  });

  onceBuilt("the bank's rate comes with its source and day", async () => {
    await go("s");
    await form().getByText("More about your start").click();
    const units = form().getByLabel("How many USD for 1 EUR?");
    const used = form().getByText("This is the European Central Bank's rate of 22 December 2026.");
    await form().getByRole("button", { name: /^Use 1\.069, the European Central Bank's rate/ }).click();
    await used.waitFor();
    assert.equal(await units.inputValue(), "1.069");
    await form().getByText("Where this number comes from").first().click();
    assert.equal(
      await form().getByLabel("Where does this number come from?").first().inputValue(),
      "European Central Bank, reference rates",
    );
    assert.equal(await form().getByLabel("On which day was it true?").first().inputValue(), "2026-12-22");
    // One step back brings the old rate, source and day.
    await page.keyboard.press("Control+z");
    assert.equal(await units.inputValue(), "1.0690");
    await used.waitFor({ state: "detached" });
    await form().getByText(/^This page carries the bank's rates of one day, 22 December 2026\./).waitFor();
    assert.equal(await form().getByRole("button", { name: "Update rates" }).count(), 0);
    await shot("rates");
  });

  const card = (goal) => page.locator(".rainproof article").filter({ has: page.locator(`#goal-${goal}`) });

  onceBuilt("Rainproof chooses A for safety and C for the average", async () => {
    await visit("Best choice");
    const chosen = (goal) => card(goal).locator(".picks strong").innerText();
    assert.equal(await chosen("safest"), "A steady job");
    assert.equal(await chosen("richest"), "Freelance work, with her aunt's help");
    assert.match(await card("safest").innerText(), /€443\.505 on average/);
    assert.match(await card("richest").innerText(), /€1,650\.00 in the worst case/);
    await page.getByLabel("The highest chance that you accept, in %").fill("25");
    await page.locator(".limit").getByText("No way to choose within this limit").waitFor();
    await shot("compare");
    await card("safest").getByRole("button", { name: "Use this plan" }).click();
    await card("safest").getByRole("button", { name: "These are your picks" }).waitFor();
    await visit("This plan");
    await heading(safe);
    assert.equal((await checks())["Left at the end, at worst"].value, "€1,700.00");
  });

  onceBuilt("a wish is worth something only when Rainproof compares", async () => {
    await go("s");
    await form().getByText("Must-haves and wishes").click();
    await press("Add a limit on help");
    await fill("What do you call it?", "On my own");
    await fill("The most help you accept", "0");
    const without = async () => (await page.locator(".checks").innerText()).includes("Must-haves");
    await checks();
    assert.equal(await without(), true);
    await form().getByRole("radio", { name: "Wish" }).check();
    const focused = () => page.evaluate(() => document.activeElement.parentElement.textContent);
    assert.equal(await focused(), "Wish", "the keyboard stays with the entry that moved");
    await fill("What is keeping it worth to you?", "600");
    await heading(safe);
    await checks();
    assert.equal(await without(), false);
    await visit("Best choice");
    await card("richest").getByText("Freelance work, with a loan").waitFor();
    assert.match(await card("richest").innerText(), /What the kept wishes are worth\s+€600\.00/);
    for (let n = 0; n < 5; n++) await page.keyboard.press("Control+z");
    await card("richest").getByText("Freelance work, with her aunt's help").waitFor();
  });

  onceBuilt("the plan is saved by itself and comes back", async () => {
    await page.getByLabel("Name of the plan").fill("Ana");
    await saved();
    await page.waitForFunction(() => Object.values(localStorage).some((v) => v.includes('"name":"Ana"')));
    const [before] = await kept();
    await page.reload();
    await page.locator(".plans").getByText("Ana", { exact: true }).click();
    await heading(safe);
    await page.getByLabel("Name of the plan").fill("Ana ");
    await page.getByLabel("Name of the plan").fill("Ana");
    await saved();
    const [after] = await kept();
    assert.deepEqual(after.saved, before.saved);
    assert.match(await page.locator('[data-spot="n"]').innerText(), /How does Ana earn her living\?/);
    assert.equal((await kept()).length, 1);
  });

  onceBuilt("two windows cannot write over each other", async () => {
    const other = await open();
    await other.locator(".plans").getByText("Ana", { exact: true }).click();
    await heading(safe, other);
    await other.getByLabel("Name of the plan").fill("Ana, second window");
    await other.getByText("Saved in this browser").waitFor();
    await page.getByLabel("Name of the plan").fill("Ana, first window");
    await page.getByText("This plan was changed in another window").waitFor();
    await page.getByRole("button", { name: "Save this one as a new plan" }).click();
    await saved();
    await visit("Your plans");
    await page.getByText("Ana, second window").waitFor();
    // Deleting asks first.
    const row = page.locator(".plans li").filter({ hasText: "second window" });
    await row.getByRole("button", { name: /^Delete/ }).click();
    await row.getByText("This cannot be undone.").waitFor();
    await shot("plans");
    await row.getByRole("button", { name: "Keep it" }).click();
    await row.getByRole("button", { name: /^Delete/ }).click();
    await row.getByRole("button", { name: "Yes, delete it" }).click();
    await row.waitFor({ state: "detached" });
    assert.equal(await page.locator(".plans li").count(), 1);
    await other.close();
  });

  onceBuilt("the summary has every date, and a calendar takes them", async () => {
    await choose("Freelance work, with a loan");
    await visit("Summary");
    const rows = page.locator(".dates tbody tr");
    await rows.first().waitFor();
    const words = (await rows.allInnerTexts()).map((r) => r.split("\t").map((c) => c.trim()));
    assert.deepEqual(words[0], ["1 March 2027", "Decide: How does Ana earn her living?", "", ""]);
    assert.ok(words.some(([day, what, amount]) => `${day} ${what} ${amount}` === "1 April 2027 A loan: payment −€120.79"));
    assert.ok(words.some(([, what, amount]) => `${what} ${amount}` === "The client's payment +US$3,500.00"));
    await shot("summary");
    const [file] = await Promise.all([
      page.waitForEvent("download"),
      page.getByRole("button", { name: "Save the dates for my calendar" }).click(),
    ]);
    assert.match(file.suggestedFilename(), /\.ics$/);
    const calendar = readFileSync(await file.path(), "utf8");
    assert.equal(calendar.match(/BEGIN:VEVENT/g).length, words.length);
    await page.emulateMedia({ media: "print" });
    assert.equal(await page.locator(".rainproof nav").isVisible(), false);
    assert.equal(await page.locator(".site-header").isVisible(), false);
    assert.equal(await page.locator("h1").isVisible(), false, "only the summary is printed");
    assert.equal(await page.locator(".dates").isVisible(), true);
    await page.emulateMedia({ media: null });
  });

  onceBuilt("the proof screen shows the exact statement and gives the proof file", async () => {
    await visit("Proof");
    const about = page.locator(".statements li").filter({ hasText: "Safe to spend" }).first();
    await about.locator("summary").click();
    assert.match(await about.locator("pre").innerText(), /^theorem safe_spec .*valid/s);
    const get = page.getByRole("button", { name: "Download the proof file" });
    const [file] = await Promise.all([page.waitForEvent("download"), get.click()]);
    assert.match(file.suggestedFilename(), /\.lean$/);
    const path = await file.path();
    const lean = readFileSync(path, "utf8");
    // The file is the core and then the part about the plan.
    const core = await page.evaluate(() => window.rainproofCore);
    assert.ok(lean.startsWith(core) && lean.length > core.length);
    assert.match(lean, /theorem neverBroke\b/);
    assert.match(lean.trimEnd().split("\n").at(-1), /^-- rainproof-plan [A-Za-z0-9+/]+=*$/);
    const name = file.suggestedFilename();
    await page.getByText(`lean +leanprover/lean4:v4.37.1 ${name}`).waitFor();
    await page.context().grantPermissions(["clipboard-read", "clipboard-write"], { origin: server.origin });
    await page.getByRole("button", { name: /^Copy curl https/ }).click();
    assert.equal(await page.evaluate(() => navigator.clipboard.readText()), "curl https://elan.lean-lang.org/elan-init.sh -sSf | sh");

    // The same file from somebody else is recognised, and any other is not.
    const choose = async (buffer) => {
      const [chooser] = await Promise.all([
        page.waitForEvent("filechooser"),
        page.getByRole("button", { name: "Look at a proof file from somebody else" }).click(),
      ]);
      await chooser.setFiles({ name: "their.lean", mimeType: "text/plain", buffer });
    };
    const same = page.locator(".others").getByText(/^This is a proof file as this page writes it/);
    const different = page.locator(".others").getByText(/^This is not a proof file as this page writes it/);
    const bytes = readFileSync(path);
    await choose(bytes);
    await same.waitFor();
    const changed = [
      Buffer.concat([Buffer.from("#eval 1\n"), bytes]),
      Buffer.concat([bytes, Buffer.from(" ")]),
      Buffer.from(lean.replace("\n", "\n\n")),
      Buffer.from("\ufeff" + lean),
      Buffer.from("-- rainproof-plan !!!\n"),
      Buffer.from("-- rainproof-plan e30=\n"),
      Buffer.from("something else"),
    ];
    for (const other of changed) {
      await choose(bytes);
      await same.waitFor();
      await choose(other);
      await different.waitFor();
      assert.equal(await page.locator(".others").getByRole("button", { name: "Open", exact: true }).count(), 0);
    }
    await choose(bytes);
    await same.waitFor();
    await shot("proof");
    const before = (await kept()).length;
    await page.locator(".others").getByRole("button", { name: "Open", exact: true }).click();
    await heading(safe);
    assert.equal((await kept()).length, before + 1);
  });

  onceBuilt("a month later, Ana says what happened and goes on", async () => {
    await choose("Freelance work, with her aunt's help");
    await saved();
    const later = await open("2027-04-20");
    await later.locator(".plans").getByText("Ana, first window").first().click();
    await heading(safe, later);
    await visit("This month", later);
    const asks = later.locator(".month-form");
    await asks.getByRole("radio", { name: "Freelance work, with her aunt's help" }).check();
    await asks.getByRole("radio", { name: "The client does not pay" }).check();
    await asks.getByText("Your plan expected €100.00.").waitFor();
    await asks.getByRole("button", { name: "Go on from today" }).click();
    await asks.getByText("Fill this in.").waitFor();
    await asks.getByLabel("Money in the bank today").fill("85.50");
    await shot("month", later);
    await asks.getByRole("button", { name: "Go on from today" }).click();
    await heading(safe, later);
    // €85.50 and €450 from her aunt, minus €500.
    await later.waitForFunction(() => !document.querySelector(".checks .working, .checks .old"));
    assert.match(await later.locator(".checks").innerText(), /Left at the end, at worst\s+€35\.50/);
    await later.getByText("Saved in this browser").waitFor();
    await later.close();
  });

  onceBuilt("a number that is half a year old asks to be looked at", async () => {
    const later = await open("2027-09-20");
    await later.getByRole("button", { name: /^Ana's plan The example/ }).click();
    await later.getByText("7 numbers are more than 6 months old. Are they still true?").waitFor();
    await later.locator(".aged").getByRole("button", { name: "Go there" }).click();
    await later.getByRole("button", { name: "It is still true today" }).click();
    await later.getByText("6 numbers are more than 6 months old.").waitFor();
    await later.close();
  });

  /** A page of its own, on Ana's example, at a width. The example is opened from the start, as a visitor does. */
  const exampleOn = async (width = 1360, options = {}) => {
    const context = await newContext({ viewport: { width, height: 900 }, ...options });
    const on = await context.newPage();
    on.setDefaultTimeout(5000);
    await on.goto(server.url);
    await openExample(on);
    await safeToo(on, possible);
    return { context, on };
  };

  test("a first visit draws the band, the average and the limit, and neither the random runs nor the 95% parts", async () => {
    const { context, on } = await exampleOn();
    try {
      const chart = on.locator(".chart");
      await chart.locator("path.average").waitFor();
      const drawn = (part) => chart.locator(part).count();
      assert.equal(await drawn(".area"), 1);
      assert.equal(await drawn("line.floor"), 1);
      assert.equal(await drawn("path.average"), 1);
      assert.equal(await drawn(".runs path"), 0);
      assert.equal(await drawn("path.middle"), 0);
      assert.equal(await drawn("path.interval"), 0);
      // The boxes are in the fold, which is closed.
      assert.equal(await on.locator(".chart details", { hasText: "More on this chart" }).evaluate((fold) => fold.open), false);
    } finally {
      await context.close();
    }
  });

  test("a choice that is stored is kept, and an empty one shows everything", async () => {
    const { context, on } = await exampleOn();
    try {
      // An empty choice that is stored is still a choice: everything is shown.
      await on.evaluate(() => localStorage.setItem("rainproof-chart-hidden", ""));
      await on.reload();
      await openExample(on);
      await safeToo(on, possible);
      await on.locator(".chart .runs path").first().waitFor();
      assert.ok((await on.locator(".chart .runs path").count()) > 1);
      assert.ok((await on.locator(".chart path.middle").count()) === 1);
      await openMore(on);
      assert.equal(await on.locator(".chart").getByRole("checkbox", { checked: false }).count(), 0);
    } finally {
      await context.close();
    }
  });

  for (const width of [1366, 768, 360]) {
    test(`nothing in the table of checks is wider than its panel, at ${width} pixels`, async () => {
      const { context, on } = await exampleOn(width, width < 500 ? { isMobile: true, hasTouch: true } : {});
      try {
        await on.locator(".checks .answers").waitFor();
        const wide = await on.evaluate(() => {
          const panel = document.querySelector(".checks");
          const edge = panel.getBoundingClientRect();
          const found = [];
          for (const e of [panel, ...panel.querySelectorAll("*")]) {
            if (!e.checkVisibility()) continue;
            const box = e.getBoundingClientRect();
            const name = `${e.tagName.toLowerCase()}${e.className ? `.${String(e.className).replace(/ /g, ".")}` : ""}`;
            if (box.right > edge.right + 0.5 || box.left < edge.left - 0.5) found.push(`${name} sticks out`);
            if (e.scrollWidth > e.clientWidth + 1) found.push(`${name} scrolls: ${e.scrollWidth} in ${e.clientWidth}`);
          }
          return found;
        });
        assert.deepEqual(wide, []);
        assert.ok((await on.evaluate(() => document.documentElement.scrollWidth)) <= width);
      } finally {
        await context.close();
      }
    });
  }

  test("with an empty amount, the tree shows no green end, and the green end is back when it is filled in", async () => {
    const { context, on } = await exampleOn();
    try {
      const greens = on.locator(".card.safe");
      await greens.first().waitFor();
      const count = await greens.count();
      assert.ok(count > 0);
      await on.locator('[data-spot="s"]').click();
      await on.locator(".form").getByRole("button", { name: /Rent and food/ }).click();
      const amount = on.locator(".form").getByLabel("How much?");
      const was = await amount.inputValue();
      await amount.fill("");
      await on.waitForFunction(() => document.querySelectorAll(".card.safe").length === 0);
      assert.equal(await on.locator(".card .foot > span[aria-hidden]").count(), 0);
      // The old end stays on the card, faded, and is not read out.
      assert.ok((await on.locator(".card.faded").count()) > 0);
      await amount.fill(was);
      await on.waitForFunction(() => document.querySelectorAll(".card.safe").length > 0);
      assert.equal(await on.locator(".card.safe").count(), count);
    } finally {
      await context.close();
    }
  });

  onceBuilt("the page contacted no other server and reported no errors", () => {
    assert.deepEqual(outside, []);
    assert.deepEqual(complaints, []);
  });
});

describe("choices that look alike", { skip: skipExamples }, () => {
  const example = (name) => JSON.parse(readFileSync(join(original, `examples/alike/${name}.json`), "utf8"));
  let context;
  let page;
  const stored = async (name) => (await keptOn(page)).find((p) => p.saved.name === name).saved;

  before(async () => {
    context = await newContext();
    const plans = { course: { ...example("course"), alike: [] }, sign: { ...example("sign"), alike: [] } };
    plans.jobs = jobs(10);
    // A file that no page wrote: the two choices look alike and have different picks.
    const picks = [{ choice: 2, option: 0 }, { choice: 3, option: 1 }];
    plans.wrong = { ...example("course"), name: "By hand", picks };
    const first = await context.newPage();
    await first.goto(server.url);
    await seed(first, plans);
    await first.close();
    page = await open("Ana's course");
  });
  after(async () => context?.close());

  /** Opens the page with one of the plans. */
  async function open(plan, day = "2027-03-01") {
    const opened = await context.newPage();
    opened.setDefaultTimeout(5000);
    await opened.clock.setFixedTime(new Date(`${day}T10:00:00`));
    await opened.goto(server.url);
    await opened.locator(".plans").getByText(plan, { exact: true }).click();
    return opened;
  }
  /** Waits for a headline, and for the sentence under it if two answers have the same headline. */
  const heading = async (name, sentence = "") => {
    await page.locator(".verdict").filter({ hasText: sentence }).getByRole("heading", { name, exact: true }).waitFor();
  };
  const visit = (name) => page.locator(".rainproof nav").getByRole("button", { name, exact: true }).click();
  const form = () => page.locator(".form");
  const go = (part) => page.locator(`[data-spot="${part}"]`).click();
  const shot = (name) => picture(page, name);
  const pick = (option) => form().getByRole("radio", { name: option, exact: true });
  /** The box to tick at one choice, for another one after `trail`. */
  const box = (trail) => form().getByRole("checkbox", { name: new RegExp(`^After ${trail}: `) });
  const settle = () => page.waitForFunction(() => !document.querySelector(".checks .working, .checks .old"));
  /** What the page says of a plan with open choices: whatever is chosen, and with the right choices. */
  async function table() {
    await settle();
    return cellsOf(page.locator(".checks tbody tr"));
  }

  const [north, south] = ["She will live in the north", "She will live in the south"];
  const possible = "Your money lasts if you choose well.";
  // Nothing comes in here, so the headline is the same whether or not a choice is still open. The sentence is not.
  const risky = ["No money is coming in yet.", /You are €[\d,.]+ short on/];
  const never = ["No money is coming in yet.", "Without any, this plan can run out of money, whatever you choose."];

  test("two choices are marked as alike with one tick, and no course is right any more", async () => {
    await heading(possible);
    assert.deepEqual(await table(), [
      ["The money never runs out", "✕ No", "✓ Yes"],
      ["Safe to spend today", "€900.01 short", "€1,099.99"],
      ["Left at the end, at worst", "−€900.00", "€1,100.00"],
    ]);
    assert.equal(await page.locator(".look").count(), 0);
    await go("n0");
    await form().getByText("Choices that look alike", { exact: true }).waitFor();
    assert.equal(await box(south).isChecked(), false);
    await box(south).check();
    await heading(...never);
    assert.deepEqual(await table(), [
      ["The money never runs out", "✕ No", "✕ No"],
      ["Safe to spend today", "€900.01 short", "€900.01 short"],
      ["Left at the end, at worst", "−€900.00", "−€900.00"],
    ]);
    await page.locator(".checks").getByText("The right choices make one pick for all choices that look alike.").waitFor();
    // The tree shows which they are, also to those who hear it.
    assert.deepEqual(await page.locator(".look").allInnerTexts(), ["Alike", "Alike"]);
    for (const spot of ["n0", "n1"]) {
      const spoken = await page.locator(`[data-spot="${spot}"]`).getAttribute("aria-label");
      assert.match(spoken, /It looks like another choice\.$/);
    }
    // It would help Ana to know in which town she will live, so nothing tells her.
    assert.equal(await page.locator(".next p").innerText(), "By 1 March 2027: Which course does Ana book?");
    await shot("alike-tree");
  });

  test("choices still look alike when the plan is saved and opened", async () => {
    await page.getByRole("status").getByText("Saved in this browser").waitFor();
    const { rainproof, alike } = await stored("Ana's course");
    assert.deepEqual([rainproof, alike], [3, [[2, 3]]]);
    await page.reload();
    await page.locator(".plans").getByText("Ana's course", { exact: true }).click();
    await heading(...never);
    assert.deepEqual(await page.locator(".look").allInnerTexts(), ["Alike", "Alike"]);
    await go("n1");
    assert.equal(await box(north).isChecked(), true);
  });

  test("one pick counts at both, and so does a new name for an option", async () => {
    await pick("A course in the north").check();
    await heading(...risky);
    await go("n0");
    assert.equal(await pick("A course in the north").isChecked(), true);
    // The branch that fails is found, but no change is offered.
    await settle();
    await page.getByRole("button", { name: "Show me" }).click();
    const trouble = page.locator(".trouble");
    await trouble.getByText("Rainproof offers no changes for a plan in which choices look alike.").waitFor();
    assert.match(await trouble.innerText(), /She will live in the south, then A course in the north\. You are €900\.01 short on 1 April 2027\./);
    assert.equal(await trouble.locator(".fixes").count(), 0);
    await form().getByLabel("Option 1", { exact: true }).and(page.locator(":not([type=radio])")).fill("A course by the sea");
    await go("n1");
    assert.equal(await pick("A course by the sea").isChecked(), true);
    await pick("Decide later").check();
    await heading(...never);
    await go("n0");
    assert.equal(await pick("Decide later").isChecked(), true);
  });

  test("choices with other options cannot look alike, and the page says why", async () => {
    await go("s0.0");
    await form().getByText("The choices that look like this one have this option too.").waitFor();
    await go("n0");
    await box(south).uncheck();
    await heading(possible);
    assert.equal(await page.locator(".look").count(), 0);
    await form().getByLabel("Option 2", { exact: true }).and(page.locator(":not([type=radio])")).fill("No course");
    const why = form().getByText("None of your other choices can look like this one.");
    await why.waitFor();
    assert.equal(await form().getByRole("checkbox").count(), 0);
    // If there is nothing to tick from the start, this is folded away.
    await go("s1");
    await go("n1");
    await why.waitFor({ state: "hidden" });
    await form().getByText("Choices that look alike", { exact: true }).click();
    await why.waitFor();
    await go("n0");
    // Undo goes back to where the two looked alike.
    for (let n = 0; n < 2; n++) await page.getByRole("button", { name: "Undo" }).click();
    await heading(...never);
    assert.equal(await box(south).isChecked(), true);
  });

  test("nothing is promised that needs Ana to tell the choices apart", async () => {
    await visit("Proof");
    await page.getByText("There is no proof file while choices that look alike are open.").waitFor();
    assert.equal(await page.getByRole("button", { name: "Download the proof file" }).count(), 0);
    await page.getByText("That you will know at each choice which branch you are on, except at those that you marked as alike.").waitFor();
    await page.locator(".statements li").filter({ hasText: "The best way to choose, when choices look alike" }).waitFor();
    await shot("alike-proof");
    await visit("Summary");
    const rows = page.locator(".dates tbody tr");
    await rows.first().waitFor();
    const words = (await rows.allInnerTexts()).map((r) => r.split("\t")[1].trim());
    assert.ok(words.includes("This happens, and you may not know it yet: Where will Ana live?"), words.join("; "));
    assert.equal(words.filter((w) => w.startsWith("Decide: ")).length, 1);
    await visit("This month");
    await page.getByLabel("Today's date").fill("2027-04-20");
    await page.getByText("Some of your choices look alike, so you may not know yet what happened.").waitFor();
    await visit("This plan");
  });

  /** The options that a plan for some goal takes, each with the name of its choice. */
  const chosen = async (goal) => {
    const card = page.locator(".rainproof article").filter({ has: page.locator(`#goal-${goal}`) });
    await card.locator(".picks li").first().waitFor();
    return card.locator(".picks strong").allInnerTexts();
  };

  test("Rainproof makes one pick for Ana after a good sign and a bad one, once she cannot see it", async () => {
    await page.close();
    page = await open("Ana's sign");
    const [job, aunt] = ["A steady job", "Freelance work, with her aunt's help"];
    await heading(possible);
    await visit("Best choice");
    assert.deepEqual(await chosen("richest"), [aunt, job]);
    await page.getByLabel("The highest chance that you accept, in %").waitFor();
    await visit("This plan");
    await go("n1");
    await box("A good sign").check();
    await page.locator(".checks").getByText("The right choices make one pick").waitFor();
    await heading(possible);
    assert.deepEqual((await table())[1], ["Safe to spend today", "€400.01 short", "€599.99"]);
    await visit("Best choice");
    await page.getByText("Each of them makes one pick for all choices that look alike.").waitFor();
    assert.deepEqual([await chosen("safest"), await chosen("richest")], [[job], [aunt]]);
    assert.match(await page.locator(".rainproof article").filter({ has: page.locator("#goal-richest") }).innerText(), /€2,143\.505/);
    await page.getByText("This has no answer while choices that look alike are open.").waitFor();
    assert.equal(await page.getByLabel("The highest chance that you accept, in %").count(), 0);
    await shot("alike-compare");
    // Using a plan picks the same at both, and then every answer is there again.
    const card = page.locator(".rainproof article").filter({ has: page.locator("#goal-richest") });
    await card.getByRole("button", { name: "Use this plan" }).click();
    await card.getByRole("button", { name: "These are your picks" }).waitFor();
    await page.getByLabel("Keep the picks that I have made, and choose only what is still open").check();
    await page.getByLabel("The highest chance that you accept, in %").waitFor();
    await visit("This plan");
    await heading("Whatever happens, you can pay every bill.");
    for (const spot of ["n0", "n1"]) {
      await page.locator(`[data-spot="${spot}"]`).press("Enter");
      assert.equal(await pick(aunt).isChecked(), true);
    }
    await visit("Proof");
    await page.getByRole("button", { name: "Download the proof file" }).waitFor();
    await page.getByRole("status").getByText("Saved in this browser").waitFor();
    const { picks, alike } = await stored("Ana's sign");
    assert.deepEqual(picks, [{ choice: 1, option: 2 }, { choice: 4, option: 2 }]);
    // It was marked at the second choice, which then comes first. The order means nothing.
    assert.deepEqual(alike, [[4, 1]]);
  });

  test("with too many ways to pick, the page says that it has not looked", async () => {
    await page.close();
    page = await open("Jobs");
    await heading("Some choices would run out of money.");
    await page.locator(".verdict").getByText("Rainproof has not looked for the right ones, because too many of your choices look alike.").waitFor();
    await page.locator(".checks").getByText("there are more than 10,000 branches to go through").waitFor();
    assert.deepEqual(await table(), [
      ["The money never runs out", "✕ No"],
      ["Safe to spend today", "€900.01 short"],
      ["Left at the end, at worst", "−€900.00"],
    ]);
    const names = new Set(await page.locator(".look").allInnerTexts());
    assert.deepEqual([...names].sort(), [..."ABCDEFGHIJ"].map((letter) => `Alike ${letter}`));
    await visit("Best choice");
    await page.getByText("Rainproof cannot compare the ways to choose.").waitFor();
    assert.equal(await page.locator(".rainproof article").count(), 0);
    // One more pick at two of the pairs, and it looks again.
    await visit("This plan");
    await page.getByRole("button", { name: "Show the whole tree" }).click();
    for (const spot of ["n0.0", "n1.0"]) {
      await go(spot);
      await pick("North").check();
    }
    await heading(...never);
    assert.deepEqual((await table())[1], ["Safe to spend today", "€900.01 short", "€900.01 short"]);
  });

  test("a mistake in a file is explained where the choices are marked", async () => {
    await page.close();
    page = await open("By hand");
    await heading("Rainproof cannot use part of this plan.");
    const what = "Choices that look alike need the same pick.";
    await page.locator(".verdict").getByText(what).waitFor();
    await page.getByRole("button", { name: "Go there" }).click();
    await form().getByText(what).waitFor();
    assert.equal(await box(south).isChecked(), true);
    // One pick for both of them is all that it takes.
    await pick("A course in the south").check();
    await heading(...risky);
    assert.equal(await form().getByText(what).count(), 0);
  });

  test("the page reported no errors, and each plan is still one", async () => {
    assert.deepEqual(complaints.splice(0), []);
    assert.equal((await keptOn(page)).length, 4);
  });
});

describe("everyone can use the page", { skip: skipExamples }, () => {
  const heading = (page, name) =>
    page.locator(".verdict").getByRole("heading", { name, exact: true }).waitFor();
  /** Opens the page with Ana's example. */
  async function open(options = {}) {
    const context = await newContext(options);
    const page = await context.newPage();
    page.on("close", () => void context.close());
    page.setDefaultTimeout(5000);
    await page.clock.setFixedTime(new Date("2027-03-01T10:00:00"));
    await page.goto(server.url);
    const sign = JSON.parse(readFileSync(join(original, "examples/alike/sign.json"), "utf8"));
    await seed(page, { sign });
    await page.getByRole("button", { name: /^Ana's plan The example/ }).click();
    await heading(page, "Your money lasts if you choose well.");
    return page;
  }
  const visit = (page, name) =>
    page.locator(".rainproof nav").getByRole("button", { name, exact: true }).click();
  /** Unfolds everything in a part of the page, once it is there. */
  const unfold = async (page, part, sign) => {
    if (sign) await page.locator(part).getByText(sign).waitFor();
    await page
      .locator(`${part} details:not([open]) > summary`)
      .evaluateAll((all) => all.forEach((s) => s.click()));
  };
  const settle = (page) =>
    page.waitForFunction(() => !document.querySelector(".checks .working, .checks .old"));

  /** Shows as much of the page as possible: a form with a mistake, "Show me" and every hidden part. */
  const views = {
    tree: async () => {},
    choice: async (page) => page.locator('[data-spot="n"]').click(),
    event: async (page) => page.locator('[data-spot="n1"]').click(),
    loan: async (page) => {
      await page.locator('[data-spot="s3"]').click();
      await page.locator(".form").getByRole("button", { name: /A loan/ }).click();
      await unfold(page, ".form", "Fees and other terms");
    },
    mistake: async (page) => {
      await page.locator(".form").getByLabel("How much?").fill("a lot");
      await heading(page, "Rainproof cannot use part of this plan.");
      await page.keyboard.press("Control+z");
      await settle(page);
    },
    start: async (page) => {
      await page.locator('[data-spot="s"]').click();
      await unfold(page, ".form", "More about your start");
      await page.getByRole("button", { name: "Add a limit on time" }).click();
      await page.getByRole("button", { name: "Add a limit on help" }).click();
      await page.getByLabel("This rate may turn out differently").check();
      await page.locator(".form").getByRole("radio", { name: "Wish" }).first().click();
      await page.getByRole("button", { name: "Add money in another currency" }).click();
    },
    trouble: async (page) => {
      for (let n = 0; n < 5; n++) await page.keyboard.press("Control+z");
      await heading(page, "Your money lasts if you choose well.");
      await settle(page);
      await page.getByRole("button", { name: "Show me" }).click();
      await page.locator(".failure").waitFor();
      await page.locator("summary").evaluateAll((all) => all.forEach((s) => s.click()));
    },
    bank: async (page) => {
      const form = page.locator(".form");
      await page.locator('[data-spot="s"]').press("Enter");
      await unfold(page, ".form", "Tax bands");
      await form.getByLabel("Overdraft: how far below zero?").fill("500");
      for (const n of [0, 1]) {
        await form.getByRole("button", { name: "Add a band" }).click();
        await form.getByLabel("On yearly income above").nth(n).fill(`${n * 9000}`);
        await form.getByLabel("Tax, in %").nth(n).fill("20");
      }
      await heading(page, "The money lasts, whatever you choose.");
      await settle(page);
    },
    bands: async (page) => {
      const form = page.locator(".form");
      await page.locator('[data-spot="s0"]').press("Enter");
      await form.getByRole("button", { name: /Wages/ }).click();
      await form.getByRole("radio", { name: "By my tax bands" }).click();
      await settle(page);
    },
    terms: async (page) => {
      const form = page.locator(".form");
      await form.getByRole("button", { name: "Done" }).click();
      await openHidden(page, "New overdraft or interest");
      await form.getByRole("button", { name: "New overdraft or interest" }).click();
      await form.getByLabel("Interest on savings a year, in %").fill("2");
      await settle(page);
    },
    range: async (page) => {
      await page.locator('[data-spot="s"]').press("Enter");
      await unfold(page, ".form", "More about your start");
      await page.getByLabel("This rate may turn out differently").check();
      await page.locator(".checks").getByText("At any rate in your ranges").waitFor();
      await settle(page);
      await unfold(page, ".checks", "How each branch ends");
    },
    compare: async (page) => {
      await visit(page, "Best choice");
      await page.getByLabel("The highest chance that you accept, in %").fill("30");
      await page.locator(".limit .picks").waitFor();
    },
    month: async (page) => {
      await visit(page, "This month");
      await page.getByLabel("Today's date").fill("2027-04-20");
      await page.getByRole("radio", { name: "A steady job" }).check();
      await page.getByRole("button", { name: "Go on from today" }).click();
      await page.getByText("Fill this in.").waitFor();
    },
    summary: async (page) => {
      await visit(page, "Summary");
      await page.locator(".dates tbody tr").first().waitFor();
    },
    proof: async (page) => {
      await visit(page, "Proof");
      await page.getByRole("button", { name: "Download the proof file" }).waitFor();
      await page.locator("summary").evaluateAll((all) => all.forEach((s) => s.click()));
    },
    mathematics: async (page) => {
      await visit(page, "Mathematics");
      await page.getByLabel("The open part comes after").selectOption({ label: "Freelance work, then The client does not pay" });
      await page.locator(".promises li").first().waitFor();
      await page.locator("summary").evaluateAll((all) => all.forEach((s) => s.click()));
    },
    plans: async (page) => {
      await visit(page, "Your plans");
      await page.getByRole("button", { name: /^Delete/ }).first().click();
    },
    alike: async (page) => {
      await page.getByRole("button", { name: "Keep it" }).click();
      await page.locator(".plans").getByText("Ana's sign", { exact: true }).click();
      await heading(page, "Your money lasts if you choose well.");
      await page.locator('[data-spot="n0"]').press("Enter");
      await page.getByRole("checkbox", { name: /^After A bad sign/ }).waitFor();
      await settle(page);
    },
    alikeTrouble: async (page) => {
      await page.getByRole("button", { name: "Show me" }).click();
      await page.getByText("Rainproof offers no changes for a plan in which choices look alike.").waitFor();
    },
    alikeCompare: async (page) => {
      await visit(page, "Best choice");
      await page.getByText("This has no answer while choices that look alike are open.").waitFor();
      await page.locator("article .picks").first().waitFor();
    },
    alikeProof: async (page) => {
      await visit(page, "Proof");
      await page.getByText("There is no proof file while choices that look alike are open.").waitFor();
      await page.locator("summary").evaluateAll((all) => all.forEach((s) => s.click()));
    },
    alikeMathematics: async (page) => {
      await visit(page, "Mathematics");
      await page.getByText("Storm should give these three answers:").waitFor();
      await page.getByText(/^Some of your choices look alike, so the second proof has one more rule: by cases\./).waitFor();
    },
    quick1: async (page) => {
      await visit(page, "Your plans");
      await page.getByRole("button", { name: "Make my plan", exact: true }).click();
      await page.locator(".quick h2", { hasText: "How much money do you have today?" }).waitFor();
    },
    quick2: async (page) => {
      await page.locator(".quick").getByLabel("Money in the bank on that day", { exact: true }).fill("1100");
      await page.locator(".quick").getByRole("button", { name: "Next", exact: true }).click();
      await page.locator(".quick h2", { hasText: "What comes in every month?" }).waitFor();
    },
    quick3: async (page) => {
      const quick = page.locator(".quick");
      await quick.getByRole("button", { name: "Next", exact: true }).click();
      await quick.locator("h2", { hasText: "What goes out every month?" }).waitFor();
      for (const [name, amount] of [["Rent", "500"], ["Food", "200"], ["Phone", "30"]]) {
        await quick.getByRole("button", { name, exact: true }).click();
        await quick.getByLabel("How much?", { exact: true }).last().fill(amount);
      }
      await quick.locator(".quick-answer").filter({ hasNotText: "Your answer appears here" }).waitFor();
    },
    quick4: async (page) => {
      const quick = page.locator(".quick");
      await quick.getByRole("button", { name: "Next", exact: true }).click();
      await quick.getByRole("radio", { name: "Something may happen", exact: true }).check();
      await quick.getByLabel("What can happen?", { exact: true }).fill("Is the summer rainy?");
      await quick.getByLabel("Outcome 1", { exact: true }).fill("Rainy");
      await quick.getByLabel("Outcome 2", { exact: true }).fill("Dry");
      await quick.getByRole("radio", { name: "Money comes in", exact: true }).first().check();
      await quick.getByLabel("How much?", { exact: true }).fill("100");
      await quick.getByRole("radio", { name: "Every month", exact: true }).check();
      // The chance is that of the first outcome, so it is the one that is named.
      await quick.getByLabel("How likely is “Rainy”?", { exact: true }).selectOption("3");
      await quick.locator("h2", { hasText: "Is there a choice to make, or something that may happen?" }).waitFor();
    },
  };

  test("the whole page works with the keyboard alone", async () => {
    const page = await open();
    const focused = () =>
      page.evaluate(() => {
        const e = document.activeElement;
        return e?.dataset.spot ?? e?.id ?? e?.tagName;
      });
    const tabTo = async (wanted) => {
      for (let n = 0; n < 60; n++) {
        await page.keyboard.press("Tab");
        if ((await focused()) === wanted) return;
      }
      assert.fail(`Tab never reaches ${wanted}`);
    };
    await tabTo("s");
    for (const [press, wanted] of [
      ["ArrowRight", "n"],
      ["ArrowRight", "s0"],
      ["ArrowDown", "s1"],
      ["ArrowRight", "n1"],
      ["ArrowRight", "s1.0"],
      ["ArrowDown", "s1.1"],
      ["ArrowLeft", "n1"],
      ["Home", "s"],
      ["ArrowRight", "n"],
    ]) {
      await page.keyboard.press(press);
      assert.equal(await focused(), wanted, press);
    }
    await page.keyboard.press("Enter");
    assert.equal(await focused(), "form-title", "the form has the keyboard");
    await page.keyboard.press("Tab"); // Close
    await page.keyboard.press("Tab"); // The name of the choice
    await page.keyboard.type("What work?");
    await page.keyboard.press("Tab");
    // A date has three parts and a button before the options.
    while ((await page.evaluate(() => document.activeElement?.type)) !== "radio") {
      await page.keyboard.press("Tab");
    }
    await page.keyboard.press("ArrowDown");
    await heading(page, "Whatever happens, you can pay every bill.");
    await page.locator(".form").getByRole("button", { name: "Close" }).press("Enter");
    assert.equal(await focused(), "n", "the tree has the keyboard again");
    await page.locator(".plot").focus();
    await page.keyboard.press("ArrowRight");
    await page.keyboard.press("ArrowRight");
    assert.match(await page.locator(".plot [aria-live]").textContent(), /31 March 2027.*€1,300\.00/);
    await page.close();
  });

  /** Everything on the page that is too faint, by the numbers in WCAG 2.2: 4.5 for text, 3 for large
   * text and for the edges of buttons, fields and parts of the tree. */
  function faint() {
    const paper = document.createElement("canvas").getContext("2d", { willReadFrequently: true });
    const read = (colour) => {
      paper.clearRect(0, 0, 1, 1);
      paper.fillStyle = colour;
      paper.fillRect(0, 0, 1, 1);
      const [r, g, b, a] = paper.getImageData(0, 0, 1, 1).data;
      return [r, g, b, a / 255];
    };
    const over = (top, below) => [0, 1, 2].map((n) => top[n] * top[3] + below[n] * (1 - top[3])).concat(1);
    const behind = (element) => {
      const layers = [];
      for (let e = element; e; e = e.parentElement) layers.push(read(getComputedStyle(e).backgroundColor));
      return layers.reverse().reduce((below, top) => over(top, below), [255, 255, 255, 1]);
    };
    const light = (c) => {
      const [r, g, b] = c.map((v) => (v / 255 <= 0.04045 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4));
      return 0.2126 * r + 0.7152 * g + 0.0722 * b;
    };
    const contrast = (a, b) => {
      const [x, y] = [light(a), light(b)].sort((p, q) => q - p);
      return (x + 0.05) / (y + 0.05);
    };
    const found = [];
    let looked = 0;
    const walker = document.createTreeWalker(document.querySelector(".rainproof"), NodeFilter.SHOW_TEXT);
    while (walker.nextNode()) {
      const element = walker.currentNode.parentElement;
      const words = walker.currentNode.textContent.trim();
      if (!words || !element.checkVisibility() || element.closest(".hidden, :disabled, option")) continue;
      const style = getComputedStyle(element);
      const back = behind(element);
      const colour = over(read(element.closest("svg") ? style.fill : style.color), back);
      const size = Number.parseFloat(style.fontSize);
      const large = size >= 24 || (size >= 18.66 && Number(style.fontWeight) >= 700);
      const ratio = contrast(colour, back);
      looked++;
      if (ratio < (large ? 3 : 4.5)) found.push(`${ratio.toFixed(2)} “${words.slice(0, 40)}”`);
    }
    for (const element of document.querySelectorAll(".rainproof :is(button:not(:disabled):not(.plain), select, .box)")) {
      if (!element.checkVisibility()) continue;
      const edge = read(getComputedStyle(element).borderTopColor);
      const back = behind(element.parentElement);
      const ratio = contrast(over(edge, back), back);
      looked++;
      if (ratio < 3) found.push(`${ratio.toFixed(2)} edge of ${element.textContent.slice(0, 40)}`);
    }
    return { looked, found: [...new Set(found)] };
  }

  /** Buttons and fields smaller than 24 by 24 pixels, the least that WCAG 2.2 allows. */
  const small = () =>
    [...document.querySelectorAll(".rainproof :is(button, a:not(.react-flow__attribution a), input:not([type=radio], [type=checkbox]), select, summary, label:has([type=radio], [type=checkbox]))")]
      .filter((e) => e.checkVisibility())
      .map((e) => [e, e.getBoundingClientRect()])
      .filter(([, box]) => box.width < 23.9 || box.height < 23.9)
      .map(([e, box]) => `${e.ariaLabel ?? e.textContent}: ${box.width.toFixed(1)} × ${box.height.toFixed(1)}`);

  /** Buttons and fields without a name, and everything that a screen reader could say. */
  const spoken = () => {
    // The exact statements are Lean's words, not ours.
    const page = document.querySelector(".rainproof").cloneNode(true);
    for (const e of page.querySelectorAll("pre")) e.remove();
    const words = [page.textContent];
    for (const e of document.querySelectorAll(".rainproof *")) {
      if (e.closest("[aria-hidden=true]")) continue;
      for (const { name, value } of e.attributes) {
        if (/^(aria-(label|description|roledescription|valuetext)|title|alt|placeholder)$/.test(name)) {
          words.push(value);
        }
      }
    }
    return words.join("\n");
  };

  /** Shows one of the views. On a small screen a sheet may be open, which is in front of everything else. Two views
   * go on with the form that the view before them left open. */
  const showView = async (page, name) => {
    if (!["mistake", "terms"].includes(name)) await closeSheet(page);
    await views[name](page);
  };

  for (const [colorScheme, size] of [["light", ""], ["dark", ""], ["light", " on a phone"], ["dark", " on a phone"]]) {
    test(`text and edges are strong enough, and buttons large enough (${colorScheme}${size})`, async () => {
      const page = await open({ colorScheme, ...(size && { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true }) });
      let looked = 0;
      for (const name of Object.keys(views)) {
        await showView(page, name);
        const seen = await page.evaluate(faint);
        looked += seen.looked;
        assert.deepEqual(seen.found, [], name);
        assert.deepEqual(await page.evaluate(small), [], name);
        const words = await page.evaluate(spoken);
        // The screens about the proof are the places for theorems.
        if (!/proof|mathematics/i.test(name)) assert.doesNotMatch(words, /\b(nodes?|states?|polic(y|ies)|MDPs?|theorems?)\b/i, name);
      }
      assert.ok(looked > 500, `only ${looked} parts were looked at`);
      await picture(page, `${colorScheme}${size && "-phone"}`);
      await page.close();
    });
  }

  test("every button and field has a name", async () => {
    const page = await open();
    for (const show of Object.values(views)) {
      await show(page);
      const tree = await page.locator("body").ariaSnapshot();
      const unnamed = /^\s*- (button|textbox|combobox|radio|checkbox|img)( \[[^\]]*\])*:?$/;
      assert.deepEqual(tree.split("\n").filter((line) => unnamed.test(line)), []);
    }
    await page.close();
  });

  test("the page fits a phone, a tablet and a computer", async () => {
    // The last time, letters and words are as far apart as WCAG 2.2 says that a page must allow. A
    // computer with wider letters than this one has the same effect.
    const spaced = "* { letter-spacing: 0.12em !important; word-spacing: 0.16em !important; }";
    for (const [width, style] of [[1280, ""], [768, ""], [360, ""], [360, spaced]]) {
      const phone = width < 500;
      const page = await open({ viewport: { width, height: 812 }, isMobile: phone, hasTouch: phone });
      if (style) await page.addStyleTag({ content: style });
      for (const name of Object.keys(views)) {
        await showView(page, name);
        const wide = await page.evaluate(() => document.documentElement.scrollWidth);
        assert.ok(wide <= width, `${name} is ${wide} wide on a screen of ${width}${style && ", spaced"}`);
        assert.deepEqual(await page.evaluate(small), [], name);
      }
      await page.close();
    }
  });

  test("headings go down one level at a time, and there is no second main, header or footer", async () => {
    const page = await open();
    for (const [name, show] of Object.entries(views)) {
      await show(page);
      const levels = await page.locator(":is(h1, h2, h3, h4, h5)").evaluateAll((all) =>
        all.filter((h) => h.checkVisibility()).map((h) => Number(h.tagName[1])),
      );
      assert.equal(levels[0], 1, name);
      levels.forEach((level, n) => assert.ok(n === 0 || (level > 1 && level <= levels[n - 1] + 1), `${name}: ${levels}`));
      assert.equal(await page.locator(".rainproof :is(h1, main, header:not(.form > header), footer)").count(), 0, name);
    }
    await page.close();
  });

  test("Ctrl+Z is the website's when the keyboard is elsewhere", async () => {
    const page = await open();
    // Not by typing: a browser takes typing back by itself, wherever the keyboard is.
    await page.locator('[data-spot="n"]').click();
    const job = page.locator(".form").getByRole("radio", { name: "A steady job", exact: true });
    await job.check();
    await page.evaluate(() => document.querySelector(".nav-brand").focus());
    await page.keyboard.press("Control+z");
    assert.equal(await job.isChecked(), true);
    await page.evaluate(() => document.activeElement.blur());
    await page.keyboard.press("Control+z");
    await job.and(page.locator(":not(:checked)")).waitFor();
    await page.close();
  });

  /** A phone of 390 by 844 pixels, with touch. */
  const phone = { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true };

  test("the whole page works with the keyboard alone on a phone, with the list and the sheet", async () => {
    const page = await open(phone);
    const focused = () =>
      page.evaluate(() => {
        const e = document.activeElement;
        return e?.dataset.spot ?? e?.id ?? e?.tagName;
      });
    for (let n = 0; n < 60 && (await focused()) !== "n"; n++) await page.keyboard.press("Tab");
    assert.equal(await focused(), "n", "Tab never reaches n");
    await page.keyboard.press("Enter");
    assert.equal(await focused(), "form-title", "the sheet has the keyboard");
    await page.keyboard.press("Tab"); // Close
    await page.keyboard.press("Tab"); // The name of the choice
    await page.keyboard.type("What work?");
    await page.keyboard.press("Tab");
    // A date has three parts and a button before the options.
    while ((await page.evaluate(() => document.activeElement?.type)) !== "radio") {
      await page.keyboard.press("Tab");
    }
    await page.keyboard.press("ArrowDown");
    await page.locator(".sheet-answer.safe", { hasText: "Whatever happens, you can pay every bill." }).waitFor();
    await heading(page, "Whatever happens, you can pay every bill.");
    await page.keyboard.press("Escape");
    await page.locator("dialog[open]").waitFor({ state: "detached" });
    assert.equal(await focused(), "n", "the list has the keyboard again");
    await page.close();
  });

  test("on a phone, the page behind a sheet does not move when the sheet closes, however it is closed", async () => {
    const page = await open(phone);
    const low = page.locator("[data-spot]").last();
    await low.scrollIntoViewIfNeeded();
    assert.ok((await page.evaluate(() => scrollY)) > 200, "the last part is low on the page");
    for (const way of ["Escape", "Close", "backdrop"]) {
      await low.scrollIntoViewIfNeeded();
      await low.click();
      await page.locator("dialog[open]").waitFor();
      // Change something, so that the answer is checked again while the sheet is open. The page is measured after
      // that, because a changed answer may move the page behind: only the closing is measured.
      const field = page.locator('.sheet .fields input:not([type="radio"]):not([type="checkbox"])').first();
      await field.press("End");
      await field.pressSequentially("1");
      await page.waitForFunction(() => !document.querySelector(".checks .working, .checks .old"));
      const before = await page.evaluate(() => scrollY);
      if (way === "Escape") await page.keyboard.press("Escape");
      if (way === "Close") await page.locator(".sheet").getByRole("button", { name: "Close", exact: true }).click();
      if (way === "backdrop") await page.mouse.click(5, 5);
      await page.locator("dialog[open]").waitFor({ state: "detached" });
      assert.equal(await page.evaluate(() => scrollY), before, way);
    }
    await page.close();
  });

  test("a tap beside the sheet only closes it, and a sheet that the browser closes can be opened again", async () => {
    const page = await open(phone);
    const sheet = page.locator("dialog[open]");
    // "A steady job" is in sight above the sheet, where the tap goes.
    await page.locator('[data-spot="s0"]').evaluate((e) => window.scrollTo(0, e.getBoundingClientRect().top + scrollY - 40));
    await page.locator('[data-spot="s1"]').tap();
    await sheet.waitFor();
    const behind = await page.locator('[data-spot="s0"]').boundingBox();
    await page.touchscreen.tap(behind.x + 60, behind.y + 30);
    await page.locator("dialog").waitFor({ state: "detached" });
    // Long enough for a tap that goes through to open the part that is behind.
    await page.waitForTimeout(500);
    assert.equal(await page.locator("dialog").count(), 0);
    // "Back" on a phone may close a sheet without asking the page.
    await page.locator('[data-spot="n"]').tap();
    await page.locator("dialog").evaluate((e) => e.close());
    await page.locator("dialog").waitFor({ state: "detached" });
    await page.locator('[data-spot="n"]').tap();
    await sheet.waitFor();
    await page.close();
  });

  test("the list says the same as the drawing, part by part, also with a part folded", async () => {
    const page = await open();
    const labels = () =>
      page.locator("[data-spot]").evaluateAll((all) => Object.fromEntries(all.map((e) => [e.dataset.spot, e.getAttribute("aria-label")])));
    const choose = (name) => page.locator(".views").getByRole("button", { name, exact: true }).click();
    const drawn = await labels();
    assert.ok(Object.keys(drawn).length > 5, "Ana's tree has parts");
    await choose("List");
    assert.deepEqual(await labels(), drawn);
    await choose("Drawing");
    await page.locator(".canvas .fold").nth(1).click();
    const folded = await labels();
    assert.ok(Object.keys(folded).length < Object.keys(drawn).length, "the fold hides parts");
    await choose("List");
    assert.deepEqual(await labels(), folded, "with a part folded");
    await page.close();
  });

  test("the choice of view is remembered after a reload", async () => {
    const page = await open();
    await page.locator(".views").getByRole("button", { name: "List", exact: true }).click();
    await page.reload();
    await page.getByRole("button", { name: /^Ana's plan The example/ }).click();
    await heading(page, "Your money lasts if you choose well.");
    assert.equal(await page.locator(".views button[aria-pressed='true']", { hasText: "List" }).count(), 1);
    assert.equal(await page.locator(".outline").count(), 1, "the list is shown again");
    await page.close();
  });

  test("a browser that refuses to keep the choice of view still shows the page", async () => {
    const context = await newContext();
    const page = await context.newPage();
    page.setDefaultTimeout(5000);
    await page.clock.setFixedTime(new Date("2027-03-01T10:00:00"));
    await page.addInitScript(() => {
      const { getItem, setItem } = Storage.prototype;
      Storage.prototype.getItem = function (key) {
        if (key === "rainproof-view") throw new Error("denied");
        return getItem.call(this, key);
      };
      Storage.prototype.setItem = function (key, value) {
        if (key === "rainproof-view") throw new Error("full");
        return setItem.call(this, key, value);
      };
    });
    await page.goto(server.url);
    await openExample(page);
    await heading(page, "Your money lasts if you choose well.");
    await page.locator(".views").getByRole("button", { name: "List", exact: true }).click();
    assert.equal(await page.locator(".outline").count(), 1);
    await page.locator('[data-spot="n"]').click();
    await page.locator(".form").waitFor();
    await page.close();
  });

  test("on a phone, the line of the sheet keeps still while the name of a bill is typed", async () => {
    const context = await newContext(phone);
    const on = await context.newPage();
    on.setDefaultTimeout(5000);
    await on.clock.setFixedTime(new Date("2027-03-01T10:00:00"));
    await on.goto(server.url);
    const line = () =>
      on.evaluate(() => {
        window.said = [];
        let last;
        const look = () => {
          const now = document.querySelector(".sheet-answer")?.innerText;
          if (now !== undefined && now !== last) window.said.push((last = now));
          requestAnimationFrame(look);
        };
        look();
      });
    const said = async () => {
      // Longer than the engine needs to answer.
      await on.waitForTimeout(600);
      return on.evaluate(() => window.said.splice(0));
    };
    const form = on.locator(".form");
    const field = (label) => form.getByLabel(label, { exact: true }).and(on.locator(":not([type=radio])"));
    await line();
    await on.getByRole("button", { name: "Start with an empty plan", exact: true }).click();
    assert.deepEqual(await said(), ["First, fill in: Money in the bank on that day."]);
    await field("Money in the bank on that day").fill("1600");
    await said();
    await form.getByRole("button", { name: "Bill", exact: true }).click();
    // Slower than the engine, so that it answers after every letter.
    await field("What is it?").pressSequentially("Rent", { delay: 250 });
    assert.deepEqual(await said(), ["First, fill in: Bill, “How much?”."]);
    await field("How much?").fill("50");
    await on.locator(".sheet-answer.safe", { hasText: "Whatever happens, you can pay every bill." }).waitFor();
    await said();
    await form.getByRole("button", { name: "Bill", exact: true }).click();
    await field("What is it?").pressSequentially("Phone", { delay: 250 });
    const second = await said();
    assert.equal(second.length, 1, second.join("\n"));
    assert.match(second[0], /^To update this, fill in: Bill, “How much\?”\.$/);
    await on.close();
  });

  test("the list and the sheet in Hebrew on a phone are no wider than the screen", async () => {
    const context = await newContext({ locale: "he-IL", ...phone });
    const page = await context.newPage();
    page.setDefaultTimeout(5000);
    await page.clock.setFixedTime(new Date("2027-03-01T10:00:00"));
    await page.goto(server.url + "index.he.html");
    const wide = () => page.evaluate(() => document.documentElement.scrollWidth);
    await openExample(page);
    await page.locator(".views").getByRole("button").first().waitFor();
    assert.ok((await wide()) <= 390, `the list is ${await wide()} wide`);
    await page.locator('[data-spot="n"]').click();
    await page.locator("dialog[open]").waitFor();
    assert.ok((await wide()) <= 390, `the sheet is ${await wide()} wide`);
    await page.close();
  });

  test("moving to a screen leaves the page where it is", async () => {
    const page = await open();
    for (const name of ["Proof", "Summary", "Best choice", "This plan"]) {
      const button = page.locator(".rainproof nav").getByRole("button", { name, exact: true });
      await button.scrollIntoViewIfNeeded();
      const before = await page.evaluate(() => scrollY);
      await button.click();
      await page.waitForTimeout(300);
      assert.equal(await page.evaluate(() => scrollY), before, name);
    }
    await page.close();
  });

  test("on a desktop, the form stays in place while the page scrolls, and the line at its foot says the headline", async () => {
    const page = await open({ viewport: { width: 1366, height: 768 } });
    const form = page.locator(".form");
    const line = page.locator(".side > .sheet-answer");
    const scrollTo = (top) => page.evaluate((y) => window.scrollTo({ top: y, behavior: "instant" }), top);
    await page.locator('[data-spot="s3"]').click();
    await page.waitForFunction(() => document.querySelector(".side-scroll")?.dataset.form === "stretch/3/");
    // The headline is in sight: no line at the foot of the column. Opening the form may have scrolled the page.
    await scrollTo(0);
    await line.waitFor({ state: "detached" });
    // The headline is out of sight: the same words, at the foot of the column, hidden from screen readers.
    await scrollTo(900);
    await line.waitFor();
    assert.equal(await line.getAttribute("aria-hidden"), "true");
    assert.equal(await line.innerText(), await page.locator(".verdict h2").innerText());
    // A long form, scrolled to its end, and an item low in it opened: what is on the screen beside it does not move.
    // The answer above may change its height, so this is about what a person sees and not about the scroll position.
    await page.locator(".side-scroll").evaluate((column) => (column.scrollTop = column.scrollHeight));
    const seen = () => page.locator(".plot").evaluate((plot) => Math.round(plot.getBoundingClientRect().top));
    const before = await seen();
    await form.getByRole("button", { name: /A loan/ }).click();
    await page.waitForFunction(() => document.querySelector(".side-scroll")?.dataset.form === "stretch/3/0");
    assert.ok(Math.abs((await seen()) - before) <= 1, `${before} to ${await seen()}`);
    // Another form opens from the first, and it starts at its top. The new item has no amount, so the answer above says
    // what to fill in, on a line more.
    // The plus sign is not read out, so the name of the button is its words.
    await form.getByRole("button", { name: "Money in", exact: true }).click();
    await page.locator(".side > .sheet-answer", { hasText: "To update this, fill in" }).waitFor();
    assert.ok(Math.abs((await seen()) - before) <= 1, `${before} to ${await seen()}`);
    assert.equal(await page.locator(".side-scroll").evaluate((column) => column.scrollTop), 0);
    // Back at the top, the headline is in sight again and the line goes.
    await scrollTo(0);
    await line.waitFor({ state: "detached" });
    await page.close();
  });

  test("in a window 500 px high, the column of the form is not sticky, and there is no line at its foot", async () => {
    const page = await open({ viewport: { width: 1366, height: 500 } });
    await page.locator('[data-spot="s3"]').click();
    await page.waitForFunction(() => document.querySelector(".side-scroll")?.dataset.form === "stretch/3/");
    await page.evaluate(() => window.scrollTo({ top: 300, behavior: "instant" }));
    assert.equal(await page.locator(".side").evaluate((column) => getComputedStyle(column).position), "static");
    assert.equal(await page.locator(".side > .sheet-answer").count(), 0);
    // A form that opens from the end of a long one is brought into sight.
    await page.locator(".form").getByRole("button", { name: /A loan/ }).click();
    await page.waitForFunction(() => {
      const title = document.querySelector("#form-title").getBoundingClientRect();
      return document.querySelector(".side-scroll").dataset.form === "stretch/3/0" && title.top >= 0 && title.bottom <= innerHeight;
    });
    await page.close();
  });
});

/* ---------- What a page without a server has of its own ---------- */

const openExample = (on) => on.locator(".templates button").last().click();
const safeToo = (on, name) => on.locator(".verdict").getByRole("heading", { name, exact: true }).waitFor();
const possible = "Your money lasts if you choose well.";

describe("plans without a server", () => {
  let context;
  beforeEach(async () => {
    context = await newContext();
  });
  afterEach(async () => {
    assert.deepEqual(complaints.splice(0), []);
    await context.close();
  });
  const fresh = async () => {
    const on = await context.newPage();
    on.setDefaultTimeout(5000);
    await on.goto(server.url);
    return on;
  };
  const chooseFile = async (on, name, text) => {
    const [chooser] = await Promise.all([
      on.waitForEvent("filechooser"),
      on.getByRole("button", { name: "Open a plan file" }).click(),
    ]);
    await chooser.setFiles({ name, mimeType: "application/json", buffer: Buffer.from(text) });
  };

  test("a copy of a plan is a file that opens again, as do the original's", { skip: skipExamples }, async () => {
    const on = await fresh();
    await openExample(on);
    await on.getByLabel("Name of the plan").fill("Ana to copy");
    await on.getByRole("status").getByText("Saved in this browser").waitFor();
    const [{ file, saved }] = await keptOn(on);
    assert.match(file, /^ana-to-copy-[0-9a-f]{8}$/);
    await on.locator(".rainproof nav button").first().click();
    const [copy] = await Promise.all([
      on.waitForEvent("download"),
      on.getByRole("button", { name: "Save a copy: Ana to copy" }).click(),
    ]);
    assert.equal(copy.suggestedFilename(), `${file}.json`);
    const text = readFileSync(await copy.path(), "utf8");
    assert.deepEqual(JSON.parse(text), saved);

    await chooseFile(on, "again.json", text);
    await safeToo(on, possible);
    assert.equal((await keptOn(on)).length, 2);

    await on.locator(".rainproof nav button").first().click();
    await chooseFile(on, "theirs.json", readFileSync(join(original, "examples/ana.json"), "utf8"));
    await safeToo(on, possible);
  });

  test("a first visit has no tabs and one strong button; an example says so until it is changed, and then Your plans comes first", async () => {
    const on = await fresh();
    // Nothing is opened yet, so there are no tabs, and the terms are beside the one strong button.
    assert.equal(await on.locator(".rainproof nav").count(), 0);
    assert.equal(await on.locator(".rainproof button.strong").innerText(), "Make my plan");
    await on.locator(".rainproof .notice", { hasText: "you accept the terms and conditions" }).waitFor();
    await on.getByRole("button", { name: "Look at an example", exact: true }).click();
    await safeToo(on, possible);
    // The notice goes with the first change, and Undo brings it back.
    const notice = on.locator(".rainproof .sample");
    await notice.getByText("This is an example with invented numbers.").waitFor();
    await on.locator('[data-spot="s"]').click();
    await on.locator('.form [name="opening"]').fill("1200");
    await on.getByRole("status").getByText("Saved in this browser").waitFor();
    await notice.waitFor({ state: "detached" });
    await on.getByRole("button", { name: "Undo", exact: true }).click();
    await notice.waitFor();
    // Once it is kept, Your plans lists it first.
    await on.locator(".rainproof nav").getByRole("button", { name: "Your plans", exact: true }).click();
    assert.equal(await on.locator(".plans li").first().locator(".row strong").innerText(), "Ana's plan");
    // A reloaded page shows Your plans, and opening the plan shows no notice.
    await on.reload();
    await on.getByRole("heading", { name: "Your plans", exact: true }).waitFor();
    assert.equal(await on.locator(".rainproof nav").count(), 0);
    await on.locator(".plans .row").first().click();
    await on.locator(".verdict h2").first().waitFor();
    assert.equal(await on.locator(".rainproof .sample").count(), 0);
  });

  test("a chance is a share and its exact fraction, also when it is tiny or almost certain", async () => {
    const on = await fresh();
    await openExample(on);
    await on.locator('[data-spot="n"]').click();
    const picks = on.locator(".form");
    // The example keeps a cent, which the page does not name.
    await picks.getByRole("radio", { name: "A steady job", exact: true }).check();
    await on.locator(".verdict").getByText(/^From .* to .*, there is always money left\.$/).waitFor();
    await picks.getByRole("radio", { name: "Freelance work", exact: true }).check();
    const chance = on.locator(".checks .list > li", { hasText: "Chance of running out" }).locator(".value");
    await chance.getByText("25% (1/4)", { exact: true }).waitFor();
    await on.locator('[data-spot="n1"]').click();
    const weights = on.locator('.form [name="weight"]');
    for (const [pays, not, said] of [["4999", "1", "under 0.1% (1/5000)"], ["1", "4999", "over 99.9% (4999/5000)"]]) {
      await weights.nth(0).fill(pays);
      await weights.nth(1).fill(not);
      await chance.getByText(said, { exact: true }).waitFor();
    }
    await on.locator(".rainproof nav").getByRole("button", { name: "Summary", exact: true }).click();
    await on.getByText("Chance of running out: over 99.9% (4999/5000).").waitFor();
  });

  test("a damaged file is not opened, and nothing in it is run", async () => {
    const on = await fresh();
    for (const text of [
      "not JSON",
      "{}",
      '{"plan":{"tree":{}}}',
      '{"plan":{"tree":{"kind":"step","items":[{"kind":"bill","what":{"a":1}}],"next":{"kind":"stop"}}}}',
      '{"plan":{"tree":{"kind":"choice","options":5}}}',
      "[1]",
    ]) {
      await chooseFile(on, "bad.json", text);
      await on.getByRole("alert").getByText("“bad.json” cannot be opened.").waitFor();
    }
    // A plan that is kept but damaged says so too, and can be deleted.
    await on.evaluate(() => localStorage.setItem("rainproof:plan:broken-1", "{"));
    await on.reload();
    await on.locator(".plans .row").click();
    await on.getByRole("alert").getByText("cannot be opened").waitFor();
    await on.locator(".plans").getByRole("button", { name: /^Delete/ }).click();
    await on.getByRole("button", { name: "Yes, delete it" }).click();
    await on.getByRole("button", { name: "Make my plan", exact: true }).waitFor();
    assert.equal(await on.locator(".plans").count(), 0);
  });

  for (const [name, broken] of [
    ["full", () => (Storage.prototype.setItem = () => { throw new DOMException("full", "QuotaExceededError"); })],
    ["blocked", () => Object.defineProperty(window, "localStorage", { get() { throw new DOMException("no", "SecurityError"); } })],
  ]) {
    test(`when storage is ${name}, the page says so and can still save a copy`, async () => {
      await context.addInitScript(broken);
      const on = await fresh();
      await on.getByText(/^This browser does not let pages keep anything\./).waitFor();
      await openExample(on);
      await safeToo(on, possible);
      await on.getByLabel("Name of the plan").fill("Kept nowhere");
      await on.getByText(/^This browser does not let Rainproof keep the plan\./).waitFor();
      const [copy] = await Promise.all([
        on.waitForEvent("download"),
        on.locator(".bar").getByRole("button", { name: "Save a copy" }).click(),
      ]);
      assert.equal(JSON.parse(readFileSync(await copy.path(), "utf8")).name, "Kept nowhere");
    });
  }

  test("the file that is ready is the one that the page writes for its example, and every theorem in it is listed", async () => {
    const on = await fresh();
    await openExample(on);
    await safeToo(on, possible);
    await on.locator(".rainproof nav").getByRole("button", { name: "Proof", exact: true }).click();
    const [file] = await Promise.all([
      on.waitForEvent("download"),
      on.getByRole("button", { name: "Download the proof file" }).click(),
    ]);
    const bytes = readFileSync(await file.path());
    const [core, ana] = ["core", "ana"].map((name) => join(site, `portfolio/rainproof/lean/rainproof-${name}.lean`));
    assert.ok(bytes.equals(readFileSync(ana)), "rainproof-ana.lean is another file: node tools/join-lean.mjs");
    assert.ok(bytes.subarray(0, readFileSync(core).length).equals(readFileSync(core)));
    // The core has no theorem outside a section of its own, so the plan's theorems are those after its namespace.
    const mine = bytes.toString("utf8").split("namespace Rainproof.ProofFile").at(-1);
    const theorems = [...mine.matchAll(/^theorem (\S+)/gm)].map((m) => m[1]).filter((name) => name !== "valid");
    assert.equal(theorems.length, 16);
    assert.deepEqual(await on.locator(".theorems code").allInnerTexts(), theorems);
    // Both ready files can be had from the screen and from the text below it.
    for (const name of ["rainproof-core.lean", "rainproof-ana.lean"]) {
      const links = on.locator(`a[href="lean/${name}"][download]`);
      assert.equal(await links.count(), 2, name);
      const response = await context.request.get(new URL(`lean/${name}`, server.url).href);
      assert.equal(response.status(), 200);
      assert.ok((await response.body()).equals(readFileSync(join(site, "portfolio/rainproof/lean", name))));
    }
    // The page knows the file again.
    const [chooser] = await Promise.all([
      on.waitForEvent("filechooser"),
      on.getByRole("button", { name: "Look at a proof file from somebody else" }).click(),
    ]);
    await chooser.setFiles({ name: "rainproof-ana.lean", mimeType: "text/plain", buffer: readFileSync(ana) });
    await on.locator(".others").getByText(/^This is a proof file as this page writes it/).waitFor();
    assert.deepEqual(await on.locator(".others .theorems code").allInnerTexts(), theorems);
  });

  test("the terms can be read before a plan is started, and from every screen", async () => {
    const on = await fresh();
    const accept = on.locator(".rainproof .notice", { hasText: "you accept the terms and conditions" });
    await accept.waitFor();
    await openExample(on);
    const [terms] = await Promise.all([
      context.waitForEvent("page"),
      on.locator(".notes").getByRole("link", { name: "Terms and conditions" }).click(),
    ]);
    await terms.getByRole("heading", { level: 1, name: "Terms and conditions" }).waitFor();
    assert.equal(new URL(terms.url()).pathname, "/terms/index.html");
    // Every page of the terms has the same sections, and its links lead somewhere.
    const shapes = [];
    for (const name of ["index.html", ...Object.keys(locales).map((name) => `index.${name}.html`)]) {
      const at = new URL(`/terms/${name}`, server.url);
      const html = await (await context.request.get(at.href)).text();
      shapes.push([...html.matchAll(/<(h1|h2|li|p)[ >]/g)].map((m) => m[1]).join(" "));
      for (const [, href] of html.matchAll(/href="(\.\.\/[^"]*)"/g))
        assert.equal((await context.request.get(new URL(href, at).href)).status(), 200, `${name}: ${href}`);
    }
    assert.equal(new Set(shapes).size, 1);
    await terms.close();
  });

  test("the answers come from a worker", async () => {
    const on = await fresh();
    await openExample(on);
    await safeToo(on, possible);
    assert.equal(on.workers().length, 1);
    assert.equal(await on.evaluate(() => typeof window.rainproofEngine), "undefined");
  });

  test("an engine that cannot be had is said, and no more", async () => {
    await context.route("**/engine.js", (route) => route.abort());
    const on = await fresh();
    await openExample(on);
    await on.locator(".verdict").getByText(/^This page could not work out the answer\./).waitFor();
    // Chrome itself reports the file that it did not get.
    const said = complaints.splice(0);
    assert.ok(said.every((c) => /ERR_FAILED|engine/.test(c)), said.join("\n"));
  });
});

describe("the mathematics behind a plan", () => {
  const helped = "Freelance work, with her aunt's help";
  let context;
  let page;
  before(async () => {
    context = await newContext();
    page = await context.newPage();
    page.setDefaultTimeout(5000);
    await page.goto(server.url);
    await openExample(page);
    await safeToo(page, possible);
    await visit("Mathematics");
    await page.getByText("Storm should give these three answers:").waitFor();
  });
  after(async () => context?.close());
  const visit = (name) => page.locator(".rainproof nav").getByRole("button", { name, exact: true }).click();
  const panel = (name) => page.locator("section", { has: page.locator(`#${name}-title`) });
  const rows = async (table) =>
    (await page.locator(`${table} tbody tr`).allInnerTexts()).map((row) => row.split("\t").map((cell) => cell.trim()));

  test("the plan is a decision process, and each goal has its best policy", async () => {
    const counts = await page.locator(".counts > div").allInnerTexts();
    assert.deepEqual(
      counts.map((text) => text.split(/\s*\n\s*/)),
      [["States", "11"], ["Choices", "1"], ["Events", "3"], ["Ends", "7"], ["Policies", "4"]],
    );
    const goals = panel("process").getByRole("radio");
    assert.deepEqual(
      await goals.evaluateAll((all) => all.map((x) => x.labels[0].textContent)),
      ["Safest", "Richest", "Most free time", "Lowest risk"],
    );
    for (const [goal, best, worth] of [["Safest", "A steady job", "€1,700.00"], ["Richest", helped, "€2,143.505"]]) {
      await panel("process").getByRole("radio", { name: goal, exact: true }).check();
      const [first] = await rows("table.states");
      assert.match(first[0], /^1\. Choice/);
      const chosen = first[1].split("\n").filter((line) => line.endsWith("Best"));
      assert.equal(chosen.length, 1, first[1]);
      assert.ok(chosen[0].startsWith(best), chosen[0]);
      assert.equal(first[2], worth);
    }
    const states = await rows("table.states");
    assert.equal(states.length, 11);
    assert.equal(states.filter(([name]) => /End/.test(name)).length, 7);
  });

  test("the process for Storm is the one of the engine, with the answers that Storm gives", async () => {
    const [file] = await Promise.all([
      page.waitForEvent("download"),
      page.getByRole("button", { name: "Download the process" }).click(),
    ]);
    const stem = "ana-s-plan";
    assert.equal(file.suggestedFilename(), `${stem}.prism`);
    const saved = { rainproof: 3, name: "Ana's plan", plan: example, picks: [], wishes: [], ranges: [], alike: [] };
    const wanted = answer("model", JSON.stringify(saved)).answer;
    assert.equal(readFileSync(await file.path(), "utf8"), wanted.model);
    const commands = (await panel("process").locator("pre").allInnerTexts()).map((x) => x.trim());
    assert.equal(commands.length, 2);
    for (const command of commands) {
      assert.ok(command.endsWith(`storm --prism ${stem}.prism ${wanted.constants && `--constants '${wanted.constants}' `}--prop '${wanted.questions}' --exact`), command);
    }
    assert.match(commands[1], /^docker run --rm -v "\$PWD:\/work:Z" -w \/work movesrwth\/storm:1\.14\.0 storm /);
    // Storm 1.14.0 gave these for this plan.
    const answers = await panel("process").locator("ol.steps b").allInnerTexts();
    assert.deepEqual(answers, ["0", "200000000428701/2", "200000000428701/2"]);
  });

  test("with an open choice, the logic says what is proved and what cannot be proved to fail", async () => {
    const whatever = ", whatever you choose";
    assert.deepEqual((await rows("table.sentences")).slice(0, 1), [
      [`The money never runs out${whatever}`, "No", "Only if €400.01 more comes in today", "safeAlways_proved"],
    ]);
    const fails = (await rows("table.sentences")).find(([sentence]) => sentence.startsWith("The money may run out"));
    assert.deepEqual(fails, [
      `The money may run out${whatever}`, "No", "If you spend more than €599.99 today", "safeRight_proved",
    ]);
    await panel("logic").getByText(/^It is not proved that the money may run out, whatever you choose\./).waitFor();
    // Both proofs have one line for each operator of the term, and their last amounts are those of the sentences.
    const proof = await rows("table.proof-steps");
    assert.equal(proof[0].at(-1), "−€400.01");
    await page.getByRole("radio", { name: "the money may run out" }).check();
    const failure = await rows("table.proof-steps");
    assert.equal(failure.length, proof.length);
    assert.equal(failure[0].at(-1), "€599.99");
  });

  test("the logic says what her aunt has to promise, to the cent", async () => {
    await visit("This plan");
    await page.locator('[data-spot="n"]').click();
    await page.locator(".form").getByRole("radio", { name: helped, exact: true }).check();
    await visit("Mathematics");
    await page
      .getByLabel("The open part comes after")
      .selectOption({ label: `${helped}, then The client does not pay` });
    const open = panel("open");
    await open.getByText("€400.01 is missing on 1 May 2027.").waitFor();
    assert.deepEqual(
      (await page.locator(".promises li").allInnerTexts()).map((x) => x.split(/\s*\n\s*/)),
      [
        ["Holds", `${helped}, then The client pays`, "€99.99 is left to spend today."],
        [
          "Open",
          `${helped}, then The client does not pay`,
          "Something has to be promised there. If nothing more happens, €400.01 is missing on 1 May 2027.",
        ],
      ],
    );
    await open.getByText("With what your plan has in that part now, the whole is proved.").waitFor();
    // With one cent less than that from her aunt, it is not.
    for (const [amount, whole] of [["400.00", "not proved"], ["400.01", "proved"]]) {
      await visit("This plan");
      await page.locator('[data-spot="s2.1"]').click();
      await page.locator(".form").getByRole("button", { name: /Help from her aunt/ }).click();
      await page.locator(".form").getByLabel("How much?").fill(amount);
      await visit("Mathematics");
      await page
        .getByLabel("The open part comes after")
        .selectOption({ label: `${helped}, then The client does not pay` });
      await open.getByText(`With what your plan has in that part now, the whole is ${whole}.`).waitFor();
      await open.getByText("€400.01 is missing on 1 May 2027.").waitFor();
    }
  });

  test("the page reported no errors", () => assert.deepEqual(complaints.splice(0), []));
});

/** A copy of the page on the disk, as somebody who saved the website has it. */
function onDisk() {
  const folder = mkdtempSync(join(tmpdir(), "rainproof-disk-"));
  const page = join(folder, "portfolio/rainproof");
  mkdirSync(join(page, "lean"), { recursive: true });
  const shared = ["assets"];
  for (const file of shared) {
    if (existsSync(join(site, file))) cpSync(join(site, file), join(folder, file), { recursive: true });
  }
  for (const file of ["index.html", "app.js", "app.css", "engine.js", "lean/core.js"]) {
    if (existsSync(join(site, "portfolio/rainproof", file))) cpSync(join(site, "portfolio/rainproof", file), join(page, file));
  }
  if (!existsSync(join(page, "index.html"))) writeFileSync(join(page, "index.html"), barePage("en-GB"));
  return { folder, url: pathToFileURL(join(page, "index.html")).href };
}

const built_ = existsSync(join(site, "portfolio/rainproof/engine.js"));

test("the page works when it is opened from the disk", { skip: !built_ && "engine.js is not built" }, async () => {
  const disk = onDisk();
  const context = await newContext({}, pathToFileURL(disk.folder).href);
  try {
    const on = await context.newPage();
    on.setDefaultTimeout(8000);
    await on.goto(disk.url);
    await openExample(on);
    await safeToo(on, possible);
    assert.equal(on.workers().length, 0);
    assert.equal(await on.evaluate(() => typeof window.rainproofEngine), "object");
    await on.getByRole("button", { name: "Show me" }).click();
    await on.locator(".trouble").getByRole("heading", { name: "What goes wrong" }).waitFor();
    await on.getByLabel("Name of the plan").fill("From the disk");
    await on.getByRole("status").getByText("Saved in this browser").waitFor();
    await on.reload();
    await on.locator(".plans").getByText("From the disk", { exact: true }).click();
    await safeToo(on, possible);
    for (const name of ["Best choice", "Summary"]) {
      await on.locator(".rainproof nav").getByRole("button", { name, exact: true }).click();
    }
    await on.locator(".dates tbody tr").first().waitFor();
    if (realEngine && existsSync(join(disk.folder, "portfolio/rainproof/lean/core.js"))) {
      await on.locator(".rainproof nav").getByRole("button", { name: "Proof", exact: true }).click();
      const [file] = await Promise.all([
        on.waitForEvent("download"),
        on.getByRole("button", { name: "Download the proof file" }).click(),
      ]);
      assert.match(readFileSync(await file.path(), "utf8"), /theorem /);
    }
    // Chrome does not preload a font from the disk, on any page of the website. The styles load it all the same.
    const said = complaints.splice(0);
    const fonts = said.filter((c) => /^Access to font at 'file:/.test(c)).length;
    const refused = said.filter((c) => /ERR_FAILED/.test(c)).length;
    assert.deepEqual(said.filter((c) => !/^Access to font at 'file:|ERR_FAILED/.test(c)), []);
    assert.equal(refused, fonts, "nothing but fonts is refused");
    assert.deepEqual(outside, []);
  } finally {
    await context.close();
    rmSync(disk.folder, { recursive: true, force: true });
  }
});

for (const [language, suffix, money, typed] of [
  ["pt", "index.pt.html", "599,99\u00a0€", "1100,50"],
  ["fr", "index.fr.html", "599,99\u00a0€", "1100,50"],
  ["es", "index.es.html", "599,99\u00a0€", "1100,50"],
  ["it", "index.it.html", "599,99\u00a0€", "1100,50"],
  ["de", "index.de.html", "599,99\u00a0€", "1100,50"],
  ["he", "index.he.html", "599.99\u00a0€", "1100.50"],
  ["ar", "index.ar.html", "599.99\u00a0€", "1100.50"],
  ["zh", "index.zh.html", "€599.99", "1100.50"],
  ["ja", "index.ja.html", "€599.99", "1100.50"],
]) {
  test(`the page in ${language}: words, money, dates and decimal signs`, async () => {
    const text = words[language];
    // The website sends a visitor to the page in the language of the browser.
    const context = await newContext({ locale: locales[language] });
    try {
      for (const [width, colorScheme] of [[1280, "light"], [768, "dark"], [360, "light"]]) {
        const on = await context.newPage();
        on.setDefaultTimeout(5000);
        await on.setViewportSize({ width, height: 900 });
        await on.emulateMedia({ colorScheme });
        await on.clock.setFixedTime(new Date("2027-03-01T10:00:00"));
        await on.goto(server.url + suffix);
        const fits = async (where) => {
          const wide = await on.evaluate(() => document.documentElement.scrollWidth);
          assert.ok(wide <= width, `${where} is ${wide} wide on a screen of ${width}`);
          const shown = await on.locator(".rainproof").innerText();
          assert.doesNotMatch(shown, /undefined|\[object|\{[a-z]+\}/i, where);
        };
        await fits("start");
        await openExample(on);
        await safeToo(on, text.answer.openYes);
        await on.locator(".checks tbody").getByText(money).waitFor();
        await fits("tree");
        await on.locator('[data-spot="s"]').click();
        const opening = on.locator('.form [name="opening"]');
        await opening.fill(typed);
        await on.getByRole("status").getByText(text.saving.saved).waitFor();
        assert.equal((await keptOn(on))[0].saved.plan.opening, "1100.50");
        assert.equal(await opening.inputValue(), typed);
        // A dot is as good as a comma. The field shows the language's own sign once it is left.
        await opening.fill("1100.5");
        await on.keyboard.press("Tab");
        assert.equal(await opening.inputValue(), typed.slice(0, -1));
        await fits("form");
        await closeSheet(on);
        for (const name of ["compare", "month", "summary", "proof", "mathematics", "start"]) {
          await on.locator(".rainproof nav").getByRole("button", { name: text.screens[name], exact: true }).click();
          if (name === "compare") await on.locator("article .picks").first().waitFor();
          if (name === "summary") await on.locator(".dates tbody tr").first().waitFor();
          if (name === "proof") await on.getByRole("button", { name: text.proof.download }).waitFor();
          await fits(name);
        }
        await on.evaluate(() => localStorage.clear());
        await on.close();
      }
      assert.deepEqual(complaints.splice(0), []);
      assert.deepEqual(outside, []);
    } finally {
      await context.close();
    }
  });
}

test("the page in English reads money as people write it", async () => {
  const context = await newContext();
  const on = await context.newPage();
  on.setDefaultTimeout(5000);
  await on.clock.setFixedTime(new Date("2027-03-01T10:00:00"));
  await on.goto(server.url);
  try {
    await on.getByRole("button", { name: "Start with an empty plan", exact: true }).click();
    const form = on.locator(".form");
    const money = form.getByLabel("Money in the bank on that day", { exact: true });
    const ends = form.getByLabel("The plan ends on", { exact: true });
    // Each change of another field starts a new step of undo, so the step before the typed amount is 500.
    await ends.fill("2027-05-31");
    await money.fill("500");
    await ends.fill("2027-06-30");
    await money.click();
    await on.keyboard.press("Control+a");
    await money.pressSequentially("1,100");
    // While the field has the keyboard, it shows what was typed.
    assert.equal(await money.inputValue(), "1,100");
    await on.keyboard.press("Tab");
    assert.equal(await money.inputValue(), "1100");
    await on.waitForFunction(() =>
      Object.keys(localStorage).some((key) => key.startsWith("rainproof:plan:") && localStorage.getItem(key).includes('"opening":"1100"')),
    );
    // Undo, from the field itself, shows the earlier value at once.
    await money.click();
    await on.keyboard.press("Control+z");
    assert.equal(await money.inputValue(), "500");
    // A sign of another currency is not taken away: the page explains it in the field.
    await money.fill("$1100");
    await on.keyboard.press("Tab");
    await form.getByText("“$1100” is not an amount. Write it like 1100 or 1100.50.").waitFor();
    assert.equal(await money.getAttribute("aria-invalid"), "true");
  } finally {
    await context.close();
  }
});

describe("the page in the four questions", () => {
  const english = json("interface/text.en.json");
  const later = english.quick.later;
  const field = (on, label) => on.locator(".quick").getByLabel(label, { exact: true }).and(on.locator(":not([type=radio])"));
  const quick = (on) => on.locator(".quick");
  const next = (on) => quick(on).getByRole("button", { name: "Next", exact: true });
  const heading = (on, name) => quick(on).getByRole("heading", { name, exact: true }).waitFor();
  /** A page of the questions, on the day of the tests, in a browser of its own. */
  async function front(options = {}, file = "") {
    const own = await newContext(options);
    const on = await own.newPage();
    on.setDefaultTimeout(5000);
    await on.clock.setFixedTime(new Date("2027-03-01T10:00:00"));
    await on.goto(server.url + file);
    return { own, on };
  }
  /** Every change of the answer line from now on. Read it with `linesSaid`. */
  const watchLine = (on) =>
    on.evaluate(() => {
      window.said = [];
      let last = document.querySelector(".quick-answer")?.innerText;
      const look = () => {
        const now = document.querySelector(".quick-answer")?.innerText;
        if (now !== last) window.said.push((last = now));
        requestAnimationFrame(look);
      };
      look();
    });
  const linesSaid = (on) => on.evaluate(() => window.said.splice(0));
  const keys = ({ kind, what, amount, day, until }) => [kind, what, amount, day, until];

  test("from the front page to the answer: fewer than fifteen clicks, and the kept plan says what was typed", async () => {
    const { own, on } = await front();
    try {
      let clicks = 0;
      const tap = async (target) => {
        clicks += 1;
        await target.click();
      };
      await tap(on.getByRole("button", { name: "Make my plan", exact: true }));
      await field(on, english.forms.opening).fill("1100");
      await tap(next(on));
      await heading(on, english.quick.q2);
      await field(on, english.fields.what).fill("Wages");
      await field(on, english.fields.amount).fill("900");
      clicks += 1;
      await quick(on).getByLabel(english.quick.day, { exact: true }).selectOption("28");
      await tap(next(on));
      await heading(on, english.quick.q3);
      await tap(quick(on).getByRole("button", { name: english.quick.presets.rent, exact: true }));
      await field(on, english.fields.amount).fill("500");
      await tap(next(on));
      await heading(on, english.quick.q4);
      await tap(quick(on).getByRole("radio", { name: english.quick.choice, exact: true }));
      await field(on, english.forms.choiceName).fill("Study or stay?");
      await field(on, "Option 1").fill("Stay at home");
      await field(on, "Option 2").fill("Study course");
      await tap(quick(on).getByRole("radio", { name: english.quick.goes, exact: true }).nth(1));
      // Only an answer that moves money asks how much. Without the amount, the cost is asked for and not lost.
      assert.equal(await field(on, english.fields.amount).count(), 1);
      await quick(on).getByRole("button", { name: english.quick.show, exact: true }).click();
      await quick(on).getByText(english.errors.missing, { exact: true }).waitFor();
      await field(on, english.fields.amount).fill("200");
      await tap(quick(on).getByRole("radio", { name: english.fields.monthly, exact: true }));
      await tap(quick(on).getByRole("button", { name: english.quick.show, exact: true }));
      await on.locator(".verdict").getByRole("heading", { name: english.answer.openAlways, exact: true }).waitFor();
      await on.getByRole("status").getByText(english.saving.saved).waitFor();
      assert.ok(clicks < 15, `${clicks} clicks`);

      const saved = (await keptOn(on))[0].saved;
      assert.equal(saved.plan.opening, "1100");
      assert.equal(saved.plan.start, "2027-03-01");
      assert.equal(saved.plan.stop, "2028-03-01");
      assert.deepEqual(saved.plan.tree.items.map(keys), [
        ["income", "Wages", "900", "2027-03-28", "2028-03-01"],
        ["bill", "Rent", "500", "2027-03-01", "2028-03-01"],
      ]);
      const choice = saved.plan.tree.next;
      assert.equal(choice.kind, "choice");
      assert.equal(choice.what, "Study or stay?");
      assert.equal(choice.day, "2027-04-01");
      assert.deepEqual(choice.options.map((option) => option.label), ["Stay at home", "Study course"]);
      assert.deepEqual(choice.options[0].tree.items, []);
      assert.deepEqual(choice.options[1].tree.items.map(keys), [["bill", "Study course", "200", "2027-04-01", "2028-03-01"]]);
      assert.deepEqual(saved.picks, []);
    } finally {
      await own.close();
    }
  });

  test("a bill with a name and no amount is asked for, and good news is never shown meanwhile", async () => {
    const { own, on } = await front();
    try {
      await on.getByRole("button", { name: "Make my plan", exact: true }).click();
      await field(on, english.forms.opening).fill("1100");
      await next(on).click();
      await heading(on, english.quick.q2);
      await next(on).click();
      await heading(on, english.quick.q3);
      await field(on, english.fields.what).fill("Phone");
      await next(on).click();
      // The page stays on the step, and gives the keyboard to the amount, which it asks for.
      await quick(on).getByText(english.errors.missing, { exact: true }).waitFor();
      await heading(on, english.quick.q3);
      await on.waitForFunction(() => document.activeElement?.getAttribute("name") === "amount");
      await quick(on).getByText(later, { exact: true }).waitFor();
      // With an amount the good news comes, and when the amount is taken away again it goes.
      await field(on, english.fields.amount).fill("50");
      await quick(on).getByText(english.answer.yes, { exact: true }).waitFor();
      await field(on, english.fields.amount).fill("");
      await quick(on).getByText(later, { exact: true }).waitFor();
      assert.equal(await quick(on).getByText(english.answer.yes, { exact: true }).count(), 0);
    } finally {
      await own.close();
    }
  });

  test("a lot in the second row, after an empty first row, is explained in the second row", async () => {
    const { own, on } = await front();
    try {
      await on.getByRole("button", { name: "Make my plan", exact: true }).click();
      await field(on, english.forms.opening).fill("1100");
      await next(on).click();
      await heading(on, english.quick.q2);
      await next(on).click();
      await heading(on, english.quick.q3);
      await quick(on).getByRole("button", { name: english.quick.add, exact: true }).click();
      const second = quick(on).locator('[data-row="bills:1"]');
      // The page gives the keyboard to the new row a moment after the click. An amount typed before that can land in the name.
      await on.waitForFunction(() => document.activeElement?.closest("[data-row]")?.getAttribute("data-row") === "bills:1");
      await second.getByLabel(english.fields.what, { exact: true }).fill("Phone");
      // The good news of a plan that could be read does not stay beside an amount that cannot be.
      await second.getByLabel(english.fields.amount, { exact: true }).fill("50");
      await quick(on).getByText(english.answer.yes, { exact: true }).waitFor();
      await second.getByLabel(english.fields.amount, { exact: true }).fill("a lot");
      await quick(on).getByText(later, { exact: true }).waitFor();
      await next(on).click();
      await second.getByText(english.errors["not-money"].replace("{found}", "a lot"), { exact: true }).waitFor();
      assert.equal(await quick(on).locator('[data-row="bills:0"] [aria-invalid]').count(), 0);
      await on.waitForFunction(() => document.activeElement?.closest("[data-row]")?.getAttribute("data-row") === "bills:1");
    } finally {
      await own.close();
    }
  });

  test("on a phone, Back keeps everything, and Fill in the rest myself keeps everything", async () => {
    const { own, on } = await front({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
    try {
      await on.getByRole("button", { name: "Make my plan", exact: true }).click();
      await field(on, english.forms.opening).fill("1100");
      await next(on).click();
      await field(on, english.fields.what).fill("Wages");
      await field(on, english.fields.amount).fill("900");
      await next(on).click();
      await heading(on, english.quick.q3);
      await quick(on).getByRole("button", { name: "Back", exact: true }).click();
      await heading(on, english.quick.q2);
      assert.equal(await field(on, english.fields.what).inputValue(), "Wages");
      assert.equal(await field(on, english.fields.amount).inputValue(), "900");
      await quick(on).getByRole("button", { name: "Back", exact: true }).click();
      await heading(on, english.quick.q1);
      assert.equal(await field(on, english.forms.opening).inputValue(), "1100");
      await next(on).click();
      await heading(on, english.quick.q2);
      await next(on).click();
      await heading(on, english.quick.q3);
      await quick(on).getByRole("button", { name: english.quick.rest, exact: true }).click();
      await on.locator(".form").waitFor();
      await on.getByRole("status").getByText(english.saving.saved).waitFor();
      const saved = (await keptOn(on))[0].saved;
      assert.equal(saved.plan.opening, "1100");
      assert.deepEqual(saved.plan.tree.items.map(keys), [["income", "Wages", "900", "2027-03-01", "2028-03-01"]]);
    } finally {
      await own.close();
    }
  });

  test("Enter means Next, but not while a word is composed", async () => {
    const { own, on } = await front();
    try {
      await on.getByRole("button", { name: "Make my plan", exact: true }).click();
      await field(on, english.forms.opening).fill("1100");
      await field(on, english.forms.opening).press("Enter");
      await heading(on, english.quick.q2);
      await field(on, english.fields.what).fill("Wages");
      await field(on, english.fields.what).evaluate((e) =>
        e.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true, isComposing: true })),
      );
      // Given time to move on, if it were going to: the step stays.
      await on.waitForTimeout(500);
      await heading(on, english.quick.q2);
      await field(on, english.fields.amount).fill("900");
      await field(on, english.fields.amount).press("Enter");
      await heading(on, english.quick.q3);
    } finally {
      await own.close();
    }
  });

  test("the Portuguese page accepts 1.100,50 in the first question, typed key by key", async () => {
    const pt = words.pt;
    const { own, on } = await front({ locale: "pt-PT" }, "index.pt.html");
    try {
      await on.getByRole("button", { name: pt.start.make, exact: true }).click();
      const opening = field(on, pt.forms.opening);
      await opening.pressSequentially("1.100,50", { delay: 60 });
      assert.equal(await opening.inputValue(), "1.100,50");
      await quick(on).getByRole("button", { name: pt.quick.rest, exact: true }).click();
      await on.getByRole("status").getByText(pt.saving.saved).waitFor();
      assert.equal((await keptOn(on))[0].saved.plan.opening, "1100.50");
    } finally {
      await own.close();
    }
  });

  test("the answer line keeps still while the name of a bill is typed", async () => {
    const { own, on } = await front();
    try {
      await on.getByRole("button", { name: "Make my plan", exact: true }).click();
      await field(on, english.forms.opening).fill("1100");
      await next(on).click();
      await heading(on, english.quick.q2);
      await next(on).click();
      await heading(on, english.quick.q3);
      await field(on, english.fields.amount).fill("500");
      await quick(on).locator(".quick-answer").filter({ hasNotText: later }).waitFor();
      await watchLine(on);
      await field(on, english.fields.what).pressSequentially("Rent", { delay: 250 });
      // Longer than the engine needs to answer after the last letter.
      await on.waitForTimeout(600);
      assert.deepEqual(await linesSaid(on), []);
    } finally {
      await own.close();
    }
  });
});

test("nothing left the server of the tests", () => assert.deepEqual(outside, []));
