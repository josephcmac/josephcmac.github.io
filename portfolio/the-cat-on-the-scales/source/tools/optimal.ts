/**
 * The game as a decision problem, solved by backward induction: node tools/optimal.ts [games]
 *
 * 1. The open game. A player who sees her mood, her floor and her stretched claims faces a Markov
 *    decision process. Its best play is computed exactly, from the last sip back to the first.
 *    No player of the real game can do better, so this is an upper bound on every policy.
 * 2. The real game is partially observable. The same tables give a policy for it: weigh the open
 *    game's values by the exact odds of `belief.ts` and press the best button. Its score is
 *    estimated by playing, and is a lower bound on the best possible score.
 *
 * The tool checks itself: the open game's computed value must agree with games played through `play()`.
 */
import { usta } from '../src/content/usta.ts';
import { open, update, type Belief } from '../src/engine/belief.ts';
import { begin, INSULT, play, roomWon, SIPS, tidy, visible } from '../src/engine/haggle.ts';
import { MOODS, TOPICS, type Haggle, type Landing, type Move, type Persona, type Piece, type Topic, type Visible } from '../src/engine/types.ts';

const piece: Piece = { id: 'woven', list: 3500, room: [15, 35] };
const GAMES = Number(process.argv[2] ?? 2000);
const LIST = piece.list;

/** What is left of her claims: stretched and true ones not yet called, and the kind of the claim on the table. */
type Kind = 'S' | 'T' | 'C'; // stretched and fresh, true and fresh, already called
const CLAIMS: { s: number; t: number; kind: Kind }[] = [];
for (let s = 0; s <= 2; s++) for (let t = 0; t <= 2; t++) {
  if (s > 0) CLAIMS.push({ s, t, kind: 'S' });
  if (t > 0) CLAIMS.push({ s, t, kind: 'T' });
  if (s + t === 0) CLAIMS.push({ s, t, kind: 'C' });
}
const NC = CLAIMS.length;
const claimAt = (s: number, t: number, kind: Kind): number => CLAIMS.findIndex((c) => c.s === s && c.t === t && c.kind === kind);
/** The claims she can make next, with their chances, when `s` stretched and `t` true ones are uncalled. */
const nextClaims = (s: number, t: number): [index: number, chance: number][] =>
  s + t === 0 ? [[claimAt(0, 0, 'C'), 1]]
    : [[claimAt(s, t, 'S'), s / (s + t)] as [number, number], [claimAt(s, t, 'T'), t / (s + t)] as [number, number]].filter(([, p]) => p > 0);
const NEXT = Array.from({ length: 9 }, (_, i) => nextClaims(Math.floor(i / 3), i % 3));

const HOWS: Landing[] = ['fair', 'low', 'insult', 'walkaway', 'caught', 'wrong', 'admired'];
const temper = (how: Landing, m: number): readonly number[] => usta.temper[how][MOODS[m]!];
const gives = (how: Landing, m: number): number => usta.gives[how][m]!;

/**
 * The open game for one floor. Prices count in tens above her floor: index 0 is her floor.
 * The limit `l` says where her price stops: 0, nothing offered yet; 1, an offer under her floor;
 * 2 and up, your best offer, which is index l - 2. The last two cases rule out an insult, and only
 * the first two allow an offer under her floor.
 */
interface Table { f: number; n: number; tri: Int32Array; pairs: number; reward: Float64Array; V: Float32Array[] }
const price = (T: Table, i: number): number => T.f + 10 * i;
const at = (T: Table, sips: number, m: number, c: number, a: number, l: number): number =>
  T.V[sips]![(m * NC + c) * T.pairs + T.tri[a]! + l]!;
/** Her next price, as the rules compute it. */
const drop = (T: Table, a: number, limit: number, share: number): number =>
  (tidy(price(T, a) - ((price(T, a) - price(T, limit)) * share) / 100) - T.f) / 10;
const limitOf = (l: number): number => Math.max(0, l - 2);

