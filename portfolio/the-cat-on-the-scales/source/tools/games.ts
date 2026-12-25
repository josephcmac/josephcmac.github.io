/** What `npm run balance` and `npm run optimal` share: the hagglers, the games, the intervals, and threads to work at the same time. */
import { Worker } from 'node:worker_threads';
import { usta } from '../src/content/usta.ts';
import { woven } from '../src/content/woven.ts';
import { planner, type Bot } from '../src/engine/bots.ts';
import { dice } from '../src/engine/dice.ts';
import { begin, play, roomWon, visible } from '../src/engine/haggle.ts';
import type { GameEvent, Move, Persona } from '../src/engine/types.ts';

/** Only Usta is in the game so far. The other three have the settings of the plan: they bluff more or less often, and so does the cat visit. */
export const HAGGLERS: readonly Persona[] = [
  { ...usta, id: 'cirak', bluff: 0, catVisits: 70 }, usta,
  { ...usta, id: 'komsu', bluff: 45, catVisits: 40 }, { ...usta, id: 'buyukhanim', bluff: 75, catVisits: 30 },
];

/** The careful player, who watches her face and the cat. */
export const careful = (who: Persona) => (seed: number): Bot => planner(who, woven, 'both', dice(seed * 15485863));

/** One number for each game: the share of the room won, whether there was a deal, all moves, and the presses of each button. */
export type Games = Record<'won' | 'deal' | 'moves' | Move['verb'], Float64Array>;

/** Game number `seed` is the same for every player: the same floor, the same opening mood, the same stretched claims. */
export function playGames(who: Persona, count: number, player: (seed: number) => Bot, firstOfTheDay = false): Games {
  const none = (): Float64Array => new Float64Array(count);
  const all: Games = { won: none(), deal: none(), moves: none(), offer: none(), refuse: none(), renegotiate: none(), inspect: none() };
  for (let i = 0; i < count; i++) {
    const seed = i + 1, bot = player(seed);
    let h = begin(woven, who, seed * 7919, firstOfTheDay), heard: GameEvent[] = [];
    while (!h.result) {
      const move = bot(visible(h), heard), turn = play(h, move, who);
      // To take her price is no haggling, so it does not count as a press of Offer.
      if (h.sips > 0 && !(move.verb === 'offer' && move.amount >= h.ask)) all[move.verb][i]!++;
      all.moves[i]!++;
      h = turn.next; heard = turn.events;
    }
    all.won[i] = roomWon(h); all.deal[i] = +(h.result.kind === 'deal');
  }
  return all;
}

/** An average, and half the width of its 95% interval. */
export interface Estimate { mean: number; half: number }

/** The sum of `top` over the sum of `bottom`, or the plain average. One draw is one game, because the moves of a game depend on each other. */
export function average(top: Float64Array, bottom: Float64Array = top.map(() => 1)): Estimate {
  const sum = (xs: Float64Array): number => xs.reduce((a, b) => a + b, 0), all = sum(bottom), mean = sum(top) / all;
  return { mean, half: (1.96 * Math.sqrt(sum(top.map((x, i) => (x - mean * bottom[i]!) ** 2)))) / all };
}
/** Two players in the same games: how much more the first one wins. */
export const paired = (a: Float64Array, b: Float64Array): Estimate => average(a.map((x, i) => x - b[i]!));
export const points = ({ mean, half }: Estimate, digits = 1): string => `${(100 * mean).toFixed(digits)} ± ${(100 * half).toFixed(digits)}`;

/** Prints a table with columns that are just wide enough. */
export function table(...rows: readonly string[][]): void {
  const widths = rows[0]!.map((_, i) => Math.max(...rows.map((row) => row[i]!.length)));
  for (const row of rows) console.log(`  ${row.map((cell, i) => (i === 0 ? cell.padEnd(widths[i]!) : cell.padStart(widths[i]!))).join('  ')}`.trimEnd());
}

const waiting: (() => void)[] = [];
let free = 4;
/** Gives `job` to a thread of its own, which runs the same file as the tool. Four work at the same time, and the rest wait in line. */
export async function inThread<Result>(file: string, job: unknown): Promise<Result> {
  if (free > 0) free--; else await new Promise<void>((go) => { waiting.push(go); });
  const result = await new Promise<Result>((done, fail) => { new Worker(new URL(file), { workerData: job }).once('message', done).once('error', fail); });
  const next = waiting.shift();
  if (next) next(); else free++;
  return result;
}
