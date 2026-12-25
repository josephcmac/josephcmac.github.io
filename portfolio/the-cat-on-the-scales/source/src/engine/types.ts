export const MOODS = ['warm', 'businesslike', 'stubborn', 'offended'] as const;
export type Mood = (typeof MOODS)[number];

export const TOPICS = ['weight', 'handwork', 'stamp', 'age'] as const;
export type Topic = (typeof TOPICS)[number];

/** The four buttons. */
export type Move =
  | { verb: 'offer'; amount: number }
  | { verb: 'refuse' }
  | { verb: 'renegotiate' }
  | { verb: 'inspect' };

/** How a move lands on her. Each landing has its own mood table. */
export type Landing =
  | 'fair' | 'low' | 'insult'   // offer
  | 'walkaway'                  // refuse
  | 'caught' | 'wrong'          // renegotiate
  | 'admired';                  // inspect

/** Four numbers in the order of MOODS. */
export type Row = readonly [number, number, number, number];

export interface Persona {
  readonly id: string;
  /** Chance out of 100 that her face shows the wrong mood. */
  readonly bluff: number;
  /** Chance out of 100 that the cat is in view this turn. */
  readonly catVisits: number;
  /** Her mood when you walk in, out of 100. */
  readonly opening: Row;
  /** From her mood now (key) to her next mood (row), out of 100. */
  readonly temper: Readonly<Record<Landing, Readonly<Record<Mood, Row>>>>;
  /** Share of the room left that she gives up, out of 100. */
  readonly gives: Readonly<Record<Landing, Row>>;
  /** The higher the number, the closer to her price an offer must be. */
  readonly closing: Row;
}

export interface Piece {
  readonly id: string;
  readonly list: number;
  /** Smallest and largest discount she can live with, out of 100. */
  readonly room: readonly [least: number, most: number];
}

export interface Haggle {
  readonly rng: number;
  readonly list: number;
  readonly ask: number;
  readonly sips: number;
  /** Your best offer. Offers only go up, and she never asks for less than this. */
  readonly offered: number;
  readonly face: Mood;
  readonly cat: Mood | null;
  readonly claim: Topic;
  /** What you have learnt about her claims, by loupe or by calling them. */
  readonly notes: Readonly<Partial<Record<Topic, 'true' | 'stretched'>>>;
  /** Claims you have called. She does not repeat them. */
  readonly called: readonly Topic[];
  readonly result: null | { kind: 'deal'; price: number } | { kind: 'no-deal' };
  readonly secret: {
    readonly floor: number;
    readonly mood: Mood;
    readonly stretched: readonly Topic[];
  };
}

/** What screens and test players receive: no floor, no mood, no dice. */
export type Visible = Omit<Haggle, 'secret' | 'rng'>;

/** What happened, in order. The stage plays these one after another. */
export type GameEvent =
  | { type: 'answer'; how: Landing }
  | { type: 'learnt'; topic: Topic; truth: 'true' | 'stretched' }
  | { type: 'ask'; from: number; to: number }
  | { type: 'shout'; line: 'yok-artik' | 'insaf' | 'son-fiyat' | 'hayirli-olsun' }
  | { type: 'left' };