function solve(f: number): Table {
  const n = (LIST - f) / 10 + 1;
  const tri = Int32Array.from({ length: n }, (_, a) => (a * (a - 1)) / 2 + 3 * a);
  const pairs = tri[n - 1]! + n + 2;
  const reward = Float64Array.from({ length: n }, (_, i) => (LIST - f - 10 * i) / (LIST - f));
  const T: Table = { f, n, tri, pairs, reward, V: [] };

  // With the glass empty, you take her last price.
  const last = new Float32Array(4 * NC * pairs);
  for (let mc = 0; mc < 4 * NC; mc++) for (let a = 0; a < n; a++) for (let l = 0; l <= a + 2; l++) last[mc * pairs + tri[a]! + l] = reward[a]!;
  T.V.push(last);

  // A fair offer of index x at price index a: the chance she takes it, and her next price if she does not.
  const taken = MOODS.map((_, m) => Float64Array.from({ length: n * n }, (_, i) => {
    const a = Math.floor(i / n), x = i % n;
    return x < a ? Math.min(1, (x / a) ** usta.closing[m]!) : 0;
  }));
  const countered = MOODS.map((_, m) => Int32Array.from({ length: n * n }, (_, i) => {
    const a = Math.floor(i / n), x = i % n;
    return x < a ? drop(T, a, x, gives('fair', m)) : 0;
  }));

  for (let sips = 1; sips <= SIPS; sips++) {
    const prev = T.V[sips - 1]!, now = new Float32Array(4 * NC * pairs);
    // G: the value after her next claim is drawn. H: also after her next mood is drawn. I: after an inspection.
    const G = NEXT.map((options) => MOODS.map((_, m) => {
      const g = new Float64Array(pairs);
      for (const [c, p] of options) { const from = (m * NC + c) * pairs; for (let i = 0; i < pairs; i++) g[i]! += p * prev[from + i]!; }
      return g;
    }));
    const H = HOWS.map((how) => MOODS.map((_, m) => G.map((byMood) => {
      const h = new Float64Array(pairs);
      temper(how, m).forEach((w, to) => { if (w) { const g = byMood[to]!; for (let i = 0; i < pairs; i++) h[i]! += (w / 100) * g[i]!; } });
      return h;
    })));
    const [FAIR, LOW, INS, WALK, CAUGHT, WRONG] = [0, 1, 2, 3, 4, 5].map((i) => H[i]!);
    for (let m = 0; m < 4; m++) for (let c = 0; c < NC; c++) {
      const { s, t, kind } = CLAIMS[c]!, count = s * 3 + t, offended = m === 3;
      const inspected = new Float64Array(pairs);
      temper('admired', m).forEach((w, to) => { if (w) { const from = (to * NC + c) * pairs; for (let i = 0; i < pairs; i++) inspected[i]! += (w / 100) * prev[from + i]!; } });
      const fair = FAIR![m]![count]!, chance = taken[m]!, counter = countered[m]!;
      for (let a = 0; a < n; a++) for (let l = 0; l <= a + 2; l++) {
        const limit = limitOf(l);
        let best = reward[a]!; // take her price
        if (!offended) best = Math.max(best, WALK![m]![count]![tri[drop(T, a, limit, gives('walkaway', m))]! + l]!);
        best = Math.max(best, inspected[tri[drop(T, a, limit, gives('admired', m))]! + l]!);
        if (kind === 'S') best = Math.max(best, CAUGHT![m]![(s - 1) * 3 + t]![tri[drop(T, a, limit, gives('caught', m))]! + l]!);
        else if (!offended) best = Math.max(best, WRONG![m]![kind === 'T' ? s * 3 + t - 1 : 0]![tri[drop(T, a, limit, gives('wrong', m))]! + l]!);
        if (l === 0 && !offended) best = Math.max(best, INS![m]![count]![tri[drop(T, a, 0, gives('insult', m))]!]!);
        if (l <= 1) best = Math.max(best, LOW![m]![count]![tri[drop(T, a, 0, gives('low', m))]! + 1]!);
        for (let x = limit; x < a; x++) {
          const p = chance[a * n + x]!;
          const v = p * reward[x]! + (1 - p) * fair[tri[counter[a * n + x]!]! + x + 2]!;
          if (v > best) best = v;
        }
        now[(m * NC + c) * pairs + tri[a]! + l] = best;
      }
    }
    T.V.push(now);
  }
  return T;
}

