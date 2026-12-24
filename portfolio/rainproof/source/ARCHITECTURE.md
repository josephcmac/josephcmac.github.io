# Rainproof as a page: architecture

Rainproof plans money and life as a tree of decisions, and Lean 4 proves what the plan guarantees. The original is a
program: a server written in Lean, and a page in the browser that asks it questions. This folder makes a version of it
that is **only a page**. There is no server. The answers are worked out in the visitor's browser by a TypeScript port of
the Lean definitions, and the visitor's own computer proves them: the page writes one self-contained Lean file with the
plan, the whole core of Rainproof and a theorem for each answer.

## The parts

```
assets/css/style.css        the look of the whole site, with its colours and typefaces
assets/css/project.css      the explanations under a project, on every project page
portfolio/
  rainproof/
    index.html              the page, in English; index.pt.html, index.fr.html and so on are its translations
    app.js  app.css         the interface, built from source/interface
    engine.js               the engine, built from source/engine
    lean/                   what is downloaded: the core, a ready-made example, and the core as a script
    source/                 everything that the files above are built from
      engine/               the answers, in TypeScript
      interface/            the page's interface, in React
      lean/                 the lemmas that the page adds to Rainproof's core
      tests/                the engine against the original Lean program, and the page in a browser
      tools/                joins Rainproof's Lean files into one, and builds everything
```

`app.js`, `engine.js` and `app.css` are committed, like the other compiled scripts of this site, so that the site needs
no build step and works without a connection, and also when `index.html` is opened from the disk.

## Rules

1. **No backend.** Nothing that a visitor types leaves the browser. Plans are kept in `localStorage`.
2. **No floating point.** An amount is a `bigint` in the smallest unit of its currency, a rate or a chance is an exact
   fraction of two of them, and in a document both are text. A `number` only counts days, places in a list or payments.
3. **The same answers as the original.** The engine takes the same document and gives the same answer, field by field,
   as the original's `/api/...`. The tests put random plans to both.
4. **Say what is not proved.** The engine is tested and not proved. The Lean file is what proves an answer.
5. The interface keeps plain words. Only the screen *Mathematics* speaks of processes, policies and sentences.
6. British English and the nine other languages of the site. Hebrew and Arabic are written from right to left, but the
   tree and the charts run from left to right in every language.
7. One style sheet for the site. Pages of projects use its variables and classes, and add only what they need. In
   `interface/style.css`, green and red mean only that the money lasts or that it may run out, and corners are round only
   where the shape has a meaning: a choice is a pill, and an event is a circle.

## The engine

It is one classic script. As a Web Worker it answers messages. Where workers are not allowed, as for a page opened from
the disk, the same script is loaded into the page and answers there.

| Module | What it does | Lean original |
|---|---|---|
| `rational.ts` | exact fractions, rounding | `Money.lean` |
| `calendar.ts` | day numbers, months, weeks | `Calendar.lean` |
| `bank.ts`, `loan.ts` | currencies, overdraft, interest, tax bands, instalments | `Money.lean`, `Bank.lean`, `Loan.lean` |
| `tree.ts`, `saved.ts` | the plan and its tree, and what is kept with it: picks, wishes, ranges, alike choices | `Tree.lean`, `File/Read.lean` |
| `branch.ts` | one branch, day by day and week by week | `Semantics.lean`, `Check/Timeline.lean`, `Check/Chart.lean` |
| `search.ts` | the whole tree once: backward induction | `Check/Search.lean`, `Check/Best.lean` |
| `checks.ts` | the checks, with choices made or open | `Check/Checks.lean`, `App/Api.lean` |
| `alike.ts` | choices that look alike | `Looks.lean`, `Check/Alike.lean`, `App/Alike.lean` |
| `compare.ts` | the best way to choose for each goal, and with a limit on risk | `Goals.lean`, `Check/Best.lean`, `App/Compare.lean` |
| `text.ts`, `document.ts`, `read.ts`, `write.ts` | amounts, rates, dates and plans as text | `File/*.lean` |
| `places.ts` | where an item stands in the tree, and the way to it | `Check/Fixes.lean` |
| `picture.ts` | the marks on the tree, the chart and its random runs, "Show me" | `App/Picture.lean` |
| `fixes.ts` | changes that keep a plan from going broke | `Check/Fixes.lean` |
| `ranges.ts` | every rate in a range | `Ranges.lean`, `Check/Ranges.lean`, `App/Rates.lean` |
| `dates.ts`, `month.ts`, `reference.ts` | dates, going on from today, reference rates | `App/Dates.lean`, `App/Month.lean`, `App/Reference.lean` |
| `lative.ts` | the lative logic of a plan | `Lative/*.lean` |
| `mdp.ts` | the plan as a Markov decision process | `eval/storm.py` |
| `mathematics.ts` | what the screen *Mathematics* shows: the process, the logic, the file for Storm, and what an open part has to promise | none |
| `proof-file.ts` | the Lean file for a plan | `App/ProofFile.lean` |
| `answer.ts` | which module answers which question | `App/Api.lean` |
| `engine.ts` | the script itself: messages in, answers out | `App/Server.lean` |

