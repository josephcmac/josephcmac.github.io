import { noFaces, type Faces } from './ledger.ts';

export interface Save {
  v: 1; chest: string[]; best: Record<string, number>; lastDay: string | null;
  /** Her true mood against her face, for each haggler, counted over finished haggles. */
  faces: Record<string, Faces>;
}
const EMPTY: Save = { v: 1, chest: [], best: {}, lastDay: null, faces: {} };

/** A count that was edited by hand, or cut short, starts again from nothing. */
export const facesOf = (save: Save, who: string): Faces => {
  const got: unknown = save.faces?.[who], blank = noFaces();
  const fine = Array.isArray(got) && got.length === 4 && got.every((row: unknown) =>
    Array.isArray(row) && row.length === 4 && row.every((n: unknown) => Number.isSafeInteger(n) && (n as number) >= 0));
  return fine ? (got as Faces) : blank;
};
const KEY = 'terazideki-kedi';

/** Storage can be full, blocked, or edited by hand, so a bad save means a fresh start, not a crash. */
export function load(): Save {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Partial<Save> | null;
    return raw?.v === 1 ? { ...EMPTY, ...raw } : EMPTY;
  } catch { return EMPTY; }
}
export function store(save: Save): void {
  try { localStorage.setItem(KEY, JSON.stringify(save)); } catch { /* play on without saving */ }
}
