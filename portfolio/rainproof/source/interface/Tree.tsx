import {
  type Edge,
  Handle,
  type Node,
  type NodeProps,
  Panel,
  Position,
  ReactFlow,
  ReactFlowProvider,
  useReactFlow,
} from "@xyflow/react";
import {
  type CSSProperties,
  type KeyboardEvent,
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
} from "react";
import type { Answer } from "./api";
import { itemKind } from "./Field";
import { type Selected, itemAmount } from "./Form";
import { type Offsets, type Spot, card, layOut, linesOn, nextId, stretchId } from "./layout";
import {
  type Turns,
  type Work,
  branchAt,
  groupName,
  isReached,
  key,
  startsWith,
  stretchAt,
} from "./plan";
import { percent } from "./scale";
import { fill, listText, longDay, money, percentText, shortDay, text, typedMoney } from "./text";

type Look = {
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
const LookContext = createContext<Look | null>(null);

type Part = Node<{ spot: Spot }, "part">;

/** A part of the tree. A card is a stretch of time, a rounded box is a choice of the user's, and a
 * circle is something that can happen. */
function PartView({ data: { spot } }: NodeProps<Part>) {
  const look = useContext(LookContext);
  if (!look) return null;
  return (
    <>
      <Handle type="target" position={Position.Left} isConnectable={false} />
      {spot.kind === "stretch" ? (
        <Card spot={spot} {...look} />
      ) : (
        <Branching spot={spot} {...look} />
      )}
      <Handle type="source" position={Position.Right} isConnectable={false} />
    </>
  );
}

const isOn = (selected: Selected | null, spot: Spot): boolean =>
  selected !== null &&
  selected.part === (spot.kind === "stretch" ? "stretch" : "next") &&
  key(selected.turns) === key(spot.turns);

function Card({ spot, ...look }: Look & { spot: Spot }) {
  const { work, selected, ends, stale, wrong, shown, folded, onSelect, onFold } = look;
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
  const lines = linesOn(items.length);
  const listed = items.length > lines ? items.slice(0, lines - 1) : items;
  const isFolded = folded.has(id);
  const mark = isEnd && sure ? (sure.failure ? "risky" : "safe") : "";
  const aside = !isReached(work, turns) || (shown !== null && !startsWith(shown, turns));
  const spoken = fill(text.tree.openStretch, {
    name: listText([name, weight, picked && text.tree.picked].filter((w): w is string => Boolean(w))),
    items:
      listText(items.map((i) => `${i.what || itemKind(i.kind)} ${itemAmount(i, plan)}`)) ||
      text.tree.nothing,
    end: isFolded ? fill(text.tree.hidden, { n: spot.hidden }) : wrong ? "" : (endText ?? ""),
  });
  return (
    <div
      className={["card", mark, old && "faded", aside && "aside", isOn(selected, spot) && "on"]
        .filter(Boolean)
        .join(" ")}
    >
      <button
        type="button"
        data-spot={id}
        aria-label={spoken}
        aria-pressed={isOn(selected, spot)}
        tabIndex={turns.length === 0 ? 0 : -1}
        onClick={() => onSelect({ turns, part: "stretch" })}
      >
        <span className="head">
          <strong>{name}</strong>
          {weight && (
            <span
              className={isOpen ? "share open" : "share"}
              title={weight}
              style={{ "--share": `${(100 * part) / total}%` } as CSSProperties}
            >
              {share}
            </span>
          )}
          {picked && <span className="tag">{text.tree.picked}</span>}
        </span>
        {turns.length === 0 && (
          <span className="line">
            <span>{text.tree.bank}</span>
            <span>{typedMoney(plan.opening, plan.home)}</span>
          </span>
        )}
        {listed.map((item, n) => (
          // Items have no other name than their place.
          <span className="line" key={n}>
            <span>{item.what || itemKind(item.kind)}</span>
            <span>{itemAmount(item, plan)}</span>
          </span>
        ))}
        {listed.length < items.length && (
          <span className="line soft">
            {fill(text.tree.more, { n: items.length - listed.length })}
          </span>
        )}
        {(isFolded || isEnd) && (
          <span className="foot">
            {isEnd && sure && <span aria-hidden="true">{sure.failure ? "✕" : "✓"}</span>}
            {isFolded ? fill(text.tree.hidden, { n: spot.hidden }) : endText}
          </span>
        )}
      </button>
      {!isEnd && (
        <button
          type="button"
          className="fold nodrag"
          aria-expanded={!isFolded}
          aria-label={fill(text.punctuation.labelled, {
            name: isFolded ? text.tree.unfold : text.tree.fold,
            value: name,
          })}
          onClick={() => onFold(id)}
        >
          <span aria-hidden="true">{isFolded ? "+" : "−"}</span>
        </button>
      )}
    </div>
  );
}

function Branching({ spot, work, selected, shown, onSelect }: Look & { spot: Spot }) {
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
  return (
    <div
      className={[spot.kind, alike && "alike", aside && "aside", isOn(selected, spot) && "on"]
        .filter(Boolean)
        .join(" ")}
    >
      <button
        type="button"
        data-spot={id}
        aria-label={[
          fill(isChoice ? text.tree.openChoice : text.tree.openEvent, {
            name,
            day: longDay(next.day),
            pick: pick ?? text.tree.open,
          }),
          alike?.spoken,
        ]
          .filter(Boolean)
          .join(" ")}
        aria-pressed={isOn(selected, spot)}
        tabIndex={-1}
        onClick={() => onSelect({ turns, part: "next" })}
      >
        <strong>{name}</strong>
        <span className="when soft">
          {shortDay(next.day)}
          {alike && <span className="look">{alike.tag}</span>}
        </span>
        {isChoice && <span className="tag">{pick ?? text.tree.open}</span>}
      </button>
    </div>
  );
}

const partTypes = { part: PartView };
// React Flow's own help is not used, because the parts are ordinary buttons.
const quiet = Object.fromEntries(
  [
    "node.a11yDescription.default",
    "node.a11yDescription.keyboardDisabled",
    "edge.a11yDescription.default",
  ].map((name) => [name, ""]),
);
// Otherwise a screen reader would call every part a "node".
const plain = { "aria-roledescription": undefined };
const calm = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/** What the user folded away and moved. It is not part of the plan. */
export type Arranged = { folded: ReadonlySet<string>; offsets: Offsets };
export const tidy: Arranged = { folded: new Set(), offsets: {} };

type Props = Pick<Look, "work" | "selected" | "stale" | "wrong" | "shown" | "onSelect"> & {
  answer: Answer | null;
  arranged: Arranged;
  onArrange: (change: (old: Arranged) => Arranged) => void;
  /** Changes when another plan is opened, so that the whole tree is shown again. */
  opened: number;
};

export function Tree(props: Props) {
  return (
    <section className="panel tree" aria-labelledby="tree-title">
      <h2 id="tree-title">{text.tree.title}</h2>
      <p className="soft">
        {text.tree.help} {props.work.alike.length > 0 && text.tree.alikeHelp}
      </p>
      <ReactFlowProvider>
        <Canvas {...props} />
      </ReactFlowProvider>
    </section>
  );
}

function Canvas({
  work,
  selected,
  answer,
  stale,
  wrong,
  shown,
  opened,
  arranged: { folded, offsets },
  onArrange,
  onSelect,
}: Props) {
  const flow = useReactFlow<Part>();
  const box = useRef<HTMLDivElement>(null);
  const setOffsets = useCallback(
    (change: (old: Offsets) => Offsets) =>
      onArrange((old) => ({ ...old, offsets: change(old.offsets) })),
    [onArrange],
  );

  const picture = useMemo(() => layOut(work.plan, folded, offsets), [work.plan, folded, offsets]);
  const ends = useMemo(() => new Map(answer?.ends.map((e) => [key(e.turns), e])), [answer]);
  const marks = useMemo(() => new Map(answer?.marks.map((m) => [key(m.turns), m.lasts])), [answer]);

  const parts = useMemo<Part[]>(
    () =>
      picture.spots.map((spot) => ({
        id: spot.id,
        type: "part",
        position: { x: spot.x, y: spot.y },
        width: spot.width,
        height: spot.height,
        zIndex: 2,
        domAttributes: plain,
        data: { spot },
      })),
    [picture],
  );
  const lines = useMemo<Edge[]>(
    () =>
      picture.lines.map(({ id, from, to, turns }) => {
        const lasts = id.endsWith("-") || wrong ? undefined : marks.get(key(turns));
        const reached = isReached(work, turns);
        const on = shown ? startsWith(shown, turns) : reached;
        return {
          id,
          source: from,
          target: to,
          className: [lasts === false && "risky", lasts && "safe", !on && "aside"]
            .filter(Boolean)
            .join(" "),
          zIndex: on ? 1 : 0,
        };
      }),
    [picture, marks, work, shown, wrong],
  );

  /** Shows some parts, no larger than life. With a `center`, they stay large enough to read, and
   * those near the center are shown if there is no room for all. */
  const frame = useCallback(
    (spots: Spot[], center?: Spot) => {
      const size = box.current?.getBoundingClientRect();
      if (!size || spots.length === 0) return;
      const left = Math.min(...spots.map((s) => s.x));
      const top = Math.min(...spots.map((s) => s.y));
      const width = Math.max(...spots.map((s) => s.x + s.width)) - left;
      const height = Math.max(...spots.map((s) => s.y + s.height)) - top;
      const margin = 24;
      const head = 52; // The buttons above the tree.
      const [wide, high] = [size.width - 2 * margin, size.height - head - margin];
      const whole = Math.min(wide / width, high / height, 1);
      const zoom = Math.max(whole, center ? 0.6 : 0.1);
      // Moves the center to the middle, but leaves no empty space beside a drawing that is larger.
      const shift = (from: number, long: number, middle: number, room: number, edge: number) =>
        long * zoom <= room
          ? edge + (room - long * zoom) / 2 - from * zoom
          : Math.min(
              Math.max(edge + room / 2 - middle * zoom, edge + room - (from + long) * zoom),
              edge - from * zoom,
            );
      const at = center ?? { x: left, y: top, width, height };
      void flow.setViewport(
        {
          x: shift(left, width, at.x + at.width / 2, wide, margin),
          y: shift(top, height, at.y + at.height / 2, high, head),
          zoom,
        },
        { duration: calm() ? 0 : 200 },
      );
    },
    [flow],
  );

  // Shows everything when a plan is opened, and keeps in view what was just added or pointed at.
  const latest = useRef(picture);
  latest.current = picture;
  const selectedId = selected && (selected.part === "next" ? nextId : stretchId)(selected.turns);
  const count = picture.spots.length;
  const framed = useRef(-1);
  useEffect(() => {
    const { spots } = latest.current;
    const isNew = framed.current !== opened;
    framed.current = opened;
    frame(spots, (!isNew && spots.find((s) => s.id === selectedId)) || spots[0]);
    // Only when parts come or go: moving the view on every click would be confusing.
  }, [frame, opened, count]);
  useEffect(() => {
    if (!shown) return;
    const along = latest.current.spots.filter((s) => startsWith(shown, s.turns));
    frame(along, along.at(-1));
  }, [frame, shown]);

  // The lines only repeat what the buttons say, so screen readers leave them out.
  useEffect(() => {
    box.current?.querySelector(".react-flow__edges")?.setAttribute("aria-hidden", "true");
  }, []);

  const fold = useCallback(
    (id: string) =>
      onArrange((old) => {
        const changed = new Set(old.folded);
        if (!changed.delete(id)) changed.add(id);
        return { ...old, folded: changed };
      }),
    [onArrange],
  );

  /** Moves the keyboard to the part in the direction of an arrow key. */
  const walk = (event: KeyboardEvent) => {
    const id = (event.target as HTMLElement).dataset.spot;
    const here = picture.spots.find((s) => s.id === id);
    if (!here || event.ctrlKey || event.metaKey || event.altKey) return;
    const column = picture.spots
      .filter((s) => s.kind === here.kind && s.turns.length === here.turns.length)
      .sort((a, b) => a.y - b.y);
    const place = column.indexOf(here);
    const steps: Record<string, () => Spot | undefined> = {
      ArrowRight: () => {
        const ids = picture.lines.filter((l) => l.from === here.id).map((l) => l.to);
        return picture.spots.find((s) => s.id === ids[0]);
      },
      ArrowLeft: () => {
        const from = picture.lines.find((l) => l.to === here.id)?.from;
        return picture.spots.find((s) => s.id === from);
      },
      ArrowDown: () => column[place + 1],
      ArrowUp: () => column[place - 1],
      Home: () => picture.spots[0],
    };
    const to = steps[event.key]?.();
    if (!to) return;
    event.preventDefault();
    const element = box.current?.querySelector<HTMLElement>(`[data-spot="${to.id}"]`);
    element?.focus({ preventScroll: true });
    const size = box.current?.getBoundingClientRect();
    const spot = element?.getBoundingClientRect();
    if (!size || !spot) return;
    const outside =
      spot.left < size.left ||
      spot.right > size.right ||
      spot.top < size.top ||
      spot.bottom > size.bottom;
    if (outside) {
      const zoom = flow.getZoom();
      void flow.setCenter(to.x + to.width / 2, to.y + to.height / 2, {
        zoom,
        duration: calm() ? 0 : 200,
      });
    }
  };

  const look: Look = { work, selected, ends, stale, wrong, shown, folded, onSelect, onFold: fold };
  return (
    <LookContext.Provider value={look}>
      <div className="canvas" dir="ltr" ref={box} onKeyDown={walk}>
        <ReactFlow
          nodes={parts}
          edges={lines}
          nodeTypes={partTypes}
          onNodesChange={(changes) => {
            for (const change of changes) {
              if (change.type !== "position" || !change.position) continue;
              const { id, position } = change;
              const spot = picture.spots.find((s) => s.id === id);
              if (!spot || (position.x === spot.x && position.y === spot.y)) continue;
              // How far the part is from where it would be without any dragging of its own.
              const own = offsets[id] ?? { x: 0, y: 0 };
              const x = position.x - spot.x + own.x;
              const y = position.y - spot.y + own.y;
              setOffsets((old) => ({ ...old, [id]: { x, y } }));
            }
          }}
          nodesFocusable={false}
          edgesFocusable={false}
          nodesConnectable={false}
          elementsSelectable={false}
          disableKeyboardA11y
          ariaLabelConfig={quiet}
          nodeDragThreshold={4}
          deleteKeyCode={null}
          selectionKeyCode={null}
          multiSelectionKeyCode={null}
          panActivationKeyCode={null}
          zoomOnDoubleClick={false}
          zoomOnScroll={false}
          preventScrolling={false}
          onMove={(_, { zoom }) => box.current?.style.setProperty("--zoom", String(zoom))}
          minZoom={0.1}
          maxZoom={1.5}
        >
          <Panel position="top-right" className="tools">
            <button type="button" aria-label={text.tree.zoomOut} onClick={() => void flow.zoomOut()}>
              <span aria-hidden="true">−</span>
            </button>
            <button type="button" aria-label={text.tree.zoomIn} onClick={() => void flow.zoomIn()}>
              <span aria-hidden="true">+</span>
            </button>
            <button type="button" onClick={() => frame(picture.spots)}>
              {text.tree.showAll}
            </button>
            {(folded.size > 0 || Object.keys(offsets).length > 0) && (
              <button
                type="button"
                onClick={() => onArrange(() => tidy)}
              >
                {text.tree.tidy}
              </button>
            )}
          </Panel>
        </ReactFlow>
      </div>
    </LookContext.Provider>
  );
}

export const cardSizes = {
  "--card-head": `${card.head}px`,
  "--card-line": `${card.line}px`,
  "--card-foot": `${card.foot}px`,
} as React.CSSProperties;
