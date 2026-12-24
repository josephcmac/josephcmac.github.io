import { type Next, type Plan, type Stretch, type Turns, branchesOf, key } from "./plan.ts";

/** Where each part of the tree is drawn. Time runs from left to right, one column after another.
 * Every size is known in advance, so nothing has to be measured on the screen. */

export type Spot = {
  id: string;
  kind: "stretch" | "choice" | "event";
  turns: Turns;
  x: number;
  y: number;
  width: number;
  height: number;
  /** How many ends are folded away behind this part. */
  hidden: number;
};
export type Line = { id: string; from: string; to: string; turns: Turns };
export type Picture = { spots: Spot[]; lines: Line[] };
export type Offsets = Record<string, { x: number; y: number }>;

export const card = { width: 244, head: 44, line: 26, foot: 34, most: 6 };
const choice = { width: 172, height: 100 };
const event = { width: 120, height: 120 };
const gap = { x: 44, y: 16 };

export const stretchId = (turns: Turns): string => `s${key(turns)}`;
export const nextId = (turns: Turns): string => `n${key(turns)}`;

/** The lines on a card: its items, or one line that counts those that do not fit. */
export const linesOn = (items: number): number => Math.min(items, card.most);

/** The last line of a card says how a branch ends, or how much is folded away. */
const cardHeight = (s: Stretch, first: boolean, foot: boolean): number =>
  card.head + ((first ? 1 : 0) + linesOn(s.items.length)) * card.line + (foot ? card.foot : 8);

const countEnds = (next: Next): number =>
  next.kind === "stop" ? 1 : branchesOf(next).reduce((n, b) => n + countEnds(b.tree.next), 0);

/** `folded` has the parts after which the tree is folded away. `offsets` says how far the user has
 * dragged a part. Whatever comes after it moves along. */
export function layOut(plan: Plan, folded: ReadonlySet<string>, offsets: Offsets): Picture {
  const spots: Spot[] = [];
  const lines: Line[] = [];

  /** Places a stretch and all that follows, from `top` down. Returns the height that it takes and
   * the middle of its card. */
  const place = (s: Stretch, turns: Turns, x: number, top: number): [number, number] => {
    const own = stretchId(turns);
    const height = cardHeight(s, turns.length === 0, s.next.kind === "stop" || folded.has(own));
    const spot: Spot = {
      id: own, kind: "stretch", turns, x, y: top, width: card.width, height, hidden: 0,
    };
    spots.push(spot);
    if (s.next.kind === "stop") return [height, top + height / 2];
    if (folded.has(own)) {
      spot.hidden = countEnds(s.next);
      return [height, top + height / 2];
    }
    const size = s.next.kind === "choice" ? choice : event;
    const nextX = x + card.width + gap.x;
    const after: Spot = {
      id: nextId(turns), kind: s.next.kind, turns, x: nextX, y: 0, ...size, hidden: 0,
    };
    spots.push(after);
    lines.push({ id: `${own}-`, from: own, to: after.id, turns });
    const firstChild = spots.length;
    const middles: number[] = [];
    let down = top;
    branchesOf(s.next).forEach((b, n) => {
      const next = [...turns, n];
      const [taken, middle] = place(b.tree, next, nextX + size.width + gap.x, down);
      lines.push({ id: stretchId(next), from: after.id, to: stretchId(next), turns: next });
      middles.push(middle);
      down += taken + gap.y;
    });
    const children = down - gap.y - top;
    const tallest = Math.max(height, size.height, children);
    // Branches that are shorter than what leads to them are moved down to its middle.
    const shift = (tallest - children) / 2;
    for (const child of spots.slice(firstChild)) child.y += shift;
    const middle = ((middles[0] ?? top) + (middles.at(-1) ?? top)) / 2 + shift;
    const clamp = (h: number) => Math.min(Math.max(middle - h / 2, top), top + tallest - h);
    spot.y = clamp(height);
    after.y = clamp(size.height);
    return [tallest, spot.y + height / 2];
  };
  place(plan.tree, [], 0, 0);

  for (const spot of spots) {
    for (let n = 0; n <= spot.turns.length; n++) {
      const before = spot.turns.slice(0, n);
      const ids = [stretchId(before), nextId(before)];
      if (n === spot.turns.length && spot.kind === "stretch") ids.pop();
      for (const id of ids) {
        spot.x += offsets[id]?.x ?? 0;
        spot.y += offsets[id]?.y ?? 0;
      }
    }
  }
  return { spots, lines };
}
