/** Replays the haggle that PLAN.md describes, then prints its ledger: what a perfect reader knew at each move. */
import { review } from '../src/app/ledger.ts';
import { begin, play } from '../src/engine/haggle.ts';
import { usta } from '../src/content/usta.ts';
import { MOODS, type Move, type Piece } from '../src/engine/types.ts';
const piece: Piece = { id: 'woven', list: 3500, room: [15, 35] };
const moves: Move[] = [{ verb: 'offer', amount: 1900 }, { verb: 'inspect' }, { verb: 'renegotiate' }, { verb: 'inspect' }, { verb: 'refuse' }, { verb: 'inspect' }, { verb: 'refuse' }, { verb: 'offer', amount: 2530 }];
let h = begin(piece, usta, 1690);
for (const m of moves) {
  const r = play(h, m, usta);
  console.log(`sips ${h.sips} ask ${h.ask} mood ${h.secret.mood} face ${h.face} cat ${h.cat} claim ${h.claim} | ${m.verb} -> ${JSON.stringify(r.events)}`);
  h = r.next;
}
const { lines, end, floor, won } = review(piece, usta, 1690, moves);
console.log(end.result, 'floor', floor, 'won', won, 'stretched', end.secret.stretched);
console.table(lines.map((l) => ({
  sips: l.sips, face: l.face, cat: l.cat ?? '', 'odds % (warm, businesslike, stubborn, offended)': l.odds.map((p) => (100 * p).toFixed(0)).join(' / '),
  'really': l.mood, 'odds on that %': +(100 * l.odds[MOODS.indexOf(l.mood)]!).toFixed(1),
  'floor, 90%': `${l.floor[0]} to ${l.floor[1]}`, pressed: l.pressed, suited: l.suited,
})));
