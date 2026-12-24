import { useEffect, useState } from "react";
import { type Problem, month } from "./api";
import { RadioField, TextField } from "./Field";
import { explain } from "./mistakes";
import {
  type Turns,
  type Work,
  branchesOf,
  continued,
  hasInterestOrBands,
  isHidden,
  stretchAt,
} from "./plan";
import { fill, longDay, money, signOf, text, today } from "./text";

type Props = { work: Work; ready: boolean; onContinue: (work: Work) => void };

/** Asks what really happened, and lets the plan go on from today. Lean says which questions are
 * left: it does not go on until every choice and event before today is answered. */
export function Month({ work, ready, onContinue }: Props) {
  const { plan } = work;
  const [day, setDay] = useState(today());
  const [turns, setTurns] = useState<Turns>([]);
  const [opening, setOpening] = useState("");
  /** What Lean said about these turns on this day: the money that it expected, or a problem. */
  const [said, setSaid] = useState<{ expected: string } | { problem: Problem } | null>(null);
  const [wrong, setWrong] = useState<Problem | null>(null);

  const early = day <= plan.start;
  const late = day > plan.stop;
  useEffect(() => {
    if (!ready || early || late) return;
    let old = false;
    void month(work, turns, day, null).then((result) => {
      if (old) return;
      setSaid(result.ok ? result.answer : { problem: result.problem });
    });
    return () => {
      old = true;
    };
  }, [work, ready, turns, day, early, late]);

  const go = async () => {
    const result = await month(work, turns, day, opening);
    if (!result.ok) setWrong(result.problem);
    else if (result.answer.saved) onContinue(continued(work, result.answer.saved));
  };

  const undecided = said && "problem" in said && said.problem.code === "not-decided";
  // One question for every turn that is taken, and one more if something is still to be told.
  const asked = turns.length + (undecided ? 1 : 0);
  const unseen = Array.from({ length: asked }, (_, n) => isHidden(work, turns.slice(0, n)));
  const questions = Array.from({ length: asked }, (_, n) => {
    const next = stretchAt(plan.tree, turns.slice(0, n))?.next;
    if (!next || next.kind === "stop") return null;
    const isChoice = next.kind === "choice";
    const name = next.what || (isChoice ? text.tree.choice : text.tree.event);
    const at = turns[n];
    return (
      <RadioField
        key={`${turns.slice(0, n)}/${n}`}
        name={`turn-${n}`}
        label={`${fill(text.month.byDay, { name, day: longDay(next.day) })} ${
          isChoice ? text.month.choice : text.month.event
        }`}
        value={at === undefined ? "" : String(at)}
        onChange={(v) => setTurns([...turns.slice(0, n), Number(v)])}
        options={branchesOf(next).map((b, k): [string, string] => [String(k), b.label])}
      />
    );
  });

  return (
    <section className="panel month-form" aria-labelledby="month-title">
      <h2 id="month-title">{text.month.title}</h2>
      <p>{text.month.intro}</p>
      {!ready ? (
        <p>{text.compare.waiting}</p>
      ) : (
        <div className="fields">
          <TextField
            name="today"
            label={text.month.today}
            kind="date"
            value={day}
            onChange={(value) => {
              setDay(value);
              setTurns([]);
              setSaid(null);
            }}
          />
          {early && <p>{fill(text.month.notYet, { day: longDay(plan.start) })}</p>}
          {late && <p>{fill(text.month.over, { day: longDay(plan.stop) })}</p>}
          {!early && !late && (
            <>
              {questions}
              {unseen.includes(true) && <p>{text.month.alike}</p>}
              {said && "expected" in said && (
                <>
                  <TextField
                    name="opening"
                    label={text.month.opening}
                    kind="money"
                    currency={plan.home}
                    sign={signOf(plan.home)}
                    value={opening}
                    onChange={(value) => {
                      setOpening(value);
                      setWrong(null);
                    }}
                    hint={fill(text.month.openingHint, { home: plan.home })}
                    complaint={
                      wrong && {
                        field: "opening",
                        message: explain(wrong, null, plan),
                        missing: opening === "",
                        asked: true,
                      }
                    }
                  />
                  <p>
                    {fill(text.month.expected, { amount: money(said.expected, plan.home) })}
                  </p>
                  <p className="soft">
                    {text.month.keeps}
                    {hasInterestOrBands(plan) && ` ${text.month.interest}`}
                  </p>
                  <div className="buttons">
                    <button type="button" className="strong" onClick={() => void go()}>
                      {text.month.go}
                    </button>
                  </div>
                  <small>{text.month.notProved}</small>
                </>
              )}
              {said && "problem" in said && !undecided && (
                <p className="error">{explain(said.problem, null, plan)}</p>
              )}
            </>
          )}
        </div>
      )}
    </section>
  );
}
