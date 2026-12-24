import type { Answer, Problem } from "./api";
import { type Plan, type Work, hasOverdraft, knownTurns, labelsTo, nameOf, stretchAt } from "./plan";
import { fill, longDay, money, text, trailText } from "./text";

/** The answer in one sentence. */
export function Verdict({ plan, answer }: { plan: Plan; answer: Answer }) {
  if (!answer.settled) {
    const { whatever, right, alike } = answer;
    if (whatever.neverBroke) return <h2 className="safe">{text.answer.openAlways}</h2>;
    if (!right) {
      return (
        <>
          <h2>{text.answer.openTooMany}</h2>
          <p>{text.answer.openTooManyDetail}</p>
        </>
      );
    }
    return (
      <>
        <h2 className={right.neverBroke ? "safe" : "risky"}>
          {right.neverBroke ? text.answer.openYes : text.answer.openNo}
        </h2>
        {right.neverBroke && <p>{text.answer.openYesDetail}</p>}
        {alike && <p>{text.answer.openAlike}</p>}
      </>
    );
  }
  if (!answer.failure) {
    return (
      <>
        <h2 className="safe">{text.answer.yes}</h2>
        <p>
          {fill(hasOverdraft(plan) ? text.answer.yesOverdraft : text.answer.yesDetail, {
            floor: money(answer.floor, plan.home),
            start: longDay(plan.start),
            stop: longDay(plan.stop),
          })}
        </p>
      </>
    );
  }
  const { trail, day, short } = answer.failure;
  return (
    <>
      <h2 className="risky">{text.answer.no}</h2>
      <p>
        {fill(trail.length > 0 ? text.answer.noDetail : text.answer.noDetailPlain, {
          trail: trailText(trail),
          day: longDay(day),
          short: money(short, plan.home),
        })}
      </p>
    </>
  );
}

/** The next choice that is still open, and its date. It is always on the screen. */
export function NextDecision({ work, answer }: { work: Work; answer: Answer | null }) {
  const next = answer?.next;
  let sentence = text.next.none;
  if (next) {
    const { tree } = work.plan;
    const found = stretchAt(tree, next.turns)?.next;
    const trail = labelsTo(tree, knownTurns(work, next.id, next.turns));
    sentence = fill(trail.length > 0 ? text.next.after : text.next.open, {
      name: (found?.kind === "choice" && nameOf(work, found)) || text.next.unnamed,
      day: longDay(next.day),
      trail: trailText(trail),
    });
  }
  return (
    <section className="next" aria-labelledby="next-title">
      <h2 id="next-title">{text.next.title}</h2>
      <p>{sentence}</p>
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
  const missing = message === text.errors.missing;
  return (
    <>
      <h2 className={missing ? "" : "risky"}>
        {missing ? text.answer.missing : text.answer.trouble}
      </h2>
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
