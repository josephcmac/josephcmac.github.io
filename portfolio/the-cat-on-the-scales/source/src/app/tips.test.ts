import { expect, test } from 'vitest';
import { usta } from '../content/usta.ts';
import { woven } from '../content/woven.ts';
import { MOODS, type GameEvent, type Move, type Visible } from '../engine/types.ts';
import { beadsFor, fits } from './ledger.ts';
import { openSession } from './session.ts';
import { FIRST_SEED, tip } from './tips.ts';

/** Plays a first haggle as its tips say. */
function follow(seed: number) {
  const session = openSession(woven, usta, seed, true);
  const views: Visible[] = [], moves: Move[] = [], events: GameEvent[][] = [], acts: string[] = [];
  for (let h = session.view(); !h.result; h = session.view()) {
    const { read, act, move } = tip(h, views);
    views.push(h); moves.push(move); acts.push(`${read}, ${act}`);
    expect(session.ledger()).toBeNull();
    events.push([...session.press(move)]);
    expect(events.at(-1)!.length).toBeGreaterThan(0);
  }
  return { views, moves, events, acts, ledger: session.ledger()! };
}

test('whoever follows the tips of the first haggle meets everything once', () => {
  const { views, moves, events, acts, ledger } = follow(FIRST_SEED);
  const moods = ledger.lines.map((line) => line.mood), happened = events.flat();
  // The first four moves have all four moods and all four buttons.
  expect(new Set(moods.slice(0, 4))).toEqual(new Set(MOODS));
  expect(new Set(moves.slice(0, 4).map((move) => move.verb))).toEqual(new Set(['offer', 'refuse', 'renegotiate', 'inspect']));
  // The cat confirms her face first, and on the second move he exposes a bluff.
  expect(acts.slice(0, 4)).toEqual(['catFirst, warm', 'catDiffers, stubborn', 'catAgrees, offended', 'noCat, known']);
  expect([views[1]!.face, views[1]!.cat, moods[1]]).toEqual(['warm', 'stubborn', 'stubborn']);
  // Not one tip is wrong about her, and none is a surprise in the end.
  expect(views.map((h) => h.cat ?? h.face)).toEqual(moods);
  expect(acts.at(-1)).toBe('null, last');
  expect(happened.filter((e) => e.type === 'shout').map((e) => e.line)).toEqual(['insaf', 'insaf', 'son-fiyat', 'hayirli-olsun']);
  expect([ledger.end.result, beadsFor(ledger.won)]).toEqual([{ kind: 'deal', price: 2990 }, 5]);
  // The tips and the rule of thumb in the ledger never contradict each other.
  expect(ledger.lines.filter((line) => line.sips > 0).map(fits)).toEqual(Array(7).fill(true));
});

test('a tip is always a move that she answers, with any dice', () => {
  for (let seed = 0; seed < 2000; seed++) expect(follow(seed).ledger.end.result).not.toBeNull();
});
