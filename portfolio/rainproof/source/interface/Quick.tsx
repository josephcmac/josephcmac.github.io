import { type KeyboardEvent as ReactKeyboard, useEffect, useMemo, useRef, useState } from "react";
import { type Answer as Reply, type Problem, check } from "./api";
import { type Complaint, CurrencyField, RadioField, SelectField, TextField } from "./Field";
import { explain, isMissing, stillEmpty } from "./mistakes";
import { type Work, everyStretch, readPlace } from "./plan";
import { type Answer as Given, type Answers, type Names, type Row, type Spot, freshAnswers, quickPlan, rowAt } from "./quick";
import { fill, signOf, text, today } from "./text";
import { type Headline, headlineOf } from "./Verdict";

type Step = 1 | 2 | 3 | 4;
/** A problem of the engine that is shown at a field. `key` says which field it is. */
type Trouble = { key: string; spot: Spot; message: string; missing: boolean };

/** The presets of step 3: each fills in the name of a bill. */
const presets = ["rent", "food", "energy", "phone", "travel"] as const;
const days = Array.from({ length: 28 }, (_, n) => [String(n + 1), String(n + 1)] as [string, string]);
const chances = Array.from({ length: 9 }, (_, n) => [String(n + 1), fill(text.quick.inTen, { n: n + 1 })] as [string, string]);

const keyOf = (spot: Spot): string => [spot.step, spot.list ?? "", spot.n ?? "", spot.field].join("|");
const names = (open: Answers["open"]): Names =>
  open === "event"
    ? { first: fill(text.forms.outcomeLabel, { n: 1 }), second: fill(text.forms.outcomeLabel, { n: 2 }) }
    : { first: fill(text.forms.optionLabel, { n: 1 }), second: fill(text.forms.optionLabel, { n: 2 }) };
/** Whether some bill has an amount: only then is there a payment to give an answer about. */
const payable = (work: Work): boolean => {
  let found = false;
  everyStretch(work.plan.tree, ({ items }) => {
    if (items.some((item) => item.kind === "bill" && item.amount !== "")) found = true;
  });
  return found;
};

