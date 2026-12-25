import { dice, type Dice } from './dice.ts';
import {
  MOODS, TOPICS,
  type GameEvent, type Haggle, type Landing, type Mood, type Move,
  type Persona, type Piece, type Topic, type Visible,
} from './types.ts';

export const SIPS = 7;
/** An offer under this share of her price is an insult. */
export const INSULT = 0.6;

const at = (mood: Mood): number => MOODS.indexOf(mood);
const without = <T>(all: readonly T[], some: readonly T[]): T[] =>
  all.filter((x) => !some.includes(x));
/** Nobody haggles over single coins: prices move in tens. */
export const tidy = (n: number): number => Math.ceil(n / 10) * 10;

/** Her face can bluff. The cat cannot. */
function tells(mood: Mood, who: Persona, d: Dice): Pick<Haggle, 'face' | 'cat'> {
  const face = d.chance(who.bluff) ? d.one(without(MOODS, [mood])) : mood;
  return { face, cat: d.chance(who.catVisits) ? mood : null };
}

export function begin(
  piece: Piece, who: Persona, seed: number, firstOfTheDay = false,
): Haggle {
  const d = dice(seed);
  const [least, most] = piece.room;
  const floor = tidy((piece.list * (100 - least - d.next() * (most - least))) / 100);
  const mood = firstOfTheDay ? 'warm' : d.weighted(MOODS, who.opening);
  const one = d.one(TOPICS);
  const other = d.one(without(TOPICS, [one]));
  return {
    list: piece.list, ask: piece.list, sips: SIPS, offered: 0,
    ...tells(mood, who, d),
    claim: d.one(TOPICS), notes: {}, called: [], result: null,
    secret: { floor, mood, stretched: [one, other] },
    rng: d.state(),
  };
}

function landing(h: Haggle, move: Move): Landing {
  switch (move.verb) {
    case 'refuse': return 'walkaway';
    case 'inspect': return 'admired';
    case 'renegotiate': {
      const fresh = !h.called.includes(h.claim);
      return fresh && h.secret.stretched.includes(h.claim) ? 'caught' : 'wrong';
    }
    case 'offer':
      if (move.amount < h.ask * INSULT) return 'insult';
      return move.amount < h.secret.floor ? 'low' : 'fair';
  }
}

/** One turn. The same state and the same move always give the same answer. */
export function play(
  h: Haggle, move: Move, who: Persona,
): { next: Haggle; events: GameEvent[] } {
  if (h.result) return { next: h, events: [] };
  if (move.verb === 'offer') {
    // A slider or a link may send something that is not a number. Such an offer was never made.
    if (!Number.isFinite(move.amount)) return { next: h, events: [] };
    move = { ...move, amount: Math.max(tidy(move.amount), h.offered) };
  }

  const { floor, mood, stretched } = h.secret;
  const d = dice(h.rng);
  const events: GameEvent[] = [];
  const end = (result: NonNullable<Haggle['result']>) => {
    events.push(result.kind === 'deal'
      ? { type: 'shout', line: 'hayirli-olsun' }
      : { type: 'left' });
    return { next: { ...h, result, rng: d.state() }, events };
  };

  // Her price, or more, closes the deal at her price.
  if (move.verb === 'offer' && move.amount >= h.ask) {
    return end({ kind: 'deal', price: h.ask });
  }
  // The tea is finished, so "Son fiyat!" was her last word.
  if (h.sips === 0) return end({ kind: 'no-deal' });

  const how = landing(h, move);
  events.push({ type: 'answer', how });
  if (how === 'insult') events.push({ type: 'shout', line: 'yok-artik' });
  if (how === 'caught') events.push({ type: 'shout', line: 'insaf' });

  // Inspecting a claim, or calling it, tells you whether it was true.
  const truth = stretched.includes(h.claim) ? 'stretched' : 'true';
  const learns = move.verb === 'inspect' || move.verb === 'renegotiate';
  if (learns) events.push({ type: 'learnt', topic: h.claim, truth });

  // Push her when she is already offended and she puts the piece away.
  const push = how === 'walkaway' || how === 'insult' || how === 'wrong';
  if (push && mood === 'offended') return end({ kind: 'no-deal' });

  // A fair offer may be taken on the spot.
  if (move.verb === 'offer' && how === 'fair') {
    const nearness = (move.amount - floor) / (h.ask - floor);
    if (d.chance(100 * nearness ** who.closing[at(mood)]!)) {
      return end({ kind: 'deal', price: move.amount });
    }
  }

  // She gives up a share of the room left above her limit, so she never crosses it.
  const offered = move.verb === 'offer' ? move.amount : h.offered;
  const limit = Math.max(floor, offered);
  const ask = tidy(h.ask - ((h.ask - limit) * who.gives[how][at(mood)]!) / 100);
  if (ask < h.ask) events.push({ type: 'ask', from: h.ask, to: ask });

  const nextMood = d.weighted(MOODS, who.temper[how][mood]);
  const called = move.verb === 'renegotiate' ? [...h.called, h.claim] : h.called;
  const sips = h.sips - 1;
  if (sips === 0) events.push({ type: 'shout', line: 'son-fiyat' });

  return {
    events,
    next: {
      ...h, ask, sips, offered, called,
      ...tells(nextMood, who, d),
      notes: learns ? { ...h.notes, [h.claim]: truth } : h.notes,
      claim: move.verb === 'inspect' ? h.claim : nextClaim(h.claim, called, d),
      secret: { ...h.secret, mood: nextMood },
      rng: d.state(),
    },
  };
}

/** She stays on a claim while you inspect it, and drops it once you have called it. */
function nextClaim(now: Topic, called: readonly Topic[], d: Dice): Topic {
  const left = without(TOPICS, called);
  return left.length > 0 ? d.one(left) : now;
}

export function visible({ secret: _secret, rng: _rng, ...rest }: Haggle): Visible {
  return rest;
}

/** Share of the room between her first price and her floor that you won, 0 to 1. */
export function roomWon(h: Haggle): number {
  if (h.result?.kind !== 'deal') return 0;
  return (h.list - h.result.price) / (h.list - h.secret.floor);
}

/** The whole game again from its seed and moves: for tests, duels and bug reports. */
export function replay(
  piece: Piece, who: Persona, seed: number, moves: readonly Move[], firstOfTheDay = false,
): Haggle {
  return moves.reduce(
    (h, move) => play(h, move, who).next,
    begin(piece, who, seed, firstOfTheDay),
  );
}
