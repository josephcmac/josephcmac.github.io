import { expect, test } from 'vitest';
import { usta } from '../content/usta.ts';
import { dice } from '../engine/dice.ts';
import { begin, play, visible } from '../engine/haggle.ts';
import { MOODS, type Move, type Piece, type Topic, type Visible } from '../engine/types.ts';
import { beadsFor, bluffs, fits, gaveAway, noFaces, review, stretchedOdds, tally, thumb, wilson } from './ledger.ts';

const piece: Piece = { id: 'woven', list: 3500, room: [15, 35] };
/** A whole haggle, move by move. `tools/example.ts` prints its ledger. */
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
  expect(lines.map((l) => l.suited)).toEqual(['inspect', 'inspect', 'renegotiate', 'renegotiate', 'refuse', 'offer', 'refuse', 'offer']);
  // The insult at 7 sips, and the two inspections at 4 and 2 sips, did not follow the rule of thumb.
  expect(lines.map(fits)).toEqual([false, true, true, false, true, false, true, true]);
});

test('in the first haggle of the day the reader of the ledger knows that she starts warm, with the cat or without him', () => {
  const starts = Array.from({ length: 50 }, (_, seed) => review(piece, usta, seed, [{ verb: 'refuse' }], true).lines[0]!);
  for (const { mood, odds } of starts) expect([mood, ...odds.map((p) => +p.toFixed(9))]).toEqual(['warm', 1, 0, 0, 0]);
  expect(new Set(starts.map(({ cat }) => cat))).toEqual(new Set(['warm', null]));
});

test('the chance that her claim is stretched: two of the four always are', () => {
  const h = visible(begin(piece, usta, 1690));
  const odds = (notes: Visible['notes'], called: readonly Topic[] = []): number => stretchedOdds({ ...h, claim: 'age', notes, called });
  expect([odds({}), odds({ weight: 'true' }), odds({ weight: 'stretched' })]).toEqual([1 / 2, 2 / 3, 1 / 3]);
  // Both stretched ones are found, or both true ones.
  expect([odds({ weight: 'stretched', stamp: 'stretched' }), odds({ weight: 'true', stamp: 'true' })]).toEqual([0, 1]);
  // This one is known. Once it is called, she can't be caught with it again.
  expect([odds({ age: 'true' }), odds({ age: 'stretched' }), odds({ age: 'stretched' }, ['age'])]).toEqual([0, 1, 0]);
});

test('the rule of thumb never throws a move away', () => {
  // How often each danger came up. The test must not pass because nothing happened.
  const met = { spentClaim: 0, offended: 0, lastSip: 0, insult: 0, highOffer: 0 };
  for (let seed = 1; seed <= 300; seed++) {
    const d = dice(seed * 104729), siftah = seed % 5 === 0;
    const presses = Array.from({ length: 8 }, (): Move => {
      const verb = d.one(['offer', 'refuse', 'renegotiate', 'inspect'] as const);
      return verb === 'offer' ? { verb, amount: 1500 + 1500 * d.next() } : { verb };
    });
    let h = begin(piece, usta, seed * 7919, siftah);
    review(piece, usta, seed * 7919, presses, siftah).lines.forEach((line, i) => {
      const claim = stretchedOdds(visible(h)), { suited, how, sips } = line;
      if (claim === 0) { met.spentClaim++; expect(suited).not.toBe('renegotiate'); }
      if (line.odds[3] > 0.05) { met.offended++; expect(suited === 'refuse' || (suited === 'renegotiate' && claim < 1)).toBe(false); }
      if (sips === 1) { met.lastSip++; expect(suited).not.toBe('inspect'); }
      if (how === 'insult') { met.insult += +(suited === 'offer'); expect(fits(line)).toBe(false); }
      if (how === 'fair' && line.amount! > Math.max(line.floor[1], h.offered)) { met.highOffer += +(suited === 'offer'); expect(fits(line)).toBe(false); }
      h = play(h, presses[i]!, usta).next;
    });
  }
  for (const times of Object.values(met)) expect(times).toBeGreaterThan(20);
});

test('a fair offer may always be repeated, and no other one is made before her floor is known roughly', () => {
  const h = { ...visible(begin(piece, usta, 1690)), offered: 2900 }, stubborn = [0, 0, 1, 0] as const;
  expect(thumb(h, stubborn, [2300, 2900])).toBe('offer');
  expect(thumb(h, stubborn, [2300, 2910])).toBe('inspect');
  expect(thumb(h, stubborn, [2710, 2910])).toBe('offer');
});

test('the beads fit the per cent beside them, for every floor and every price', () => {
  for (let floor = 2280; floor <= 2980; floor += 10) for (let price = floor; price <= 3500; price += 10) {
    const won = (3500 - price) / (3500 - floor), shown = Math.round(100 * won);
    expect(beadsFor(won)).toBe(1 + [20, 40, 60, 80].filter((limit) => shown >= limit).length);
  }
  expect([0, 0.194, 0.2, 0.4, 0.6, 0.794, 0.8, 1].map(beadsFor)).toEqual([1, 1, 2, 3, 4, 4, 5, 5]);
});

test('her price gave her floor away only if little of the range is left', () => {
  const ledger = review(piece, usta, 1690, moves), { lines } = ledger, upTo = (n: number) => gaveAway({ lines: lines.slice(0, n) });
  expect([gaveAway(ledger), upTo(3), upTo(4)]).toEqual([true, false, true]);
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
