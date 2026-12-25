import { usta } from '../content/usta.ts';
import { woven } from '../content/woven.ts';
import { floorBetween, likeliest, moodOdds, open, update, type Belief } from '../engine/belief.ts';
import type { Landing, Mood, Move, Visible } from '../engine/types.ts';
import type { Messages } from './i18n.ts';
import { narrow, stretchedOdds, thumb } from './ledger.ts';

/** The first haggle of a new player. From this seed, whoever follows the tips meets all four moods and presses all four
 *  buttons in the first four moves, and each button does its work. The cat exposes two bluffs: she looks calm and is
 *  offended, and later the other way round. It ends with five beads and with every move played by the rule of thumb in the
 *  ledger. `tips.test.ts` checks it. */
export const FIRST_SEED = 101810692;

/** A move of the haggle so far: what the player saw before it, and how it landed. */
export interface Step { before: Visible; how: Landing | null }

/** What the first haggle suggests: how to read her, and what to do. */
export interface Tip { read: keyof Messages['tips'] | null; act: keyof Messages['tips']; mood: Mood; move: Move }

/** What a perfect reader makes of all that the player has seen. Nobody tells it her secrets, so it can be wrong about her. */
function reader(h: Visible, past: readonly Step[]): Belief {
  const seen = [...past.map(({ before }) => before), h];
  return past.reduce((b, { how }, i) => (how ? update(b, usta, seen[i]!, how, seen[i + 1]!) : b), open(usta, woven, seen[0]!, true));
}

/** The move is that of the rule of thumb, so the ledger never contradicts a tip. The rest is the reason for it. */
export function tip(h: Visible, past: readonly Step[]): Tip {
  const b = reader(h, past), odds = moodOdds(b), floor = floorBetween(b), mood = likeliest(odds);
  if (h.sips === 0) return { read: null, act: 'last', mood, move: { verb: 'offer', amount: h.ask } };
  const again = past.some(({ before }) => !before.cat === !h.cat), verb = thumb(h, odds, floor);
  const read = h.cat ? (h.cat !== h.face ? 'catDiffers' : again ? 'catAgrees' : 'catFirst')
    : mood !== h.face ? 'faceDoubtful' : again ? 'noCatAgain' : 'noCat';
  if (verb === 'refuse') return { read, act: 'warm', mood, move: { verb } };
  if (verb === 'renegotiate') return { read, act: stretchedOdds(h) === 1 ? 'known' : Object.values(h.notes).includes('stretched') ? 'oneLeft' : 'unknown', mood, move: { verb } };
  if (verb === 'inspect') return { read, act: mood === 'offended' ? 'offended' : mood === 'stubborn' ? 'howMuch' : 'careful', mood, move: { verb } };
  // The offer goes to the top of the range that holds her floor, so that it is not too low. While that range is wide and
  // some tea is left, its top would give too much away, so the offer goes to the middle. One that was fair need not go up.
  const last = past.findLast(({ how }) => how === 'fair' || how === 'low' || how === 'insult')?.how, [low, high] = floor;
  return {
    read, mood, act: last && last !== 'fair' ? 'higher' : mood === 'stubborn' ? 'stubborn' : odds[3] > 0.05 ? 'polite' : 'nothingToCatch',
    move: { verb, amount: last === 'fair' ? h.offered : h.sips > 2 && !narrow(floor, h.list) ? Math.round((low + high) / 20) * 10 : high },
  };
}
