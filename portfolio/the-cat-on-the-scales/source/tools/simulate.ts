/**
 * Is the game balanced, and what is the cat worth? `npm run balance` lets practice players haggle, prints how they do, and
 * ends with an error if a limit of the plan is broken.
 *
 * The numbers of games are fixed here, before anything is played. If a limit lies inside an interval, these games cannot
 * decide it, and that is an error too. To play on until the interval leaves the limit would make a wrong verdict more likely.
 */
import { isMainThread, parentPort, workerData } from 'node:worker_threads';
import { wilson } from '../src/app/ledger.ts';
import { woven } from '../src/content/woven.ts';
import { planner, randomBot, withoutCat, type Bot } from '../src/engine/bots.ts';
import { dice } from '../src/engine/dice.ts';
import type { Move, Persona, Visible } from '../src/engine/types.ts';
import { average, careful, HAGGLERS, inThread, paired, playGames, points, table, type Games } from './games.ts';

const QUICK = 20000, SLOW = 5000;

/** Makes the same kind of move at every sip, and then takes her last price. */
const always = (move: (h: Visible) => Move) => () => (): Bot => (h) => (h.sips > 0 ? move(h) : { verb: 'offer', amount: h.ask });
const PLAYERS: Record<string, { games: number; player: (who: Persona) => (seed: number) => Bot }> = {
  'random buttons': { games: QUICK, player: () => (seed) => randomBot(dice(seed * 104729)) },
  'only offers': { games: QUICK, player: always((h) => ({ verb: 'offer', amount: h.ask * 0.85 })) },
  'only walks': { games: QUICK, player: always(() => ({ verb: 'refuse' })) },
  'only calls': { games: QUICK, player: always(() => ({ verb: 'renegotiate' })) },
  'inspect then call': { games: QUICK, player: always((h) => ({ verb: h.notes[h.claim] === 'stretched' && !h.called.includes(h.claim) ? 'renegotiate' : 'inspect' })) },
  'low offers': { games: QUICK, player: always(() => ({ verb: 'offer', amount: 2280 })) },
  // These three plan ahead, which takes a thousand times longer. The first believes every face. The other two know how often she bluffs, and what her prices give away.
  'trusts her face': { games: SLOW, player: (who) => (seed) => planner(who, woven, 'face', dice(seed * 15485863)) },
  'never sees the cat': { games: SLOW, player: (who) => (seed) => withoutCat(who, woven, dice(seed * 15485863)) },
  'watches the cat too': { games: SLOW, player: careful },
};
/** The limits of the plan: how much of the room a player may win in an ordinary game, in %. Reading her must pay, and no button may be enough on its own. */
const LIMITS: Record<string, readonly ['at least' | 'less than' | 'at most', number]> = {
  'random buttons': ['less than', 40], 'only offers': ['at most', 55], 'only walks': ['at most', 55], 'only calls': ['at most', 55], 'watches the cat too': ['at least', 70],
};

/** `first` is for the first game of the day. She starts warm, and the player is told so. */
interface Job { who: number; name: string; first: boolean }
function work({ who: i, name, first }: Job): Games {
  const who = HAGGLERS[i]!, { games, player } = PLAYERS[name]!;
  return playGames(who, games, player(first ? { ...who, opening: [100, 0, 0, 0] } : who), first);
}

