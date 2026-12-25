import { type CSSProperties, useMemo } from "react";
import { type Spot, layOut, nextId, stretchId } from "./layout";
import { type Turns, branchesOf, stretchAt } from "./plan";
import { fill, shortDay, text } from "./text";
import { type Look, branchingFacts, cardFacts } from "./treeFacts";

/** The same plan as the drawing, as nested lists. Each part is a button with the same label, and it lists every item.
 * A level goes in by a thin line, and the order is that of the tree, from top to bottom. */
export function Outline({ look }: { look: Look }) {
  const spots = useMemo(
    () => new Map(layOut(look.work.plan, look.folded, {}).spots.map((s) => [s.id, s])),
    [look.work.plan, look.folded],
  );
  return (
    <ul className="outline">
      <Stretch turns={[]} look={look} spots={spots} />
    </ul>
  );
}

type Level = { turns: Turns; look: Look; spots: Map<string, Spot> };

type StretchFacts = NonNullable<ReturnType<typeof cardFacts>>;

/** The name of a stretch, with its chance and whether it is picked: the same in the list and in the drawing */
export function StretchTitle({ f }: { f: StretchFacts }) {
  return (
    <>
      <strong>{f.name}</strong>
      {f.weight && (
        <span
          className={f.isOpen ? "share open" : "share"}
          title={f.weight}
          style={{ "--share": `${f.portion}%` } as CSSProperties}
        >
          {f.share}
        </span>
      )}
      {f.picked && <span className="tag">{text.tree.picked}</span>}
    </>
  );
}

/** The last line of a stretch: how it ends, or how much is folded away */
export function StretchEnd({ f }: { f: StretchFacts }) {
  return (
    <>
      {f.isEnd && f.sure && <span aria-hidden="true">{f.sure.failure ? "✕" : "✓"}</span>}
      {f.isFolded ? fill(text.tree.hidden, { n: f.hidden }) : f.endText}
    </>
  );
}

/** A stretch of time, with the choice or event after it and the stretches that follow that. */
function Stretch({ turns, look, spots }: Level) {
  const spot = spots.get(stretchId(turns));
  const f = spot ? cardFacts(look, spot) : null;
  if (!spot || !f) return null;
  const next = stretchAt(look.work.plan.tree, turns)?.next;
  const after = !f.isEnd && !f.isFolded && next && next.kind !== "stop" ? next : null;
  return (
    <li className="stretch-line">
      <div className="entry-row">
        <button
          type="button"
          data-spot={f.id}
          aria-label={f.spoken}
          aria-pressed={f.on}
          onClick={() => look.onSelect({ turns, part: "stretch" })}
          className={["entry", f.mark, f.old && "faded", f.aside && "aside", f.on && "on"].filter(Boolean).join(" ")}
        >
          <span className="entry-title">
            <StretchTitle f={f} />
          </span>
          {turns.length === 0 && (
            <span className="entry-line">
              <span>{text.tree.bank}</span>
              <span>{f.bank}</span>
            </span>
          )}
          {f.rows.map((row, n) => (
            <span className="entry-line" key={n}>
              <span>{row.what}</span>
              <span>{row.amount}</span>
            </span>
          ))}
          {(f.isFolded || f.isEnd) && (
            <span className="entry-foot">
              <StretchEnd f={f} />
            </span>
          )}
        </button>
        {!f.isEnd && (
          <button
            type="button"
            className="fold"
            aria-expanded={!f.isFolded}
            aria-label={fill(text.punctuation.labelled, {
              name: f.isFolded ? text.tree.unfold : text.tree.fold,
              value: f.name,
            })}
            onClick={() => look.onFold(f.id)}
          >
            <span aria-hidden="true">{f.isFolded ? "+" : "−"}</span>
          </button>
        )}
      </div>
      {after && (
        <ul className="kids">
          <Branch turns={turns} look={look} spots={spots} />
          {branchesOf(after).map((_, n) => (
            <Stretch key={n} turns={[...turns, n]} look={look} spots={spots} />
          ))}
        </ul>
      )}
    </li>
  );
}

/** The choice or event after a stretch. */
function Branch({ turns, look, spots }: Level) {
  const spot = spots.get(nextId(turns));
  const f = spot ? branchingFacts(look, spot) : null;
  if (!spot || !f) return null;
  return (
    <li className="branch-line">
      <button
        type="button"
        data-spot={f.id}
        aria-label={f.spoken}
        aria-pressed={f.on}
        onClick={() => look.onSelect({ turns, part: "next" })}
        className={["nextbox", f.aside && "aside", f.on && "on"].filter(Boolean).join(" ")}
      >
        <strong>{f.name}</strong>
        <span className="when">{shortDay(f.day)}</span>
        {f.alike && <span className="look">{f.alike.tag}</span>}
        {f.isChoice && <span className="tag">{f.pick}</span>}
      </button>
    </li>
  );
}
