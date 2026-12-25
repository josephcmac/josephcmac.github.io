import { C } from './palette.ts';
import { Layer } from './raster.ts';

/** One limb or one thing, painted on a sheet of its own so that it gets its own outline. */
export function part(l: Layer, paint: (p: Layer) => void): void { const p = new Layer(l.w, l.h); paint(p); p.outline(C.ink).onto(l); }

/** Small pictures, one letter for each pixel. A dot leaves the pixel as it is. */
const LETTER: Readonly<Record<string, number>> = {
  K: C.ink, W: C.white, w: C.whiteS, T: C.turqD, b: C.hairD, B: C.cobaltL, u: C.cobalt,
  L: C.skinL, m: C.skin, s: C.skinS, a: C.skinLine, R: C.red, r: C.redL, D: C.redD, G: C.goldB, g: C.gold, d: C.goldD, f: C.spark,
};
export function pixels(l: Layer, x: number, y: number, rows: string, over?: readonly number[]): void {
  rows.trim().split(/\s+/).forEach((row, j) => [...row].forEach((ch, i) => { if (ch !== '.') l.set(x + i, y + j, LETTER[ch]!, over); }));
}

/** A tulip-shaped tea glass: wide rim, narrow waist, round belly. `full` runs from 0 to 1. The foot sits at (x, y). */
const TULIP = [5, 5, 4, 4, 3, 3, 3, 4, 4, 5, 5, 5, 4, 3, 3, 4];
export function tea(l: Layer, x: number, y: number, full: number): void {
  const g = new Layer(l.w, l.h), n = TULIP.length;
  const line = 2 + Math.round((1 - full) * 10);
  TULIP.forEach((half, j) => {
    const yy = y - n + j, wet = j >= line && j < 13;
    g.rect(x - half, yy, half * 2 + 1, 1, wet ? (j === line ? C.redL : C.red) : C.whiteS);
    g.rect(x - half, yy, 2, 1, wet ? C.redL : C.white);
    if (wet && half > 3) g.set(x + half, yy, C.redD);
  });
  g.rect(x - 5, y - n, 11, 1, C.goldB);
  g.outline(C.ink).onto(l);
}
export function saucer(l: Layer, x: number, y: number): void {
  const s = new Layer(l.w, l.h); s.ellipse(x, y, 10, 2.4, C.white); s.ellipse(x, y, 6, 1.4, C.whiteS); s.set(x - 8, y, C.red); s.set(x + 8, y, C.red); s.set(x - 5, y + 1, C.cobalt); s.set(x + 5, y + 1, C.cobalt); s.outline(C.ink).onto(l);
}

/** A dish of lokum, pink cubes under a dust of sugar. The middle of the dish is at (x, y). */
export function lokum(l: Layer, x: number, y: number): void {
  part(l, (p) => { p.ellipse(x, y, 14, 3.4, C.white); p.ellipse(x, y, 10, 1.8, C.whiteS); for (const dx of [-7, 0, 7]) p.set(x + dx, y + 3, C.cobalt); });
  for (const [dx, dy] of [[-10, -7], [4, -7], [-3, -6], [1, -13]] as const) part(l, (p) => pixels(p, x + dx, y + dy, '..WWW.. WWWWWWW rWWWWWR rrrWrrR rWrrrRR rrrrrRR .rrrRR.'));
}

/** A gold ring with a blue stone, upright. The top left corner of the picture is at (x, y). */
export function ring(l: Layer, x: number, y: number): void {
  part(l, (p) => pixels(p, x, y, `
    ..BBB..
    .BWBuu.
    .BBuuu.
    ..GGg..
    .GG.gg.
    GG...gg
    Gf...gg
    GG...gd
    .GG.gd.
    ..ggd..`));
}

/** The jewel box with its lid coming down over the bracelet. The middle of its foot is at (x, y). */
export function jewelBox(l: Layer, x: number, y: number): void {
  const rim = y - 14, lid = y - 28;
  part(l, (p) => {
    // the lid leans towards you, so its lining shows
    p.poly([[x - 21, lid], [x + 21, lid], [x + 18, rim], [x - 18, rim]], C.woodL); p.poly([[x - 18, lid + 3], [x + 18, lid + 3], [x + 16, rim], [x - 16, rim]], C.redD); p.rect(x - 21, lid, 43, 1, C.redL); p.rect(x - 16, rim - 2, 33, 2, C.woodD);
    // the woven band, with its plate and its stone
    p.ellipse(x, rim, 13, 11, C.gold); p.ellipse(x, rim, 7, 5.6, C.woodD);
    for (let j = rim - 11; j < rim; j++) for (let i = x - 13; i <= x + 13; i++) if ((i + j) % 2 === 0 || i + j < x + rim - 11) p.set(i, j, C.goldB, [C.gold]);
    pixels(p, x - 5, rim - 11, '.GGGGGGGGG. fGGBBBuGGGg GGGBWBuuGGg GGGBBuuuGGg .GGGuuuGGg.');
    // the box, inlaid with mother-of-pearl
    p.rect(x - 19, rim, 39, 15, C.wood); p.rect(x - 19, rim, 39, 1, C.woodL); p.rect(x - 19, y - 1, 39, 2, C.woodD);
    for (const i of [-14, -7, 7, 14]) pixels(p, x + i - 2, y - 10, '..W.. .WWw. WWwww .www. ..w..');
    p.rect(x - 2, rim + 1, 5, 6, C.gold); p.rect(x - 2, rim + 1, 5, 1, C.goldB); p.rect(x, rim + 3, 1, 2, C.ink);
  });
}
