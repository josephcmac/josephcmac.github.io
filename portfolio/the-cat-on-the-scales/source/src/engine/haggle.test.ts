import * as fc from 'fast-check';
import { describe, expect, test } from 'vitest';
import { usta } from '../content/usta.ts';
import { dice } from './dice.ts';
import { begin, play, replay, SIPS } from './haggle.ts';
import { MOODS, type Haggle, type Move, type Piece } from './types.ts';

const piece: Piece = { id: 'woven', list: 3500, room: [15, 35] };
const move: fc.Arbitrary<Move> = fc.oneof(
  fc.integer({ min: 1, max: 4000 }).map((amount): Move => ({ verb: 'offer', amount })),
  fc.constantFrom<Move>({ verb: 'refuse' }, { verb: 'renegotiate' }, { verb: 'inspect' }),
);
const game = fc.tuple(fc.integer(), fc.array(move, { minLength: 1, maxLength: 12 }));

/** Every state of a game, from the greeting to the end. */
function states(seed: number, moves: readonly Move[]): Haggle[] {
  const all = [begin(piece, usta, seed)];
  for (const m of moves) all.push(play(all.at(-1)!, m, usta).next);
  return all;
}

describe('whatever the player does', () => {
  test('her price never rises and never drops below her floor', () => {
    fc.assert(fc.property(game, ([seed, moves]) => {
      const all = states(seed, moves);
      all.forEach((h, i) => {
        expect(h.ask).toBeGreaterThanOrEqual(h.secret.floor);
        if (i > 0) expect(h.ask).toBeLessThanOrEqual(all[i - 1]!.ask);
        if (h.result?.kind === 'deal') expect(h.result.price).toBeGreaterThanOrEqual(h.secret.floor);
      });
    }), { numRuns: 5000 });
  });

  test('the cat never lies', () => {
    fc.assert(fc.property(game, ([seed, moves]) => {
      for (const h of states(seed, moves)) if (h.cat) expect(h.cat).toBe(h.secret.mood);
    }), { numRuns: 5000 });
  });

  test('the talk ends when the tea does', () => {
    fc.assert(fc.property(fc.integer(), fc.array(move, { minLength: SIPS + 1, maxLength: SIPS + 1 }),
      (seed, moves) => { expect(states(seed, moves).at(-1)!.result).not.toBeNull(); }), { numRuns: 5000 });
  });

  test('the same seed and moves give the same game', () => {
    fc.assert(fc.property(game, ([seed, moves]) => {
      expect(replay(piece, usta, seed, moves)).toEqual(replay(piece, usta, seed, moves));
    }), { numRuns: 2000 });
  });
});

test('every row of the mood tables adds up to 100', () => {
  for (const table of Object.values(usta.temper)) {
    for (const mood of MOODS) expect(table[mood].reduce<number>((a, b) => a + b, 0)).toBe(100);
  }
});

test('the dice follow the mood tables', () => {
  // Expected number of refusals before she puts the piece away: solve t = 1 + Q t.
  const Q = MOODS.map((m) => (m === 'offended' ? [0, 0, 0, 0] : usta.temper.walkaway[m].map((p) => p / 100)));
  let t = [1, 1, 1, 1];
  for (let i = 0; i < 500; i++) t = Q.map((row) => 1 + row.reduce<number>((s, p, j) => s + p * t[j]!, 0));
  const expected = usta.opening.reduce<number>((s, p, i) => s + (p / 100) * t[i]!, 0);

  const d = dice(2026);
  let total = 0;
  const games = 200_000;
  for (let g = 0; g < games; g++) {
    let mood = d.weighted(MOODS, usta.opening), n = 1;
    while (mood !== 'offended') { mood = d.weighted(MOODS, usta.temper.walkaway[mood]); n++; }
    total += n;
  }
  console.log({ expected, simulated: total / games });
  expect(total / games).toBeCloseTo(expected, 1);
});
