/**
 * The Lean file for a plan.
 *
 * The first part is the original's `App/ProofFile.lean`, character by character. The second is what the page adds: the
 * same answers in the lative logic of the plan, and a best policy for each goal while choices are open.
 *
 * Lean can run code while it checks a file, so nothing that the user typed is ever written as text. Every name becomes
 * a list of numbers, one for each character. Only the last line of the page's file holds the plan again, in base64.
 */

import type { Alike } from "./alike.ts";
import type { Bank, Money, Quote, TaxYear } from "./bank.ts";
import type { Branch } from "./branch.ts";
import { writeDay } from "./calendar.ts";
import {
  averageFinal,
  chanceBroke,
  clears,
  finalOn,
  isBroke,
  paidInPlan,
  searchAll,
  spareOn,
  weeksIn,
} from "./checks.ts";
import { type Goal, bestFor, reachedPicks, scoreOf, topScore } from "./compare.ts";
import { totalPaid } from "./loan.ts";
import { openPaths, lookAtAll, rangeVerdict, sureWithin, surely, surelyWithin } from "./ranges.ts";
import { type Rational, equal } from "./rational.ts";
import { type Range, type Saved, settledOf } from "./saved.ts";
import { type Mode, type Shape, branchesOf, leastOf, openChoices, picksOf, search } from "./search.ts";
import { decimalsOf, formatAmount } from "./text.ts";
import { type Fact, type IncomeTax, type Item, type Plan, type Rule, type Tree, type Use, type Way, choicesOf }
  from "./tree.ts";
import { writeSaved } from "./write.ts";

/* The plan as Lean data */

const leanText = (s: string): string =>
  s === "" ? "(text [])" : `(text [${Array.from(s, (c) => c.codePointAt(0)).join(", ")}])`;

const leanInt = (n: bigint | number): string => (n < 0 ? `(${n})` : String(n));

const leanRat = (q: Rational): string => (q.den === 1n ? leanInt(q.num) : `(${leanInt(q.num)} / ${q.den})`);

const leanOption = <A>(write: (x: A) => string, x: A | null): string => (x === null ? "none" : `(some ${write(x)})`);

const leanList = <A>(write: (x: A) => string, all: readonly A[]): string => `[${all.map((x) => write(x)).join(", ")}]`;

const leanMoney = (m: Money): string => `⟨${m.amount}, ${leanText(m.currency)}⟩`;

const leanQuote = (q: Quote): string => `⟨${leanText(q.currency)}, ${leanRat(q.units)}, ${leanRat(q.fee)}⟩`;

const leanBank = (k: Bank): string =>
  `⟨${k.overdraft}, ${leanRat(k.overdraftYearly)}, ${k.savingsAbove}, ${leanRat(k.savingsYearly)}⟩`;

const leanTax = (tax: IncomeTax): string => (tax === null ? ".bands" : `(.share ${leanRat(tax)})`);

const leanTaxYear = (t: TaxYear): string =>
  `⟨${t.month}, ${t.day}, ${leanList((b) => `⟨${b.above}, ${leanRat(b.share)}⟩`, t.bands)}, ${t.before}⟩`;

const uses: Record<Use, string> = {
  "paid-work": ".paidWork",
  study: ".study",
  people: ".people",
  rest: ".rest",
  living: ".living",
};

function leanFact(f: Fact): string {
  switch (f.kind) {
    case "income":
      return `.income ${leanInt(f.first)} ${leanInt(f.last)} ${leanMoney(f.money)} ${leanTax(f.tax)}`;
    case "bill":
      return `.bill ${leanInt(f.first)} ${leanInt(f.last)} ${leanMoney(f.money)}`;
    case "help":
      return `.help ${leanText(f.who)} ${leanInt(f.day)} ${leanMoney(f.money)} ${leanOption(leanInt, f.payBack)}`;
    case "loan": {
      const l = f.loan;
      return (
        `.loan ⟨${l.id}, ${leanInt(l.day)}, ${leanText(l.currency)}, ${l.amount}, ${l.setUpFee}, ` +
        `${leanRat(l.yearly)}, ${l.payments}, ${leanInt(l.first)}, ${leanOption(String, l.typed)}, ` +
        `${leanRat(l.earlyFee)}, ${l.lateFee}⟩`
      );
    }
    case "loan-rate":
      return `.loanRate ${f.loan} ${leanInt(f.day)} ${leanRat(f.yearly)}`;
    case "repay-early":
      return `.repayEarly ${f.loan} ${leanInt(f.day)}`;
    case "exchange":
      return `.exchange ${leanInt(f.day)} ${leanQuote(f.quote)}`;
    case "bank":
      return `.bank ${leanInt(f.day)} ${leanBank(f.bank)}`;
    case "time":
      return `.time ${uses[f.use]} ${leanText(f.place)} ${f.perWeek} ${leanInt(f.first)} ${leanInt(f.last)}`;
  }
}

/** An item. Where its number comes from is left out, because no answer uses it. */
const leanItem = (i: Item): string => `⟨${leanText(i.what)}, ⟨${leanText("")}, none⟩, ${leanFact(i.fact)}⟩`;

