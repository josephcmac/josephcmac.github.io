import * as fc from 'fast-check';
import { describe, expect, test } from 'vitest';
import { usta } from '../content/usta.ts';
import { dice } from './dice.ts';
import { begin, play, replay, SIPS } from './haggle.ts';
import { MOODS, TOPICS, type Haggle, type Landing, type Move, type Piece, type Topic } from './types.ts';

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

// fast-check answers with a promise. Without `await`, a test counts as passed even when its property fails.
describe('whatever the player does', () => {
  test('her price never rises and never drops below her floor', async () => {
    await fc.assert(fc.property(game, ([seed, moves]) => {
      const all = states(seed, moves);
      all.forEach((h, i) => {
        expect(h.ask).toBeGreaterThanOrEqual(h.secret.floor);
        if (i > 0) expect(h.ask).toBeLessThanOrEqual(all[i - 1]!.ask);
        if (h.result?.kind === 'deal') expect(h.result.price).toBeGreaterThanOrEqual(h.secret.floor);
      });
    }), { numRuns: 5000 });
  });

  test('offers only go up, and a lower one counts as the best one so far', async () => {
    await fc.assert(fc.property(game, fc.integer({ min: 1, max: 4000 }), ([seed, moves], amount) => {
      const all = states(seed, moves);
      all.forEach((h, i) => {
        expect(h.ask).toBeGreaterThanOrEqual(h.offered);
        if (i > 0) expect(h.offered).toBeGreaterThanOrEqual(all[i - 1]!.offered);
        if (amount < h.offered) expect(play(h, { verb: 'offer', amount }, usta)).toEqual(play(h, { verb: 'offer', amount: h.offered }, usta));
      });
    }), { numRuns: 2000 });
  });

  test('she drops a claim that was called, and comes back to one only after all four. It cannot be caught twice', async () => {
    let again = 0;
    await fc.assert(fc.property(fc.integer(), fc.array(fc.constantFrom<Move>({ verb: 'renegotiate' }, { verb: 'inspect' }), { minLength: 7, maxLength: 7 }), (seed, moves) => {
      for (const h of states(seed, moves)) {
        if (h.result || h.sips === 0 || !h.called.includes(h.claim)) continue;
        expect(new Set(h.called).size).toBe(4);
        expect(play(h, { verb: 'renegotiate' }, usta).events[0]).toEqual({ type: 'answer', how: 'wrong' });
        again++;
      }
    }), { numRuns: 5000 });
    expect(again).toBeGreaterThan(20);
  });

  test('the cat never lies', async () => {
    await fc.assert(fc.property(game, ([seed, moves]) => {
      for (const h of states(seed, moves)) if (h.cat) expect(h.cat).toBe(h.secret.mood);
    }), { numRuns: 5000 });
  });

  test('the talk ends when the tea does', async () => {
    await fc.assert(fc.property(fc.integer(), fc.array(move, { minLength: SIPS + 1, maxLength: SIPS + 1 }),
      (seed, moves) => { expect(states(seed, moves).at(-1)!.result).not.toBeNull(); }), { numRuns: 5000 });
  });

  test('the same seed and moves give the same game', async () => {
    await fc.assert(fc.property(game, ([seed, moves]) => {
      expect(replay(piece, usta, seed, moves)).toEqual(replay(piece, usta, seed, moves));
    }), { numRuns: 2000 });
  });

  test('an offer that is not a number was never made', async () => {
    await fc.assert(fc.property(game, fc.constantFrom(NaN, Infinity, -Infinity), ([seed, moves], amount) => {
      for (const h of states(seed, moves)) {
        const { next, events } = play(h, { verb: 'offer', amount }, usta);
        expect(next).toBe(h);
        expect(events).toEqual([]);
      }
    }), { numRuns: 1000, seed: 2026 });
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

test('the dice follow all seven mood tables, counted through play()', () => {
  const h = begin(piece, usta, 1), { floor, stretched } = h.secret;
  const told = TOPICS.find((topic) => !stretched.includes(topic))!;
  /** A move for each way of landing, with the claim that is on the table. */
  const lands: Record<Landing, [Move, Topic]> = {
    fair: [{ verb: 'offer', amount: floor + 300 }, told], low: [{ verb: 'offer', amount: floor - 10 }, told],
    insult: [{ verb: 'offer', amount: 10 }, told], walkaway: [{ verb: 'refuse' }, told],
    caught: [{ verb: 'renegotiate' }, stretched[0]!], wrong: [{ verb: 'renegotiate' }, told], admired: [{ verb: 'inspect' }, told],
  };
  // Each row of a table gets `turns` turns, each from its own seed. If the dice are right, a count is a sum of that many
  // independent draws of 0 or 1. By Hoeffding's inequality it is off by `limit` or more with a chance of at most
  // 2 exp(-2 limit² / turns), whatever the chance in the table is. There are 7 x 4 x 4 = 112 counts, so with this limit
  // the chance that a correct program fails anywhere is at most 112 x 2 exp(-2 limit² / turns) = 1 in 10,000.
  // The limit is 1.9% of the turns, and all chances in the tables are whole steps of 5%.
  const turns = 20_000, limit = Math.sqrt((turns / 2) * Math.log(112 * 2 * 10_000));
  for (const [how, [move, claim]] of Object.entries(lands) as [Landing, [Move, Topic]][]) for (const mood of MOODS) {
    const before = { ...h, claim, secret: { ...h.secret, mood } }, first = play(before, move, usta);
    expect(first.events[0]).toEqual({ type: 'answer', how });
    // A push while she is offended ends the talk, whatever the dice say. There is no next mood.
    if (mood === 'offended' && (how === 'walkaway' || how === 'insult' || how === 'wrong')) {
      expect(first.next.result).toEqual({ kind: 'no-deal' });
      continue;
    }
    const counts = MOODS.map(() => 0);
    for (let turn = 0, seed = 1; turn < turns; seed++) {
      const { next } = play({ ...before, rng: seed * 7919 }, move, usta);
      if (next.result) continue; // she took the fair offer
      counts[MOODS.indexOf(next.secret.mood)]!++; turn++;
    }
    counts.forEach((count, to) => {
      const chance = usta.temper[how][mood][to]!;
      if (chance === 0) expect(count).toBe(0);
      expect(Math.abs(count - (turns * chance) / 100), `${how}, ${mood} to ${MOODS[to]}`).toBeLessThan(limit);
    });
  }
});
