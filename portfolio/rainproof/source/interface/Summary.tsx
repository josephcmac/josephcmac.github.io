import { type ReactNode, useEffect, useState } from "react";
import { type Dated, dates } from "./api";
import type { Answered } from "./App";
import { calendarFile, download } from "./calendar";
import {
  type Work,
  choicesOf,
  hasInterestOrBands,
  isHidden,
  knownTurns,
  nameOf,
  oncePerLook,
  stretchAt,
} from "./plan";
import { chanceText, fill, longDay, money, signed, text, today, trailText } from "./text";

/** The dates as the user knows them. Choices that look alike are there once, without what the user does not know. */
const known = (work: Work, dates: Dated[]): Dated[] =>
  oncePerLook(work, dates, (entry) => (entry.kind === "choice" ? entry.id : null)).map((entry) =>
    entry.kind === "choice"
      ? { ...entry, trail: entry.trail.slice(0, knownTurns(work, entry.id, entry.turns).length) }
      : entry,
  );

/** What happens on a day, in words. */
function wordsOf(entry: Dated, work: Work): string {
  if (!("amount" in entry)) {
    const next = stretchAt(work.plan.tree, entry.turns)?.next;
    if (next?.kind === "choice") {
      return fill(text.summary.decide, { name: nameOf(work, next) || text.tree.choice });
    }
    return fill(isHidden(work, entry.turns) ? text.summary.happens : text.summary.know, {
      name: (next?.kind === "event" && next.what) || text.tree.event,
    });
  }
  switch (entry.kind) {
    case "pay-back":
      return fill(text.summary["pay-back"], { what: entry.what || text.items.help });
    case "loan-payment":
    case "loan":
      return fill(text.summary[entry.kind], { what: entry.what || text.items.loan });
    default:
      return entry.what || text.items[entry.kind];
  }
}

/** An amount with a sign: money in is positive and money out is negative. */
function amountOf(entry: Dated): string {
  if (!("amount" in entry)) return "";
  const out = entry.kind === "bill" || entry.kind === "pay-back" || entry.kind === "loan-payment";
  return signed(out ? "−" : "+", money(entry.amount, entry.currency));
}

/** The plan on one page, to print or to put in a calendar. */
export function Summary({
  answered,
  file,
  verdict,
}: {
  answered: Answered | null;
  file: string | null;
  verdict: ReactNode;
}) {
  const [found, setFound] = useState<{ work: Work; dates: Dated[] } | null>(null);
  const work = answered?.work ?? null;
  useEffect(() => {
    if (!work) return;
    const stop = new AbortController();
    void dates(work, stop.signal).then((result) => {
      if (stop.signal.aborted || !result.ok) return;
      setFound({ work, dates: known(work, result.answer.dates) });
    });
    return () => stop.abort();
  }, [work]);
  if (!work || !answered) return verdict;

  const { answer } = answered;
  const { home } = work.plan;
  const list = found?.work === work ? found.dates : [];
  const save = () =>
    download(
      `${file ?? "rainproof"}.ics`,
      "text/calendar",
      calendarFile(
        list.map((entry) => ({
          day: entry.day,
          title:
            "amount" in entry
              ? fill(text.summary.calendarTitle, {
                  what: wordsOf(entry, work),
                  amount: amountOf(entry),
                })
              : wordsOf(entry, work),
          about:
            entry.trail.length > 0
              ? fill(text.summary.calendarBranch, { trail: trailText(entry.trail) })
              : "",
        })),
        work.name || text.plan,
        file ?? "rainproof",
        new Date(),
      ),
    );

  const choices = oncePerLook(work, choicesOf(work.plan.tree), (found) => found.choice.id);
  const picks = choices.map(({ choice }): [string, string] => {
    const picked = work.picks[choice.id];
    const label = picked === undefined ? undefined : choice.options[picked]?.label;
    return [nameOf(work, choice) || text.next.unnamed, label ?? text.summary.open];
  });

  return (
    <>
      <h2 className="printed">{work.name || text.plan}</h2>
      {verdict}
      <section className="panel" aria-labelledby="summary-title">
        <h2 id="summary-title">{text.summary.title}</h2>
        <p className="soft">{fill(text.summary.made, { day: longDay(today()) })}</p>
        {answer.settled && (
          <p>
            {fill(text.summary.short, {
              worst: money(answer.worst.final, home),
              average: money(answer.average.amount, home),
              chance: chanceText(answer.chanceBroke),
            })}
          </p>
        )}
        {picks.length > 0 && <h3>{text.summary.picks}</h3>}
        <ul>
          {picks.map(([name, label], n) => (
            // Two choices may have one name, so the place is the only name.
            <li key={n}>
              {name} <strong>{label}</strong>
            </li>
          ))}
        </ul>
        <div className="buttons">
          <button type="button" onClick={() => window.print()}>
            {text.summary.print}
          </button>
          <button type="button" onClick={save}>
            {text.summary.calendar}
          </button>
        </div>
      </section>
      <section className="panel" aria-labelledby="dates-title">
        <h2 id="dates-title">{text.summary.dates}</h2>
        {!answer.settled && <p>{text.summary.datesOpen}</p>}
        <div className="across" tabIndex={0} role="region" aria-labelledby="dates-title">
          <table className="dates">
            <thead>
              <tr>
                <th scope="col">{text.summary.day}</th>
                <th scope="col">{text.summary.what}</th>
                <th scope="col" className="number">
                  {text.summary.amount}
                </th>
                <th scope="col">{text.summary.branch}</th>
              </tr>
            </thead>
            <tbody>
              {list.map((entry, n) => (
                <tr key={n}>
                  <td>{longDay(entry.day)}</td>
                  <td>{wordsOf(entry, work)}</td>
                  <td className="number">{amountOf(entry)}</td>
                  <td className="soft">{trailText(entry.trail)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <small>
          {hasInterestOrBands(work.plan) && `${text.summary.notListed} `}
          {text.summary.notProved}
        </small>
      </section>
    </>
  );
}
