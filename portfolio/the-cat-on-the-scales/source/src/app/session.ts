import { begin, play, visible } from '../engine/haggle.ts';
import type { GameEvent, Move, Persona, Piece, Visible } from '../engine/types.ts';
import { review, type Ledger } from './ledger.ts';

/** One haggle. Her floor, her mood and the dice stay in here: the screen gets only what a customer would see. */
export interface Session {
  view(): Visible;
  press(move: Move): readonly GameEvent[];
  /** Her secrets beside the odds, once the haggle is over. */
  ledger(): Ledger | null;
}

export function openSession(piece: Piece, who: Persona, seed: number, firstOfTheDay: boolean): Session {
  let h = begin(piece, who, seed, firstOfTheDay);
  const moves: Move[] = [];
  return {
    view: () => visible(h),
    press(move) {
      const { next, events } = play(h, move, who);
      if (next !== h) moves.push(move);
      h = next;
      return events;
    },
    ledger: () => (h.result ? review(piece, who, seed, moves, firstOfTheDay) : null),
  };
}