function leanTree(margin: string, tree: Tree): string {
  const inside = margin + "  ";
  switch (tree.kind) {
    case "stop":
      return ".stop";
    case "step": {
      const lines = tree.items.map((i) => `\n${inside}${leanItem(i)}`).join(",");
      return `(.step [${lines}]\n${inside}${leanTree(inside, tree.next)})`;
    }
    default:
      return `(.${tree.kind} ${tree.id} ${leanInt(tree.day)} ${leanForest(margin, tree.ways)})`;
  }
}

/** The options or outcomes, which Lean holds as a chain that ends in `.nil`. */
function leanForest(margin: string, ways: readonly Way[]): string {
  const inside = margin + "  ";
  return ways.reduceRight(
    (rest, way) =>
      `(.cons ${leanText(way.label)} ${way.weight}\n${inside}${leanTree(inside, way.tree)}\n${margin}${rest})`,
    ".nil",
  );
}

function leanRule(r: Rule): string {
  const { limit } = r;
  const written =
    limit.kind === "weekly"
      ? `.weekly ${uses[limit.use]} ${leanOption(leanText, limit.place)} ${leanInt(limit.first)} ` +
        `${leanInt(limit.last)} ${limit.atLeast} ${limit.perWeek}`
      : `.help ${leanOption(leanText, limit.who)} ${limit.most}`;
  return `⟨${leanText(r.what)}, ${written}⟩`;
}

const leanPlan = (p: Plan): string =>
  `def plan : Plan where
  start := ${leanInt(p.start)} -- ${writeDay(p.start)}
  stop := ${leanInt(p.stop)} -- ${writeDay(p.stop)}
  home := ${leanText(p.home)}
  opening := ${leanInt(p.opening)}
  accounts := ${leanList(leanMoney, p.accounts)}
  floor := ${leanInt(p.floor)}
  bank := ${leanBank(p.bank)}
  costBefore := ${leanRat(p.costBefore)}
  earnedBefore := ${leanRat(p.earnedBefore)}
  taxYear := ${leanTaxYear(p.taxYear)}
  quotes := ${leanList(leanQuote, p.quotes)}
  rules := ${leanList(leanRule, p.rules)}
  tree := ${leanTree("  ", p.tree)}
`;

const leanRange = (r: Range): string => {
  const rate = r.rate.kind === "exchange" ? `.exchange ${leanText(r.rate.currency)}` : `.loan ${r.rate.loan}`;
  return `⟨${rate}, ${leanRat(r.low)}, ${leanRat(r.high)}⟩`;
};

const leanPicks = (picks: Saved["picks"]): string => leanList(([id, n]) => `(${id}, ${n})`, picks);

/* Theorems */

type Words = { key: string; values: Record<string, string> };

/** A theorem of a proof file. `words` names the same sentence in the interface's text files, with what goes in its
 * gaps. */
export type Proved = { name: string; says: string; lean: string; words: Words };

const words = (key: string, values: Record<string, string> = {}): Words => ({ key, values });

/** The kernel works the answer out. */
const byComputing = "by decide +kernel";

/** `not_loan` and `whatever_neverBroke` become `notLoan` and `whateverNeverBroke`. */
const camel = (name: string): string => name.replace(/_(.)/g, (_, c: string) => c.toUpperCase());

/** A theorem that says yes or no to a statement which some check decides exactly. */
function yesOrNo(name: string, says: string, statement: string, iff: string, yes: boolean, said: Words): Proved {
  if (yes) return { name, says, lean: `${statement} :=\n  (${iff}).mp (${byComputing})`, words: said };
  return {
    name: `not_${name}`,
    says: `This is not so: ${says}`,
    lean: `¬ (${statement}) :=\n  fun yes => absurd ((${iff}).mpr yes) (${byComputing})`,
    words: { key: camel(`not_${said.key}`), values: said.values },
  };
}

const trailText = (trail: readonly string[]): string => leanList(leanText, trail);

function allItems(tree: Tree): readonly Item[] {
  if (tree.kind === "stop") return [];
  if (tree.kind === "step") return [...tree.items, ...allItems(tree.next)];
  return tree.ways.flatMap((way) => allItems(way.tree));
}

/** Whether some branch has an overdraft at some time. Without one, the user's own money is all the money that there
 * is. */
const hasOverdraft = (p: Plan): boolean =>
  0n < p.bank.overdraft || allItems(p.tree).some(({ fact }) => fact.kind === "bank" && 0n < fact.bank.overdraft);

/** What the reader of a proof about available money has to know if there is an overdraft. */
const counting = (p: Plan): string => (hasOverdraft(p) ? " What is left of the overdraft counts as money." : "");

/** The words for a sentence that is about available money. */
const countingWords = (p: Plan, key: string): Words => words(key, hasOverdraft(p) ? { counting: "yes" } : {});

/** What can be spent without the overdraft, whatever is chosen or with the right choices. */
function ownProof(name: string, says: string, fn: string, all: boolean, x: bigint): Proved {
  const these = all ? "∀ τ : Picks, τ.Extends settled →" : "∃ τ : Picks, τ.Extends settled ∧";
  return {
    name,
    says,
    lean: `(${these} NeverOverdrawn (plan.spend ${leanInt(x)}) τ) ∧
      ∀ x, (${these} NeverOverdrawn (plan.spend x) τ) → x ≤ ${leanInt(x)} := by
  have same : ${fn} plan settled = ${leanInt(x)} := ${byComputing}
  have proved := ${fn}_spec plan valid settled
  rwa [same] at proved`,
    words: words(camel(name)),
  };
}

