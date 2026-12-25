import { expect, test } from 'vitest';
import { usta } from '../content/usta.ts';
import { bayes, floorBetween, floorOdds, likelihood, moodOdds, open, update, type Belief } from './belief.ts';
import { randomBot } from './bots.ts';
import { dice } from './dice.ts';
import { begin, play, visible } from './haggle.ts';
import { MOODS, type Persona, type Piece, type Row } from './types.ts';

const piece: Piece = { id: 'woven', list: 3500, room: [15, 35] };
const hagglers: Persona[] = [
  { ...usta, id: 'cirak', bluff: 0, catVisits: 70 }, usta,
  { ...usta, id: 'komsu', bluff: 45, catVisits: 40 }, { ...usta, id: 'buyukhanim', bluff: 75, catVisits: 30 },
];

/** Plays random games and hands every moment of them to `look`, with the reader's belief and the truth. */
function watch(who: Persona, games: number, look: (b: Belief, mood: number, floor: number) => void): void {
  for (let seed = 1; seed <= games; seed++) {
    const siftah = seed % 5 === 0;
    const bot = randomBot(dice(seed * 104729));
    let h = begin(piece, who, seed * 7919, siftah);
    let b = open(who, piece, visible(h), siftah);
    while (!h.result) {
      look(b, MOODS.indexOf(h.secret.mood), h.secret.floor);
      const turn = play(h, bot(visible(h), []), who);
      const answer = turn.events.find((e) => e.type === 'answer');
      if (answer?.type === 'answer') b = update(b, who, visible(h), answer.how, visible(turn.next));
      h = turn.next;
    }
  }
}

test('Bayes: a warm face lifts 30% to 79% for Usta, and says nothing for Büyükhanım', () => {
  const prior = usta.temper.fair.businesslike.map((p) => p / 100) as unknown as Row;
  expect(prior[0]).toBe(0.3);
  expect(bayes(prior, likelihood(usta, 'warm', null))[0]).toBeCloseTo(0.794, 3);
  expect(bayes(prior, likelihood(hagglers[3]!, 'warm', null))[0]).toBeCloseTo(0.3, 12);
  expect(bayes(prior, likelihood(usta, 'warm', 'stubborn'))).toEqual([0, 0, 1, 0]);
});

test('before the first move, the odds are the opening moods and an almost even floor', () => {
  const h = { ...visible(begin(piece, usta, 1)), face: 'warm', cat: null } as const;
  const b = open({ ...usta, bluff: 75 }, piece, h);
  moodOdds(b).forEach((p, m) => expect(p).toBeCloseTo(usta.opening[m]! / 100, 12));
  const floors = floorOdds(b);
  expect([b.floors[0], b.floors.at(-1), b.floors.length]).toEqual([2280, 2980, 71]);
  expect(floors[0]).toBeCloseTo(floors[1]! / 2, 12); // 2,275 to 2,280 is half a step
  expect(floors.at(-1)).toBeCloseTo(floors[1]! / 2, 12);
});

test('the truth never loses all its chance, and the odds always add up to 1', () => {
  for (const who of hagglers) {
    watch(who, 3000, (b, mood, floor) => {
      expect(b.odds[mood]![b.floors.indexOf(floor)]).toBeGreaterThan(0);
      expect(b.odds.flat().reduce((a, x) => a + x, 0)).toBeCloseTo(1, 9);
    });
  }
});

test('the odds are calibrated: what gets 80% happens 80% of the time', () => {
  for (const who of hagglers) {
    // Ten bins of stated chance. In each: how many times, the chance stated, and how often it was true.
    const bins = Array.from({ length: 10 }, () => ({ n: 0, said: 0, came: 0, spread: 0 }));
    let moments = 0, inside = 0, width = 0;
    watch(who, 5000, (b, mood, floor) => {
      moodOdds(b).forEach((p, m) => {
        const bin = bins[Math.min(9, Math.floor(p * 10))]!;
        bin.n++; bin.said += p; bin.came += +(m === mood); bin.spread += p * (1 - p);
      });
      const [low, high] = floorBetween(b, 0.9);
      moments++; inside += +(low <= floor && floor <= high); width += high - low;
    });
    for (const bin of bins) {
      if (bin.n === 0) continue;
      // If the odds are right, `came - said` has mean 0 and this variance. Five standard errors is the limit.
      expect(Math.abs(bin.came - bin.said)).toBeLessThan(5 * Math.sqrt(bin.spread) + 1e-6);
    }
    const coverage = inside / moments;
    console.log(who.id, 'the 90% interval for her floor holds it', (100 * coverage).toFixed(1) + '% of the time; mean width', Math.round(width / moments));
    expect(coverage).toBeGreaterThan(0.9);
    expect(coverage).toBeLessThan(0.97);
  }
}, 60_000);
