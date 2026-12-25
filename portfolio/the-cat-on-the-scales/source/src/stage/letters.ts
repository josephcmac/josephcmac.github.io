import { C } from './palette.ts';
import { Layer } from './raster.ts';

/**
 * Chunky capitals for the title and the shouts. İ and I are different letters in Turkish.
 * This file knows how to draw letters and holds no words: every text comes from the caller.
 */
const GLYPHS: Record<string, readonly string[]> = {
  A: ['.####.', '##..##', '##..##', '######', '##..##', '##..##', '##..##'],
  D: ['#####.', '##..##', '##..##', '##..##', '##..##', '##..##', '#####.'],
  E: ['######', '##....', '##....', '#####.', '##....', '##....', '######'],
  F: ['######', '##....', '##....', '#####.', '##....', '##....', '##....'],
  H: ['##..##', '##..##', '##..##', '######', '##..##', '##..##', '##..##'],
  I: ['##', '##', '##', '##', '##', '##', '##'],
  'İ': ['..', '..', '##', '##', '##', '##', '##'],
  K: ['##..##', '##..##', '##.##.', '####..', '##.##.', '##..##', '##..##'],
  L: ['##....', '##....', '##....', '##....', '##....', '##....', '######'],
  N: ['##..##', '###.##', '###.##', '######', '##.###', '##.###', '##..##'],
  O: ['.####.', '##..##', '##..##', '##..##', '##..##', '##..##', '.####.'],
  R: ['#####.', '##..##', '##..##', '#####.', '####..', '##.##.', '##..##'],
  S: ['.#####', '##....', '##....', '.####.', '....##', '....##', '#####.'],
  T: ['######', '..##..', '..##..', '..##..', '..##..', '..##..', '..##..'],
  U: ['##..##', '##..##', '##..##', '##..##', '##..##', '##..##', '.####.'],
  Y: ['##..##', '##..##', '##..##', '.####.', '..##..', '..##..', '..##..'],
  '!': ['##', '##', '##', '##', '##', '..', '##'],
};

/** Narrower capitals, for the long first word of the title. */
const NARROW: Record<string, readonly string[]> = {
  A: ['.###.', '##.##', '##.##', '#####', '##.##', '##.##', '##.##'],
  D: ['####.', '##.##', '##.##', '##.##', '##.##', '##.##', '####.'],
  E: ['#####', '##...', '##...', '####.', '##...', '##...', '#####'],
  'İ': GLYPHS['İ']!,
  K: ['##.##', '##.##', '####.', '###..', '####.', '##.##', '##.##'],
  R: ['####.', '##.##', '##.##', '####.', '####.', '##.##', '##.##'],
  T: GLYPHS.T!,
  Z: ['#####', '...##', '..##.', '.##..', '##...', '##...', '#####'],
};

/** Whether every letter of a text has a drawing. A test checks it for the logo and the four shouts, the only lettered texts. */
export const letterable = (text: string, narrow = false): boolean =>
  [...text].every((ch) => ch in (narrow ? NARROW : GLYPHS));

export const lettersWidth = (text: string, k: number, set = GLYPHS, gap = k): number =>
  [...text].reduce((w, ch) => w + (set[ch]?.[0]!.length ?? 3) * k + gap, -gap);

interface Look { top: number; mid: number; low: number; edge: number; drop: number }
export const GOLD: Look = { top: C.spark, mid: C.goldB, low: C.gold, edge: C.ink, drop: C.redD };

/** Draws chunky letters with a gold sheen and a drop shadow. */
export function letters(l: Layer, text: string, x: number, y: number, k: number, look: Look, set = GLYPHS, gap = k): void {
  const s = new Layer(l.w, l.h);
  const beads: [number, number][] = [];
  let cx = x;
  for (const ch of text) {
    const g = set[ch];
    if (!g) { cx += 3 * k + gap; continue; }
    g.forEach((row, j) => [...row].forEach((on, i) => {
      if (on !== '#') return;
      for (let b = 0; b < k; b++) for (let a = 0; a < k; a++) {
        const yy = j * k + b, tall = 7 * k;
        s.set(cx + i * k + a, y + yy, yy < 1 ? look.top : yy < tall * 0.42 ? look.mid : yy < tall * 0.52 ? look.top : look.low);
      }
    }));
    if (ch === 'İ') beads.push([cx + k, y + Math.round(k * 0.4)]);
    cx += g[0]!.length * k + gap;
  }
  const edge = new Layer(l.w, l.h); s.onto(edge); edge.outline(look.edge, true);
  const drop = new Layer(l.w, l.h); edge.onto(drop); for (let i = 0; i < drop.px.length; i++) if (drop.px[i] !== -1) drop.px[i] = look.drop;
  drop.onto(l, 1, 2); drop.onto(l, 0, 1);
  const rim = new Layer(l.w, l.h); drop.onto(rim, 1, 2); drop.onto(rim, 0, 1); edge.onto(rim); rim.outline(look.edge); rim.onto(l);
  for (const [bx, by] of beads) bead(l, bx, by, Math.max(3.4, k * 1.25));
}

