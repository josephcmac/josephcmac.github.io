import type { Move } from '../engine/types.ts';
import { rating } from './letters.ts';
import { C } from './palette.ts';
import { Layer } from './raster.ts';

/** Small signs for the buttons, 17 by 11 game pixels, on a dark ground so that they read on every colour. */
const SIGNS = {
  offer(l) { l.ellipse(6, 5, 4, 4, C.gold); l.ellipse(5, 5, 3, 3, C.goldB); l.ellipse(11, 6, 3, 3, C.gold); l.set(4, 3, C.spark); l.set(10, 5, C.spark); },
  refuse(l) { l.rect(3, 1, 6, 9, C.woodL); l.rect(4, 2, 4, 8, C.wood); l.set(7, 6, C.goldB); l.line(10, 5, 14, 5, C.white); l.line(12, 3, 14, 5, C.white); l.line(12, 7, 14, 5, C.white); },
  renegotiate(l) { l.rect(2, 1, 12, 7, C.white); l.rect(4, 8, 3, 1, C.white); l.set(4, 9, C.white); l.rect(7, 2, 2, 3, C.red); l.rect(7, 6, 2, 1, C.red); },
  inspect(l) { l.ellipse(7, 4, 4, 4, C.goldB); l.ellipse(7, 4, 2.6, 2.6, C.turqL); l.set(6, 3, C.white); l.line(10, 7, 13, 10, C.goldB); l.line(11, 7, 13, 9, C.gold); },
  again(l) { l.stroke([[11, 3], [8, 1.4], [5, 3], [4, 5.5], [6, 8.4], [9, 8.6], [11, 7]], 0.8, 0.8, C.white); l.poly([[9, 0], [13, 1], [12, 5]], C.white); },
  ledger(l) { l.rect(3, 1, 11, 9, C.white); for (const y of [3, 5, 7]) l.line(5, y, 11, y, C.cobalt); },
} as const satisfies Record<Move['verb'] | 'again' | 'ledger', (l: Layer) => void>;
export type Sign = keyof typeof SIGNS;

export function sign(name: Sign): Layer {
  const l = new Layer(17, 11);
  l.rect(0, 0, 17, 11, C.ink); SIGNS[name](l);
  return l;
}

/** A flower for the corners of the tile that Usta's words stand on. */
export function flower(): Layer {
  const l = new Layer(9, 9);
  l.poly([[4, 0], [8, 4], [4, 8], [0, 4]], C.red); l.poly([[4, 2], [6, 4], [4, 6], [2, 4]], C.goldB);
  return l;
}

/** Seven small glasses, one for each sip. */
export function glasses(left: number): Layer {
  const l = new Layer(7 * 12, 12);
  for (let i = 0; i < 7; i++) {
    const g = new Layer(l.w, l.h), x = 5 + i * 12, full = i < left;
    [3, 3, 2, 2, 2, 3, 3, 3, 2, 2].forEach((half, j) => {
      const wet = full && j > 1 && j < 9;
      g.rect(x - half, 1 + j, half * 2 + 1, 1, wet ? C.red : full ? C.whiteS : C.cobaltD);
      if (wet) g.set(x - half, 1 + j, C.redL);
    });
    if (full) g.rect(x - 3, 1, 7, 1, C.goldB);
    g.outline(C.ink).onto(l);
  }
  return l;
}

/** Five glass beads against the evil eye, `won` of them lit. */
export function beads(won: number): Layer {
  const l = new Layer(5 * 14, 13);
  rating(l, 7, 6, won);
  return l;
}