/** The value of one move in the open game, from the table of the sip after it. Mirrors `play()` line by line. */
function worth(T: Table, sips: number, m: number, c: number, a: number, l: number, move: Move): number {
  if (move.verb === 'offer' && move.amount >= price(T, a)) return T.reward[a]!;
  if (sips === 0) return 0;
  const { s, t, kind } = CLAIMS[c]!, limit = limitOf(l), offended = m === 3;
  const then = (how: Landing, count: number, a2: number, l2: number): number =>
    temper(how, m).reduce((sum, w, to) => sum + (w / 100) * NEXT[count]!.reduce((g, [c2, p]) => g + p * at(T, sips - 1, to, c2, a2, l2), 0), 0);
  switch (move.verb) {
    case 'refuse': return offended ? 0 : then('walkaway', s * 3 + t, drop(T, a, limit, gives('walkaway', m)), l);
    case 'inspect': return temper('admired', m).reduce((sum, w, to) => sum + (w / 100) * at(T, sips - 1, to, c, drop(T, a, limit, gives('admired', m)), l), 0);
    case 'renegotiate':
      if (kind === 'S') return then('caught', (s - 1) * 3 + t, drop(T, a, limit, gives('caught', m)), l);
      return offended ? 0 : then('wrong', kind === 'T' ? s * 3 + t - 1 : 0, drop(T, a, limit, gives('wrong', m)), l);
    case 'offer': {
      if (move.amount < price(T, a) * INSULT) return offended ? 0 : then('insult', s * 3 + t, drop(T, a, 0, gives('insult', m)), l);
      if (move.amount < T.f) return then('low', s * 3 + t, drop(T, a, 0, gives('low', m)), 1);
      const x = (move.amount - T.f) / 10, p = Math.min(1, (x / a) ** usta.closing[m]!);
      return p * T.reward[x]! + (1 - p) * then('fair', s * 3 + t, drop(T, a, x, gives('fair', m)), x + 2);
    }
  }
}

/** One thing she may be hiding, with its chance. */
interface Guess { floor: number; mood: number; stretched: readonly Topic[]; chance: number }

/** Where a guess puts the game in the table of its floor. */
function place(h: Visible, g: Guess): { c: number; a: number; l: number } {
  const fresh = (topic: Topic): boolean => !h.called.includes(topic);
  const s = g.stretched.filter(fresh).length, t = TOPICS.filter(fresh).length - s;
  const kind: Kind = !fresh(h.claim) ? 'C' : g.stretched.includes(h.claim) ? 'S' : 'T';
  const l = h.offered > g.floor ? (h.offered - g.floor) / 10 + 2 : h.offered === g.floor ? 2 : h.offered >= h.ask * INSULT ? 1 : 0;
  return { c: claimAt(s, t, kind), a: (h.ask - g.floor) / 10, l };
}

/** The move with the best expected value in the open game, over everything she may be hiding. */
function choose(tables: ReadonlyMap<number, Table>, h: Visible, guesses: readonly Guess[]): Move {
  const take: Move = { verb: 'offer', amount: h.ask };
  if (h.sips === 0) return take;
  const lowest = Math.min(...guesses.map((g) => g.floor));
  const first = Math.max(tidy(h.ask * INSULT), h.offered);
  const moves: Move[] = [take, { verb: 'refuse' }, { verb: 'renegotiate' }, { verb: 'inspect' }];
  if (h.offered < h.ask * INSULT) moves.push({ verb: 'offer', amount: Math.max(10, h.offered) });
  if (first < lowest) moves.push({ verb: 'offer', amount: first }); // under every floor she may have: one such offer stands for all
  for (let amount = Math.max(first, lowest); amount < h.ask; amount += 10) moves.push({ verb: 'offer', amount });
  const placed = guesses.map((g) => ({ g, T: tables.get(g.floor)!, ...place(h, g) }));
  let best: Move = take, top = -1;
  for (const move of moves) {
    let value = 0;
    for (const { g, T, c, a, l } of placed) value += g.chance * worth(T, h.sips, g.mood, c, a, l, move);
    if (value > top + 1e-12) { top = value; best = move; }
  }
  return best;
}

/** Every pair of stretched claims that fits your notes. They are equally likely. */
function pairsThatFit(h: Visible): Topic[][] {
  const all: Topic[][] = [];
  TOPICS.forEach((one, i) => TOPICS.slice(i + 1).forEach((other) => all.push([one, other])));
  return all.filter((pair) => TOPICS.every((topic) => !h.notes[topic] || (h.notes[topic] === 'stretched') === pair.includes(topic)));
}

function guessesFrom(b: Belief, h: Visible): Guess[] {
  const fit = pairsThatFit(h), guesses: Guess[] = [];
  b.odds.forEach((row, mood) => row.forEach((p, i) => {
    if (p > 0) for (const stretched of fit) guesses.push({ floor: b.floors[i]!, mood, stretched, chance: p / fit.length });
  }));
  return guesses;
}