const goals: readonly { name: string; goal: Goal; lean: string; says: string }[] = [
  { name: "Safest", goal: "safest", lean: ".safest", says: "No other choices have a better worst case." },
  {
    name: "Richest",
    goal: "richest",
    lean: ".richest",
    says: "No other choices that never go broke have a higher average, wishes included.",
  },
  {
    name: "LeastRisk",
    goal: "least-risk",
    lean: ".leastRisk",
    says: "No other choices have a lower chance of going broke.",
  },
  {
    name: "Freest",
    goal: "freest",
    lean: ".freest",
    says: "No other choices that never go broke need fewer hours of paid work and study.",
  },
];

/** Every loan taken out on one of these branches, by its number, once. */
const loanIds = (branches: readonly Branch[]): number[] =>
  [...new Set(branches.flatMap((b) => b.loans.map(({ loan }) => loan.id)))];

/** The answers when every choice is made. */
function settledProofs(saved: Saved, shape: Shape): Proved[] {
  const { plan: p, wishes } = saved;
  const picks = picksOf(settledOf(saved));
  const branches = branchesOf(shape, picks);
  const weeks = weeksIn(p);
  const failed = branches.find(isBroke);
  const short = failed?.firstShort;
  const safe = leanInt(leastOf(shape, picks, spareOn(false)));
  const worst = leanInt(leastOf(shape, picks, finalOn));
  const chance = leanRat(chanceBroke(shape, picks));
  const average = leanRat(averageFinal(shape, picks));
  const all: Proved[] = [
    yesOrNo(
      "neverBroke",
      "Money stays at or above the floor on every day of every branch." + counting(p),
      "NeverBroke plan picks",
      "checkNeverBroke_iff plan picks",
      failed === undefined,
      countingWords(p, "neverBroke"),
    ),
  ];
  if (failed && short) {
    const day = leanInt(short.day);
    const missing = leanInt(short.short);
    all.push({
      name: "broke_on_a_branch",
      says: `One branch is below the floor on ${writeDay(short.day)}, by exactly this much.`,
      lean: `∃ b ∈ plan.branches picks, b.trail = ${trailText(failed.path.trail)} ∧
      plan.start ≤ ${day} ∧ ${day} ≤ plan.stop ∧
      b.low ${day} = plan.floor - ${missing} ∧ 0 < (${missing} : Cents) :=
  broke_on (${byComputing})`,
      words: words("brokeOnABranch", { day: writeDay(short.day) }),
    });
  }
  all.push(
    {
      name: "safeToSpend",
      says: "This much can be taken out on the first day, and no more. Below zero, it is missing." + counting(p),
      lean: `NeverBroke (plan.spend ${safe}) picks ∧
      ∀ x, NeverBroke (plan.spend x) picks → x ≤ ${safe} := by
  have same : safe plan picks = ${safe} := ${byComputing}
  have proved := safe_spec plan valid picks
  rwa [same] at proved`,
      words: countingWords(p, "safeToSpend"),
    },
    {
      name: "worstCase",
      says: "Some branch ends with this final money, and none with less.",
      lean: `(∃ b ∈ plan.branches picks, b.final = ${worst}) ∧
      ∀ b ∈ plan.branches picks, ${worst} ≤ b.final := by
  have same : worst plan picks = ${worst} := ${byComputing}
  have proved := worst_spec plan valid picks
  rwa [same] at proved`,
      words: words("worstCase"),
    },
    {
      name: "chanceOfGoingBroke",
      says: "The exact chance of going broke.",
      lean: `trueChanceBroke plan picks = ${chance} := by
  have same : chanceBroke plan picks = ${chance} := ${byComputing}
  rwa [chanceBroke_eq] at same`,
      words: words("chanceOfGoingBroke"),
    },
    {
      name: "averageFinalMoney",
      says: "The exact average of final money, weighted by chance.",
      lean: `trueAverage plan picks = ${average} := by
  have same : average plan picks = ${average} := ${byComputing}
  rwa [average_eq plan valid] at same`,
      words: words("averageFinalMoney"),
    },
  );
  if (hasOverdraft(p)) {
    all.push(
      ownProof(
        "safeWithoutOverdraft",
        "This much can be taken out on the first day without ever using the overdraft, and no more.",
        "safeOwnAlways",
        true,
        search(shape, "worst", settledOf(saved), spareOn(true)).value,
      ),
    );
  }
  for (const id of loanIds(branches)) {
    const taken = branches.flatMap((b) =>
      b.loans.filter(({ loan }) => loan.id === id).map(({ loan }) => ({ b, loan })),
    );
    const totals = [...new Set(taken.map(({ b, loan }) => totalPaid(loan, b.rows(loan))))];
    const loan = { loan: String(id) };
    all.push(
      yesOrNo(
        `loan${id}_paidInPlan`,
        "Every payment of this loan inside the plan is made on its day.",
        `PaidInPlan plan picks ${id}`,
        `paidInPlan_iff plan picks ${id}`,
        paidInPlan(branches, id),
        words("loanPaidInPlan", loan),
      ),
      yesOrNo(
        `loan${id}_clears`,
        "Nothing is left of this loan if every payment is made.",
        `Clears plan picks ${id}`,
        `clears_iff plan picks ${id}`,
        clears(branches, id),
        words("loanClears", loan),
      ),
    );
    // A debt that exists already has no cost of its own to speak of.
    const owed = taken.some(({ loan: l }) => l.amount === l.setUpFee);
    if (totals.length === 1 && !owed) {
      all.push({
        name: `loan${id}_cost`,
        says: "Everything that this loan costs, fees included.",
        lean: `∀ b ∈ plan.branches picks, ∀ l ∈ b.loans, l.id = ${id} →
      l.totalPaid (b.rows l) = ${totals[0]} :=
  ${byComputing}`,
        words: words("loanCost", loan),
      });
    }
  }
  if (p.rules.length > 0) {
    const breaking = branches.find((b) => b.breaks(weeks) !== null);
    all.push(
      yesOrNo(
        "mustHaves",
        "Every must-have and rule holds in every week of every branch.",
        "RulesHold plan picks",
        "checkRules_iff plan picks",
        breaking === undefined,
        words("mustHaves"),
      ),
    );
    const broken = breaking?.breaks(weeks);
    if (breaking && broken) {
      const week = `⟨${leanInt(broken.week.first)}, ${leanInt(broken.week.last)}⟩`;
      const rule = leanRule(broken.rule);
      all.push({
        name: "broken_in_a_week",
        says: `One branch breaks a rule in the week from ${writeDay(broken.week.first)}.`,
        lean: `∃ b ∈ plan.branches picks, b.trail = ${trailText(breaking.path.trail)} ∧
      ${week} ∈ plan.weeks ∧ ${rule} ∈ plan.rules ∧
      ¬ Rule.Holds ${rule} b ${week} :=
  broken_in (${byComputing})`,
        words: words("brokenInAWeek", { day: writeDay(broken.week.first) }),
      });
    }
  }
  if (choicesOf(p.tree).length === 0) return all;
  for (const { name, goal, lean, says } of goals) {
    const score = scoreOf(goal, p, shape, wishes, picks);
    if (score === null) continue;
    const top = topScore(goal, p, shape, wishes, new Map());
    if (top === null || !equal(top, score)) continue;
    const x = leanRat(score);
    all.push({
      name: `best${name}`,
      says,
      lean: `Goal.Allowed ${lean} plan picks ∧ Goal.score ${lean} plan wishes picks = ${x} ∧
      ∀ others : Picks, Goal.Allowed ${lean} plan others →
        Goal.score ${lean} plan wishes others ≤ ${x} :=
  best_of ${lean} plan valid wishes picks ${x} (${byComputing})
    (${byComputing})`,
      words: words(`best${name}`),
    });
  }
  return all;
}

