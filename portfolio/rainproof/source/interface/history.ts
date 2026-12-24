import type { Work } from "./plan.ts";

/** Undo and redo. Typing in one field counts as one change: `tag` names the field. */
export type History = { past: Work[]; now: Work; future: Work[]; tag: string | null };

const most = 200;

export const begin = (now: Work): History => ({ past: [], now, future: [], tag: null });

export function change(history: History, now: Work, tag: string | null = null): History {
  if (now === history.now) return history;
  const same = tag !== null && tag === history.tag;
  const past = same ? history.past : [...history.past, history.now].slice(-most);
  return { past, now, future: [], tag };
}

/** The next change is a new one, even in the same field. */
export const pause = (history: History): History =>
  history.tag === null ? history : { ...history, tag: null };

export function undo(history: History): History {
  const now = history.past.at(-1);
  if (!now) return history;
  const future = [history.now, ...history.future];
  return { past: history.past.slice(0, -1), now, future, tag: null };
}

export function redo(history: History): History {
  const [now, ...future] = history.future;
  if (!now) return history;
  return { past: [...history.past, history.now], now, future, tag: null };
}
