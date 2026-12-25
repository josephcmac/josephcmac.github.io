import * as fc from 'fast-check';
import { expect, test } from 'vitest';
import { usta } from '../content/usta.ts';
import { woven } from '../content/woven.ts';
import { MOODS, type GameEvent, type Move } from '../engine/types.ts';
import { beadsFor, fits, SUITS } from './ledger.ts';
import { openSession } from './session.ts';
import { FIRST_SEED, tip, type Step, type Tip } from './tips.ts';

/** Plays a first haggle as its tips say, except where the player has a move of their own. */
function follow(seed: number, own: readonly (Move | null)[] = []) {
  const session = openSession(woven, usta, seed, true), past: Step[] = [], tips: Tip[] = [], events: GameEvent[][] = [];
  for (let h = session.view(); !h.result; h = session.view()) {
    const hint = tip(h, past);
    expect(session.ledger()).toBeNull();
    const turn = [...session.press(own[past.length] ?? hint.move)];
    expect(turn.length).toBeGreaterThan(0);
    tips.push(hint); events.push(turn); past.push({ before: h, how: turn.find((e) => e.type === 'answer')?.how ?? null });
  }
  return { past, tips, events, ledger: session.ledger()! };
}

test('whoever follows the tips of the first haggle meets everything once', () => {
  const { past, tips, events, ledger } = follow(FIRST_SEED);
  const moods = ledger.lines.map((line) => line.mood), happened = events.flat();
  // The first four moves have all four moods and all four buttons.
  expect(new Set(moods.slice(0, 4))).toEqual(new Set(MOODS));
  expect(new Set(tips.slice(0, 4).map(({ move }) => move.verb))).toEqual(new Set(['offer', 'refuse', 'renegotiate', 'inspect']));
  // The cat confirms her face first, and on the second move he exposes a bluff. Later he does it again, the other way round.
  expect(tips.slice(0, 5).map(({ read, act }) => `${read}, ${act}`)).toEqual(['catFirst, warm', 'catDiffers, offended', 'noCat, known', 'catAgrees, stubborn', 'catAgrees, oneLeft']);
  expect([1, 5].map((i) => [past[i]!.before.face, past[i]!.before.cat, moods[i]])).toEqual([['businesslike', 'offended', 'offended'], ['offended', 'warm', 'warm']]);
  // Her face shows all four moods, and so does the cat. Each move lands as it should, and is the button beside that mood.
  for (const who of ['face', 'cat'] as const) expect(new Set(past.map(({ before }) => before[who]).filter(Boolean))).toEqual(new Set(MOODS));
  expect(past.map(({ how }) => how)).toEqual(['walkaway', 'admired', 'caught', 'fair', 'caught', 'walkaway', 'walkaway', null]);
  expect(ledger.lines.slice(0, 7).map(({ pressed }) => pressed)).toEqual(moods.slice(0, 7).map((mood) => SUITS[mood]));
  // Not one tip is wrong about her, or only a guess.
  expect(tips.map(({ mood }) => mood)).toEqual(moods);
  for (const { odds, mood } of ledger.lines) expect(odds[MOODS.indexOf(mood)]).toBeGreaterThan(0.8);
  expect([tips.at(-1)!.read, tips.at(-1)!.act]).toEqual([null, 'last']);
  expect(happened.filter((e) => e.type === 'shout').map((e) => e.line)).toEqual(['insaf', 'insaf', 'son-fiyat', 'hayirli-olsun']);
  expect([ledger.end.result, beadsFor(ledger.won)]).toEqual([{ kind: 'deal', price: 2550 }, 5]);
});

test('a tip is always a move that she answers, with any dice, and no offer of a tip is too low', () => {
  for (let seed = 0; seed < 2000; seed++) {
    const { past, ledger } = follow(seed);
    expect(ledger.end.result).not.toBeNull();
    expect(past.map(({ how }) => how)).not.toContain('low');
  }
});

test('a tip still makes sense to a player who does something else at times, and the ledger never contradicts it', async () => {
  const other: fc.Arbitrary<Move | null> = fc.oneof(
    fc.constantFrom<Move | null>(null, { verb: 'refuse' }, { verb: 'renegotiate' }, { verb: 'inspect' }),
    fc.record({ verb: fc.constant('offer' as const), amount: fc.integer({ min: 175, max: 340 }).map((n) => 10 * n) }),
  );
  const said = new Set<string>();
  await fc.assert(fc.property(fc.array(other, { minLength: 8, maxLength: 8 }), (own) => {
    const { past, tips, ledger } = follow(FIRST_SEED, own);
    ledger.lines.forEach((line, i) => {
      const { read, act, mood, move } = tips[i]!, { before } = past[i]!;
      said.add(act); if (read) said.add(read);
      if (line.sips === 0) return;
      if (!own[i]) expect(fits(line)).toBe(true);
      // What it says about the cat, about a bluff and about her claim is so.
      if (before.cat) expect(mood).toBe(before.cat);
      expect(read === 'catDiffers').toBe(before.cat !== null && before.cat !== before.face);
      expect(read === 'faceDoubtful').toBe(before.cat === null && mood !== before.face);
      if (move.verb === 'renegotiate') {
        const notes = Object.values(before.notes), found = (note: string) => notes.filter((x) => x === note).length;
        expect(act).toBe(before.notes[before.claim] === 'stretched' || found('true') === 2 ? 'known' : found('stretched') ? 'oneLeft' : 'unknown');
      }
      if (line.sips === 1) expect(move.verb).not.toBe('inspect');
      // It never names a price that she has already called too low, and never more than her own price.
      if (move.verb !== 'offer') return;
      const last = past.slice(0, i).findLast(({ how }) => how === 'fair' || how === 'low' || how === 'insult')?.how, [low, high] = line.floor;
      expect(act === 'higher').toBe(last === 'low' || last === 'insult');
      expect(move.amount).toBeLessThanOrEqual(before.ask);
      if (last === 'fair') expect(move.amount).toBe(before.offered);
      else {
        expect(move.amount).toBeGreaterThan(before.offered);
        // It goes to the top of the range that the ledger shows. When that is wider than 6% of her first price, it goes to
        // the middle, but not with the last two sips.
        expect(move.amount).toBe(high - low > 210 && line.sips > 2 ? Math.round((low + high) / 20) * 10 : high);
      }
    });
  }), { numRuns: 5000 });
  // Every tip there is comes up.
  expect([...said].sort()).toEqual([
    'careful', 'catAgrees', 'catDiffers', 'catFirst', 'faceDoubtful', 'higher', 'howMuch', 'known', 'last', 'noCat', 'noCatAgain', 'nothingToCatch', 'offended', 'oneLeft', 'polite', 'stubborn', 'unknown', 'warm',
  ]);
});