/** The four questions of the quick start. Each step is one question. Nothing typed is lost on the way back. */
export function Quick({ onPlan }: { onPlan: (work: Work, typed: boolean, rest: boolean) => void }) {
  const [day] = useState(today);
  const [answers, setAnswers] = useState<Answers>(() => freshAnswers(day, "EUR"));
  const [step, setStep] = useState<Step>(1);
  const [trouble, setTrouble] = useState<Trouble | null>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const work = useMemo(() => quickPlan(answers, day, names(answers.open)), [answers, day]);
  const typed = JSON.stringify(answers) !== JSON.stringify(freshAnswers(day, "EUR"));

  /* ---------- Asking the engine ---------- */

  // Asks a moment after the last change. An answer to an old plan is thrown away.
  const [known, setKnown] = useState<{ work: Work; answer: Reply } | null>(null);
  const [problem, setProblem] = useState<{ work: Work; problem: Problem } | null>(null);
  useEffect(() => {
    const stop = new AbortController();
    const wait = setTimeout(async () => {
      const result = await check(work, stop.signal);
      if (stop.signal.aborted) return;
      setProblem(result.ok ? null : { work, problem: result.problem });
      if (result.ok) setKnown({ work, answer: result.answer });
    }, 150);
    return () => {
      clearTimeout(wait);
      stop.abort();
    };
  }, [work]);

  const isAnswered = known?.work === work;
  const wrongNow = problem?.work === work ? problem.problem : isAnswered ? null : stillEmpty(work, problem?.problem ?? null);

  /** The answer line: the last answer, faded while something is missing or being typed. Never good news while an
   * amount is missing or cannot be read, and nothing before the first bill with an amount. */
  let line: Headline = { text: text.quick.later, tone: "" };
  let fading = false;
  if (step >= 3 && payable(work)) {
    if (known && isAnswered) line = headlineOf(work.plan, known.answer);
    // The last answer stays only if it was about a plan with a bill too: another plan's answer is no answer here.
    else if (known && payable(known.work)) {
      const old = headlineOf(known.work.plan, known.answer);
      if (!(wrongNow && old.tone === "safe")) {
        line = old;
        fading = true;
      }
    }
  }

  /* ---------- Changing the answers ---------- */

  /** A changed field: a message at that field goes away. */
  const touched = (spot: Spot) => setTrouble((t) => (t && t.key === keyOf(spot) ? null : t));
  const stepOf = (list?: "income" | "bills" | "answers"): Step => (list === "income" ? 2 : list === "bills" ? 3 : 4);
  const change = (list: "income" | "bills" | "answers" | undefined, n: number | undefined, field: string, patch: Partial<Answers>) => {
    touched({ step: list ? stepOf(list) : step, list, n, field } as Spot);
    setAnswers((a) => ({ ...a, ...patch }));
  };
  const setRow = <K extends keyof Row>(list: "income" | "bills", n: number, field: K, value: Row[K]) => {
    touched({ step: stepOf(list), list, n, field });
    setAnswers((a) => ({ ...a, [list]: a[list].map((row, k) => (k === n ? ({ ...row, [field]: value }) as Row : row)) }));
  };
  const setGiven = <K extends keyof Given>(n: number, field: K, value: Given[K]) => {
    touched({ step: 4, list: "answers", n, field });
    setAnswers((a) => {
      const list = a.answers.map((answer, k) => (k === n ? ({ ...answer, [field]: value }) as Given : answer));
      return { ...a, answers: [list[0], list[1]] as [Given, Given] };
    });
  };
  const addRow = (list: "income" | "bills") => {
    setAnswers((a) => ({ ...a, [list]: [...a[list], { what: "", amount: "", date: 1 }] }));
    focusOn(`[data-row="${list}:${answers[list].length}"] [name="what"]`);
  };
  const removeRow = (list: "income" | "bills", n: number) => {
    setTrouble(null);
    setAnswers((a) => ({ ...a, [list]: a[list].filter((_, k) => k !== n) }));
    // The button that had the keyboard is gone.
    focusOn(".quick [data-add-row]");
  };
  /** Fills in the name of the first empty row, or adds a row, and gives the keyboard to its amount. */
  const preset = (name: string) => {
    const empty = answers.bills.findIndex((row) => row.what.trim() === "" && row.amount.trim() === "");
    const n = empty < 0 ? answers.bills.length : empty;
    setAnswers((a) => {
      const i = a.bills.findIndex((row) => row.what.trim() === "" && row.amount.trim() === "");
      if (i < 0) return { ...a, bills: [...a.bills, { what: name, amount: "", date: 1 }] };
      return { ...a, bills: a.bills.map((row, k) => (k === i ? { ...row, what: name } : row)) };
    });
    focusOn(`[data-row="bills:${n}"] [name="amount"]`);
  };

  /* ---------- Moving between the steps ---------- */

  /** Gives the keyboard to a field, once the step is on the screen, or to the heading, which is brought to the top. */
  const focusOn = (selector: string | null) =>
    requestAnimationFrame(() =>
      requestAnimationFrame(() => {
        const field = selector ? document.querySelector<HTMLElement>(selector) : null;
        if (field) return field.focus();
        // The whole panel goes to the top, so that its step line is not hidden behind the site's header.
        heading.current?.closest(".quick")?.scrollIntoView({ block: "start" });
        heading.current?.focus({ preventScroll: true });
      }),
    );
  const moveTo = (to: Step, selector: string | null = null) => {
    setStep(to);
    setTrouble(null);
    focusOn(selector);
  };
  /** The field that a place in the questions is. */
  const selectorOf = (spot: Spot): string =>
    spot.list ? `[data-row="${spot.list}:${spot.n}"] [name="${spot.field}"]` : `.quick [name="${spot.field}"]`;

  /** Asks the engine about the plan so far. A problem in this step or an earlier one goes to its field and blocks; any
   * other problem does not, because the plan then explains it. Finishing gives the plan on. */
  const advance = async (finish: boolean) => {
    const now = work;
    const result = await check(now, new AbortController().signal);
    if (!result.ok) {
      const place = readPlace(result.problem.place);
      const spot = place ? rowAt(answers, place) : null;
      if (place && spot && spot.step <= step) {
        setStep(spot.step);
        setTrouble({
          key: keyOf(spot),
          spot,
          message: explain(result.problem, place, now.plan),
          missing: isMissing(result.problem, now.plan),
        });
        focusOn(selectorOf(spot));
        return;
      }
    }
    if (finish) return onPlan(now, typed, false);
    moveTo((step + 1) as Step);
  };
  const enter = (e: ReactKeyboard<HTMLElement>) => {
    const field = e.target as HTMLInputElement;
    if (e.key !== "Enter" || e.nativeEvent.isComposing || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
    if (field.tagName !== "INPUT" || (field.type !== "text" && field.type !== "date")) return;
    e.preventDefault();
    void advance(step === 4);
  };

  /* ---------- What is shown ---------- */

  /** The complaint at a field, for the field component that shows it. */
  const complaintAt = (list: "income" | "bills" | "answers" | undefined, n: number | undefined, field: string, name: string): Complaint => {
    const spot = { step: list ? stepOf(list) : step, list, n, field } as Spot;
    return trouble && trouble.key === keyOf(spot)
      ? { field: name, message: trouble.message, missing: trouble.missing, asked: true }
      : null;
  };
  const money = { currency: answers.currency, sign: signOf(answers.currency) };

  const rows = (list: "income" | "bills") => (
    <>
      <ul className="quick-rows">
        {answers[list].map((row, n) => {
          const label = row.what.trim() || fill(text.quick.rowNumber, { n: n + 1 });
          return (
            <li key={n} className="quick-row" data-row={`${list}:${n}`}>
              <TextField
                name="what"
                label={text.fields.what}
                value={row.what}
                onChange={(what) => setRow(list, n, "what", what)}
                complaint={complaintAt(list, n, "what", "what")}
              />
              <TextField
                name="amount"
                kind="money"
                label={text.fields.amount}
                value={row.amount}
                onChange={(amount) => setRow(list, n, "amount", amount)}
                complaint={complaintAt(list, n, "amount", "amount")}
                {...money}
              />
              <SelectField
                name="date"
                label={text.quick.day}
                value={String(row.date)}
                options={days}
                onChange={(date) => setRow(list, n, "date", Number(date))}
              />
              <div className="buttons">
                <button
                  type="button"
                  className="small"
                  aria-label={fill(text.punctuation.labelled, { name: text.actions.remove, value: label })}
                  onClick={() => removeRow(list, n)}
                >
                  {text.actions.remove}
                </button>
              </div>
            </li>
          );
        })}
      </ul>
      <div className="buttons">
        <button type="button" data-add-row onClick={() => addRow(list)}>
          {text.quick.add}
        </button>
      </div>
      <small>{list === "income" ? text.quick.dayHintIn : text.quick.dayHintOut}</small>
    </>
  );

  const body = (() => {
    if (step === 1) {
      return (
        <>
          <TextField
            name="opening"
            label={text.forms.opening}
            kind="money"
            hint={text.quick.openingHint}
            value={answers.opening}
            onChange={(opening) => change(undefined, undefined, "opening", { opening })}
            complaint={complaintAt(undefined, undefined, "opening", "opening")}
            {...money}
          />
          <CurrencyField
            name="currency"
            label={text.fields.currency}
            value={answers.currency}
            onChange={(currency) => change(undefined, undefined, "currency", { currency })}
          />
          <RadioField
            name="months"
            label={text.quick.far}
            value={String(answers.months)}
            options={[
              ["6", text.quick.months6],
              ["12", text.quick.months12],
              ["24", text.quick.months24],
            ]}
            onChange={(months) => setAnswers((a) => ({ ...a, months: Number(months) as Answers["months"] }))}
          />
        </>
      );
    }
    if (step === 2) return rows("income");
    if (step === 3) {
      return (
        <>
          <div className="buttons">
            {presets.map((name) => (
              <button key={name} type="button" className="small" onClick={() => preset(text.quick.presets[name])}>
                {text.quick.presets[name]}
              </button>
            ))}
          </div>
          {rows("bills")}
        </>
      );
    }
    const open = answers.open;
    const label = open === "event" ? text.forms.eventName : text.forms.choiceName;
    return (
      <>
        <RadioField
          name="open"
          label={text.quick.openLabel}
          value={open}
          options={[
            ["choice", text.quick.choice],
            ["event", text.quick.event],
            ["none", text.quick.none],
          ]}
          onChange={(value) => setAnswers((a) => ({ ...a, open: value }))}
        />
        {open !== "none" && (
          <>
            <TextField
              name="what"
              label={label}
              value={answers.what}
              onChange={(what) => change(undefined, undefined, "what", { what })}
              complaint={complaintAt(undefined, undefined, "what", "what")}
            />
            <TextField
              name="day"
              kind="date"
              label={open === "event" ? text.forms.eventDay : text.forms.choiceDay}
              min={day}
              max={work.plan.stop}
              value={answers.day}
              onChange={(value) => change(undefined, undefined, "day", { day: value })}
              complaint={complaintAt(undefined, undefined, "day", "day")}
            />
            {answers.answers.map((answer, n) => (
              <div key={n} className="quick-given" data-row={`answers:${n}`}>
                <TextField
                  name="label"
                  label={fill(open === "event" ? text.forms.outcomeLabel : text.forms.optionLabel, { n: n + 1 })}
                  value={answer.label}
                  onChange={(value) => setGiven(n, "label", value)}
                  complaint={complaintAt("answers", n, "label", "label")}
                />
                <RadioField
                  name="flow"
                  label={text.quick.flow}
                  value={answer.flow}
                  options={[
                    ["none", text.quick.nothing],
                    ["in", text.quick.comes],
                    ["out", text.quick.goes],
                  ]}
                  onChange={(value) => setGiven(n, "flow", value)}
                />
                {answer.flow !== "none" && (
                  <>
                    <TextField
                      name="amount"
                      kind="money"
                      label={text.fields.amount}
                      value={answer.amount}
                      onChange={(value) => setGiven(n, "amount", value)}
                      complaint={complaintAt("answers", n, "amount", "amount")}
                      {...money}
                    />
                    <RadioField
                      name="often"
                      label={text.fields.repeat}
                      value={answer.often}
                      options={[
                        ["once", text.fields.once],
                        ["monthly", text.fields.monthly],
                      ]}
                      onChange={(value) => setGiven(n, "often", value)}
                    />
                  </>
                )}
              </div>
            ))}
            {open === "event" && (
              <SelectField
                name="likely"
                label={fill(text.quick.likely, { name: answers.answers[0].label.trim() || names("event").first })}
                value={String(answers.likely)}
                options={chances}
                onChange={(value) => change(undefined, undefined, "likely", { likely: Number(value) })}
              />
            )}
          </>
        )}
      </>
    );
  })();

  const question = [text.quick.q1, text.quick.q2, text.quick.q3, text.quick.q4][step - 1] ?? text.quick.q1;

  return (
    <section className="panel quick" aria-labelledby="quick-title" onKeyDown={enter}>
      <p className="soft">{fill(text.quick.step, { n: step })}</p>
      <h2 id="quick-title" tabIndex={-1} ref={heading}>
        {question}
      </h2>
      {body}
      <div className="buttons">
        {step > 1 && (
          <button type="button" onClick={() => moveTo((step - 1) as Step)}>
            {text.actions.back}
          </button>
        )}
        <button type="button" className="strong" onClick={() => void advance(step === 4)}>
          {step === 4 ? text.quick.show : text.quick.next}
        </button>
        <button type="button" className="small plain" onClick={() => onPlan(work, typed, true)}>
          {text.quick.rest}
        </button>
      </div>
      {step > 1 && (
        <p className={["quick-answer", line.tone || "soft", fading && "fading"].filter(Boolean).join(" ")} aria-live="polite">
          {line.text}
        </p>
      )}
    </section>
  );
}
