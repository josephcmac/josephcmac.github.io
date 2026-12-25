/**
 * How well can this game be played? `npm run optimal` prints two kinds of numbers.
 *
 * EXACT, computed from the rules. First the game with nothing hidden: its best play is found from the last sip back to the
 * first. Then a ceiling for each haggler, from an easier game. After the first move, the player is told her floor and which
 * claims are stretched, and from then on also each mood, one move late. Only her mood of the moment is left to read from her
 * face and the cat. (This is the "fast informed bound" of Hauskrecht, 2000.) Every way to play the real game is also a way to
 * play the easier one, so nobody can win more on average.
 *
 * SIMULATED, with 95% intervals. A strong player of the real game takes the costs of the game with nothing hidden, and weighs
 * them by the exact odds. The best possible score is not known. It lies between this player's score and the ceiling.
 */
import { isMainThread, parentPort, workerData } from 'node:worker_threads';
import { stretchedOdds } from '../src/app/ledger.ts';
import { usta } from '../src/content/usta.ts';
import { woven } from '../src/content/woven.ts';
import { floorOdds, likelihood, open, update, type Belief } from '../src/engine/belief.ts';
import type { Bot } from '../src/engine/bots.ts';
import { begin, INSULT, SIPS, tidy, visible } from '../src/engine/haggle.ts';
import { MOODS, TOPICS, type Landing, type Move, type Persona, type Visible } from '../src/engine/types.ts';
import { average, careful, HAGGLERS, inThread, paired, playGames, points, table } from './games.ts';

const GAMES = 20000;
const sum = (xs: readonly number[]): number => xs.reduce((a, b) => a + b, 0);

/** How a move can land, and the button that leads there. */
const LANDINGS: readonly Landing[] = ['fair', 'low', 'insult', 'walkaway', 'caught', 'wrong', 'admired'];
const BUTTON: readonly Move['verb'][] = ['offer', 'offer', 'offer', 'refuse', 'renegotiate', 'renegotiate', 'inspect'];
const [FAIR, LOW, INSULTED, WALKED, CAUGHT, WRONG, ADMIRED] = [0, 1, 2, 3, 4, 5, 6] as const;
const push = (how: number): boolean => how === INSULTED || how === WALKED || how === WRONG;

/** Her claims: `s` stretched and `t` true ones are not called yet, and `now` is the one on the table. */
const [STRETCHED, TRUE, CALLED] = [0, 1, 2] as const;
const CLAIMS: { s: number; t: number; now: number }[] = [];
for (let s = 0; s <= 2; s++) for (let t = 0; t <= 2; t++) {
  if (s > 0) CLAIMS.push({ s, t, now: STRETCHED });
  if (t > 0) CLAIMS.push({ s, t, now: TRUE });
  if (s + t === 0) CLAIMS.push({ s, t, now: CALLED });
}
const claims = (s: number, t: number, now: number): number => CLAIMS.findIndex((c) => c.s === s && c.t === t && c.now === now);
/** Her claims after each landing: two cases, each with its chance. */
const NEXT = LANDINGS.map((how) => CLAIMS.map(({ s, t, now }, c) => {
  if (how === 'admired') return [c, 1, c, 0] as const;
  if (how === 'caught') s--;
  if (how === 'wrong' && now === TRUE) t--;
  if (s + t <= 0) return [claims(0, 0, CALLED), 1, 0, 0] as const;
  return [Math.max(0, claims(s, t, STRETCHED)), s / (s + t), Math.max(0, claims(s, t, TRUE)), t / (s + t)] as const;
}));

/**
 * What it costs to play on as well as one can. Prices count in tens above her floor, so one table serves every floor.
 * `a` is her price. `l` is 0 while no offer has reached her floor, and after that your best offer plus 1. `row` is how your
 * last move landed, and the mood that it met. Her new mood is drawn after that, and the next thing you do is look at her.
 */