/** The answers when some choices are open. */
function openProofs(saved: Saved, shape: Shape): Proved[] {
  const p = saved.plan;
  const settled = settledOf(saved);
  const whatever = searchAll(p, shape, settled, "worst");
  const right = searchAll(p, shape, settled, "right");
  const amount = (
    name: string,
    says: string,
    statement: string,
    theorem: string,
    fn: string,
    x: bigint,
    said: Words,
  ): Proved => ({
    name,
    says,
    lean: `${statement} := by
  have same : ${fn} plan settled = ${leanInt(x)} := ${byComputing}
  have proved := ${theorem} plan valid settled
  rwa [same] at proved`,
    words: said,
  });
  const all = "∀ τ : Picks, τ.Extends settled →";
  const some = "∃ τ : Picks, τ.Extends settled ∧";
  const safeAlways = whatever.safe.value;
  const safeRight = right.safe.value;
  const found: Proved[] = [
    yesOrNo(
      "whatever_neverBroke",
      "Whatever is chosen, the plan never goes broke." + counting(p),
      `${all} NeverBroke plan τ`,
      "always_iff plan valid settled",
      safeAlways >= 0n,
      countingWords(p, "whateverNeverBroke"),
    ),
    yesOrNo(
      "right_neverBroke",
      "With the right choices, the plan never goes broke." + counting(p),
      `${some} NeverBroke plan τ`,
      "withRightChoices_iff plan valid settled",
      safeRight >= 0n,
      countingWords(p, "rightNeverBroke"),
    ),
    amount(
      "whatever_safeToSpend",
      "What can be taken out on the first day, whatever is chosen." + counting(p),
      `(${all} NeverBroke (plan.spend ${leanInt(safeAlways)}) τ) ∧
      ∀ x, (${all} NeverBroke (plan.spend x) τ) → x ≤ ${leanInt(safeAlways)}`,
      "safeAlways_spec",
      "safeAlways",
      safeAlways,
      countingWords(p, "whateverSafeToSpend"),
    ),
    amount(
      "right_safeToSpend",
      "What can be taken out on the first day, with the right choices." + counting(p),
      `(${some} NeverBroke (plan.spend ${leanInt(safeRight)}) τ) ∧
      ∀ x, (${some} NeverBroke (plan.spend x) τ) → x ≤ ${leanInt(safeRight)}`,
      "safeRight_spec",
      "safeRight",
      safeRight,
      countingWords(p, "rightSafeToSpend"),
    ),
  ];
  if (hasOverdraft(p)) {
    found.push(
      ownProof(
        "whatever_safeWithoutOverdraft",
        "What can be taken out on the first day without ever using the overdraft, whatever is chosen.",
        "safeOwnAlways",
        true,
        whatever.safeOwn,
      ),
      ownProof(
        "right_safeWithoutOverdraft",
        "What can be taken out on the first day without ever using the overdraft, with the right choices.",
        "safeOwnRight",
        false,
        right.safeOwn,
      ),
    );
  }
  found.push(
    amount(
      "whatever_worstCase",
      "The lowest final money, whatever is chosen.",
      `(${some} ∃ b ∈ plan.branches τ, b.final = ${leanInt(whatever.worst)}) ∧
      ${all} ∀ b ∈ plan.branches τ, ${leanInt(whatever.worst)} ≤ b.final`,
      "worstAlways_spec",
      "worstAlways",
      whatever.worst,
      words("whateverWorstCase"),
    ),
    amount(
      "right_worstCase",
      "The lowest final money, with the right choices.",
      `(${some} ∀ b ∈ plan.branches τ, ${leanInt(right.worst)} ≤ b.final) ∧
      ${all} ∃ b ∈ plan.branches τ, b.final ≤ ${leanInt(right.worst)}`,
      "worstRight_spec",
      "worstRight",
      right.worst,
      words("rightWorstCase"),
    ),
  );
  if (p.rules.length > 0) {
    found.push(
      yesOrNo(
        "whatever_mustHaves",
        "Whatever is chosen, every must-have and rule holds.",
        `${all} RulesHold plan τ`,
        "rulesAlways_iff plan valid settled",
        whatever.rules,
        words("whateverMustHaves"),
      ),
      yesOrNo(
        "right_mustHaves",
        "With the right choices, every must-have and rule holds.",
        `${some} RulesHold plan τ`,
        "rulesRight_iff plan valid settled",
        right.rules,
        words("rightMustHaves"),
      ),
    );
  }
  return found;
}

