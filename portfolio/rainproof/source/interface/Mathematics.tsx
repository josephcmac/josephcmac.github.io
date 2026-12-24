import { type ReactNode, useEffect, useState } from "react";
import {
  type Goal,
  type Mathematics as Seen,
  type Model,
  type OpenPart,
  type Result,
  mathematics,
  model,
  openPart,
  statements,
} from "./api";
import type { Answered } from "./App";
import { download } from "./calendar";
import { Command } from "./Command";
import { RadioField, SelectField } from "./Field";
import { type Turns, type Work, key, nameOf, stretchAt } from "./plan";
import { stemOf } from "./shelf";
import { chanceText, decimal, fill, longDay, money, text, trailText, wholeNumber, word } from "./text";

const words = text.mathematics;

/** The answer to a question about a plan, and `null` while there is none for this plan. */
function useAnswer<A>(work: Work, ask: ((signal: AbortSignal) => Promise<Result<A>>) | null, about: string): A | null {
  const [made, setMade] = useState<{ work: Work; about: string; answer: A } | null>(null);
  useEffect(() => {
    if (!ask) return;
    const stop = new AbortController();
    void ask(stop.signal).then((result) => {
      if (!stop.signal.aborted && result.ok) setMade({ work, about, answer: result.answer });
    });
    return () => stop.abort();
    // The question is a new function each time, but the plan and what it is about say whether it changed.
  }, [work, about]);
  return made?.work === work && made.about === about ? made.answer : null;
}

/** How Rainproof sees the plan: as a Markov decision process, as a term of a lative logic, and as parts that different
 * people can plan. */
export function Mathematics({ answered, file }: { answered: Answered | null; file: string | null }) {
  if (!answered) {
    return (
      <Panel name="process" title={words.process.title}>
        <p>{text.compare.waiting}</p>
      </Panel>
    );
  }
  return <About work={answered.work} file={file} />;
}

function About({ work, file }: { work: Work; file: string | null }) {
  const seen = useAnswer(work, (signal) => mathematics(work, signal), "");
  if (!seen) {
    return (
      <Panel name="process" title={words.process.title}>
        <p>{text.answer.working}</p>
      </Panel>
    );
  }
  return (
    <>
      <ProcessPanel work={work} process={seen.process} file={file} />
      <LogicPanel work={work} logic={seen.logic} />
      {seen.places.length > 0 && <OpenPanel work={work} places={seen.places} />}
      <Theorems isAlike={work.alike.length > 0} />
    </>
  );
}

const Panel = ({ name, title, children }: { name: string; title: string; children: ReactNode }) => (
  <section className="panel" aria-labelledby={`${name}-title`}>
    <h2 id={`${name}-title`}>{title}</h2>
    {children}
  </section>
);

/** An amount of the plan's currency without its sign. */
const sizeOf = (amount: string): string => amount.replace(/^-/, "");

/* ---------- The decision process ---------- */

type Process = Seen["process"];
type State = Process["states"][number];

/** What a choice or an event is called in the tree. */
function nameAt(work: Work, { turns }: State): string {
  const next = stretchAt(work.plan.tree, [...turns])?.next;
  if (next?.kind === "choice") return nameOf(work, next) || text.tree.choice;
  return (next?.kind === "event" && next.what) || text.tree.event;
}

function worthText(goal: Goal, worth: { amount: string; exact: boolean } | null, home: string): string {
  if (worth === null) return words.process.none;
  switch (goal) {
    case "least-risk":
      return chanceText(worth.amount);
    case "freest":
      return fill(words.process.hours, { amount: decimal(worth.amount) });
    default: {
      const amount = money(worth.amount, home);
      return worth.exact ? amount : fill(words.process.rounded, { amount });
    }
  }
}