interface Table {
  size: number;
  /** The moves that are allowed. You can always take her price. */
  may: (how: number, l: number) => boolean;
  /** For each row, the next pair of `a` and `l`. For each mood, the chance that she takes a fair offer. */
  to: Int32Array[]; taken: Float64Array[];
  /** With 0 to 6 sips left: the price that you will pay on average. */
  sips: Float32Array[];
}
const ROWS = 4 * LANDINGS.length, NEVER = 1e9;
const pair = (a: number, l: number): number => (a * (a + 3)) / 2 + l;

/** What a move costs if it lands like this. Mirrors play(). No deal costs `lost`, her first price, because both win nothing. */
function landed(T: Table, sips: number, how: number, m: number, c: number, a: number, l: number, lost: number): number {
  if (how === FAIR && l > a) return a;
  if ((how === FAIR && l === 0) || !T.may(how, l)) return NEVER;
  if (m === 3 && push(how)) return lost;
  const row = 4 * how + m, i = pair(a, l), j = T.to[row]![i]!, next = NEXT[how]![c]!, level = T.sips[sips]!;
  const rest = next[1] * level[(next[0] * T.size + j) * ROWS + row]! + next[3] * level[(next[2] * T.size + j) * ROWS + row]!;
  return how === FAIR ? T.taken[m]![i]! * (l - 1) + (1 - T.taken[m]![i]!) * rest : rest;
}

/** The eight things you can see, each as its chance in every mood: the cat in one of four moods, or one of four faces without him. */
const looks = (who: Persona): number[][] => [true, false].flatMap((cat) => MOODS.map((seen) =>
  likelihood(who, seen, cat ? seen : null).map((p) => (p * (cat ? who.catVisits : 100 - who.catVisits)) / 100)));

/** Fills the table from the last sip back to the first. No price is above `top`. */
function solve(who: Persona, top: number, may: Table['may'] = () => true): Table {
  const pairs = Array.from({ length: top + 1 }, (_, a) => Array.from({ length: a + 2 }, (_, l) => [a, l] as const)).flat(), size = pairs.length;
  const T: Table = {
    size, may, sips: [new Float32Array(CLAIMS.length * size * ROWS)],
    to: Array.from({ length: ROWS }, (_, row) => Int32Array.from(pairs, ([a, l]) => pair(tidy(10 * a - (10 * (a - Math.max(0, l - 1)) * who.gives[LANDINGS[row >> 2]!][row % 4]!) / 100) / 10, l))),
    taken: MOODS.map((_, m) => Float64Array.from(pairs, ([a, l]) => (Math.max(0, l - 1) / a) ** who.closing[m]!)),
  };
  // The tea is finished, and you take her last price.
  CLAIMS.forEach((_, c) => pairs.forEach(([a], i) => T.sips[0]!.fill(a, (c * size + i) * ROWS, (c * size + i + 1) * ROWS)));

  // What you believe about her mood after each look. Looks that lead to the same belief are worked out only once.
  const beliefs: number[][] = [], seen: { row: number; b: number; chance: number }[] = [];
  for (let row = 0; row < ROWS; row++) if (row % 4 < 3 || !push(row >> 2)) for (const look of looks(who)) {
    const joint = who.temper[LANDINGS[row >> 2]!][MOODS[row % 4]!].map((p, m) => (p / 100) * look[m]!), chance = sum(joint);
    if (chance === 0) continue;
    const belief = joint.map((x) => x / chance), same = beliefs.findIndex((other) => other.every((x, m) => x === belief[m]));
    seen.push({ row, chance, b: same < 0 ? beliefs.push(belief) - 1 : same });
  }
  const n = beliefs.length, odds = Float64Array.from(beliefs.flat()), offer = new Float64Array(n), least = new Float64Array(n);
  const rows = Int32Array.from(seen, (x) => x.row), which = Int32Array.from(seen, (x) => x.b), chances = Float64Array.from(seen, (x) => x.chance);
  for (let sips = 1; sips < SIPS; sips++) {
    const level = new Float32Array(T.sips[0]!.length);
    CLAIMS.forEach(({ s, t, now }, c) => {
      if (s + t < sips - 3) return; // Each move calls one claim at most, so not so many can be gone yet.
      const others = [WALKED, ADMIRED, now === STRETCHED ? CAUGHT : WRONG, LOW, INSULTED];
      /** Keeps what a move costs under each belief, where that is less than the best so far. */
      const weigh = (best: Float64Array, how: number, a: number, l: number): void => {
        const q0 = landed(T, sips - 1, how, 0, c, a, l, top), q1 = landed(T, sips - 1, how, 1, c, a, l, top), q2 = landed(T, sips - 1, how, 2, c, a, l, top), q3 = landed(T, sips - 1, how, 3, c, a, l, top);
        for (let b = 0, i = 0; b < n; b++, i += 4) {
          const x = odds[i]! * q0 + odds[i + 1]! * q1 + odds[i + 2]! * q2 + odds[i + 3]! * q3;
          if (x < best[b]!) best[b] = x;
        }
      };
      for (let a = 0; a <= top; a++) {
        offer.fill(NEVER);
        for (let l = a + 1; l >= 0; l--) {
          weigh(offer, FAIR, a, l); // `offer` holds the best of this offer and all higher ones.
          least.set(offer);
          for (let k = 0; k < (l === 0 ? 5 : 3); k++) weigh(least, others[k]!, a, l); // Offers only go up, so after a fair one there is no low one.
          const at = (c * size + pair(a, l)) * ROWS;
          for (let i = 0; i < rows.length; i++) level[at + rows[i]!]! += chances[i]! * least[which[i]!]!;
        }
      }
    });
    T.sips.push(level);
  }
  return T;
}

