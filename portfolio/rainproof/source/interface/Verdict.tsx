import type { ReactNode } from "react";
import type { Answer, Problem } from "./api";
import type { Answered, Screen } from "./App";
import {
  type Plan,
  type Work,
  hasBranches,
  hasIncome,
  hasOverdraft,
  isEmpty,
  isLeast,
  knownTurns,
  labelsTo,
  nameOf,
  stretchAt,
  suggestionFor,
} from "./plan";
import { fill, longDay, money, text, trailText } from "./text";

/** "Show me", as the verdict has it: it shows or hides the trouble that is under the verdict. */
export type ShowMe = { shown: boolean; onShow: () => void; onHide: () => void };

/** Whether "Show me" has something to show: the money can run out, or a must-have breaks. */
const wanted = (answer: Answer): boolean =>
  answer.settled
    ? !answer.neverBroke || answer.rules.broken !== null
    : !(answer.whatever.neverBroke && answer.whatever.rules);

/** A headline: its words, and its colour, which is `safe`, `risky` or none. */
export type Headline = { text: string; tone: "safe" | "risky" | "" };

/** The headline of an answer. The verdict shows it, and so does the line of the sheet, so the two cannot differ. */
export function headlineOf(plan: Plan, answer: Answer): Headline {
  if (!answer.settled) {
    const { whatever, right } = answer;
    if (whatever.neverBroke) return { text: text.answer.openAlways, tone: "safe" };
    if (!right) return { text: text.answer.openTooMany, tone: "" };
    if (right.neverBroke) return { text: text.answer.openYes, tone: "safe" };
    // Without any money coming in, the headline says so, and the sentence below says what follows.
    return hasIncome(plan)
      ? { text: text.answer.openNo, tone: "risky" }
      : { text: text.answer.noIncome, tone: "" };
  }
  if (!answer.failure) return { text: text.answer.yes, tone: "safe" };
  return hasIncome(plan)
    ? { text: text.answer.no, tone: "risky" }
    : { text: text.answer.noIncome, tone: "" };
}

/** A field is still empty. The line says what to fill in, and whether it updates an earlier answer. */
export const missingLine = (where: string, before: boolean): Headline => ({
  text: fill(before ? text.answer.fillIn : text.answer.fillFirst, { where }),
  tone: "",
});

/** Lean cannot use part of the plan. */
export const troubleLine: Headline = { text: text.answer.trouble, tone: "risky" };

/** The answer in one sentence. */
export function Verdict({ plan, answer, showMe }: { plan: Plan; answer: Answer; showMe?: ShowMe }) {
  const action =
    showMe && wanted(answer) ? (
      <p>
        <button type="button" className="small" onClick={showMe.shown ? showMe.onHide : showMe.onShow}>
          {showMe.shown ? text.actions.hide : text.actions.showMe}
        </button>
      </p>
    ) : null;
  const headline = headlineOf(plan, answer);
  const colour = headline.tone || undefined;
  if (!answer.settled) {
    const { whatever, right, alike } = answer;
    if (whatever.neverBroke) {
      return (
        <>
          <h2 className={colour}>{headline.text}</h2>
          {!whatever.rules && <p className="error">{text.answer.openRules}</p>}
          {action}
        </>
      );
    }
    if (!right) {
      return (
        <>
          <h2>{headline.text}</h2>
          <p>{text.answer.openTooManyDetail}</p>
          {action}
        </>
      );
    }
    const noIncome = !right.neverBroke && !hasIncome(plan);
    return (
      <>
        <h2 className={colour}>{headline.text}</h2>
        {noIncome && <p>{text.answer.noIncomeOpen}</p>}
        {right.neverBroke && <p>{text.answer.openYesDetail}</p>}
        {alike && <p>{text.answer.openAlike}</p>}
        {action}
      </>
    );
  }
  if (!answer.failure) {
    // If only the smallest amount has to be kept, the sentence says no more than that money is left.
    const overdraft = hasOverdraft(plan);
    const sentence =
      isLeast(answer.floor)
        ? overdraft
          ? text.answer.yesPlainOverdraft
          : text.answer.yesPlain
        : overdraft
          ? text.answer.yesOverdraft
          : text.answer.yesDetail;
    const broke = answer.rules.broken;
    return (
      <>
        <h2 className={colour}>{headline.text}</h2>
        <p>
          {fill(sentence, {
            floor: money(answer.floor, plan.home),
            start: longDay(plan.start),
            stop: longDay(plan.stop),
          })}
        </p>
        {broke && (
          <p className="error">
            {fill(text.checks.rulesFail, {
              what: broke.what || text.checks.rules,
              day: longDay(broke.week.first),
            })}
          </p>
        )}
        {action}
      </>
    );
  }
  const { trail, day, short } = answer.failure;
  return (
    <>
      <h2 className={colour}>{headline.text}</h2>
      <p>
        {fill(trail.length > 0 ? text.answer.noDetail : text.answer.noDetailPlain, {
          trail: trailText(trail),
          day: longDay(day),
          short: money(short, plan.home),
        })}
      </p>
      {action}
    </>
  );
}