function summary(xs: readonly number[]): { mean: number; half: number } {
  const n = xs.length, mean = xs.reduce((a, b) => a + b, 0) / n;
  const variance = xs.reduce((a, x) => a + (x - mean) ** 2, 0) / (n - 1);
  return { mean: 100 * mean, half: 196 * Math.sqrt(variance / n) };
}

/** Plays games through the real rules. `open` lets the player see her secrets. */
function playGames(tables: ReadonlyMap<number, Table>, who: Persona, games: number, seesAll: boolean): number[] {
  const shares: number[] = [];
  for (let seed = 1; seed <= games; seed++) {
    let h: Haggle = begin(piece, who, seed * 7919);
    let b = open(who, piece, visible(h));
    while (!h.result) {
      const seen = visible(h);
      const guesses = seesAll
        ? [{ floor: h.secret.floor, mood: MOODS.indexOf(h.secret.mood), stretched: h.secret.stretched, chance: 1 }]
        : guessesFrom(b, seen);
      const turn = play(h, choose(tables, seen, guesses), who);
      const answer = turn.events.find((e) => e.type === 'answer');
      if (answer?.type === 'answer') b = update(b, who, seen, answer.how, visible(turn.next));
      h = turn.next;
    }
    shares.push(roomWon(h));
  }
  return shares;
}

const started = Date.now();
const prior = open(usta, piece, { ...visible(begin(piece, usta, 1)), cat: null });
const floorChance = prior.floors.map((_, i) => prior.odds.reduce((sum, row) => sum + row[i]!, 0));
const tables = new Map<number, Table>();
let exact = 0;
prior.floors.forEach((f, i) => {
  const T = solve(f);
  tables.set(f, T);
  const start = (m: number, kind: Kind): number => at(T, SIPS, m, claimAt(2, 2, kind), T.n - 1, 0);
  exact += floorChance[i]! * usta.opening.reduce((sum, w, m) => sum + (w / 100) * (start(m, 'S') + start(m, 'T')) / 2, 0);
});
console.log(`Backward induction over ${tables.size} floors took ${((Date.now() - started) / 1000).toFixed(0)} s.`);
console.log(`\nThe open game, where nothing is hidden: best play wins ${(100 * exact).toFixed(2)}% of the room. This is exact.`);

{
  // What best play looks like at the first sip, for a floor in the middle of the range.
  const T = tables.get(2630)!, opening: Record<string, object> = {};
  MOODS.forEach((mood, m) => {
    const first = (kind: Kind): string => {
      const stretched: Topic[] = kind === 'S' ? ['weight', 'age'] : ['stamp', 'age'];
      const h: Visible = { ...visible(begin(piece, usta, 1)), claim: 'weight' };
      const move = choose(tables, h, [{ floor: T.f, mood: m, stretched, chance: 1 }]);
      return move.verb === 'offer' ? `offer ${move.amount}` : move.verb;
    };
    opening[mood] = {
      'value %': +(100 * (at(T, SIPS, m, claimAt(2, 2, 'S'), T.n - 1, 0) + at(T, SIPS, m, claimAt(2, 2, 'T'), T.n - 1, 0)) / 2).toFixed(1),
      'first move, claim stretched': first('S'), 'first move, claim true': first('T'),
    };
  });
  console.log('Best first move in the open game, floor 2,630:');
  console.table(opening);
}
const check = summary(playGames(tables, usta, GAMES * 5, true));
const agrees = Math.abs(check.mean - 100 * exact) <= 1.5 * check.half;
console.log(`Check: the same policy over ${GAMES * 5} games of the real rules wins ${check.mean.toFixed(2)} ± ${check.half.toFixed(2)}% (95%). ${agrees ? 'They agree.' : 'THEY DISAGREE.'}`);

console.log(`\nThe real game, where her mood, her floor and her claims are hidden. The policy weighs the open game by the exact odds.`);
const hagglers: Persona[] = [
  { ...usta, id: 'cirak', bluff: 0, catVisits: 70 }, usta,
  { ...usta, id: 'komsu', bluff: 45, catVisits: 40 }, { ...usta, id: 'buyukhanim', bluff: 75, catVisits: 30 },
];
const rows: Record<string, object> = {};
for (const who of hagglers) {
  const got = summary(playGames(tables, who, GAMES, false));
  rows[who.id] = { games: GAMES, 'room won %': +got.mean.toFixed(1), '± (95%)': +got.half.toFixed(1), 'open game %, exact': +(100 * exact).toFixed(1) };
}
console.table(rows);
process.exitCode = agrees ? 0 : 1;