/** The answer about ranges of rates, unless it is too close to tell. Lean's kernel is slow, so this says a little less
 * than the screen: the amount at the end is not narrowed down to the last cent. */
function rangeProofs(saved: Saved): Proved[] {
  const { plan: p, ranges } = saved;
  if (ranges.length === 0) return [];
  const settled = settledOf(saved);
  // The kernel needs most of its time for the instalments of long loans, so it gets fewer cuts then.
  const payments = openPaths(p, settled)
    .flatMap((q) => q.items)
    .reduce((all, { fact }) => (fact.kind === "loan" ? all + fact.loan.payments : all), 0);
  // Stops at the first number of cuts that is enough.
  for (const cuts of payments < 300 ? [16, 64, 256] : [0, 4, 16]) {
    const least = surelyWithin(p, ranges, settled, cuts);
    if (!sureWithin(p, ranges, settled, least, cuts)) continue;
    const amount = formatAmount(decimalsOf(p.home) ?? 2, least);
    return [
      {
        name: "anyRateInTheRanges",
        says:
          "At every rate in the ranges, the plan never goes broke, keeps every rule and ends " +
          `with at least ${amount}.`,
        lean: `∀ rates, Inside ranges rates → ∀ τ : Picks, τ.Extends settled →
      Holds (plan.at ranges rates) τ ${leanInt(least)} :=
  sureWithin_spec plan valid ranges (${byComputing}) settled ${leanInt(least)} ${cuts}
    (${byComputing})`,
        words: words("anyRateInTheRanges", { amount }),
      },
    ];
  }
  const seen = lookAtAll(p, ranges, settled);
  const least = surely(seen);
  const verdict = rangeVerdict(p, ranges, settled, least, seen);
  if (verdict.answer !== "no") return [];
  const rates = leanList(leanRat, verdict.rates);
  return [
    {
      name: "failsInTheRanges",
      says: "At these rates, which lie in the ranges, the plan goes broke or breaks a rule.",
      lean: `Inside ranges ${rates} ∧ ∃ τ : Picks, τ.Extends settled ∧
      ¬ Holds (plan.at ranges ${rates}) τ ${leanInt(least)} :=
  failsAt_spec plan ranges settled ${leanInt(least)} ${rates}
    (${byComputing})`,
      words: words("failsInTheRanges"),
    },
  ];
}

const isOpen = (saved: Saved, shape: Shape): boolean => openChoices(shape, settledOf(saved)).length > 0;

/** Everything that the original proves about a saved plan. */
export function originalProofs(saved: Saved, shape: Shape): Proved[] {
  const answers = isOpen(saved, shape) ? openProofs(saved, shape) : settledProofs(saved, shape);
  return [...answers, ...rangeProofs(saved)];
}

/* The file */

const written = (x: Proved): string => `/-- ${x.says} -/\ntheorem ${x.name} :\n    ${x.lean}\n`;

/** The plan and what the theorems are about, ending with the proof that the plan is valid. */
const definitions = (s: Saved): string =>
  `def text (characters : List Nat) : String := String.ofList (characters.map Char.ofNat)

${leanPlan(s.plan)}
/-- The choices that are made. -/
def settled : Settled := fun id => (${leanPicks(s.picks)} : List (Nat × Nat)).lookup id

/-- The same, when none is left open. -/
def picks : Picks := fun id => (settled id).getD 0

def wishes : List Wish := ${leanList((w) => `⟨${leanRule(w.rule)}, ${w.worth}⟩`, s.wishes)}

def ranges : List Range := ${leanList(leanRange, s.ranges)}

/-- The dates are in order, the weights are positive, and so on. -/
theorem valid : plan.valid := ${byComputing}
`;

