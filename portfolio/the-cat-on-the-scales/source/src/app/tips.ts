import type { Move, Visible } from '../engine/types.ts';
import type { Messages } from './i18n.ts';

/** The first haggle of a new player. From this seed, whoever follows the tips meets all four moods and presses all four
 *  buttons in the first four moves, sees the cat expose a bluff in the second, catches both stretched claims, wins five
 *  beads, and plays every move by the rule of thumb in the ledger. `tips.test.ts` checks it. */
export const FIRST_SEED = 112016;

/** What the first haggle suggests: how to read her, and what to do. */
export interface Tip { read: keyof Messages['tips'] | null; act: keyof Messages['tips']; move: Move }

const share = (price: number, percent: number): number => Math.round((price * percent) / 1000) * 10;

/** The tip knows only what the player sees now and saw `before`, so it can be wrong about her, just as the player can. */
export function tip(h: Visible, before: readonly Visible[]): Tip {
  if (h.sips === 0) return { read: null, act: 'last', move: { verb: 'offer', amount: h.ask } };
  const again = before.some((was) => !was.cat === !h.cat);
  const read = !h.cat ? (again ? 'noCatAgain' : 'noCat') : h.cat !== h.face ? 'catDiffers' : again ? 'catAgrees' : 'catFirst';
  const mood = h.cat ?? h.face, note = h.notes[h.claim];
  if (mood === 'warm') return { read, act: 'warm', move: { verb: 'refuse' } };
  if (mood === 'offended') return { read, act: 'offended', move: { verb: 'inspect' } };
  if (note === 'stretched' && !h.called.includes(h.claim)) return { read, act: 'known', move: { verb: 'renegotiate' } };
  if (mood === 'stubborn') return { read, act: 'stubborn', move: { verb: 'offer', amount: share(h.ask, 85) } };
  if (note) return { read, act: 'nothingToCatch', move: { verb: 'offer', amount: share(h.ask, 90) } };
  return { read, act: 'unknown', move: { verb: 'inspect' } };
}
