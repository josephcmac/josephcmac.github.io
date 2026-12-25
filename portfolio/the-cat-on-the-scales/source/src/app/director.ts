import type { GameEvent, Landing, Topic } from '../engine/types.ts';

/** Whoever can act on the stage: pixels, jewel, text, and sound sit behind these. */
export interface Cast {
  say(how: Landing): Promise<void>;
  note(topic: Topic, truth: 'true' | 'stretched'): Promise<void>;
  price(from: number, to: number): Promise<void>;
  shout(line: Extract<GameEvent, { type: 'shout' }>['line']): Promise<void>;
  putAway(): Promise<void>;
}

/** Plays what happened one beat at a time, so no two effects talk over each other. */
export async function direct(events: readonly GameEvent[], cast: Cast): Promise<void> {
  for (const e of events) {
    switch (e.type) {
      case 'answer': await cast.say(e.how); break;
      case 'learnt': await cast.note(e.topic, e.truth); break;
      case 'ask': await cast.price(e.from, e.to); break;
      case 'shout': await cast.shout(e.line); break;
      case 'left': await cast.putAway(); break;
      default: e satisfies never; // a new event that nobody plays will not compile
    }
  }
}
