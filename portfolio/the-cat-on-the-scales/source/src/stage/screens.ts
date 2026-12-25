import type { Mood } from '../engine/types.ts';
import { scales } from './cat.ts';
import { chips, GREEN_GLAZE, letterable, logo, RED_GLAZE, tiles } from './letters.ts';
import type { Pose } from './poses.ts';
import { saucer, tea } from './props.ts';
import { Layer } from './raster.ts';
import { H, shop, W } from './shop.ts';
import { usta } from './usta.ts';

/** What stands on the stage: her pose, the cat if he is there, and the sips in your glass. */
export interface Shot { pose: Pose; cat: Mood | null; sips: number }

/** The shop with everybody in it. No word, number or button is painted into it: those are HTML above the picture. */
export function scene({ pose, cat, sips }: Shot, framed: boolean): Layer {
  const l = new Layer(W, H);
  (empty[+framed] ??= shop(framed)).onto(l);
  scales(l, 421, 150, cat);
  usta(l, pose);
  if (pose !== 'deal') { saucer(l, 386, 154); tea(l, 386, 153, sips / 7); }
  return l;
}
/** The empty shop, without and with the frame. It never changes, so it is painted once. */
const empty: Layer[] = [];

/** A part of a layer, for a small screen. */
export function crop(l: Layer, x0: number, y0: number, w: number, h: number): Layer {
  const c = new Layer(w, h);
  l.onto(c, -x0, -y0);
  return c;
}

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
