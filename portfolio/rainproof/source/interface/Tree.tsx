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
  useState,
} from "react";
import type { Answer } from "./api";
import { type Offsets, type Spot, card, layOut, nextId, stretchId } from "./layout";
import { Outline } from "./Outline";
import { useNarrow } from "./narrow";
import { isReached, key, startsWith } from "./plan";
import { type Look, branchingFacts, cardFacts } from "./treeFacts";
import { fill, shortDay, text } from "./text";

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

function Card({ spot, ...look }: Look & { spot: Spot }) {
  const f = cardFacts(look, spot);
  if (!f) return null;
  const { turns } = spot;
  const { onSelect, onFold } = look;
  return (
    <div className={["card", f.mark, f.old && "faded", f.aside && "aside", f.on && "on"].filter(Boolean).join(" ")}>
      <button
        type="button"
        data-spot={f.id}
        aria-label={f.spoken}
        aria-pressed={f.on}
        tabIndex={turns.length === 0 ? 0 : -1}
        onClick={() => onSelect({ turns, part: "stretch" })}
      >
        <span className="head">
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
        </span>
        {turns.length === 0 && (
          <span className="line">
            <span>{text.tree.bank}</span>
            <span>{f.bank}</span>
          </span>
        )}
        {f.listed.map((row, n) => (
          // Items have no other name than their place.
          <span className="line" key={n}>
            <span>{row.what}</span>
            <span>{row.amount}</span>
          </span>
        ))}
        {f.listed.length < f.rows.length && (
          <span className="line soft">{fill(text.tree.more, { n: f.rows.length - f.listed.length })}</span>
        )}
        {(f.isFolded || f.isEnd) && (
          <span className="foot">
            {f.isEnd && f.sure && <span aria-hidden="true">{f.sure.failure ? "✕" : "✓"}</span>}
            {f.isFolded ? fill(text.tree.hidden, { n: f.hidden }) : f.endText}
          </span>
        )}
      </button>
      {!f.isEnd && (
        <button
          type="button"
          className="fold nodrag"
          aria-expanded={!f.isFolded}
          aria-label={fill(text.punctuation.labelled, {
            name: f.isFolded ? text.tree.unfold : text.tree.fold,
            value: f.name,
          })}
          onClick={() => onFold(f.id)}
        >
          <span aria-hidden="true">{f.isFolded ? "+" : "−"}</span>
        </button>
      )}
    </div>
  );
}

function Branching({ spot, ...look }: Look & { spot: Spot }) {
  const f = branchingFacts(look, spot);
  if (!f) return null;
  const { alike } = f;
  return (
    <div className={[spot.kind, alike && "alike", f.aside && "aside", f.on && "on"].filter(Boolean).join(" ")}>
      <button
        type="button"
        data-spot={f.id}
        aria-label={f.spoken}
        aria-pressed={f.on}
        tabIndex={-1}
        onClick={() => look.onSelect({ turns: f.turns, part: "next" })}
      >
        <strong>{f.name}</strong>
        <span className="when soft">
          {shortDay(f.day)}
          {alike && <span className="look">{alike.tag}</span>}
        </span>
        {f.isChoice && <span className="tag">{f.pick}</span>}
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

/** The two ways to see the tree. */
type View = "list" | "drawing";
const memory = "rainproof-view";

/** The view that the user chose before, if any. A browser that refuses to remember has none. */
function remembered(): View | null {
  try {
    const old = localStorage.getItem(memory);
    return old === "list" || old === "drawing" ? old : null;
  } catch {
    return null;
  }
}

type Props = Pick<Look, "work" | "selected" | "stale" | "wrong" | "shown" | "onSelect"> & {
  answer: Answer | null;
  arranged: Arranged;
  onArrange: (change: (old: Arranged) => Arranged) => void;
  /** Changes when another plan is opened, so that the whole tree is shown again. */
  opened: number;
};

export function Tree(props: Props) {
  const { work, selected, answer, stale, wrong, shown, arranged, onArrange, onSelect } = props;
  const narrow = useNarrow();
  // Up to 64rem the list is the first view, and above it the drawing. A choice of the user's counts at any width.
  const [chosen, setChosen] = useState<View | null>(remembered);
  const view: View = chosen ?? (narrow ? "list" : "drawing");
  const choose = (next: View) => {
    setChosen(next);
    try {
      localStorage.setItem(memory, next);
    } catch {
      // The choice holds for this visit only.
    }
  };
  const ends = useMemo(() => new Map(answer?.ends.map((e) => [key(e.turns), e])), [answer]);
  const fold = useCallback(
    (id: string) =>
      onArrange((old) => {
        const changed = new Set(old.folded);
        if (!changed.delete(id)) changed.add(id);
        return { ...old, folded: changed };
      }),
    [onArrange],
  );
  const look: Look = { work, selected, ends, stale, wrong, shown, folded: arranged.folded, onSelect, onFold: fold };
  return (
    <section className="panel tree" aria-labelledby="tree-title">
      <h2 id="tree-title">{text.tree.title}</h2>
      <div role="group" aria-label={text.tree.view} className="views">
        <button type="button" aria-pressed={view === "list"} onClick={() => choose("list")}>
          {text.tree.asList}
        </button>
        <button type="button" aria-pressed={view === "drawing"} onClick={() => choose("drawing")}>
          {text.tree.asDrawing}
        </button>
      </div>
      <p className="soft">
        {view === "list" ? text.tree.helpList : text.tree.help} {work.alike.length > 0 && text.tree.alikeHelp}
      </p>
      {view === "list" ? (
        <Outline look={look} />
      ) : (
        <ReactFlowProvider>
          <Canvas {...props} onFold={fold} />
        </ReactFlowProvider>
      )}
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
  onFold,
}: Props & { onFold: (id: string) => void }) {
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

  const look: Look = { work, selected, ends, stale, wrong, shown, folded, onSelect, onFold };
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
