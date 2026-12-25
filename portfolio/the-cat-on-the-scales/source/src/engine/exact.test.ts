import { expect, test, vi } from 'vitest';
import { stretchedOdds } from '../app/ledger.ts';
import { usta } from '../content/usta.ts';
import { floorOdds, moodOdds, open, update } from './belief.ts';
import { begin, play, visible } from './haggle.ts';
import { MOODS, type GameEvent, type Haggle, type Move, type Persona, type Piece } from './types.ts';

/*
 * The odds are exact. Here the dice can work without luck: instead of drawing, they walk through every outcome of begin()
 * and play(), and they know the chance of each. The outcomes that look different from the game that was played are struck
 * out, and what is left is scaled to add up to 1. That is what the word "odds" means, and belief.ts, which works in
 * another way, has to find the same numbers.
 *
 * This proves that the odds are right at every moment of the three games below, given all that the player had seen by then.
 * It is no proof for all other games, although these three hold every way a move can land. And it takes for granted that
 * each draw has the chance that the rules give it. Whether the real dice keep to these chances is another question:
 * haggle.test.ts counts her moods, and belief.test.ts compares the odds with what happens in thousands of games.
 */
const walk = vi.hoisted(() => ({
  /** Which option each draw takes. Without a list, the real dice roll. */
  picks: null as readonly number[] | null,
  /** The weights of the options that each draw had. */
  draws: [] as (readonly number[])[],
  /** The one number that begin() draws by itself, for her floor. */
  floor: 0,
}));
vi.mock('./dice.ts', async (original) => {
  const real = await original<typeof import('./dice.ts')>();
  const pick = (weights: readonly number[]): number => walk.picks![walk.draws.push(weights) - 1] ?? weights.findIndex((w) => w > 0);
  const listed = {
    next: () => walk.floor,
    chance: (outOf100: number) => pick([outOf100, 100 - outOf100]) === 0,
    one: <T>(from: readonly T[]) => from[pick(from.map(() => 1))]!,
    weighted: <T>(items: readonly T[], weights: readonly number[]) => items[pick(weights)]!,
    state: () => 0,
  };
  return { dice: (state: number) => (walk.picks ? listed : real.dice(state)) };
});

const piece: Piece = { id: 'woven', list: 3500, room: [15, 35] };
const sum = (xs: readonly number[]): number => xs.reduce((a, b) => a + b, 0);
interface Turn { next: Haggle; events: GameEvent[] }
interface Outcome { chance: number; turn: Turn }

/** Every outcome of `run`, with its chance. */
function outcomes(run: () => Turn): Outcome[] {
  const all: Outcome[] = [];
  const follow = (picks: readonly number[]): void => {
    walk.picks = picks; walk.draws = [];
    const turn = run(), draws = walk.draws, path = draws.map((weights, i) => picks[i] ?? weights.findIndex((w) => w > 0));
    all.push({ turn, chance: draws.reduce((p, weights, i) => (p * weights[path[i]!]!) / sum(weights), 1) });
    // Then every other option of each draw that this run was free to choose.
    for (let i = picks.length; i < draws.length; i++) draws[i]!.forEach((w, j) => { if (w > 0 && j > path[i]!) follow([...path.slice(0, i), j]); });
  };
  follow([]);
  walk.picks = null;
  return all;
}

/**
 * Every way a haggle can begin. Her floor is drawn evenly from 2,275 to 2,975 akçe and rounded up to tens. So each of 140
 * parts of 5 akçe gives one floor, and the middle of a part can stand for all of it.
 */
function beginnings(who: Persona, first: boolean): Outcome[] {
  return Array.from({ length: 140 }, (_, part) => {
    walk.floor = (part + 0.5) / 140;
    return outcomes(() => ({ next: begin(piece, who, 0, first), events: [] })).map(({ chance, turn }) => ({ chance: chance / 140, turn }));
  }).flat();
}