/** The dot of the İ is a blue glass bead against the evil eye. */
export function bead(l: Layer, x: number, y: number, r: number): void {
  const b = new Layer(l.w, l.h);
  b.ellipse(x - 0.5, y, r, r, C.cobalt); b.ellipse(x - 0.5, y, r * 0.66, r * 0.66, C.white); b.ellipse(x - 0.5, y, r * 0.42, r * 0.42, C.cobaltL); b.ellipse(x - 0.5, y, r * 0.2, r * 0.2, C.ink);
  b.set(x - r * 0.6, y - r * 0.6, C.cobaltL); b.outline(C.ink).onto(l);
}

/** The title is its own logo: its second word, 'cat', sits in the pan of a balance. */
export function logo(l: Layer, cx: number, y: number, [long, short]: readonly [string, string]): void {
  const first = lettersWidth(long, 2, NARROW, 1), cat = lettersWidth(short, 4);
  const x1 = cx - first / 2, x2 = Math.round(cx - cat / 2), pan = y + 50;
  for (const side of [-1, 1]) l.line(cx + side * (first / 2 - 1), y + 16, cx + side * (cat / 2 + 3), pan, C.goldD);
  letters(l, long, Math.round(x1), y, 2, GOLD, NARROW, 1);
  const p = new Layer(l.w, l.h), half = cat / 2 + 5;
  p.poly([[cx - half, pan], [cx + half, pan], [cx + half - 9, pan + 5], [cx - half + 9, pan + 5]], C.gold);
  p.rect(Math.round(cx - half), pan, half * 2 + 1, 1, C.goldB); p.rect(cx - 20, pan + 3, 41, 1, C.goldD); p.outline(C.ink).onto(l);
  letters(l, short, x2, y + 19, 4, GOLD);
}

/** The title on one line, for the share card. */
export function logoLine(l: Layer, cx: number, y: number, [long, short]: readonly [string, string]): void {
  const first = lettersWidth(long, 2, NARROW), gap = 11, cat = lettersWidth(short, 2);
  const x = Math.round(cx - (first + gap + cat) / 2);
  letters(l, long, x, y, 2, GOLD, NARROW); letters(l, short, x + first + gap, y, 2, GOLD);
}

interface Glaze { fill: number; light: number; dark: number; line: number; letter: number }
export const RED_GLAZE: Glaze = { fill: C.red, light: C.redL, dark: C.redD, line: C.goldB, letter: C.white };
export const GREEN_GLAZE: Glaze = { fill: C.green, light: C.greenL, dark: C.greenD, line: C.goldB, letter: C.white };

/** A shout is a row of painted tiles, one letter on each, set a little crooked as if slapped onto the wall. */
export function tiles(l: Layer, text: string, cx: number, y: number, k: number, glaze: Glaze, pad = 4): void {
  const lift = [1, -1, 0, 2, -1, 1, 0], h = 7 * k + pad * 2;
  const wide = [...text].map((ch) => GLYPHS[ch]![0]!.length * k + pad * 2);
  let x = Math.round(cx - (wide.reduce((a, b) => a + b, 0) + text.length - 1) / 2);
  [...text].forEach((ch, n) => {
    const w = wide[n]!, y0 = y + lift[n % lift.length]!;
    l.rect(x + 1, y0 + 2, w + 1, h + 1, C.ink); // shadow on the wall
    l.rect(x - 1, y0 - 1, w + 2, h + 2, C.ink); l.rect(x, y0, w, h, glaze.fill);
    l.rect(x, y0, w, 1, glaze.light); l.rect(x, y0, 1, h, glaze.light); l.rect(x, y0 + h - 1, w, 1, glaze.dark); l.rect(x + w - 1, y0, 1, h, glaze.dark);
    for (const [a, b] of [[1, 1], [w - 2, 1], [1, h - 2], [w - 2, h - 2]] as const) l.set(x + a, y0 + b, glaze.line);
    const g = new Layer(l.w, l.h);
    GLYPHS[ch]!.forEach((row, j) => [...row].forEach((on, i) => { if (on === '#') g.rect(x + pad + i * k, y0 + pad + j * k, k, k, glaze.letter); }));
    const under = new Layer(l.w, l.h); g.onto(under); for (let i = 0; i < under.px.length; i++) if (under.px[i] !== -1) under.px[i] = glaze.dark;
    under.onto(l, 1, 1); g.onto(l);
    if (ch === 'İ') bead(l, x + pad + k, y0 + pad + Math.round(k * 0.4), Math.max(3.4, k * 1.25));
    x += w + 1;
  });
}

/** Chips of glaze thrown off when the tiles land. */
export function chips(l: Layer, at: readonly (readonly [x: number, y: number, r: number])[], glaze: Glaze): void {
  const c = new Layer(l.w, l.h);
  at.forEach(([x, y, r], i) => c.poly([[x, y - r], [x + r, y], [x, y + r], [x - r, y]], i % 2 ? C.white : glaze.fill));
  c.outline(C.ink).onto(l);
}

/** A little glass-bead rating: `won` of `of` lit. */
export function rating(l: Layer, x: number, y: number, won: number, of = 5, r = 5, gap = 14): void {
  for (let i = 0; i < of; i++) {
    if (i < won) bead(l, x + i * gap, y, r);
    else { const b = new Layer(l.w, l.h); b.ellipse(x + i * gap - 0.5, y, r, r, C.night); b.ellipse(x + i * gap - 0.5, y, r * 0.6, r * 0.6, C.cobaltD); b.outline(C.ink).onto(l); }
  }
}
