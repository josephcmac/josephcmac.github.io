import { useEffect, useState } from "react";
import { type Chosen, type Compared, type Goal, compare } from "./api";
import { type Work, choicesOf, nameOf, oncePerLook } from "./plan";
import { TextField } from "./Field";
import { chanceText, decimal, fill, money, text, wholeNumber, word } from "./text";

type Props = {
  work: Work;
  /** Lean can use the plan. */
  ready: boolean;
  onUse: (picks: Chosen["picks"]) => void;
};

const isZero = (amount: string) => /^[0.]*$/.test(amount);

/** The best way to choose for each goal, side by side. */
export function Compare({ work, ready, onUse }: Props) {
  const [fixed, setFixed] = useState(false);
  const [most, setMost] = useState("");
  const [answer, setAnswer] = useState<{ work: Work; compared: Compared } | null>(null);
  const isLimit = /^\d+(\.\d+)?$/.test(most);

  useEffect(() => {
    if (!ready) return;
    const stop = new AbortController();
    const wait = setTimeout(async () => {
      const asked = fixed ? work : { ...work, picks: {} };
      const result = await compare(asked, isLimit ? most : null, stop.signal);
      if (!stop.signal.aborted && result.ok) setAnswer({ work, compared: result.answer });
    }, 150);
    return () => {
      clearTimeout(wait);
      stop.abort();
    };
  }, [work, ready, fixed, most, isLimit]);

  const compared = answer?.work === work ? answer.compared : null;
  const { plans, alike, limited } = compared ?? {};
  // While choices that look alike are open, Lean does not answer the question with a limit.
  const noLimit = work.alike.length > 0 && (!compared || !!alike);
  // If nothing never runs out, the lowest risk is what there is to choose from.
  const found = new Map(plans?.map((p) => [p.goal, p]));
  const goals: Goal[] = ["safest", "richest", "freest"];
  if (plans && !found.get("richest")?.found) goals.push("least-risk");
  const noHours = plans?.every((p) => !p.found || isZero(p.hours.amount));

  if (!ready || choicesOf(work.plan.tree).length === 0) {
    return (
      <section className="panel" aria-labelledby="compare-title">
        <h2 id="compare-title">{text.compare.title}</h2>
        <p>{ready ? text.compare.noChoices : text.compare.waiting}</p>
      </section>
    );
  }
  return (
    <>
      <section className="panel" aria-labelledby="compare-title">
        <h2 id="compare-title">{text.compare.title}</h2>
        <p>{text.compare.intro}</p>
        <label className="tick">
          <input type="checkbox" checked={fixed} onChange={(e) => setFixed(e.target.checked)} />
          {text.compare.fixed}
        </label>
        {plans === null && alike ? (
          <p>{fill(text.compare.tooMany, { most: wholeNumber(alike.most) })}</p>
        ) : (
          <>
            {alike && <p>{text.compare.alike}</p>}
            <div className="cards" aria-busy={!compared}>
              {goals.map((goal) => {
                const plan = found.get(goal);
                const wishes = goal === "richest" && work.wishes.length > 0;
                const about = wishes ? text.compare.richestWish : word(text.compare, `${goal}Is`);
                return (
                  <article key={goal} aria-labelledby={`goal-${goal}`}>
                    <h3 id={`goal-${goal}`}>{word(text.compare, goal)}</h3>
                    <p className="soft">{about}</p>
                    {!plan ? (
                      <p className="soft">{text.answer.working}</p>
                    ) : plan.found ? (
                      <Way way={plan} work={work} onUse={onUse} level={4} />
                    ) : (
                      <p>
                        {goal === "safest" || goal === "least-risk"
                          ? text.compare.notFoundAny
                          : text.compare.notFound}
                      </p>
                    )}
                  </article>
                );
              })}
            </div>
            {noHours && <p className="soft">{text.compare.noHours}</p>}
            <small>{text.compare.proved}</small>
          </>
        )}
      </section>
      <section className="panel limit" aria-labelledby="limit-title">
        <h2 id="limit-title">{text.compare.limitTitle}</h2>
        <p>{text.compare.limitIntro}</p>
        {alike && <p>{text.compare.limitAlike}</p>}
        {!noLimit && (
          <div className="fields">
            <TextField
              name="most"
              label={text.compare.limit}
              kind="decimal"
              value={most}
              onChange={setMost}
              complaint={
                most !== "" && !isLimit
                  ? {
                      field: "most",
                      message: fill(text.errors["not-a-percentage"], { found: decimal(most) }),
                      missing: false,
                    }
                  : null
              }
            />
          </div>
        )}
        {isLimit &&
          limited &&
          (limited.found ? (
            <>
              <Way way={limited} work={work} onUse={onUse} level={3} />
              <small>
                {limited.best
                  ? text.compare.limitBest
                  : fill(text.compare.limitBound, {
                      bound: money(limited.bound.amount, work.plan.home),
                      score: money(limited.score.amount, work.plan.home),
                    })}
              </small>
            </>
          ) : (
            <p>{text.compare.limitNone}</p>
          ))}
      </section>
    </>
  );
}

