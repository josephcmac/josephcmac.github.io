import { noFaces, type Faces } from './ledger.ts';

export interface Save {
  v: 1;
  /** Finished haggles. The first one teaches, and it comes again until it has reached a deal or her last price. */
  haggles: number;
  /** The bazaar's day of the last deal: the first deal of a day brings luck. */
  lastDay: string | null;
  muted: boolean;
  /** Her true mood against her face, for each haggler, counted over finished haggles. */
  faces: Record<string, Faces>;
}
const EMPTY: Save = { v: 1, haggles: 0, lastDay: null, muted: false, faces: {} };

/** A count that was edited by hand, or cut short, starts again from nothing. */
export const facesOf = (save: Save, who: string): Faces => {
  const got: unknown = save.faces?.[who], blank = noFaces();
  const fine = Array.isArray(got) && got.length === 4 && got.every((row: unknown) =>
    Array.isArray(row) && row.length === 4 && row.every((n: unknown) => Number.isSafeInteger(n) && (n as number) >= 0));
  return fine ? (got as Faces) : blank;
};
const KEY = 'terazideki-kedi';

/** Storage can be full, blocked, or edited by hand. Then the game goes on with what it knows, or with a fresh start. */
export function load(known: Save = EMPTY): Save {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Partial<Save> | null;
    return raw?.v === 1 ? { ...EMPTY, ...raw } : known;
  } catch { return known; }
}
export function store(save: Save): void {
  try { localStorage.setItem(KEY, JSON.stringify(save)); } catch { /* play on without saving */ }
}
