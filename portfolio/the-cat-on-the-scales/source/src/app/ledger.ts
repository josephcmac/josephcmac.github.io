import { floorBetween, likeliest, moodOdds, open, update } from '../engine/belief.ts';
import { begin, play, roomWon, tidy, visible } from '../engine/haggle.ts';
import { MOODS, type Haggle, type Landing, type Mood, type Move, type Persona, type Piece, type Row, type Visible } from '../engine/types.ts';

type Range = readonly [low: number, high: number];

/** The button that suits each mood. */
export const SUITS = { warm: 'refuse', businesslike: 'renegotiate', stubborn: 'offer', offended: 'inspect' } as const satisfies Record<Mood, Move['verb']>;

/** The chance that her present claim is stretched and not called yet. Two of her four claims always are. */
export function stretchedOdds(h: Visible): number {
  if (h.called.includes(h.claim)) return 0;
  const note = h.notes[h.claim], known = Object.values(h.notes);
  return note ? +(note === 'stretched') : (2 - known.filter((x) => x === 'stretched').length) / (4 - known.length);
}

/** Her floor is known roughly when the range that holds it is not wider than this share of her first price. */
export const narrow = ([low, high]: Range, list: number): boolean => high - low <= 0.06 * list;

/**
 * The rule of thumb of the ledger: the button that suits her likeliest mood, unless that would throw the move away. It
 * is a good rule, not the best play, which would weigh every mood at once.
 */
export function thumb(h: Visible, odds: Row, floor: Range): Move['verb'] {
  const claim = stretchedOdds(h);
  let verb: Move['verb'] = SUITS[likeliest(odds)];
  // Do not push her while she may well be offended.
  if (odds[3] > 0.05 && (verb === 'refuse' || (verb === 'renegotiate' && claim < 1))) verb = 'inspect';
  // Do not offer before her price has shown roughly where her floor is. An offer that was fair may always come again.
  if (verb === 'offer' && h.offered < floor[1] && !narrow(floor, h.list)) verb = 'inspect';
  // Do not call or inspect a claim that cannot be stretched, and do not spend the last sip on looking.
  if (claim === 0 ? verb === 'renegotiate' || verb === 'inspect' : h.sips <= 1 && verb === 'inspect') verb = 'offer';
  return verb;
}

/** One line of the ledger: what you saw, what a perfect reader made of it, and what was true. */
export interface Line {
  sips: number; ask: number; face: Mood; cat: Mood | null;
  /** The chance of each mood, from everything you had seen up to then. */
  odds: Row;
  /** A range that held her floor with a chance of at least 90%. */
  floor: Range;
  mood: Mood; pressed: Move['verb']; suited: Move['verb'];
  /** How the move landed. At her last price there is nothing left to land. */
  how: Landing | null;
  /** Your offer, and the most that an offer could sensibly be. */
  amount: number | null; most: number;
}
export interface Ledger { lines: Line[]; end: Haggle; floor: number; won: number }

/** Whether a move followed the rule of thumb. An insult never does, and neither does an offer above her likely floor. */
export const fits = (l: Line): boolean => l.pressed === l.suited && l.how !== 'insult' && (l.amount ?? 0) <= l.most;

/** The haggle again from its seed and its moves, this time with her secrets and the odds side by side. */
export function review(piece: Piece, who: Persona, seed: number, moves: readonly Move[], firstOfTheDay = false): Ledger {
  let h = begin(piece, who, seed, firstOfTheDay);
  let b = open(who, piece, visible(h), firstOfTheDay);
  const lines: Line[] = [];
  for (const move of moves) {
    if (h.result) break;
    const odds = moodOdds(b), floor = floorBetween(b), turn = play(h, move, who);
    const answer = turn.events.find((e) => e.type === 'answer');
    lines.push({
      sips: h.sips, ask: h.ask, face: h.face, cat: h.cat, odds, floor,
      // With the glass empty, the only move left is to take her last price or leave it.
      mood: h.secret.mood, pressed: move.verb, suited: h.sips === 0 ? 'offer' : thumb(visible(h), odds, floor),
      how: answer?.how ?? null,
      amount: move.verb === 'offer' ? Math.min(h.ask, Math.max(tidy(move.amount), h.offered)) : null,
      most: h.sips === 0 ? h.ask : Math.max(floor[1], h.offered),
    });
    if (answer) b = update(b, who, visible(h), answer.how, visible(turn.next));
    h = turn.next;
  }
  return { lines, end: h, floor: h.secret.floor, won: roomWon(h) };
}

/** The glass beads for a deal: one for the deal itself, and one more at 20, 40, 60 and 80% of the room. The whole per cent
 *  that the player sees is what counts, so 80% never stands beside four beads. */
export const beadsFor = (won: number): number => Math.min(5, 1 + Math.floor(Math.round(100 * won) / 20));

/** Whether she gave her floor away in the end, by her prices or by her answers to offers. */
export const gaveAway = ({ lines }: Pick<Ledger, 'lines'>): boolean => narrow(lines.at(-1)!.floor, lines[0]!.ask);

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