const axiomsOf = (names: readonly string[]): string =>
  ["valid", ...names].map((name) => `open Rainproof.ProofFile in\n#print axioms ${name}\n`).join("");

/** The original's proof file for a saved plan. */
export function originalFile(saved: Saved, shape: Shape): string {
  const proofs = originalProofs(saved, shape);
  return `import Rainproof

/-!
# A proof about one plan

Rainproof wrote this file. It holds a plan as data and one theorem for each answer about it. Lean
checks each theorem in its kernel, so nobody has to trust the program that wrote it.

What is not proved: that the numbers are true, that life follows the plan, and that this is the plan
that you meant. Compare the numbers below with yours. Amounts are in the smallest unit of their
currency, dates are days since the first of January 1970, and names are written as numbers, one for
each character. What the words in the theorems mean is in \`Rainproof/Semantics.lean\`.

Lean can run code while it checks a file. If you did not make this file yourself, check it only with
\`scripts/check-proof.sh\`, which refuses a file with any word that Rainproof does not write.
-/

set_option maxRecDepth 100000

namespace Rainproof.ProofFile

${definitions(saved)}
${proofs.map(written).join("\n")}
end Rainproof.ProofFile

${axiomsOf(proofs.map((x) => x.name))}`;
}

/* The same answers in the lative logic */

/** A yes or no about what is proved, whatever is chosen. */
function proves(name: string, says: string, statement: string, lemma: string, yes: boolean, said: Words): Proved {
  if (yes) return { name, says, lean: `${statement} :=\n  (${lemma}).mp (${byComputing})`, words: said };
  return {
    name: `not_${name}`,
    says,
    lean: `¬ ${statement} :=\n  fun proved => absurd ((${lemma}).mpr proved) (${byComputing})`,
    words: said,
  };
}

/** The same with the right choices. Then a yes says that a risk is not proved. */
function cannotRefute(name: string, says: string, statement: string, lemma: string, yes: boolean, said: Words): Proved {
  if (yes) return { name, says, lean: `¬ ${statement} :=\n  (${lemma}).mp (${byComputing})`, words: said };
  return {
    name: `not_${name}`,
    says,
    lean: `${statement} :=
  Classical.byContradiction fun no => absurd ((${lemma}).mpr no) (${byComputing})`,
    words: said,
  };
}

/** The amounts for which a sentence is proved, or not, end at the one that the program shows. */
function upTo(name: string, says: string, statement: string, fn: string, x: bigint, said: Words): Proved {
  return {
    name,
    says,
    lean: `${statement} := by
  have same : ${fn} plan settled = ${leanInt(x)} := ${byComputing}
  exact fun x => same ▸ ${fn}_proved plan valid settled x`,
    words: said,
  };
}

/** An average that is proved to be exactly this. */
function exactly(name: string, says: string, what: string, fn: string, q: Rational, said: Words): Proved {
  const x = leanRat(q);
  return {
    name,
    says,
    lean: `plan.Proved picks.settled 0 (.average ${what} ${x} ${x} plan.term) := by
  have same : ${fn} plan picks = ${x} := ${byComputing}
  exact (${fn}_proved plan valid picks ${x} ${x}).mpr (same ▸ ⟨Rat.le_refl, Rat.le_refl⟩)`,
    words: said,
  };
}

const prefix = "The logic of the plan proves that";
const unproved = "The logic of the plan does not prove that";