function ProcessPanel({ work, process, file }: { work: Work; process: Process; file: string | null }) {
  const [goal, setGoal] = useState<Goal>("richest");
  const { counts, states } = process;
  const { home } = work.plan;
  const values = process.goals.find((x) => x.goal === goal)?.values ?? null;
  const reached = states[0]?.chance != null;
  const about = goal === "richest" && work.wishes.length > 0 ? words.process.richestWish : words.process[goal];
  return (
    <Panel name="process" title={words.process.title}>
      <p>{words.process.intro}</p>
      {process.partial && <p>{words.process.partial}</p>}
      <dl className="counts">
        {(["states", "choices", "events", "ends"] as const).map((name) => (
          <div key={name}>
            <dt>{words.process[name]}</dt>
            <dd>{wholeNumber(counts[name])}</dd>
          </div>
        ))}
        <div>
          <dt>{words.process.policies}</dt>
          <dd>{wholeNumber(counts.policies)}</dd>
        </div>
      </dl>
      <RadioField
        label={words.process.goal}
        name="goal"
        value={goal}
        onChange={setGoal}
        options={process.goals.map((x) => [x.goal, word(text.compare, x.goal)])}
      />
      <p aria-live="polite">{values ? about : words.process.tooMany}</p>
      <div className="across" tabIndex={0} role="group" aria-labelledby="process-title">
        <table className="states">
          <thead>
            <tr>
              <th scope="col">{words.process.state}</th>
              <th scope="col">{words.process.follows}</th>
              {values && <th scope="col">{words.process.worth}</th>}
              {reached && <th scope="col">{words.process.reached}</th>}
            </tr>
          </thead>
          <tbody>
            {states.map((state, n) => (
              <tr key={key([...state.turns])}>
                <th scope="row">
                  <strong>
                    {n + 1}. {words.process[state.kind]}
                  </strong>
                  {state.kind !== "end" && <span>{nameAt(work, state)}</span>}
                  {state.day !== null && <span className="soft">{longDay(state.day)}</span>}
                  {state.trail.length > 0 && <span className="soft">{trailText([...state.trail])}</span>}
                </th>
                <td>
                  {state.kind === "end" ? (
                    <>
                      {fill(words.process.final, { amount: money(state.final ?? "0", home) })}
                      {state.broke && <span className="fails">{words.process.broke}</span>}
                    </>
                  ) : (
                    <Moves work={work} state={state} best={values?.[n]?.best ?? []} />
                  )}
                </td>
                {values && (
                  <td className="number">{worthText(goal, values[n]?.worth ?? null, home)}</td>
                )}
                {reached && <td className="number">{chanceText(state.chance ?? "0")}</td>}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {counts.states > states.length && (
        <p>
          {fill(words.process.more, { states: wholeNumber(counts.states), shown: wholeNumber(states.length) })}
        </p>
      )}
      {values?.some((value) => value.worth === null) && (
        <p className="soft">
          {goal === "richest" || goal === "freest" ? words.process.noneBroke : words.process.noneRules}
        </p>
      )}
      <Storm work={work} file={file} />
    </Panel>
  );
}

/** The options of a choice, or the outcomes of an event with their chances. */
function Moves({ work, state, best }: { work: Work; state: State; best: readonly number[] }) {
  const isPicked = state.id !== null && work.picks[state.id] !== undefined;
  const lines =
    state.kind === "choice"
      ? state.moves.map(({ label, to }, n) => ({ label, chance: null, to: to[0], isBest: best.includes(n) }))
      : (state.moves[0]?.to.map((to) => ({ label: to.label, chance: to.chance, to, isBest: false })) ?? []);
  return (
    <ul>
      {lines.map(({ label, chance, to, isBest }, n) => (
        <li key={n}>
          {chance !== null && <b>{chance} </b>}
          {label}{" "}
          {to && <span className="soft">{fill(words.process.goesTo, { state: to.state + 1 })}</span>}
          {isBest && <span className="tag">{isPicked ? text.tree.picked : words.process.best}</span>}
        </li>
      ))}
    </ul>
  );
}

/** The process as a file for a model checker, how to ask it, and what it should answer. */
function Storm({ work, file }: { work: Work; file: string | null }) {
  const made: Model | null = useAnswer(work, (signal) => model(work, signal), "");
  if (!made) return null;
  if ("noModel" in made) {
    return (
      <>
        <h3>{words.model.title}</h3>
        <p>{words.model[made.noModel]}</p>
      </>
    );
  }
  const name = `${file ?? stemOf(work.name)}.prism`;
  const constants = made.constants && `--constants '${made.constants}' `;
  const command = `storm --prism ${name} ${constants}--prop '${made.questions}' --exact`;
  const [risk, average, careful] = made.answers;
  return (
    <>
      <h3>{words.model.title}</h3>
      <p>{words.model.intro}</p>
      <div className="buttons">
        <button type="button" onClick={() => download(name, "text/plain", made.model)}>
          {words.model.download}
        </button>
      </div>
      <p>{words.model.run}</p>
      <Command words={command} />
      <p>{words.model.docker}</p>
      <Command words={`docker run --rm -v "$PWD:/work:Z" -w /work movesrwth/storm:1.14.0 ${command}`} />
      <p>{words.model.answers}</p>
      <ol className="steps">
        <li>
          <b>{risk}</b>: {words.model.risk}
        </li>
        <li>
          <b>{average}</b>: {words.model.average}
        </li>
        <li>
          <b>{careful}</b>: {fill(words.model.careful, { penalty: made.penalty })}
        </li>
      </ol>
      <p className="soft">{fill(words.model.shift, { shift: made.shift })}</p>
    </>
  );
}

/* ---------- The lative logic ---------- */

type Logic = Seen["logic"];
type Sentence = Logic["sentences"][number];

function sentenceText({ verdict, claim, about, exact }: Sentence, isOpen: boolean, home: string): string {
  let shown = about ?? "";
  if (claim === "ends-with" || claim === "final") shown = money(shown, home);
  if (!exact) shown = fill(words.process.rounded, { amount: shown });
  if (claim === "paid" || claim === "clears") shown ||= text.items.loan;
  const sentence = fill(word(words.logic[verdict], claim), { about: shown });
  return isOpen ? fill(words.logic.whatever, { sentence }) : sentence;
}

/** The truth value of a sentence: the amounts that can be spent today with the sentence still true. */
function reachText({ verdict, isProved, upTo, above }: Sentence, home: string): string {
  const cash = (amount: string) => ({ amount: money(sizeOf(amount), home) });
  if (verdict === "average") return words.logic.today;
  if (upTo !== null) {
    if (/^[0.]+$/.test(upTo)) return words.logic.zero;
    return fill(upTo.startsWith("-") ? words.logic.needs : words.logic.upTo, cash(upTo));
  }
  if (above !== null) return fill(above.startsWith("-") ? words.logic.already : words.logic.above, cash(above));
  return isProved ? words.logic.everywhere : words.logic.nowhere;
}

function LogicPanel({ work, logic }: { work: Work; logic: Logic }) {
  const { home } = work.plan;
  const mayFail = logic.sentences.find((s) => s.verdict === "risk");
  return (
    <Panel name="logic" title={words.logic.title}>
      <p>{words.logic.intro}</p>
      {logic.isOpen && <p>{words.logic.proves}</p>}
      <div className="across" tabIndex={0} role="group" aria-labelledby="logic-title">
        <table className="sentences">
          <thead>
            <tr>
              <th scope="col">{words.logic.sentence}</th>
              <th scope="col">{words.logic.proved}</th>
              <th scope="col">{words.logic.reach}</th>
              <th scope="col">{words.logic.theorem}</th>
            </tr>
          </thead>
          <tbody>
            {logic.sentences.map((sentence, n) => (
              <tr key={n}>
                <th scope="row">{sentenceText(sentence, logic.isOpen, home)}</th>
                <td>{sentence.isProved ? words.logic.yes : words.logic.no}</td>
                <td>{reachText(sentence, home)}</td>
                <td>
                  <code>{sentence.theorem.replace("Rainproof.", "")}</code>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {logic.isOpen && (
        <p>
          {!mayFail
            ? words.logic.tooMany
            : mayFail.isProved
              ? words.logic.cannotLast
              : words.logic.canLast}
        </p>
      )}
      {logic.cases !== null && <p>{fill(words.logic.cases, { cases: wholeNumber(logic.cases) })}</p>}
      <Steps work={work} logic={logic} />
    </Panel>
  );
}

type Row = Logic["rows"][number];

/** The rules `sure` and `risk` have the names of verdicts, so their texts have names of their own. */
const ruleText = (rule: string): string =>
  word(words.steps, rule === "sure" ? "surely" : rule === "risk" ? "maybe" : rule);

/** A proof, with one line for each operator of the term. */
function Steps({ work, logic }: { work: Work; logic: Logic }) {
  const [chosen, setChosen] = useState<"sure" | "risk">("sure");
  const { home } = work.plan;
  const { rows, more } = logic;
  const hasRisk = rows.some((row) => row.risk !== null);
  const which = hasRisk ? chosen : "sure";
  const steps = rows.map((row) =>
    which === "sure"
      ? row.sure && { rule: row.sure.rule, reach: row.sure.upTo }
      : row.risk && { rule: row.risk.rule, reach: row.risk.above },
  );
  const used = [...new Set(steps.flatMap((step) => (step ? [step.rule] : [])))];
  const about = (row: Row): string => {
    if (row.operator === "step") return row.items.map((what) => what || "…").join(text.punctuation.list);
    if (row.operator === "cons") return row.label ?? "";
    if (row.id === null) return "";
    return nameOfPlace(work, row.id);
  };
  return (
    <>
      <h3 id="steps-title">{words.steps.title}</h3>
      <p>{words.steps.intro}</p>
      {hasRisk && (
        <RadioField
          label={words.steps.which}
          name="which"
          value={which}
          onChange={setChosen}
          options={[
            ["sure", words.steps.sure],
            ["risk", words.steps.risk],
          ]}
        />
      )}
      <div className="across scroll" tabIndex={0} role="group" aria-labelledby="steps-title">
        <table className="proof-steps">
          <thead>
            <tr>
              <th scope="col">{words.steps.part}</th>
              <th scope="col">{words.steps.rule}</th>
              <th scope="col">{which === "sure" ? words.steps.upTo : words.steps.above}</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row, n) => {
              const step = steps[n];
              return (
                <tr key={n}>
                  <th scope="row" style={{ paddingInlineStart: `${row.depth * 1.25}rem` }}>
                    <code>{row.operator}</code> {about(row)}{" "}
                    {row.operator === "cons" && isOutcome(rows, n) && (
                      <span className="soft">{fill(words.steps.weight, { weight: row.weight ?? "" })}</span>
                    )}
                  </th>
                  {step ? (
                    <>
                      <td>
                        <code>{step.rule}</code>
                      </td>
                      <td className="number">{money(step.reach, home)}</td>
                    </>
                  ) : (
                    <td colSpan={2} className="soft">
                      {words.steps.unused}
                    </td>
                  )}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {more > 0 && <p>{fill(words.steps.more, { more: wholeNumber(more) })}</p>}
      <details>
        <summary>{words.steps.rules}</summary>
        <dl className="rules">
          {used.map((rule) => (
            <div key={rule}>
              <dt>
                <code>{rule}</code>
              </dt>
              <dd>{ruleText(rule)}</dd>
            </div>
          ))}
        </dl>
      </details>
    </>
  );
}

/** Whether an entry of a list is an outcome of an event, which has a weight, and not an option. */
function isOutcome(rows: readonly Row[], n: number): boolean {
  for (let k = n - 1; k >= 0; k -= 1) {
    if (rows[k]!.depth < rows[n]!.depth) return rows[k]!.operator === "event";
  }
  return false;
}

/** What a choice or an event is called, by its number. */
function nameOfPlace(work: Work, id: number): string {
  const look = (turns: Turns): string | null => {
    const next = stretchAt(work.plan.tree, turns)?.next;
    if (!next || next.kind === "stop") return null;
    if (next.id === id) {
      return next.kind === "choice" ? nameOf(work, next) || text.tree.choice : next.what || text.tree.event;
    }
    const ways = next.kind === "choice" ? next.options : next.outcomes;
    for (let n = 0; n < ways.length; n += 1) {
      const found = look([...turns, n]);
      if (found !== null) return found;
    }
    return null;
  };
  return look([]) ?? "";
}

/* ---------- Parts that different people plan ---------- */

function OpenPanel({ work, places }: { work: Work; places: Seen["places"] }) {
  const [place, setPlace] = useState("");
  const chosen = places.find(({ turns }) => key([...turns]) === place);
  const made: OpenPart | null = useAnswer(
    work,
    chosen ? (signal) => openPart(work, [...chosen.turns], signal) : null,
    chosen ? place : "",
  );
  const cash = (amount: string) => money(sizeOf(amount), work.plan.home);
  const lines = made?.promises ?? [];
  const isReached = lines.some((line) => line.isOpen);
  return (
    <Panel name="open" title={words.open.title}>
      <p>{words.open.intro}</p>
      <div className="fields">
        <SelectField
          name="place"
          label={words.open.part}
          value={chosen ? place : ""}
          onChange={setPlace}
          options={[
            ["", words.open.choose],
            ...places.map(({ turns, trail }): [string, string] => [key([...turns]), trailText([...trail])]),
          ]}
        />
      </div>
      <div aria-live="polite" className="promises">
        {chosen && !made && <p>{text.answer.working}</p>}
        {made && (
          <>
            {!isReached && <p>{words.open.notReached}</p>}
            <ul className="list">
              {lines.map((line, n) => {
                const status = line.isOpen ? "unsettled" : line.holds ? "proved" : "fails";
                const label = line.isOpen ? words.open.promise : line.holds ? words.open.holds : words.open.fails;
                const values = {
                  amount: cash(line.upTo),
                  short: line.failure ? cash(line.failure.short) : "",
                  day: line.failure ? longDay(line.failure.day) : "",
                };
                const says = line.isOpen
                  ? line.holds
                    ? words.open.nothing
                    : words.open.needed
                  : line.holds
                    ? words.open.spare
                    : words.open.short;
                return (
                  <li key={n} className={status}>
                    <span className="status">{label}</span>
                    <span>{line.trail.length > 0 ? trailText([...line.trail]) : work.name || text.plan}</span>
                    <span className="more">{fill(says, values)}</span>
                  </li>
                );
              })}
            </ul>
            {lines.some((line) => !line.isOpen && !line.holds) && <p>{words.open.repair}</p>}
            <p>{made.whole.isProved ? words.open.nowYes : words.open.nowNo}</p>
          </>
        )}
      </div>
    </Panel>
  );
}

/* ---------- What Lean has proved ---------- */

const known = statements();

function Theorems({ isAlike }: { isAlike: boolean }) {
  const behind: [keyof typeof words.theorems, string][] = isAlike
    ? [
        ["sound", "alike_sound"],
        ["complete", "alike_complete"],
        ["completeOpen", "alike_complete_open"],
        ["checks", "alike_checks_proved"],
        ["parts", "parts_exact"],
        ["best", "alike_best"],
      ]
    : [
        ["sound", "logic_sound"],
        ["complete", "logic_complete"],
        ["completeOpen", "logic_complete_open"],
        ["checks", "checks_proved"],
        ["settled", "settled_checks_proved"],
        ["parts", "parts_exact"],
        ["best", "best_some"],
        ["none", "best_none_proved"],
      ];
  return (
    <Panel name="theorems" title={words.theorems.title}>
      <p>{words.theorems.intro}</p>
      <ul className="statements">
        {behind.map(([name, theorem]) => (
          <li key={theorem}>
            <details>
              <summary>{words.theorems[name]}</summary>
              <p>{known[`Rainproof.${theorem}`]?.says}</p>
              <p className="soft">{text.proof.statement}</p>
              <pre tabIndex={0} lang="en-GB">
                {known[`Rainproof.${theorem}`]?.lean}
              </pre>
            </details>
          </li>
        ))}
      </ul>
    </Panel>
  );
}
