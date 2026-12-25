import type { Mood } from '../engine/types.ts';
import { bead, chips, GREEN_GLAZE, letterable, logo, rating, RED_GLAZE, tiles } from './letters.ts';
import { scales } from './cat.ts';
import { C } from './palette.ts';
import { Layer } from './raster.ts';
import { H, shop, W } from './shop.ts';
import { saucer, tea, usta, type Pose } from './usta.ts';

/** A plaque in the left column. */
function plaque(l: Layer, y: number, h: number): void {
  l.rect(6, y, 106, h, C.ink); l.frame(6, y, 106, h, C.goldD); l.frame(7, y + 1, 104, h - 2, C.cobaltD);
  for (const [x, yy] of [[6, y], [111, y], [6, y + h - 1], [111, y + h - 1]] as const) l.set(x, yy, C.goldB);
}

/** Dialogue box: a white tile with a cobalt border and tulip corners. */
function speech(l: Layer): void {
  l.rect(0, 193, W, 77, C.ink); l.rect(0, 193, W, 1, C.gold);
  l.rect(5, 198, W - 10, 45, C.cobaltD); l.rect(6, 199, W - 12, 43, C.white); l.frame(8, 201, W - 16, 39, C.cobalt); l.frame(9, 202, W - 18, 37, C.cobaltL);
  l.rect(9, 202, W - 18, 37, C.white, [C.cobaltL]);
  for (const [x, y] of [[8, 201], [W - 9, 201], [8, 239], [W - 9, 239]] as const) { l.poly([[x, y - 4], [x + 4, y], [x, y + 4], [x - 4, y]], C.red); l.poly([[x, y - 2], [x + 2, y], [x, y + 2], [x - 2, y]], C.goldB); }
}

function button(l: Layer, i: number, fill: number, dark: number, light: number, icon: (x: number, y: number) => void, on = true): void {
  const w = 113, x = 6 + i * (w + 5), y = 247;
  l.rect(x, y, w, 19, C.ink); l.rect(x + 1, y + 1, w - 2, 17, dark); l.rect(x + 1, y + 1, w - 2, 14, on ? fill : C.hairD); l.rect(x + 1, y + 1, w - 2, 1, light);
  l.rect(x + 3, y + 3, 17, 11, C.ink); icon(x + 11, y + 8);
}

const icons = {
  offer: (l: Layer) => (x: number, y: number) => { l.ellipse(x - 2, y, 4, 4, C.gold); l.ellipse(x - 3, y, 3, 3, C.goldB); l.ellipse(x + 3, y + 1, 3, 3, C.gold); l.set(x - 4, y - 2, C.spark); l.set(x + 2, y, C.spark); },
  refuse: (l: Layer) => (x: number, y: number) => { l.rect(x - 5, y - 4, 6, 9, C.woodL); l.rect(x - 4, y - 3, 4, 8, C.wood); l.set(x - 1, y + 1, C.goldB); l.line(x + 2, y, x + 6, y, C.white); l.line(x + 4, y - 2, x + 6, y, C.white); l.line(x + 4, y + 2, x + 6, y, C.white); },
  renegotiate: (l: Layer) => (x: number, y: number) => { l.rect(x - 6, y - 4, 12, 7, C.white); l.rect(x - 4, y + 3, 3, 1, C.white); l.set(x - 4, y + 4, C.white); l.rect(x - 1, y - 3, 2, 3, C.red); l.rect(x - 1, y + 1, 2, 1, C.red); },
  inspect: (l: Layer) => (x: number, y: number) => { l.ellipse(x - 1, y - 1, 4, 4, C.goldB); l.ellipse(x - 1, y - 1, 2.6, 2.6, C.turqL); l.set(x - 2, y - 2, C.white); l.line(x + 2, y + 2, x + 5, y + 5, C.goldB); l.line(x + 3, y + 2, x + 5, y + 4, C.gold); },
  chest: (l: Layer) => (x: number, y: number) => { l.rect(x - 6, y - 2, 12, 6, C.woodL); l.rect(x - 6, y - 4, 12, 2, C.wood); l.rect(x - 1, y - 2, 2, 3, C.goldB); },
  share: (l: Layer) => (x: number, y: number) => { l.line(x - 4, y, x + 4, y - 3, C.white); l.line(x - 4, y, x + 4, y + 3, C.white); for (const [a, b] of [[-4, 0], [4, -3], [4, 3]] as const) l.ellipse(x + a, y + b, 1.6, 1.6, C.white); },
  next: (l: Layer) => (x: number, y: number) => { l.poly([[x - 3, y - 4], [x + 4, y], [x - 3, y + 4]], C.white); },
  ledger: (l: Layer) => (x: number, y: number) => { l.rect(x - 5, y - 4, 10, 9, C.white); for (const d of [-2, 0, 2]) l.line(x - 3, y + d, x + 3, y + d, C.cobalt); },
};