/** The theorems of the lative logic of the plan. */
function lativeProofs(saved: Saved, shape: Shape): Proved[] {
  const p = saved.plan;
  const settled = settledOf(saved);
  const open = isOpen(saved, shape);
  const whatever = searchAll(p, shape, settled, "worst");
  const right = searchAll(p, shape, settled, "right");
  const sentence = (mode: Mode, claim: string) =>
    `plan.Proved settled 0 (.${mode === "right" ? "risk" : "sure"} ${claim} plan.term)`;
  /** The key of a sentence for a yes, or the one for a no. */
  const keyed = (yes: boolean, key: string) => (yes ? key : camel(`not_${key}`));
  const found: Proved[] = [];

  const never = whatever.safe.value >= 0n;
  found.push(
    proves(
      "lative_whatever_neverBroke",
      `${never ? prefix : unproved} it never goes broke, whatever is chosen.` + counting(p),
      sentence("worst", ".neverBroke"),
      "always_proved plan valid settled",
      never,
      countingWords(p, keyed(never, "lativeWhateverNeverBroke")),
    ),
  );
  if (open) {
    const can = right.safe.value >= 0n;
    found.push(
      cannotRefute(
        "lative_right_neverBroke",
        (can
          ? `${unproved} it may go broke, whatever is chosen. So with the right choices it never does.`
          : `${prefix} it may go broke, whatever is chosen.`) + counting(p),
        sentence("right", ".neverBroke"),
        "withRightChoices_proved plan valid settled",
        can,
        countingWords(p, keyed(can, "lativeRightNeverBroke")),
      ),
    );
  }
  found.push(
    upTo(
      "lative_whatever_safeToSpend",
      `${prefix} it never goes broke, whatever is chosen, after spending any amount up to this one today, and after no ` +
        `higher one.` +
        counting(p),
      `∀ x, x ≤ ${leanInt(whatever.safe.value)} ↔ plan.Proved settled x (.sure .neverBroke plan.term)`,
      "safeAlways",
      whatever.safe.value,
      countingWords(p, "lativeWhateverSafeToSpend"),
    ),
  );
  if (open) {
    found.push(
      upTo(
        "lative_right_safeToSpend",
        `${unproved} it may go broke, whatever is chosen, after spending any amount up to this one today. After a ` +
          `higher one, it does.` +
          counting(p),
        `∀ x, x ≤ ${leanInt(right.safe.value)} ↔ ¬ plan.Proved settled x (.risk .neverBroke plan.term)`,
        "safeRight",
        right.safe.value,
        countingWords(p, "lativeRightSafeToSpend"),
      ),
    );
  }
  found.push(
    upTo(
      "lative_whatever_worstCase",
      `${prefix} it ends with at least this amount, whatever is chosen. It proves this for no higher amount.`,
      `∀ least, least ≤ ${leanInt(whatever.worst)} ↔ ${sentence("worst", "(.endsWith least)")}`,
      "worstAlways",
      whatever.worst,
      words("lativeWhateverWorstCase"),
    ),
  );
  if (open) {
    found.push(
      upTo(
        "lative_right_worstCase",
        `${unproved} it may end with less than this amount, whatever is chosen. For any higher amount, it does.`,
        `∀ least, least ≤ ${leanInt(right.worst)} ↔ ¬ ${sentence("right", "(.endsWith least)")}`,
        "worstRight",
        right.worst,
        words("lativeRightWorstCase"),
      ),
    );
  }
  if (p.rules.length > 0) {
    found.push(
      proves(
        "lative_whatever_mustHaves",
        `${whatever.rules ? prefix : unproved} every must-have and rule holds, whatever is chosen.`,
        sentence("worst", "(.keeps plan.rules)"),
        "rulesAlways_proved plan valid settled",
        whatever.rules,
        words(keyed(whatever.rules, "lativeWhateverMustHaves")),
      ),
    );
    if (open) {
      found.push(
        cannotRefute(
          "lative_right_mustHaves",
          right.rules
            ? `${unproved} a must-have or rule may break, whatever is chosen. So with the right choices none does.`
            : `${prefix} a must-have or rule may break, whatever is chosen.`,
          sentence("right", "(.keeps plan.rules)"),
          "rulesRight_proved plan valid settled",
          right.rules,
          words(keyed(right.rules, "lativeRightMustHaves")),
        ),
      );
    }
  }
  if (open) return found;

  const picks = picksOf(settled);
  const branches = branchesOf(shape, picks);
  found.push(
    exactly(
      "lative_chance",
      "The logic of the plan proves the exact chance of going broke.",
      "(.fails .neverBroke)",
      "chanceBroke",
      chanceBroke(shape, picks),
      words("lativeChance"),
    ),
    exactly(
      "lative_average",
      "The logic of the plan proves the exact average of final money.",
      ".final",
      "average",
      averageFinal(shape, picks),
      words("lativeAverage"),
    ),
  );
  for (const id of loanIds(branches)) {
    const loan = { loan: String(id) };
    const paid = paidInPlan(branches, id);
    const cleared = clears(branches, id);
    found.push(
      proves(
        `lative_loan${id}_paidInPlan`,
        `${paid ? prefix : unproved} every payment of loan ${id} inside the plan is made on its day.`,
        `plan.Proved picks.settled 0 (.sure (.paid ${id}) plan.term)`,
        `paidInPlan_proved plan valid picks ${id}`,
        paid,
        words(keyed(paid, "lativeLoanPaidInPlan"), loan),
      ),
      proves(
        `lative_loan${id}_clears`,
        `${cleared ? prefix : unproved} nothing is left of loan ${id} if every payment is made.`,
        `plan.Proved picks.settled 0 (.sure (.clears ${id}) plan.term)`,
        `clears_proved plan valid picks ${id}`,
        cleared,
        words(keyed(cleared, "lativeLoanClears"), loan),
      ),
    );
  }
  return found;
}

/* Best policies while choices are open */

const mayBreak = "No way to choose keeps every must-have, and the logic of the plan proves that one may break.";
const mayFail =
  "No way to choose keeps every must-have and never goes broke, and the logic of the plan proves that one of these " +
  "may fail.";

/** What is said of the best policy for a goal, and that there is none. */
const policySays: Record<Goal, { best: string; none: string }> = {
  safest: { best: "No other way to choose has a better worst case.", none: mayBreak },
  richest: {
    best: "No other way to choose that never goes broke has a higher average, wishes included.",
    none: mayFail,
  },
  "least-risk": { best: "No other way to choose has a lower chance of going broke.", none: mayBreak },
  freest: {
    best: "No other way to choose that never goes broke needs fewer hours of paid work and study.",
    none: mayFail,
  },
};

