import { SIPS } from '../engine/haggle.ts';
import type { GameEvent, Landing, Mood, Move, Topic, Visible } from '../engine/types.ts';
import { between, fill, money, plural, TURKISH, type Messages, type ShoutLine } from './i18n.ts';
import { beadsFor, type Ledger } from './ledger.ts';
import type { Tip } from './tips.ts';

type Event<T extends GameEvent['type']> = Extract<GameEvent, { type: T }>;
const find = <T extends GameEvent['type']>(events: readonly GameEvent[], type: T) => events.find((e): e is Event<T> => e.type === type);

/** Picks one version of a line. None comes again before all have been said, and none comes again soon after. */
export function picker(random: () => number = Math.random): (versions: readonly string[]) => string {
  const used = new Map<readonly string[], number[]>();
  return (versions) => {
    const gone = used.get(versions) ?? [];
    if (gone.length === versions.length) gone.splice(0, Math.ceil(gone.length / 2));
    const left = versions.map((_, i) => i).filter((i) => !gone.includes(i)), i = left[Math.floor(random() * left.length)]!;
    used.set(versions, [...gone, i]);
    return versions[i]!;
  };
}

/** A turn in words: how it landed, what you learnt, and what she says. `heard` has all of it in one text, for a screen reader. */
export interface Told { label: string; finding: string; line: string; heard: string }

/** Puts a haggle into the words of one language. It knows only what the player may see. */
export function teller(t: Messages, locale: string, pick = picker()) {
  const coins = (n: number): string => money(n, locale);
  /** A label as a sentence, and sentences as one text. */
  const stopped = (text: string): string => (/[.!?。！？؟]$/.test(text) ? text : text + t.stop);
  const together = (...sentences: (string | false | null)[]): string => sentences.filter(Boolean).join(between(t));
  const quote = (line: string, values = {}): string => fill(t.quote, { line: fill(line, values) });
  const reply = (how: Landing, face: Mood, offer: number): string => quote(pick(t.lines[how][face]), { offer: coins(offer) });
  const mark = (h: Visible, topic: Topic) => (h.called.includes(topic) ? 'called' : h.notes[topic] ?? 'open');
  const look = (h: Visible): string => together(t.faces[h.face], t.cat[h.cat ?? 'away']);
  const sips = (h: Visible): string => plural(t.sipsLeft, h.sips, locale);
  const tea = (h: Visible): string => plural(t.tea, h.sips, locale);
  const says = (line: string): string => fill(t.heard.says, { name: t.hagglers.usta, line });
  const shout = (line: ShoutLine): string => fill(t.heard.shout, { shout: TURKISH.shouts[line], meaning: t.shouts[line] });
  /** How a move landed, and what it showed about her claim. */
  const landed = (events: readonly GameEvent[]) => {
    const how = find(events, 'answer')?.how, learnt = find(events, 'learnt');
    // A stretched claim can be caught only once. When all four have been called, she may come back to one of them.
    const again = how === 'wrong' && learnt?.truth === 'stretched';
    return { how, label: how ? stopped(t.landings[again ? 'again' : how]) : '', finding: learnt && !again ? t.findings[learnt.topic][learnt.truth] : '' };
  };
  /** Everything that a customer sees before the next move. At her last price there is nothing left to say about a claim. */
  const now = (h: Visible): string =>
    together(look(h), h.sips > 0 && fill(t.heard.claim, { claim: quote(t.claims[h.claim]), mark: t.marks[mark(h, h.claim)] }), stopped(sips(h)));

  return {
    coins, look, mark, sips, tea,
    greeting: (firstOfTheDay: boolean): string => quote(firstOfTheDay ? t.greeting.firstOfTheDay : t.greeting.later),
    /** Her first words. A new player is told once more what to do, because the door may have been out of sight. */
    opening(h: Visible, first: boolean): Told {
      const line = quote(pick(t.firstWords), { price: coins(h.ask) }), finding = first ? t.task : '';
      return { label: '', finding, line, heard: together(finding, fill(t.heard.start, { piece: t.pieces.woven, price: coins(h.ask) }), says(line), now(h)) };
    },
    turn(move: Move, events: readonly GameEvent[], after: Visible): Told {
      const { how, label, finding } = landed(events), fell = find(events, 'ask');
      const line = after.sips === 0
        ? quote(pick(t.lastPrice), { price: coins(after.ask) })
        : reply(how!, after.face, move.verb === 'offer' ? after.offered : 0);
      const shouts = events.filter((e) => e.type === 'shout').map((e) => shout(e.line));
      const price = fill(fell ? t.heard.falls : t.heard.stays, { price: coins(after.ask) });
      return { label: how === 'admired' ? '' : label, finding, line, heard: together(label, finding, ...shouts, says(line), price, now(after)) };
    },
    /** The last words, when the bracelet is yours or stays with her. Only now is her floor told. */
    ending(before: Visible, events: readonly GameEvent[], ledger: Ledger): Told {
      const { end, floor, won } = ledger, deal = end.result?.kind === 'deal' ? end.result : null;
      const { label: how, finding } = landed(events), label = deal ? '' : how;
      const line = !deal
        ? quote(pick(before.sips === 0 ? t.noDeal.left : t.noDeal.putAway))
        : quote(before.sips === SIPS && deal.price === end.list ? t.fullPrice : pick(t.deals[beadsFor(won) - 1]!), { floor: coins(floor) });
      const shouts = events.filter((e) => e.type === 'shout').map((e) => shout(e.line));
      const sum = deal
        ? fill(t.heard.paid, { price: coins(deal.price), floor: coins(floor), share: fill(t.percent, { n: Math.round(100 * won) }), beads: fill(t.beads, { n: beadsFor(won) }) })
        : fill(t.heard.noDeal, { floor: coins(floor) });
      return { label, finding, line, heard: together(label, finding, ...shouts, says(line), sum, t.heard.ledger) };
    },
    tip: ({ read, act, mood }: Tip): string => together(read && fill(t.tips[read], { mood: t.moodWords[mood] }), t.tips[act]),
  };
}
export type Teller = ReturnType<typeof teller>;