`answer(question, body)` in `answer.ts` is the only way in. `question` is the last part of the original's address
(`check`, `show`, `line`, `range`, `compare`, `dates`, `month`, `proof`, `rates`), and `body` is the text of the document
that the original's page would have sent. `mathematics`, `model` and `open` are new, and `complete` says whether a plan
has everything that it needs. The answer is `{ ok: true, answer }` or `{ ok: false, problem: { code, place, found } }`.

## The interface

`App.tsx` holds the plan, asks the engine a moment after each change, and shows one screen. `plan.ts` has every change that
can be made to a plan, without a browser. These parts make it easier to use, and each has a rule that must stay true:

| Module | What it does | What must stay true |
|---|---|---|
| `quick.ts`, `Quick.tsx` | four questions that make a first plan | a bill or an answer without its amount is asked for, never dropped |
| `Tree.tsx`, `Outline.tsx`, `treeFacts.ts` | the plan as a drawing or as a list | both say the same, part by part. The list comes first up to 64rem |
| `Sheet.tsx`, `narrow.ts` | the form as a sheet at the bottom of a phone or a tablet | the page behind does not move, and "Done" stays in sight |
| `Verdict.tsx` | the headline, what to do next, and the same headline beside the form | an answer about another plan, or about an older one, is never shown as if it were new |
| `Trouble.tsx` | "Show me": the branch that goes wrong, and what would help | |
| `mistakes.ts` | what is missing or wrong, and where | an empty field is not a mistake: it is reported once the person has left it |
| `numbers.ts` | amounts as people write them: `1.100,50`, `1 100,50`, `€1100` | an amount that can be read in two ways is explained and not guessed |

A bill or money in repeats every month to the end of the plan unless the form says once. When the end of the plan moves, the
repeats that ended with it move too: otherwise a longer plan would have months without rent.

All words are in `text.<language>.json`, with the same keys in each. `node tools/words.mjs` adds a new English text to the
other nine, marked `⟦en⟧`, and `--check` fails while a mark is left.

## Markov decision process

A plan is a finite Markov decision process whose graph is a tree. A choice is a state with one action for each option.
An event is a state in which chance moves, in proportion to the weights. The end of a branch is absorbing, and its
reward is final money. A state also remembers the way to it, because the balance depends on everything that has
happened. The picks at the choices are a policy.

* The chance of running out and the average final money are the reachability probability and the expected reward of the
  policy.
* "Let Rainproof choose" finds a best policy by backward induction (`bestOf` in `search.ts`). Four goals: the best worst
  case, the highest average without ever running out, the most free time, and the lowest chance of running out.
* Choices that look alike make the process partially observable. The user then picks once for a whole group.
* `mdp.ts` writes the process out state by state, solves it again by value iteration without using `search.ts`, and
  exports it in the PRISM language, so that a model checker such as Storm can check it on the visitor's computer.

## Lative logic

