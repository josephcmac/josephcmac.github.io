import type { Answer, Fix, Shown } from "./api";
import { optionsOf } from "./fixes";
import { type Plan, stretchAt } from "./plan";
import { fill, listText, longDay, money, shortDay, text, trailText, word } from "./text";

/** "Show me": the branch that fails, and changes that Lean has already checked. It opens under the verdict. */
export function Trouble({
  plan,
  answer,
  shown,
  onFix,
}: {
  plan: Plan;
  answer: Answer;
  shown: Shown;
  onFix: (fix: Fix) => void;
}) {
  const { money: broke, rules } = shown;
  if (!broke) {
    if (!rules) return <p>{text.show.gone}</p>;
    return (
      <section className="trouble" aria-live="polite">
        <h3>{text.show.title}</h3>
        <p>
          {rules.trail.length > 0 &&
            `${fill(text.checks.worstTrail, { trail: trailText(rules.trail) })}${text.punctuation.sentences}`}
          {fill(text.show.rule, {
            what: rules.what || text.checks.rules,
            first: longDay(rules.week.first),
            last: longDay(rules.week.last),
          })}
        </p>
      </section>
    );
  }
  const sentence = broke.trail.length > 0 ? text.answer.noDetail : text.answer.noDetailPlain;
  const checked = answer.settled
    ? text.show.fixed
    : broke.whatever
      ? text.show.fixedOpen
      : text.show.fixedRight;
  return (
    <section className="trouble" aria-live="polite">
      <h3>{text.show.title}</h3>
      <p>
        {fill(sentence, {
          trail: trailText(broke.trail),
          short: money(broke.short, plan.home),
          day: longDay(broke.day),
        })}
      </p>
      <h3>{text.show.fixes}</h3>
      {!broke.fixes || broke.fixes.length === 0 ? (
        <p>{broke.fixes ? text.show.none : text.show.notForAlike}</p>
      ) : (
        <>
          <ul className="fixes">
            {broke.fixes.map((fix) => (
              <li key={JSON.stringify(fix)}>
                <span>
                  {fixText(fix, plan)}
                  {!fix.rules && <small>{text.show.breaksRules}</small>}
                </span>
                <button
                  type="button"
                  className="small"
                  aria-label={fill(text.punctuation.labelled, { name: text.show.use, value: fixText(fix, plan) })}
                  onClick={() => onFix(fix)}
                >
                  {text.show.use}
                </button>
              </li>
            ))}
          </ul>
          <small>{checked}</small>
        </>
      )}
    </section>
  );
}

/** A fix in words. */
function fixText(fix: Fix, plan: Plan): string {
  switch (fix.kind) {
    case "add-money":
      return fill(text.show["add-money"], {
        amount: money(fix.amount, plan.home),
        day: longDay(plan.start),
      });
    case "pick":
      return fill(text.show.pick, { label: optionsOf(plan.tree, fix.choice)[fix.option] ?? "" });
    case "drop": {
      const labels = optionsOf(plan.tree, fix.choice).filter((_, n) => fix.options.includes(n));
      return fill(text.show.drop, { labels: listText(labels.map((l) => fill(text.punctuation.quoted, { words: l }))) });
    }
    case "move": {
      const item = stretchAt(plan.tree, fix.turns)?.items[fix.item];
      const monthly = item?.until !== undefined && item.until !== item.day;
      return fill(monthly ? text.show.moveMonthly : text.show.move, {
        what: item?.what || word(text.items, item?.kind ?? ""),
        from: shortDay(String(item?.day ?? "")),
        to: shortDay(fix.day),
      });
    }
  }
}