/** Her mood and her floor, as they may be. */
interface Guess { mood: number; floor: number; chance: number }

/** The share of the room that each of `moves` costs on average, if the claim on the table is stretched with chance `p`. */
function costs(T: Table, h: Visible, guesses: readonly Guess[], p: number, moves: readonly Move[]): number[] {
  // A called claim always has a note. You can call one twice, but it is gone only once.
  const left = (truth: string): number => 2 - TOPICS.filter((topic) => h.called.includes(topic) && h.notes[topic] === truth).length, s = left('stretched'), t = left('true');
  const cases = s + t === 0 ? [{ c: claims(0, 0, CALLED), p: 1 }] : [{ c: claims(s, t, STRETCHED), p }, { c: claims(s, t, TRUE), p: 1 - p }].filter((x) => x.p > 0);
  const total = moves.map(() => 0);
  for (const { mood, floor, chance } of guesses) {
    const a = (h.ask - floor) / 10, lost = (h.list - floor) / 10;
    const cost = (how: number, best = h.offered, c = cases[0]!.c): number => (chance * landed(T, h.sips - 1, how, mood, c, a, Math.max(0, (best - floor) / 10 + 1), lost)) / lost;
    moves.forEach((move, k) => {
      total[k]! += move.verb === 'refuse' ? cost(WALKED)
        : move.verb === 'inspect' ? sum(cases.map(({ c, p }) => p * cost(ADMIRED, h.offered, c)))
        : move.verb === 'renegotiate' ? sum(cases.map(({ c, p }) => p * cost(CLAIMS[c]!.now === STRETCHED ? CAUGHT : WRONG, h.offered, c)))
        : move.amount < h.ask * INSULT ? cost(INSULTED) : move.amount < floor ? cost(LOW) : cost(FAIR, move.amount);
    });
  }
  return total;
}

/** All moves that can differ. Her price comes first. Offers under every floor that she may have land alike, so one stands for all. */
function options(h: Visible, lowest: number): Move[] {
  const first = Math.max(tidy(h.ask * INSULT), h.offered), amounts = [h.ask];
  if (h.offered < h.ask * INSULT) amounts.push(Math.max(10, h.offered));
  if (first < lowest) amounts.push(first);
  for (let amount = Math.max(first, lowest); amount < h.ask; amount += 10) amounts.push(amount);
  const [take, ...offers] = amounts.map((amount): Move => ({ verb: 'offer', amount }));
  return [take!, { verb: 'refuse' }, { verb: 'renegotiate' }, { verb: 'inspect' }, ...offers];
}