/** A best policy for each goal, or that there is none. `before` is the definition that a theorem needs. */
function policyProofs(saved: Saved, shape: Shape): (Proved & { before: string })[] {
  const { plan: p, wishes } = saved;
  const settled = settledOf(saved);
  return goals.map(({ name, goal, lean }) => {
    const policy = `${name[0]!.toLowerCase()}${name.slice(1)}Policy`;
    const picks = bestFor(goal, p, shape, wishes, settled);
    const score = topScore(goal, p, shape, wishes, settled);
    if (!picks || !score) {
      return {
        before: "",
        name: `no_${policy}`,
        says: policySays[goal].none,
        lean: `(∀ others : Picks, others.Extends settled → ¬ Goal.Allowed ${lean} plan others) ∧
      plan.Proved settled 0 (.risk (Goal.claim ${lean} plan) plan.term) :=
  none_from ${lean} plan valid wishes settled (${byComputing})`,
        words: words(`no${name}Policy`),
      };
    }
    const all = new Map(saved.picks);
    for (const { choice, option } of reachedPicks(shape, picks)) all.set(choice, option);
    const listed = leanPicks([...all].sort(([a], [b]) => a - b));
    const x = leanRat(score);
    return {
      before: `def ${policy} : Picks := fun id => ((${listed} : List (Nat × Nat)).lookup id).getD 0\n\n`,
      name: `${policy}_best`,
      says: policySays[goal].best,
      lean: `${policy}.Extends settled ∧ Goal.Allowed ${lean} plan ${policy} ∧
      Goal.score ${lean} plan wishes ${policy} = ${x} ∧
      ∀ others : Picks, others.Extends settled → Goal.Allowed ${lean} plan others →
        Goal.score ${lean} plan wishes others ≤ ${x} :=
  best_from ${lean} plan valid wishes settled ${policy} ${x}
    (listed_extends ${leanPicks(saved.picks)} ${listed} (by decide)) (${byComputing}) (${byComputing})`,
      words: words(policy),
    };
  });
}

/* The page's file */

/** UTF-8 bytes as base64. The text is turned into characters a part at a time, because a function takes only so many
 * arguments. */
function base64(text: string): string {
  const bytes = new TextEncoder().encode(text);
  let binary = "";
  for (let at = 0; at < bytes.length; at += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(at, at + 0x8000));
  }
  return btoa(binary);
}

/** A part of the file: the original's theorems, the same answers in the logic, or the best policies. */
export type Part = "answers" | "logic" | "policies";

/** What is said before the best policies. There are none once every choice is made. */
const aboutPolicies = `/-! ## Best policies of the decision process

The plan is a Markov decision process, and \`Picks\` are its policies. Each theorem names a policy that keeps the choices
that are made, and says that no other policy that does so is better for the goal. Only policies that keep every must-have
count. -/`;

/** The page's part of the file, and its theorems in order. */
function page(saved: Saved, shape: Shape): { text: string; all: (Proved & { part: Part })[] } {
  const proofs = originalProofs(saved, shape);
  const lative = lativeProofs(saved, shape);
  const policies = isOpen(saved, shape) ? policyProofs(saved, shape) : [];
  const best = policies.length > 0 ? `${aboutPolicies}\n\n${policies.map((x) => x.before + written(x)).join("\n")}\n` : "";
  const text = `/-!
# A proof about one plan

The page of Rainproof wrote this part of the file. It holds a plan as data and one theorem for each answer about it.
Lean checks each theorem in its kernel, so nobody has to trust the page that wrote it.

What is not proved: that the numbers are true, that life follows the plan, and that this is the plan that you meant.
Compare the numbers below with yours. Amounts are in the smallest unit of their currency, dates are days since the first
of January 1970, and names are written as numbers, one for each character. What the words in the theorems mean is in the
part \`Rainproof/Semantics.lean\` of this file.

Lean can run code while it checks a file. If somebody else sent you this one, open it in the page first. The page makes
the file again from the plan in its last line, and tells you whether the two are the same.
-/

set_option maxRecDepth 100000

namespace Rainproof.ProofFile

${definitions(saved)}
${proofs.map(written).join("\n")}
/-! ## The same answers in the lative logic of the plan

\`plan.Proved settled x φ\` says that the rules of proof give the sentence \`φ\` about the plan, after \`x\` was spent \
today.
What holds whatever the user chooses is what is proved. What the user can reach with the right choices is what cannot be
proved to fail. -/

${lative.map(written).join("\n")}
${best}end Rainproof.ProofFile

/-! ## The answers once more, worked out by Lean on this computer -/

open Rainproof.ProofFile in
#eval Rainproof.Page.report plan settled wishes

/-! ## The axioms behind each theorem

Only \`propext\`, \`Classical.choice\` and \`Quot.sound\` may appear. -/

${axiomsOf([...proofs, ...lative, ...policies].map((x) => x.name))}
-- rainproof-plan ${base64(writeSaved(saved))}
`;
  const inPart = (part: Part, theorems: readonly Proved[]) => theorems.map((x) => ({ ...x, part }));
  return { text, all: [...inPart("answers", proofs), ...inPart("logic", lative), ...inPart("policies", policies)] };
}

/** What follows the core of Rainproof in the file that is downloaded. */
export function planPart(saved: Saved, shape: Shape): string {
  return page(saved, shape).text;
}

/** The answer to the question `proof`. */
export function proofAnswer(
  saved: Saved,
  shape: Shape,
  alike: Alike,
): { file: string | null; proved: (Pick<Proved, "name" | "says" | "words"> & { part: Part })[] } {
  // The theorems of a proof file are about a user who can tell all open choices apart.
  if (alike.tied.length > 0) return { file: null, proved: [] };
  const { text, all } = page(saved, shape);
  return { file: text, proved: all.map(({ name, says, words, part }) => ({ name, says, words, part })) };
}
