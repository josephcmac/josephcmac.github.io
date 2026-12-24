import type { ReactNode } from "react";
import type { Answer, Fix, Open, Ranged, Settled, Shown } from "./api";
import { optionsOf } from "./fixes";
import { type Place, type Plan, type Work, everyStretch, hasOverdraft, oldAfter, stretchAt } from "./plan";
import {
  chanceText,
  decimal,
  fill,
  listText,
  longDay,
  money,
  shortDay,
  text,
  today,
  trailText,
  wholeNumber,
  word,
} from "./text";

type Status = "proved" | "fails" | "unsettled" | "working" | "old";
const signs: Record<Status, string> = {
  proved: "✓",
  fails: "✕",
  unsettled: "?",
  working: "…",
  old: "–",
};

type Given = {
  /** The plan that the answer is about, and its picks and ranges. */
  work: Work;
  answer: Answer;
  /** What happens at every rate in the ranges, once Lean has looked. */
  ranged: Ranged | null;
  /** The answer is from before the last change: Lean is working, or cannot use the plan. */
  stale: false | "working" | "old";
  shown: Shown | null;
  onShow: () => void;
  onHide: () => void;
  onFix: (fix: Fix) => void;
  /** Numbers that nobody has looked at for a long time. */
  old: Place[];
  onOld: (place: Place) => void;
  onProof: () => void;
};
type Props = Given & { plan: Plan };

/** Every check, with its answer and whether that is proved. */
export function Checks(given: Given) {
  const { work, answer, stale, shown, old, onOld, onProof } = given;
  const props: Props = { ...given, plan: work.plan };
  const [first] = old;
  return (
    <section className="panel checks" aria-labelledby="checks-title">
      <h2 id="checks-title">{text.checks.title}</h2>
      {stale === "old" && <p className="soft">{text.checks.oldDetail}</p>}
      {answer.settled ? (
        <SettledChecks {...props} answer={answer} />
      ) : (
        <OpenChecks {...props} answer={answer} />
      )}
      {shown && <Trouble {...props} shown={shown} />}
      {first && (
        <p className="aged">
          {fill(old.length === 1 ? text.checks.oldOne : text.checks.oldMany, {
            n: old.length,
            months: oldAfter,
          })}{" "}
          <button type="button" className="small" onClick={() => onOld(first)}>
            {text.actions.goThere}
          </button>
        </p>
      )}
      <p className="soft proof">
        {text.proof.short}{" "}
        <button type="button" className="small" onClick={onProof}>
          {text.checks.seeProof}
        </button>
      </p>
    </section>
  );
}

/** The rates at which something happens, in words. */
function ratesText(rates: string[], { plan, ranges }: Work): string {
  return listText(
    ranges.map((range, n) => {
      const rate = decimal(rates[n] ?? "");
      if (range.rate === "exchange") {
        return fill(text.checks.rangeRate, {
          units: rate,
          foreign: range.currency,
          home: plan.home,
        });
      }
      let what = text.items.loan;
      everyStretch(plan.tree, ({ items }) => {
        const loan = items.find((i) => i.kind === "loan" && i.id === range.loan);
        if (loan?.what) what = loan.what;
      });
      return fill(text.checks.rangeLoan, { percent: rate, what });
    }),
  );
}

