import { dice } from '../src/engine/dice.ts';
import { begin, play, roomWon, visible } from '../src/engine/haggle.ts';
import { planner, randomBot, type Bot } from '../src/engine/bots.ts';
import { usta } from '../src/content/usta.ts';
import type { GameEvent, Persona, Piece } from '../src/engine/types.ts';

const piece: Piece = { id: 'woven', list: 3500, room: [15, 35] };
const QUICK = Number(process.argv[2] ?? 20000);
const SLOW = Number(process.argv[3] ?? 600);
const only = process.argv[4]?.split(',');
const SIFTAH = process.argv[5] === 'siftah';

/** Mean and standard error of a sample, both in points out of 100. */
function summary(xs: readonly number[]): { mean: number; se: number } {
  const n = xs.length, mean = xs.reduce((a, b) => a + b, 0) / n;
  const variance = xs.reduce((a, x) => a + (x - mean) ** 2, 0) / (n - 1);
  return { mean: 100 * mean, se: 100 * Math.sqrt(variance / n) };
}
/** Half the width of a 95% confidence interval. */
const Z = 1.96;

function run(who: Persona, make: (seed: number) => Bot, games: number) {
  let deals = 0, dealShare = 0, moves = 0;
  const shares: number[] = [];
  const verbs: Record<string, number> = { offer: 0, refuse: 0, renegotiate: 0, inspect: 0 };
  // Game number `seed` is the same game for every player: same floor, same opening mood, same stretched claims.
  for (let seed = 1; seed <= games; seed++) {
    const bot = make(seed);
    let h = begin(piece, who, seed * 7919, SIFTAH);
    let heard: GameEvent[] = [];
    while (!h.result) {
      const move = bot(visible(h), heard);
      const buying = move.verb === 'offer' && move.amount >= h.ask;
      if (h.sips > 0 && !buying) verbs[move.verb]!++;
      const turn = play(h, move, who);
      h = turn.next; heard = turn.events; moves++;
    }
    const s = roomWon(h);
    shares.push(s);
    if (h.result.kind === 'deal') { deals++; dealShare += s; }
  }
  const total = Object.values(verbs).reduce((a, b) => a + b, 0) || 1;
  const { mean, se } = summary(shares);
  return {
    shares,
    row: {
      games, 'deals %': +(100 * deals / games).toFixed(1),
      'room won %': +mean.toFixed(1), '± (95%)': +(Z * se).toFixed(1),
      'when it closes %': +(100 * dealShare / (deals || 1)).toFixed(1),
      moves: +(moves / games).toFixed(1),
      'offer/refuse/renegotiate/inspect %': Object.values(verbs).map((n) => (100 * n / total).toFixed(0)).join(' / '),
    },
  };
}

const personas: Persona[] = [
  { ...usta, id: 'cirak', bluff: 0, catVisits: 70 },
  usta,
  { ...usta, id: 'komsu', bluff: 45, catVisits: 40 },
  { ...usta, id: 'buyukhanim', bluff: 75, catVisits: 30 },
].filter((p) => !only || only.includes(p.id));
/** The limits on the balance. Reading her must pay, and no button may be enough on its own. */
const broken: string[] = [];
/** A limit that lies inside a player's interval: more games are needed before the verdict can be trusted. */
const close: string[] = [];
for (const who of personas) {
  console.log(`\n${who.id}: bluff ${who.bluff}, cat ${who.catVisits}`);
  const all = {
    'random buttons': run(who, (s) => randomBot(dice(s * 104729)), QUICK),
    'only offers': run(who, () => (h) => ({ verb: 'offer', amount: h.sips ? h.ask * 0.85 : h.ask }), QUICK),
    'only walks': run(who, () => (h) => (h.sips ? { verb: 'refuse' } : { verb: 'offer', amount: h.ask }), QUICK),
    'only calls': run(who, () => (h) => (h.sips ? { verb: 'renegotiate' } : { verb: 'offer', amount: h.ask }), QUICK),
    'inspect then call': run(who, () => (h) => h.sips === 0 ? { verb: 'offer', amount: h.ask } : h.notes[h.claim] === 'stretched' && !h.called.includes(h.claim) ? { verb: 'renegotiate' } : { verb: 'inspect' }, QUICK),
    'low offers': run(who, () => (h) => ({ verb: 'offer', amount: h.sips ? 2280 : h.ask }), QUICK),
    'trusts her face': run(who, (s) => planner(who, piece, 'face', dice(s * 15485863)), SLOW),
    'watches the cat too': run(who, (s) => planner(who, piece, 'both', dice(s * 15485863)), SLOW),
  };
  console.table(Object.fromEntries(Object.entries(all).map(([player, r]) => [player, r.row])));
  const won = (player: keyof typeof all) => all[player].row['room won %'];
  // What the cat is worth. Both careful players met the same games, so the difference is taken
  // game by game: the luck of the draw cancels, and the interval is narrower than for two separate samples.
  const face = all['trusts her face'].shares;
  const cat = summary(all['watches the cat too'].shares.map((s, i) => s - face[i]!));
  console.log(`The cat is worth ${cat.mean.toFixed(1)} ± ${(Z * cat.se).toFixed(1)} points (95%, paired over ${face.length} games).`);
  for (const [player, r] of Object.entries(all)) {
    const limit = player === 'watches the cat too' ? 70 : player === 'random buttons' ? 40 : player.startsWith('only') ? 55 : null;
    if (limit !== null && Math.abs(r.row['room won %'] - limit) <= r.row['± (95%)']) close.push(`${who.id}: ${player}, ${r.row['room won %']} ± ${r.row['± (95%)']}%, limit ${limit}%`);
  }
  if (won('watches the cat too') < 70) broken.push(`${who.id}: a careful player wins only ${won('watches the cat too')}%`);
  if (won('random buttons') >= 40) broken.push(`${who.id}: random buttons win ${won('random buttons')}%`);
  for (const one of ['only offers', 'only walks', 'only calls'] as const) if (won(one) > 55) broken.push(`${who.id}: ${one} win ${won(one)}%`);
}
if (close.length) console.log(`\nToo close to call with this many games:\n${close.join('\n')}`);
console.log(broken.length ? `\nLimits broken:\n${broken.join('\n')}` : '\nEvery limit holds.');
process.exitCode = broken.length ? 1 : 0;
