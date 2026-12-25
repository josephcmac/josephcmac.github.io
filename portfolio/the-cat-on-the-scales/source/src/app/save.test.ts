import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { noFaces } from './ledger.ts';
import { facesOf, load, store } from './save.ts';

/** The storage of a browser, or one that is blocked. */
let kept: Map<string, string>, blocked = false;
beforeEach(() => {
  kept = new Map(); blocked = false;
  const open = () => { if (blocked) throw new DOMException('blocked', 'SecurityError'); return kept; };
  vi.stubGlobal('localStorage', { getItem: (key: string) => open().get(key) ?? null, setItem: (key: string, text: string) => void open().set(key, text) });
});
afterEach(() => { vi.unstubAllGlobals(); });

const FRESH = load(), KEY = 'terazideki-kedi';

test('what is stored comes back, also what another tab has stored since', () => {
  store({ ...FRESH, haggles: 3, muted: true });
  const here = load();
  expect(here).toEqual({ ...FRESH, haggles: 3, muted: true });
  store({ ...load(here), haggles: load(here).haggles + 1 });
  expect(load(here).haggles).toBe(4);
});

test('a storage that is empty, broken, of another version or blocked never stops the game', () => {
  const known = { ...FRESH, haggles: 7 };
  for (const text of [undefined, '', '{', 'null', '7', '"text"', '[]', '{"v":2,"haggles":9}']) {
    kept.clear(); if (text !== undefined) kept.set(KEY, text);
    // With nothing that can be read, the game goes on with what it knows, or with a fresh start.
    expect([load(), load(known)], String(text)).toEqual([FRESH, known]);
  }
  kept.set(KEY, '{"v":1,"haggles":2}');
  expect(load()).toEqual({ ...FRESH, haggles: 2 });
  blocked = true;
  expect(() => store(known)).not.toThrow();
  expect(load(known)).toEqual(known);
});

test('a count of her faces that was edited by hand starts again from nothing', () => {
  const fine = [[5, 1, 0, 0], [0, 4, 1, 0], [0, 0, 3, 0], [1, 0, 0, 2]];
  expect(facesOf({ ...FRESH, faces: { usta: fine } } as never, 'usta')).toEqual(fine);
  for (const bad of [undefined, null, 7, 'text', [], fine.slice(1), [...fine.slice(1), [1, 2, 3]], [...fine.slice(1), [1, 2, 3, -1]], [...fine.slice(1), [1, 2, 3, 0.5]], [...fine.slice(1), [1, 2, 3, '4']], [...fine.slice(1), [1, 2, 3, null]]]) {
    expect(facesOf({ ...FRESH, faces: { usta: bad } } as never, 'usta'), JSON.stringify(bad)).toEqual(noFaces());
  }
  expect(facesOf({ ...FRESH, faces: null } as never, 'usta')).toEqual(noFaces());
});