function sips(l: Layer, left: number, y: number): void {
  for (let i = 0; i < 7; i++) {
    const x = 17 + i * 14, full = i < left;
    const g = new Layer(l.w, l.h);
    [3, 3, 2, 2, 2, 3, 3, 3, 2, 2].forEach((h, j) => { g.rect(x - h, y + j, h * 2 + 1, 1, full && j > 1 && j < 9 ? C.red : full ? C.whiteS : C.cobaltD); if (full && j > 1 && j < 9) g.set(x - h, y + j, C.redL); });
    if (full) g.rect(x - 3, y, 7, 1, C.goldB);
    g.outline(C.ink).onto(l);
  }
}

export interface Shot { pose: Pose; cat: Mood | null; tea: number; screen: 'haggle' | 'deal' }

/** The art of a screen, with no word in it. The words lie over it: lettering below, and HTML text. */
export function screen(shot: Shot): Layer {
  const l = shop();
  scales(l, 425, 150, shot.cat);
  usta(l, shot.pose);
  if (shot.pose === 'yok-artik') { saucer(l, 386, 154); tea(l, 386, 153, shot.tea / 7); }
  speech(l);
  if (shot.screen === 'haggle') {
    plaque(l, 76, 28); plaque(l, 108, 41); plaque(l, 153, 35);
    sips(l, shot.tea, 171);
    button(l, 0, C.gold, C.goldD, C.goldB, icons.offer(l)); button(l, 1, C.red, C.redD, C.redL, icons.refuse(l)); button(l, 2, C.cobalt, C.cobaltD, C.cobaltL, icons.renegotiate(l)); button(l, 3, C.turq, C.turqD, C.turqL, icons.inspect(l));
  } else {
    plaque(l, 76, 34); plaque(l, 113, 34); plaque(l, 150, 38);
    rating(l, 32, 179, 5, 5, 5, 14);
    button(l, 0, C.gold, C.goldD, C.goldB, icons.next(l)); button(l, 1, C.wood, C.woodD, C.woodL, icons.chest(l)); button(l, 2, C.cobalt, C.cobaltD, C.cobaltL, icons.ledger(l)); button(l, 3, C.turq, C.turqD, C.turqL, icons.share(l));
  }
  return l;
}
export { bead };

/** The logo on a clear layer, from the two words it is given. */
export function logoLayer(words: readonly [string, string]): Layer {
  const l = new Layer(W, H);
  logo(l, 59, 9, words);
  return l;
}
export const logoLetterable = ([long, short]: readonly [string, string]): boolean => letterable(long, true) && letterable(short);

/** Where each shout lands on the wall: its glaze, a place and a size for each row of tiles, and its chips. */
const SHOUTS = {
  'yok-artik': { glaze: RED_GLAZE, rows: [[419, 6, 3, 4], [420, 38, 2, 4]], chips: [[371, 19, 4], [468, 15, 4], [360, 34, 3], [474, 32, 2], [376, 6, 2], [462, 5, 2]] },
  'son-fiyat': { glaze: RED_GLAZE, rows: [[419, 6, 3, 4], [420, 38, 2, 4]], chips: [[371, 19, 4], [468, 15, 4], [360, 34, 3], [474, 32, 2], [376, 6, 2], [462, 5, 2]] },
  insaf: { glaze: GREEN_GLAZE, rows: [[419, 22, 2, 4]], chips: [[358, 20, 4], [479, 18, 4], [366, 50, 3], [472, 52, 2]] },
  'hayirli-olsun': { glaze: GREEN_GLAZE, rows: [[419, 14, 2, 3], [419, 38, 2, 3]], chips: [[366, 8, 4], [470, 7, 4], [357, 46, 3], [475, 48, 3], [377, 4, 2]] },
} as const;
export type ShoutLine = keyof typeof SHOUTS;

/** A shout on a clear layer: one row of tiles for each word it is given, or nothing if a letter has no drawing. */
export function shoutLayer(line: ShoutLine, words: readonly string[]): Layer | null {
  const { glaze, rows, chips: at } = SHOUTS[line];
  if (words.length !== rows.length || !words.every((w) => letterable(w))) return null;
  const l = new Layer(W, H);
  chips(l, at, glaze);
  rows.forEach(([cx, y, k, pad], i) => tiles(l, words[i]!, cx, y, k, glaze, pad));
  return l;
}
