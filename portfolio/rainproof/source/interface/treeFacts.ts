import type { Answer } from "./api";
import { itemKind } from "./Field";
import { type Selected, itemAmount } from "./Form";
import { type Spot, linesOn } from "./layout";
import { type Turns, type Work, branchAt, groupName, isReached, key, startsWith, stretchAt } from "./plan";
import { percent } from "./scale";
import { fill, listText, longDay, money, percentText, shortDay, text, typedMoney } from "./text";

/** What the tree shows, for both of its views: the drawing and the list. */
export type Look = {
  work: Work;
  selected: Selected | null;
  /** The ends and marks of the last answer, by their turns. */
  ends: Map<string, Answer["ends"][number]>;
  /** The plan is being checked, so the last answer may be out of date. */
  stale: boolean;
  /** A field is empty or wrong, so the last answer is older than the plan: its ends are shown as old. */
  wrong: boolean;
  /** The branch that "Show me" points at. */
  shown: Turns | null;
  onSelect: (selected: Selected) => void;
  onFold: (id: string) => void;
  folded: ReadonlySet<string>;
};

export const isOn = (selected: Selected | null, spot: Spot): boolean =>
  selected !== null &&
  selected.part === (spot.kind === "stretch" ? "stretch" : "next") &&
  key(selected.turns) === key(spot.turns);

/** What a stretch of time says: its name, its items and how it ends. */
export function cardFacts(look: Look, spot: Spot) {
  const { work, selected, ends, stale, wrong, shown, folded } = look;
  const { plan, picks } = work;
  const { turns, id } = spot;
  const stretch = stretchAt(plan.tree, turns);
  if (!stretch) return null;
  const branch = branchAt(plan.tree, turns);
  const before = stretchAt(plan.tree, turns.slice(0, -1))?.next;
  const picked = branch !== null && before?.kind === "choice" && picks[before.id] === turns.at(-1);
  const name = branch ? branch.label : text.tree.start;
  // An open choice takes each option equally often in the random runs of the chart.
  const isOpen = branch !== null && before?.kind === "choice" && picks[before.id] === undefined;
  const [part, total] =
    before?.kind === "event" && branch && "weight" in branch
      ? [branch.weight, before.outcomes.reduce((sum, o) => sum + o.weight, 0)]
      : isOpen
        ? [1, before.options.length]
        : [0, 0];
  const share = total > 0 ? percentText(percent(part, total).replace("%", "")) : null;
  const weight = share && fill(isOpen ? text.tree.openShare : text.tree.share, { share });

  const end = ends.get(key(turns));
  const isEnd = stretch.next.kind === "stop";
  // An old answer is shown faded, with no sign and no colour, and it is not read out.
  const old = wrong && isEnd && end !== undefined;
  const sure = wrong ? undefined : end;
  const endText = !isEnd
    ? null
    : end
      ? end.failure
        ? fill(text.tree.short, {
            day: shortDay(end.failure.day),
            final: money(end.final, plan.home),
          })
        : fill(text.tree.lasts, { final: money(end.final, plan.home) })
      : stale
        ? text.tree.waiting
        : text.tree.unknown;

  const { items } = stretch;
  const rows = items.map((item) => ({ what: item.what || itemKind(item.kind), amount: itemAmount(item, plan) }));
  const lines = linesOn(items.length);
  const isFolded = folded.has(id);
  const mark = isEnd && sure ? (sure.failure ? "risky" : "safe") : "";
  const aside = !isReached(work, turns) || (shown !== null && !startsWith(shown, turns));
  const spoken = fill(text.tree.openStretch, {
    name: listText([name, weight, picked && text.tree.picked].filter((w): w is string => Boolean(w))),
    items: listText(rows.map((r) => `${r.what} ${r.amount}`)) || text.tree.nothing,
    end: isFolded ? fill(text.tree.hidden, { n: spot.hidden }) : wrong ? "" : (endText ?? ""),
  });
  return {
    id,
    turns,
    name,
    picked,
    isOpen,
    share,
    weight,
    portion: total > 0 ? (100 * part) / total : 0,
    isEnd,
    old,
    sure,
    endText,
    bank: typedMoney(plan.opening, plan.home),
    /** Every item, with its amount. */
    rows,
    /** The items the drawing has room for: one line less than all, if they do not fit. */
    listed: rows.length > lines ? rows.slice(0, lines - 1) : rows,
    hidden: spot.hidden,
    isFolded,
    mark,
    aside,
    on: isOn(selected, spot),
    spoken,
  };
}

/** What a choice or an event says. */
export function branchingFacts(look: Look, spot: Spot) {
  const { work, selected, shown } = look;
  const { turns, id } = spot;
  const next = stretchAt(work.plan.tree, turns)?.next;
  if (!next || next.kind === "stop") return null;
  const isChoice = next.kind === "choice";
  const name = next.what || (isChoice ? text.tree.choice : text.tree.event);
  const picked = isChoice ? work.picks[next.id] : undefined;
  const pick = isChoice && picked !== undefined ? next.options[picked]?.label : undefined;
  /** The letter of the group if the choice looks like others, or `""` if there is only one group. */
  const group = isChoice ? groupName(work, next.id) : null;
  const alike =
    group === null
      ? null
      : group === ""
        ? { tag: text.tree.alike, spoken: text.tree.openAlike }
        : {
            tag: fill(text.tree.alikeNamed, { name: group }),
            spoken: fill(text.tree.openAlikeNamed, { name: group }),
          };
  const aside = !isReached(work, turns) || (shown !== null && !startsWith(shown, turns));
  const spoken = [
    fill(isChoice ? text.tree.openChoice : text.tree.openEvent, {
      name,
      day: longDay(next.day),
      pick: pick ?? text.tree.open,
    }),
    alike?.spoken,
  ]
    .filter(Boolean)
    .join(" ");
  return {
    id,
    turns,
    isChoice,
    name,
    day: next.day,
    pick: pick ?? text.tree.open,
    alike,
    aside,
    on: isOn(selected, spot),
    spoken,
  };
}