/** One way to choose: what to pick, what it gives and what it gives up. */
function Way({
  way,
  work,
  onUse,
  level,
}: {
  way: Chosen;
  work: Work;
  onUse: Props["onUse"];
  /** The level of its headings: under a goal's title, or right under the screen's. */
  level: 3 | 4;
}) {
  const Heading = level === 3 ? "h3" : "h4";
  const cash = (amount: string) => money(amount, work.plan.home);
  const choices = new Map(choicesOf(work.plan.tree).map(({ choice }) => [choice.id, choice]));
  const { less } = way;
  const up = [
    !isZero(less.worst) && fill(text.compare.givesWorst, { amount: cash(less.worst) }),
    !isZero(less.average.amount) &&
      fill(text.compare.givesAverage, { amount: cash(less.average.amount) }),
    less.chanceBroke !== "0" && fill(text.compare.givesChance, { amount: less.chanceBroke }),
    !isZero(less.hours.amount) && fill(text.compare.givesHours, { amount: decimal(less.hours.amount) }),
  ].filter((given): given is string => given !== false);
  const used = way.picks.every(({ choice, option }) => work.picks[choice] === option);
  const row = (name: string, value: string) => (
    <div>
      <dt>{name}</dt>
      <dd>{value}</dd>
    </div>
  );
  return (
    <>
      <Heading className="part">{text.compare.choices}</Heading>
      {way.picks.length === 0 && <p>{text.compare.none}</p>}
      <ul className="picks">
        {oncePerLook(work, way.picks, (p) => p.choice).map(({ choice: id, option }) => {
          const choice = choices.get(id);
          return (
            <li key={id}>
              <span className="soft">{(choice && nameOf(work, choice)) || text.next.unnamed}</span>{" "}
              <strong>{choice?.options[option]?.label}</strong>
            </li>
          );
        })}
      </ul>
      <dl>
        {row(text.compare.worst, cash(way.worst))}
        {row(
          way.average.exact ? text.compare.average : text.compare.averageRounded,
          cash(way.average.amount),
        )}
        {row(text.compare.chance, chanceText(way.chanceBroke))}
        {row(text.compare.hours, decimal(way.hours.amount))}
        {work.wishes.length > 0 && row(text.compare.wished, cash(way.wished.amount))}
      </dl>
      <Heading className="part">{text.compare.gives}</Heading>
      {up.length === 0 ? (
        <p>{text.compare.givesNothing}</p>
      ) : (
        <ul className="gives">
          {up.map((given) => (
            <li key={given}>{given}</li>
          ))}
        </ul>
      )}
      <div className="buttons">
        <button
          type="button"
          disabled={used}
          onClick={() => onUse(way.picks)}
        >
          {used ? text.compare.used : text.compare.use}
        </button>
      </div>
    </>
  );
}
