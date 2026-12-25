import type { Dice } from './dice.ts';
import { play, roomWon } from './haggle.ts';
import {
  MOODS, TOPICS,
  type GameEvent, type Haggle, type Landing, type Mood, type Move,
  type Persona, type Piece, type Topic, type Visible,
} from './types.ts';

export type Bot = (h: Visible, heard: readonly GameEvent[]) => Move;

const take = (h: Visible): Move => ({ verb: 'offer', amount: h.ask });

export const randomBot = (d: Dice): Bot => (h) => {
  if (h.sips === 0) return take(h);
  const verb = d.one(['offer', 'refuse', 'renegotiate', 'inspect'] as const);
  return verb === 'offer' ? { verb, amount: h.ask * (0.6 + 0.4 * d.next()) } : { verb };
};

/** Quick rule of thumb used to finish an imagined game. */
function habit(h: Haggle, d: Dice): Move {
  if (h.sips === 0) return take(h);
  const m: Mood = h.cat ?? h.face;
  if (m === 'offended') return { verb: 'inspect' };
  if (h.notes[h.claim] === 'stretched' && !h.called.includes(h.claim)) return { verb: 'renegotiate' };
  if (m === 'warm') return { verb: 'refuse' };
  if (m === 'stubborn') return { verb: 'offer', amount: h.ask * (0.84 + 0.08 * d.next()) };
  return h.notes[h.claim] ? { verb: 'offer', amount: h.ask * 0.9 } : { verb: 'inspect' };
}

/**
 * A careful player. It keeps odds on her mood and her floor, imagines each button a few
 * times and presses the best one. `watch: 'face'` believes her face and ignores the cat.
 */
export function planner(who: Persona, piece: Piece, watch: 'face' | 'both', d: Dice, depth = 24): Bot {
  const lo = Math.ceil((piece.list * (1 - piece.room[1] / 100)) / 10) * 10;
  const hi = Math.ceil((piece.list * (1 - piece.room[0] / 100)) / 10) * 10;
  const floors = Array.from({ length: (hi - lo) / 10 + 1 }, (_, i) => lo + i * 10);
  // odds[mood][floor]
  let odds = MOODS.map((_, m) => floors.map(() => who.opening[m]! / floors.length));
  let before: Visible | null = null;
  let did: Move | null = null;

  const see = (h: Visible) => {
    odds = odds.map((row, m) => {
      const mood = MOODS[m]!;
      const p = watch === 'face' ? (mood === h.face ? 1 : 1e-6)
        : h.cat ? (mood === h.cat ? 1 : 0)
        : mood === h.face ? 100 - who.bluff : who.bluff / 3;
      return row.map((x) => x * p);
    });
    const total = odds.flat().reduce((a, b) => a + b, 0);
    odds = total > 0 ? odds.map((r) => r.map((x) => x / total)) : MOODS.map((m) => floors.map(() => (m === h.face ? 1 : 0.01) / floors.length));
  };

  const learn = (h: Visible, how: Landing) => {
    const b = before!, offered = did!.verb === 'offer' ? Math.max(b.offered, did!.amount) : b.offered;
    const next = MOODS.map(() => floors.map(() => 0));
    MOODS.forEach((mood, m) => floors.forEach((f, i) => {
      const p = odds[m]![i]!;
      if (!p) return;
      if (did!.verb === 'offer' && how !== 'insult' && (offered < f) !== (how === 'low')) return;
      const limit = Math.max(f, offered);
      const ask = Math.ceil((b.ask - ((b.ask - limit) * who.gives[how][m]!) / 100) / 10) * 10;
      if (ask !== h.ask && watch === 'both') return;
      if (Math.abs(ask - h.ask) > 0.04 * piece.list) return;
      who.temper[how][mood].forEach((w, j) => { next[j]![i]! += (p * w) / 100; });
    }));
    if (next.flat().some((x) => x > 0)) odds = next;
  };

  const imagine = (h: Visible): Haggle => {
    let r = d.next(), mood: Mood = 'businesslike', floor = floors[0]!;
    search: for (let m = 0; m < 4; m++) for (let i = 0; i < floors.length; i++) {
      r -= odds[m]![i]!;
      if (r <= 0) { mood = MOODS[m]!; floor = Math.min(floors[i]!, h.ask); break search; }
    }
    const stretched = TOPICS.filter((t) => h.notes[t] === 'stretched');
    const unknown: Topic[] = TOPICS.filter((t) => !h.notes[t]);
    while (stretched.length < 2) stretched.push(unknown.splice(Math.floor(d.next() * unknown.length), 1)[0]!);
    return { ...h, rng: Math.floor(d.next() * 2 ** 32), secret: { floor, mood, stretched } };
  };

  return (h, heard) => {
    const answer = heard.find((e) => e.type === 'answer');
    if (before && answer?.type === 'answer') learn(h, answer.how);
    see(h);
    if (h.sips === 0) return take(h);
    const options: Move[] = [
      take(h), { verb: 'refuse' }, { verb: 'renegotiate' }, { verb: 'inspect' },
      ...[0.72, 0.8, 0.86, 0.92].map((q): Move => ({ verb: 'offer', amount: Math.ceil((h.ask * q) / 10) * 10 }))
        .filter((m) => m.verb === 'offer' && m.amount > h.offered && m.amount < h.ask),
    ];
    const worlds = Array.from({ length: depth }, () => imagine(h));
    let best = options[0]!, top = -1;
    for (const move of options) {
      let total = 0;
      for (const w of worlds) {
        let g = play(w, move, who).next;
        while (!g.result) g = play(g, habit(g, d), who).next;
        total += roomWon(g);
      }
      if (total > top) { top = total; best = move; }
    }
    before = h; did = best;
    return best;
  };
}

/** The careful player without the cat. It still knows how often she bluffs, and what her prices give away. */
export function withoutCat(who: Persona, piece: Piece, d: Dice): Bot {
  const bot = planner({ ...who, catVisits: 0 }, piece, 'both', d);
  return (h, heard) => bot({ ...h, cat: null }, heard);
}