function choose(T: Table, h: Visible, guesses: readonly Guess[], p: number): Move {
  const moves = options(h, Math.min(...guesses.map((g) => g.floor)));
  if (h.sips === 0) return moves[0]!;
  let best = 0;
  const cost = costs(T, h, guesses, p, moves);
  cost.forEach((x, k) => { if (x < cost[best]! - 1e-12) best = k; });
  return moves[best]!;
}

/** The strong player uses all that it has seen. But it never makes a move only for what the move would show. */
function strong(who: Persona, T: Table): () => Bot {
  const firsts = new Map<string, Move>(); // There are only eight first looks.
  return () => {
    let b: Belief, before: Visible;
    return (h, heard) => {
      const answer = heard.find((e) => e.type === 'answer');
      b = answer ? update(b, who, before, answer.how, h) : open(who, woven, h);
      before = h;
      const look = `${h.sips} ${h.face} ${h.cat}`;
      const move = firsts.get(look) ?? choose(T, h, b.odds.flatMap((row, mood) => row.map((chance, i) => ({ mood, floor: b.floors[i]!, chance }))).filter((g) => g.chance > 0), stretchedOdds(h));
      if (h.sips === SIPS) firsts.set(look, move);
      return move;
    };
  };
}

/** With the cat always there, her mood is never hidden. */
const inFullView: Persona = { ...usta, catVisits: 100 };
/** Best play with nothing hidden. This player also knows the floor and the claims of each game. */
const told = (T: Table) => (seed: number): Bot => {
  const { floor, stretched } = begin(woven, inFullView, seed * 7919).secret;
  return (h) => choose(T, h, [{ mood: MOODS.indexOf(h.cat!), floor, chance: 1 }], +stretched.includes(h.claim));
};

const START = visible(begin(woven, usta, 1)), PRIOR = open(usta, woven, START), FLOORS = PRIOR.floors, CHANCES = floorOdds(PRIOR), FIRST = options(START, FLOORS[0]!);
const TOP = (START.list - FLOORS[0]!) / 10, WARM = [100, 0, 0, 0];

/**
 * What each first move costs in each mood, over a quarter of her floors. Here each floor needs a table of its own: a push can
 * cost the deal, and that is the whole room, which is more tens if her floor is low. (With nothing hidden, nobody pushes an offended Usta.)
 */
function firstCosts(who: Persona, part: number): number[][] {
  const total = MOODS.map(() => FIRST.map(() => 0));
  FLOORS.forEach((floor, i) => {
    if (i % 4 !== part) return;
    const T = solve(who, (START.list - floor) / 10);
    total.forEach((row, mood) => costs(T, START, [{ mood, floor, chance: CHANCES[i]! }], 0.5, FIRST).forEach((x, k) => { row[k]! += x; }));
  });
  return total;
}
/** The first move is one choice for all floors and claims, after one look at her. */
const ceiling = (who: Persona, opening: readonly number[], first: number[][]): number =>
  1 - sum(looks(who).map((look) => Math.min(...FIRST.map((_, k) => sum(look.map((p, m) => (p * opening[m]! * first[m]![k]!) / 100))))));

type Job = { do: 'careful' | 'strong'; who: number; without?: Move['verb'] } | { do: 'ceiling'; who: number; part: number } | { do: 'told' };
function work(job: Job): Float64Array | number[][] {
  if (job.do === 'told') return playGames(inFullView, GAMES, told(solve(inFullView, TOP))).won;
  const who = HAGGLERS[job.who]!;
  if (job.do === 'ceiling') return firstCosts(who, job.part);
  return playGames(who, GAMES, job.do === 'careful' ? careful(who) : strong(who, solve(inFullView, TOP, (how) => BUTTON[how] !== job.without))).won;
}