/** "What now?": one suggestion for the plan, the first that fits. `work` is the plan that the answer is about, and
 * `now` the plan on the screen. On the summary, which is printed, only the open choice is said, and no button. */
export function NextDecision({
  work,
  now,
  answer,
  on,
  firstOpen,
  onGo,
  onAdd,
  onRisk,
}: {
  work: Work;
  now: Work;
  answer: Answer | null;
  on: "tree" | "summary";
  /** The form of the first stretch is on the screen already. */
  firstOpen: boolean;
  onGo: (to: Screen) => void;
  onAdd: () => void;
  onRisk: () => void;
}) {
  const next = answer?.next;
  const step = suggestionFor({
    empty: isEmpty(now.plan),
    answered: answer !== null,
    choice: next != null,
    fails: answer?.settled === true && (!answer.neverBroke || answer.rules.broken !== null),
    branches: hasBranches(now.plan.tree),
  });
  if (step === "wait") return on === "tree" ? <section className="next" aria-hidden="true" /> : null;
  if (on === "summary" && step !== "compare") return null;
  const button = (label: string, go: () => void) => (
    <div className="buttons">
      <button type="button" className="small" onClick={go}>
        {label}
      </button>
    </div>
  );
  let heading: string = text.next.now;
  let sentence = "";
  let action: ReactNode = null;
  switch (step) {
    case "add":
      sentence = text.next.add;
      if (!firstOpen) action = button(text.next.addGo, onAdd);
      break;
    case "compare": {
      heading = text.next.title;
      const { tree } = work.plan;
      const found = next ? stretchAt(tree, next.turns)?.next : undefined;
      const trail = next ? labelsTo(tree, knownTurns(work, next.id, next.turns)) : [];
      sentence = next
        ? fill(trail.length > 0 ? text.next.after : text.next.open, {
            name: (found?.kind === "choice" && nameOf(work, found)) || text.next.unnamed,
            day: longDay(next.day),
            trail: trailText(trail),
          })
        : "";
      if (on === "tree") action = button(text.next.compare, () => onGo("compare"));
      break;
    }
    case "trouble":
      sentence = text.next.trouble;
      break;
    case "risk":
      sentence = text.next.risk;
      action = button(text.next.riskGo, onRisk);
      break;
    case "done":
      sentence = text.next.done;
      action = button(text.next.doneGo, () => onGo("summary"));
      break;
  }
  return (
    <section className="next" aria-labelledby="next-title">
      <h2 id="next-title">{heading}</h2>
      <p>{sentence}</p>
      {action}
    </section>
  );
}

export function Mistake({
  problem,
  message,
  where,
  onGo,
}: {
  problem: Problem;
  message: string;
  where: string | null;
  onGo: (() => void) | null;
}) {
  return (
    <>
      <h2 className={troubleLine.tone}>{troubleLine.text}</h2>
      <p>
        {where && problem.code !== "offline"
          ? fill(text.answer.missingDetail, { where, message })
          : message}{" "}
        {onGo && (
          <button type="button" className="small" onClick={onGo}>
            {text.actions.goThere}
          </button>
        )}
      </p>
    </>
  );
}

/** A field is still empty. The last answer stays on the screen, faded, and says what to fill in. */
export function Waiting({
  before,
  where,
  onGo,
}: {
  before: Answered | null;
  where: string;
  onGo: (() => void) | null;
}) {
  return (
    <>
      {before ? (
        <div className="fading">
          <Verdict plan={before.work.plan} answer={before.answer} />
        </div>
      ) : (
        <h2 className="soft">{text.answer.later}</h2>
      )}
      <p className="soft">
        {missingLine(where, before !== null).text}{" "}
        {onGo && (
          <button type="button" className="small" onClick={onGo}>
            {text.actions.goThere}
          </button>
        )}
      </p>
    </>
  );
}