if (!isMainThread) parentPort!.postMessage(work(workerData as Job));
else {
  const started = performance.now(), key = (who: number, name: string, first = false): string => [who, name, first].join();
  const jobs = [false, true].flatMap((first) => Object.keys(first ? LIMITS : PLAYERS).flatMap((name) => HAGGLERS.map((_, who): Job => ({ who, name, first }))));
  // The slow players come first, so that no thread is left alone with one at the end.
  jobs.sort((a, b) => PLAYERS[a.name]!.games - PLAYERS[b.name]!.games);
  const played = new Map(jobs.map((job) => [key(job.who, job.name, job.first), inThread<Games>(import.meta.url, job)]));
  console.log(`${jobs.reduce((sum, job) => sum + PLAYERS[job.name]!.games, 0)} games against four hagglers. This takes a few minutes.`);

  const failed: string[] = [], worth = [['', 'both together', 'if not paired', 'her bluff rate and exact prices', 'the cat alone']];
  for (const [i, who] of HAGGLERS.entries()) {
    const row = async (name: string, first = false): Promise<string[]> => {
      const g = await played.get(key(i, name, first))!, games = g.won.length, presses = g.offer.map((x, k) => x + g.refuse[k]! + g.renegotiate[k]! + g.inspect[k]!), moves = average(g.moves);
      // Some players always close the deal, or nearly always. Wilson's interval stays honest there.
      const deals = wilson(games * average(g.deal).mean, games).map((x) => (100 * x).toFixed(1)).join(' to ');
      return [`${first ? '  ' : ''}${name}`, String(games), points(average(g.won)), deals, points(average(g.won, g.deal)), `${moves.mean.toFixed(2)} ± ${moves.half.toFixed(2)}`,
        ...(['offer', 'refuse', 'renegotiate', 'inspect'] as const).map((verb) => points(average(g[verb], presses)))];
    };
    const head = ['', 'games', 'room won %', 'deals %', 'won if a deal %', 'moves', 'offer %', 'refuse %', 'renegotiate %', 'inspect %'];
    const ordinary = await Promise.all(Object.keys(PLAYERS).map((name) => row(name))), firsts = await Promise.all(Object.keys(LIMITS).map((name) => row(name, true)));
    console.log(`\n${who.id}: the face bluffs ${who.bluff} times in 100, and the cat is there ${who.catVisits} times in 100`);
    table(head, ...ordinary, head.map((_, k) => (k ? '' : 'first game of the day:')), ...firsts);

    for (const [name, [word, limit]] of Object.entries(LIMITS)) {
      const won = average((await played.get(key(i, name))!).won), over = 100 * won.mean - limit, says = `${who.id}: "${name}" wins ${points(won, 2)}%`;
      if (Math.abs(over) <= 100 * won.half) failed.push(`${says}. The limit of ${limit}% lies inside this interval, so these games cannot decide it.`);
      else if (word === 'at least' ? over < 0 : over > 0) failed.push(`${says}. It should be ${word} ${limit}%.`);
    }
    const [face, rate, both] = await Promise.all(['trusts her face', 'never sees the cat', 'watches the cat too'].map(async (name) => (await played.get(key(i, name))!).won)) as [Float64Array, Float64Array, Float64Array];
    if (who.bluff === 0 && both.some((x, k) => x !== rate[k])) failed.push(`${who.id}: the cat changes a game, although the face already tells the mood.`);
    worth.push([who.id, points(paired(both, face)), `± ${(100 * Math.hypot(average(both).half, average(face).half)).toFixed(1)}`, points(paired(rate, face)), who.bluff === 0 ? 'exactly 0' : points(paired(both, rate))]);
  }

  console.log(`\nWhat reading her is worth, in points of the room, over the same ${SLOW} ordinary games for the three players who plan ahead:`);
  table(...worth);
  console.log(`cirak never bluffs. His face already tells his mood, so the cat adds exactly nothing: every game ends the same without the cat.
In the same game, two players meet the same floor, the same opening mood and the same stretched claims. After their first
different move the dice go separate ways, so they share only a part of the luck. "If not paired" is the interval without that.

All intervals are for 95%, and one game is one draw. In the first game of the day she starts warm, the player knows it, and no limit applies.
The limit for "only offers" tests offers of 85% of her price at every sip. Offers that follow her answers win more, and "npm run optimal"
prints a ceiling for them.`);
  console.log(failed.length > 0 ? `\nNOT ALL LIMITS HOLD:\n${failed.join('\n')}` : `\nEvery limit holds: ${Object.entries(LIMITS).map(([name, limit]) => `"${name}" ${limit.join(' ')}%`).join(', ')}.`);
  console.log(`This took ${((performance.now() - started) / 1000).toFixed(0)} s.`);
  process.exitCode = failed.length > 0 ? 1 : 0;
}
