import { expect, test } from 'vitest';
import { usta } from '../content/usta.ts';
import { dice } from '../engine/dice.ts';
import { MOODS, type Move, type Piece } from '../engine/types.ts';
import { bluffs, noFaces, review, tally, wilson } from './ledger.ts';

const piece: Piece = { id: 'woven', list: 3500, room: [15, 35] };
/** The haggle that PLAN.md follows move by move. */
const moves: Move[] = [{ verb: 'offer', amount: 1900 }, { verb: 'inspect' }, { verb: 'renegotiate' }, { verb: 'inspect' }, { verb: 'refuse' }, { verb: 'inspect' }, { verb: 'refuse' }, { verb: 'offer', amount: 2530 }];

test('the ledger of the haggle in the plan', () => {
  const { lines, floor, won } = review(piece, usta, 1690, moves);
  expect([floor, Math.round(100 * won), lines.length]).toEqual([2370, 86, 8]);
  for (const line of lines) {
    expect(line.odds.reduce((a, b) => a + b, 0)).toBeCloseTo(1, 9);
    expect(line.odds[MOODS.indexOf(line.mood)]).toBeGreaterThan(0);
    if (line.cat) expect(line.odds[MOODS.indexOf(line.cat)]).toBeCloseTo(1, 9); // the cat settles it
    expect(line.floor[0]).toBeLessThanOrEqual(line.floor[1]);
  }
  // The chance that the reader gave to her true mood. At 4 sips she was stubborn behind a businesslike face.
  expect(lines.map((l) => Math.round(100 * l.odds[MOODS.indexOf(l.mood)]!))).toEqual([100, 100, 86, 4, 88, 25, 100, 100]);
  // Her first drop leaves two floors possible, and her second leaves one.
  expect(lines.map((l) => l.floor)).toEqual([[2290, 2910], [2290, 2910], [2290, 2910], [2360, 2370], [2360, 2370], [2370, 2370], [2370, 2370], [2370, 2370]]);
  expect(lines.map((l) => l.suited)).toEqual(['offer', 'inspect', 'renegotiate', 'renegotiate', 'refuse', 'inspect', 'refuse', 'offer']);
});

test('counting her faces', () => {
  const { lines } = review(piece, usta, 1690, moves);
  const faces = tally(noFaces(), lines);
  expect(bluffs(faces)).toEqual({ seen: 8, bluffed: lines.filter((l) => l.face !== l.mood).length });
  expect(noFaces().flat()).toHaveLength(16);
});

test('Wilson’s interval', () => {
  const near = (got: readonly number[], want: number[]) => got.forEach((x, i) => expect(x).toBeCloseTo(want[i]!, 3));
  near(wilson(0, 7), [0, 0.354]);
  near(wilson(2, 8), [0.071, 0.591]);
  near(wilson(25, 100), [0.175, 0.343]);
  expect(wilson(0, 0)).toEqual([0, 1]);
  // It keeps its promise: about 95% of intervals hold the true bluff rate of 25%.
  const d = dice(2026);
  let held = 0;
  const runs = 20_000, n = 40;
  for (let r = 0; r < runs; r++) {
    let hits = 0;
    for (let i = 0; i < n; i++) hits += +d.chance(usta.bluff);
    const [low, high] = wilson(hits, n);
    held += +(low <= 0.25 && 0.25 <= high);
  }
  expect(held / runs).toBeGreaterThan(0.93);
  expect(held / runs).toBeLessThan(0.98);
});
