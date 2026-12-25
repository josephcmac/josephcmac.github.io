import { floorBetween, likeliest, moodOdds, open, update } from '../engine/belief.ts';
import { begin, play, roomWon, visible } from '../engine/haggle.ts';
import { MOODS, type Haggle, type Mood, type Move, type Persona, type Piece, type Row } from '../engine/types.ts';

/** The button that works best in each mood. */
export const SUITS = { warm: 'refuse', businesslike: 'renegotiate', stubborn: 'offer', offended: 'inspect' } as const satisfies Record<Mood, Move['verb']>;

/** One line of the ledger: what you saw, what a perfect reader made of it, and what was true. */
export interface Line {
  sips: number; ask: number; face: Mood; cat: Mood | null;
  /** The chance of each mood, from everything you had seen up to then. */
  odds: Row;
  /** A range that held her floor with a chance of 90%. */
  floor: readonly [low: number, high: number];
  mood: Mood; pressed: Move['verb']; suited: Move['verb'];
}
export interface Ledger { lines: Line[]; end: Haggle; floor: number; won: number }

/** The haggle again from its seed and its moves, this time with her secrets and the odds side by side. */
export function review(piece: Piece, who: Persona, seed: number, moves: readonly Move[], firstOfTheDay = false): Ledger {
  let h = begin(piece, who, seed, firstOfTheDay);
  let b = open(who, piece, visible(h), firstOfTheDay);
  const lines: Line[] = [];
  for (const move of moves) {
    if (h.result) break;
    const odds = moodOdds(b);
    lines.push({
      sips: h.sips, ask: h.ask, face: h.face, cat: h.cat, odds, floor: floorBetween(b),
      // With the glass empty, the only move left is to take her last price or leave it.
      mood: h.secret.mood, pressed: move.verb, suited: h.sips === 0 ? 'offer' : SUITS[likeliest(odds)],
    });
    const turn = play(h, move, who);
    const answer = turn.events.find((e) => e.type === 'answer');
    if (answer?.type === 'answer') b = update(b, who, visible(h), answer.how, visible(turn.next));
    h = turn.next;
  }
  return { lines, end: h, floor: h.secret.floor, won: roomWon(h) };
}

/** Her true mood (row) against her face (column), counted over every moment you have seen. */
export type Faces = number[][];
export const noFaces = (): Faces => MOODS.map(() => MOODS.map(() => 0));

export function tally(faces: Faces, lines: readonly Pick<Line, 'mood' | 'face'>[]): Faces {
  const next = faces.map((row) => [...row]);
  for (const { mood, face } of lines) next[MOODS.indexOf(mood)]![MOODS.indexOf(face)]!++;
  return next;
}

/** How many faces you have seen, and how many of them were bluffs. */
export function bluffs(faces: Faces): { seen: number; bluffed: number } {
  const seen = faces.flat().reduce((a, b) => a + b, 0);
  return { seen, bluffed: seen - faces.reduce((a, row, m) => a + row[m]!, 0) };
}

/**
 * Wilson's 95% interval for a share, from `hits` out of `n`. Unlike the textbook interval it
 * stays between 0 and 1 and is honest for small counts: 0 bluffs in 7 faces gives 0% to 35%.
 */
export function wilson(hits: number, n: number, z = 1.959964): readonly [low: number, high: number] {
  if (n === 0) return [0, 1];
  const p = hits / n, middle = p + (z * z) / (2 * n);
  const reach = z * Math.sqrt((p * (1 - p)) / n + (z * z) / (4 * n * n));
  const scale = 1 + (z * z) / n;
  return [Math.max(0, (middle - reach) / scale), Math.min(1, (middle + reach) / scale)];
}