/** Strikes out what looks different from `seen`. Then only her mood, her floor and her stretched claims are left to differ, and equal ones are put together. */
function strike(all: readonly Outcome[], seen: Turn): Outcome[] {
  const look = ({ next, events }: Turn): string => JSON.stringify([visible(next), events]), wanted = look(seen);
  const left = new Map<string, Outcome>();
  for (const { chance, turn } of all) {
    // Most of them already differ in her face or in the cat, which is quick to see.
    if (turn.next.face !== seen.next.face || turn.next.cat !== seen.next.cat || look(turn) !== wanted) continue;
    const { mood, floor, stretched } = turn.next.secret, hidden = [mood, floor, ...[...stretched].sort()].join();
    left.set(hidden, { chance: chance + (left.get(hidden)?.chance ?? 0), turn });
  }
  return [...left.values()];
}

const offer = (amount: number): Move => ({ verb: 'offer', amount }), refuse: Move = { verb: 'refuse' }, call: Move = { verb: 'renegotiate' }, look: Move = { verb: 'inspect' };
const games: { who: Persona; first: boolean; seed: number; moves: Move[]; lands: string; cats: number }[] = [
  // The haggle of `tools/example.ts`.
  { who: usta, first: false, seed: 1690, moves: [offer(1900), look, call, look, refuse, look, refuse], lands: 'insult admired caught admired walkaway admired walkaway', cats: 4 },
  // A first game of the day, so she starts warm. The cat never shows himself.
  { who: { ...usta, bluff: 45, catVisits: 40 }, first: true, seed: 2254, moves: [offer(2500), call, offer(2700), refuse, look, call, refuse], lands: 'low wrong fair walkaway admired caught walkaway', cats: 0 },
  // A face that says nothing, and two fair offers that she did not take.
  { who: { ...usta, bluff: 75, catVisits: 30 }, first: false, seed: 5, moves: [offer(2600), refuse, call, look, offer(2750), call, refuse], lands: 'fair walkaway wrong admired fair caught walkaway', cats: 2 },
];

test.for(games)('the odds are exact: the game of seed $seed', ({ who, first, seed, moves, lands, cats }) => {
  let h = begin(piece, who, seed, first), b = open(who, piece, visible(h), first);
  let left = strike(beginnings(who, first), { next: h, events: [] });
  const landed: string[] = [];
  let seen = 0, worst = 0;
  const compare = (): void => {
    const all = sum(left.map((x) => x.chance)), share = (fits: (h: Haggle) => boolean): number => sum(left.map((x) => (fits(x.turn.next) ? x.chance : 0))) / all;
    worst = Math.max(worst, ...[
      ...moodOdds(b).map((p, m) => p - share(({ secret }) => secret.mood === MOODS[m])),
      ...floorOdds(b).map((p, i) => p - share(({ secret }) => secret.floor === b.floors[i])),
      ...b.odds.flatMap((row, m) => row.map((p, i) => p - share(({ secret }) => secret.mood === MOODS[m] && secret.floor === b.floors[i]))),
      stretchedOdds(visible(h)) - share(({ claim, called, secret }) => !called.includes(claim) && secret.stretched.includes(claim)),
    ].map(Math.abs));
    seen += +(h.cat !== null);
  };
  compare();
  for (const move of moves) {
    const turn = play(h, move, who), answer = turn.events.find((e) => e.type === 'answer')!;
    b = update(b, who, visible(h), answer.how, visible(turn.next));
    left = strike(left.flatMap((x) => outcomes(() => play(x.turn.next, move, who)).map((y) => ({ ...y, chance: x.chance * y.chance }))), turn);
    h = turn.next; landed.push(answer.how);
    compare();
  }
  console.log(`seed ${seed}: the two ways differ by at most ${worst.toExponential(1)}`);
  expect(worst).toBeLessThan(1e-9);
  expect([landed.join(' '), seen]).toEqual([lands, cats]);
});
