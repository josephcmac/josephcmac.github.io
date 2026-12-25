/** Replays the haggle that PLAN.md describes, then prints its ledger: what a perfect reader knew at each move, and what the rule of thumb says. */
import { fits, review } from '../src/app/ledger.ts';
import { usta } from '../src/content/usta.ts';
import { woven } from '../src/content/woven.ts';
import { begin, play } from '../src/engine/haggle.ts';
import { MOODS, type Move } from '../src/engine/types.ts';
import { table } from './games.ts';

const moves: Move[] = [{ verb: 'offer', amount: 1900 }, { verb: 'inspect' }, { verb: 'renegotiate' }, { verb: 'inspect' }, { verb: 'refuse' }, { verb: 'inspect' }, { verb: 'refuse' }, { verb: 'offer', amount: 2530 }];
let h = begin(woven, usta, 1690);
for (const move of moves) {
  const turn = play(h, move, usta);
  console.log(`sips ${h.sips} ask ${h.ask} mood ${h.secret.mood} face ${h.face} cat ${h.cat} claim ${h.claim} | ${move.verb} -> ${JSON.stringify(turn.events)}`);
  h = turn.next;
}
const { lines, end, floor, won } = review(woven, usta, 1690, moves);
console.log(end.result, 'floor', floor, 'won', won, 'stretched', end.secret.stretched, '\n');
table(['sips', 'face', 'cat', `odds % (${MOODS.join(', ')})`, 'really', 'odds on that %', 'floor, 90%', 'rule of thumb', 'pressed', 'landed', 'followed the rule'], ...lines.map((l) => [
  String(l.sips), l.face, l.cat ?? '', l.odds.map((p) => (100 * p).toFixed(0)).join(' / '), l.mood, (100 * l.odds[MOODS.indexOf(l.mood)]!).toFixed(1), l.floor.join(' to '),
  l.suited === 'offer' ? `offer, at most ${l.most}` : l.suited, l.amount === null ? l.pressed : `offer ${l.amount}`, l.how ?? 'a deal', fits(l) ? 'yes' : 'no',
]));