/** The same questions, for every rate in the ranges and not only for the one in the plan. */
function RangeCheck({ work, ranged, stale }: Props) {
  if (work.ranges.length === 0) return null;
  const name = text.checks.range;
  if (!ranged) return <Check status="working" stale={stale} name={name} />;
  const { answer, failure, rule } = ranged;
  const cash = (amount: string) => money(amount, work.plan.home);
  const rates = ratesText(ranged.rates ?? [], work);
  const status = ({ yes: "proved", no: "fails", unsettled: "unsettled" } as const)[answer];
  return (
    <Check status={status} stale={stale} name={name}>
      <span className="soft">
        {answer === "yes" && fill(text.checks.rangeYes, { least: cash(ranged.least) })}
        {answer === "unsettled" && text.checks.rangeUnsettled}
        {failure &&
          fill(failure.trail.length > 0 ? text.checks.rangeNo : text.checks.rangeNoPlain, {
            rates,
            trail: trailText(failure.trail),
            short: cash(failure.short),
            day: longDay(failure.day),
          })}
        {rule &&
          fill(text.checks.rangeRule, {
            rates,
            what: rule.what || text.checks.rules,
            day: longDay(rule.week.first),
          })}
      </span>
      <details>
        <summary>{text.checks.rangeTable}</summary>
        <div className="across">
          <table>
            <thead>
              <tr>
                <th scope="col">{text.checks.rangeBranch}</th>
                <th scope="col">{text.checks.rangeLow}</th>
                <th scope="col">{text.checks.rangeHigh}</th>
              </tr>
            </thead>
            <tbody>
              {ranged.branches.map(({ trail, low, high }, n) => (
                // Two branches may have the same names, so the place is the only name.
                <tr key={n}>
                  <th scope="row">{trailText(trail) || text.checks.rangeWhole}</th>
                  <td>{cash(low.sure)}</td>
                  <td>{cash(high.sure)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <small>{text.checks.rangeTableNote}</small>
      </details>
    </Check>
  );
}

function Check({
  status,
  stale,
  name,
  value,
  children,
}: {
  status: Status;
  stale: Props["stale"];
  name: string;
  value?: string;
  children?: ReactNode;
}) {
  const now = stale || status;
  return (
    <li className={now}>
      {/* An old answer is faded, with no sign: the sentence at the top says what it is. */}
      {now === "old" ? (
        <span className="status hidden">{text.checks.old}</span>
      ) : (
        <span className="status">
          <span aria-hidden="true">{signs[now]}</span> {text.checks[now]}
        </span>
      )}
      <span className="name">{name}</span>
      {value && <strong className="value">{value}</strong>}
      {children && <div className="more">{children}</div>}
    </li>
  );
}

const ShowButton = ({ shown, onShow, onHide }: Pick<Props, "shown" | "onShow" | "onHide">) => (
  <button type="button" className="small" onClick={shown ? onHide : onShow}>
    {shown ? text.actions.hide : text.actions.showMe}
  </button>
);

function SettledChecks(props: Props & { answer: Settled }) {
  const { plan, answer, stale } = props;
  const { safe, safeOwn, worst, average, chanceBroke, debts, rules, neverBroke } = answer;
  const cash = (amount: string) => money(amount, plan.home);
  const short = safe.startsWith("-");
  const isToday = plan.start === today();
  const overdraft = hasOverdraft(plan);
  const shortOwn = safeOwn.startsWith("-");
  const { needed, neededOn, safe: safeToday, safeOn } = text.checks;
  const spare = short ? (isToday ? needed : neededOn) : isToday ? safeToday : safeOn;
  return (
    <>
      <ul className="list">
        <Check
          status={neverBroke ? "proved" : "fails"}
          stale={stale}
          name={text.checks.neverBroke}
        >
          {!neverBroke && <ShowButton {...props} />}
        </Check>
        <Check
          status="proved"
          stale={stale}
          name={fill(spare, { day: longDay(plan.start) })}
          value={cash(short ? safe.slice(1) : safe)}
        >
          {overdraft && !short && <span className="soft">{text.checks.withOverdraft}</span>}
        </Check>
        {overdraft && (
          <Check
            status="proved"
            stale={stale}
            name={shortOwn ? text.checks.neededOwn : text.checks.safeOwn}
            value={cash(shortOwn ? safeOwn.slice(1) : safeOwn)}
          />
        )}
        <Check status="proved" stale={stale} name={text.checks.worst} value={cash(worst.final)}>
          {answer.branches.length > 1 && worst.trail && (
            <span className="soft">
              {fill(text.checks.worstTrail, { trail: trailText(worst.trail) })}
            </span>
          )}
        </Check>
        <Check
          status="proved"
          stale={stale}
          name={average.exact ? text.checks.average : text.checks.averageRounded}
          value={cash(average.amount)}
        />
        <Check
          status="proved"
          stale={stale}
          name={text.checks.chance}
          value={chanceText(chanceBroke)}
        />
        {debts.map((debt) => {
          const owed = (amount: string) => money(amount, debt.currency);
          return (
            <Check
              key={debt.id}
              status={debt.paidInPlan && debt.clears ? "proved" : "fails"}
              stale={stale}
              name={fill(text.checks.loan, { what: debt.what || text.items.loan })}
              value={owed(debt.total)}
            >
              <span className="soft">
                {debt.lastPayment !== null &&
                  debt.lastDay !== null &&
                  `${fill(debt.owed ? text.checks.loanOwed : text.checks.loanTerms, {
                    instalment: owed(debt.instalment),
                    last: owed(debt.lastPayment),
                    day: longDay(debt.lastDay),
                    total: owed(debt.total),
                  })} `}
                {!debt.paidInPlan && `${text.checks.loanMissed} `}
                {debt.clears ? text.checks.loanClears : text.checks.loanRemains}
              </span>
            </Check>
          );
        })}
        {plan.rules.length > 0 && (
          <Check
            status={rules.hold ? "proved" : "fails"}
            stale={stale}
            name={text.checks.rules}
          >
            {rules.broken ? (
              <>
                <span className="soft">
                  {fill(text.checks.rulesFail, {
                    what: rules.broken.what || text.checks.rules,
                    day: longDay(rules.broken.week.first),
                  })}
                </span>
                {neverBroke && <ShowButton {...props} />}
              </>
            ) : (
              <span className="soft">{text.checks.rulesHold}</span>
            )}
          </Check>
        )}
        <RangeCheck {...props} />
      </ul>
      <small>
        {text.checks.final} {overdraft && `${text.checks.finalOverdraft} `}
        {text.checks.chances}
      </small>
    </>
  );
}

/** With open choices there are two answers: whatever the user chooses, and with the right ones. The second is left
 * out if there are too many ways to pick at choices that look alike. */
function OpenChecks(props: Props & { answer: Open }) {
  const { plan, answer, stale } = props;
  const { whatever, right, alike } = answer;
  const overdraft = hasOverdraft(plan);
  const isToday = plan.start === today();
  const spare = (amount: string) =>
    amount.startsWith("-")
      ? fill(text.checks.short, { short: money(amount.slice(1), plan.home) })
      : money(amount, plan.home);
  const yes = (holds: boolean) => {
    const status = stale || (holds ? "proved" : "fails");
    return (
      <span className={status}>
        {status !== "old" && <span aria-hidden="true">{signs[status]} </span>}
        {holds ? text.checks.yes : text.checks.no}
      </span>
    );
  };
  return (
    <>
      <div className="across">
        <table>
          <thead>
            <tr>
              <td />
              <th scope="col">{text.checks.whatever}</th>
              {right && <th scope="col">{text.checks.right}</th>}
            </tr>
          </thead>
          <tbody>
            <tr>
              <th scope="row">{text.checks.neverBroke}</th>
              <td>{yes(whatever.neverBroke)}</td>
              {right && <td>{yes(right.neverBroke)}</td>}
            </tr>
            <tr>
              <th scope="row">
                {isToday
                  ? text.checks.safe
                  : fill(text.checks.safeOn, { day: longDay(plan.start) })}
              </th>
              <td>{spare(whatever.safe)}</td>
              {right && <td>{spare(right.safe)}</td>}
            </tr>
            {overdraft && (
              <tr>
                <th scope="row">{text.checks.safeOwn}</th>
                <td>{spare(whatever.safeOwn)}</td>
                {right && <td>{spare(right.safeOwn)}</td>}
              </tr>
            )}
            <tr>
              <th scope="row">{text.checks.worst}</th>
              <td>{money(whatever.worst, plan.home)}</td>
              {right && <td>{money(right.worst, plan.home)}</td>}
            </tr>
            {plan.rules.length > 0 && (
              <tr>
                <th scope="row">{text.checks.rules}</th>
                <td>{yes(whatever.rules)}</td>
                {right && <td>{yes(right.rules)}</td>}
              </tr>
            )}
          </tbody>
        </table>
      </div>
      {alike && !right && (
        <p>{fill(text.checks.tooMany, { most: wholeNumber(alike.most) })}</p>
      )}
      <ul className="list">
        <RangeCheck {...props} />
      </ul>
      {!(whatever.neverBroke && whatever.rules) && <ShowButton {...props} />}
      <small>
        {text.checks.final} {overdraft && `${text.checks.finalOverdraft} `}
        {right && `${text.checks.rightApart} `}
        {alike && right && `${text.checks.rightAlike} `}
        {text.checks.open}
      </small>
    </>
  );
}

/** "Show me": the branch that fails, and changes that Lean has already checked. */
function Trouble({ plan, answer, shown, onFix }: Props & { shown: Shown }) {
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