Every plan has a logic `(Sign, C, Θ, D, Sen, Mod, Φ, L, ⊢, ⊨)`, in the sense of P. Eklund, U. Höhle and J. Kortelainen.
Rainproof defines it in `Rainproof/Lative/` and proves its laws, its soundness and its completeness. Terms come first: a
tree is a term over the operators *stop, step, choice, event, nil, cons*, and an open end is a variable. Sentences are
about terms and never inside them. A truth value is the set of amounts that can be spent today so that the sentence
stays true.

* "Whatever you choose" means that the claim is **proved**. "With the right choices" means that **its failure is not
  proved**. "Safe to spend" is how far the truth value of "the money never runs out" reaches.
* `lative.ts` builds the term of a plan, evaluates sentences by the rules of proof, and gives their truth values without
  using `checks.ts`. The tests compare the two, because Lean proves that they agree.
* A part of a plan can be left open. `needs` then lists what has to be promised about the open end.

## What the Lean file has

One file, checked with `lean +leanprover/lean4:v4.37.1 FILE.lean` and nothing else:

1. how to check it, and the licence;
2. Rainproof's core, joined from its files and otherwise unchanged. Every theorem that the page names is in it;
3. a few lemmas that the page adds, clearly marked;
4. the plan as data, and one theorem for each answer: what the original's proof file has;
5. the same answers as sentences of the plan's lative logic;
6. a best policy for each goal, with the theorem that no other does better;
7. the answers once more, worked out by Lean itself on the visitor's computer, and the axioms that were used;
8. the plan as the page saves it, in the last line. From it the page can write a file again that somebody else sent, and
   say whether it is the same to the last byte. Lean can run programs while it checks a file, so this matters.

Parts 1 to 3 are `lean/rainproof-core.lean`. The page has the same text as a script, `lean/core.js`, because a page that is
opened from the disk may not read files. Parts 4 to 8 come from `engine/proof-file.ts`.

## What differs from the original

* Plans are in the browser's storage instead of a folder. They can be saved to a file and opened again.
* The reference rates are those of one day. A page may not ask the bank for new ones.
* The answers come from TypeScript, so they are tested and not proved until Lean checks the file.
* A plan that gives a choice, an event or a loan a number of 9,007,199,254,740,991 or more is refused with `does-not-fit`.
  The original takes it. The page numbers them itself, from 1.
* The interface speaks ten languages, and there is a seventh screen, *Mathematics*.
* A plan can begin with four questions, and the tree is also a list. The answers have everyday names: what the original and
  the proof call "final money" is "left at the end" there.

## Building and testing

```
npm ci                         once
npm run build                  checks the types, and writes app.js, app.css and engine.js
npm test                       every test
node tools/words.mjs           adds new English texts to the other languages, marked; with --check it only looks
node tools/join-lean.mjs       writes the files in lean/, after a change in Rainproof or in source/lean
node tools/update-from-rainproof.mjs    takes over the example and the approved statements
```

The last two, and the tests that compare the engine with the original, need Rainproof itself, next to this repository or
where the variable `RAINPROOF` says, with its program built. Without it, those tests are skipped and say so.

| Test | What it compares |
|---|---|
| `answer`, `picture`, `dates`, `fixes`, `ranges`, `month` | the engine with the original program, on random plans |
| `read` | the same for documents, spoiled ones included |
| `mdp` | the process with the checks, with every policy, and with what the Storm model checker answered for 1,000 plans |
| `lative` | the logic with the checks, and with the truth in every model |
| `proof-file` | the theorems with those of the original's proof file |
| `lean` | nothing: Lean checks whole files, and its report must give the engine's answers |
| `plan` | the interface's own functions |
| `browser` | the page in Chrome, in ten languages, on a phone, with the keyboard, and from the disk |
| `friendly` | nothing: it builds one plan by the shortest way, and counts clicks, scrolling and alarms, and measures the smallest text |

`SEED` and `PLANS` give other random plans, and more of them.

## Work

The architecture, the core of the engine, the two mathematical modules, the added Lean lemmas and the review were done
with Claude Opus 5.6. The ports that have an exact original to compare with, the styles, the translations and the pages
were done with Claude Sonnet 5.6.

The easier interface (the four questions, the list, the sheet, the plainer words and their translations) was planned,
reviewed and corrected with Claude Opus 5.6 and written with Claude Haiku. No native speaker has checked its texts.