if (!isMainThread) parentPort!.postMessage(work(workerData as Job));
else {
  const started = performance.now(), run = <R>(job: Job): Promise<R> => inThread<R>(import.meta.url, job), all = [0, 1, 2, 3], verbs = ['offer', 'refuse', 'renegotiate', 'inspect'] as const;
  // The longest jobs come first, so that no thread is left alone with one at the end.
  const carefuls = all.map((who) => run<Float64Array>({ do: 'careful', who })), strongs = all.map((who) => run<Float64Array>({ do: 'strong', who }));
  const lacking = verbs.map((without) => run<Float64Array>({ do: 'strong', who: 1, without })), check = run<Float64Array>({ do: 'told' });
  const quarters = all.map((who) => Promise.all(all.map((part) => run<number[][]>({ do: 'ceiling', who, part }))));

  const T = solve(inFullView, TOP), percent = (share: number): string => (100 * share).toFixed(2), roundedUp = (share: number): string => (Math.ceil(1e4 * share) / 100).toFixed(2);
  /** What best play wins with nothing hidden, over all opening moods, floors and claims. */
  const known = (T: Table, opening: readonly number[]): number =>
    1 - sum(FLOORS.flatMap((floor, i) => opening.flatMap((w, mood) => [0, 1].map((p) => Math.min(...costs(T, START, [{ mood, floor, chance: (CHANCES[i]! * w) / 200 }], p, FIRST))))));
  const best = known(T, usta.opening), noHigher = known(solve(inFullView, TOP, (how, l) => how !== FAIR || l === 1), usta.opening), offersOnly = known(solve(inFullView, TOP, (how) => BUTTON[how] === 'offer'), usta.opening);
  console.log(`EXACT, computed from the rules. Shares of the room on average, in %.

With nothing hidden, best play wins ${percent(best)} in an ordinary game, and ${percent(known(T, WARM))} in the first game of the day.
Without offers above her floor, it wins ${percent(noHigher)} in an ordinary game. With offers alone, nobody wins more than ${roundedUp(offersOnly)}.

What it wins, and its first move, if her floor is 2,630:`);
  table(['her mood', 'wins', 'her claim is stretched', 'her claim is true'], ...MOODS.map((name, mood) => {
    const guess = [{ mood, floor: 2630, chance: 1 }], first = (p: number): string => { const move = choose(T, START, guess, p); return move.verb === 'offer' ? `offer ${move.amount}` : move.verb; };
    return [name, (100 - 50 * sum([0, 1].map((p) => Math.min(...costs(T, START, guess, p, FIRST))))).toFixed(1), first(1), first(0)];
  }));
  console.log('\nNobody wins more than this on average, against each haggler (rounded up). This and the rest take some minutes.');
  table(['', 'ordinary game', 'first game of the day'], ...await Promise.all(quarters.map(async (parts, i) => {
    const who = HAGGLERS[i]!, first = (await parts).reduce((a, b) => a.map((row, m) => row.map((x, k) => x + b[m]![k]!)));
    return [who.id, roundedUp(ceiling(who, who.opening, first)), roundedUp(ceiling(who, WARM, first))];
  })));

  console.log(`\nSIMULATED, ${GAMES} ordinary games for each number, with 95% intervals. Shares of the room, in %.\n`);
  table(['', 'strong player', 'careful player', 'difference, same games'], ...await Promise.all(all.map(async (i) => {
    const a = await strongs[i]!, b = await carefuls[i]!;
    return [HAGGLERS[i]!.id, points(average(a), 2), points(average(b), 2), points(paired(a, b), 2)];
  })));
  console.log(`The best possible score is not known. It lies between the strong player's and the ceiling above.

The strong player against Usta, with one button taken away:`);
  table(['', 'wins', 'loses by that, same games'], ...await Promise.all(verbs.map(async (verb, i) => [verb, points(average(await lacking[i]!), 2), points(paired(await strongs[1]!, await lacking[i]!), 2)])));
  const played = average(await check), agree = Math.abs(played.mean - best) <= 1.5 * played.half;
  console.log(`\nCheck: with nothing hidden, best play wins ${points(played, 2)} in these games, and ${percent(best)} by the exact calculation. ${agree ? 'They agree.' : 'THEY DISAGREE.'}`);
  console.log(`This took ${((performance.now() - started) / 1000).toFixed(0)} s.`);
  process.exitCode = agree ? 0 : 1;
}
