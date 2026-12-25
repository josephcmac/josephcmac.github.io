import type { Mood } from '../engine/types.ts';
import { C } from './palette.ts';
import { Layer } from './raster.ts';

/** The ginger cat, in the pan of the big brass scales. (x, y) is the middle of the pan. */
export function shopCat(l: Layer, x: number, y: number, mood: Mood): void {
  const cross = mood === 'offended', happy = mood === 'warm', away = mood === 'stubborn';
  // tail first, so the body covers its root
  const t = new Layer(l.w, l.h);
  if (cross) {
    t.stroke([[x + 9, y - 5], [x + 18, y - 4], [x + 22, y - 13], [x + 17, y - 22], [x + 22, y - 31]], 2.2, 3.8, C.ginger);
    t.stroke([[x + 10, y - 6], [x + 17, y - 6], [x + 20, y - 13], [x + 15, y - 22], [x + 20, y - 31]], 0.8, 1.4, C.gingerL, [C.ginger]);
    for (const [px, py] of [[x + 25, y - 12], [x + 13, y - 20], [x + 26, y - 26], [x + 18, y - 35], [x + 25, y - 34], [x + 14, y - 27]] as const) t.ellipse(px, py, 1.2, 1.2, C.ginger);
  } else {
    t.stroke([[x + 9, y - 4], [x + 17, y - 1], [x + 21, y + 6], [x + 17, y + 12]], 2.2, 1.8, C.ginger);
    t.stroke([[x + 10, y - 5], [x + 17, y - 2], [x + 20, y + 5]], 0.7, 0.7, C.gingerL, [C.ginger]);
    t.ellipse(x + 17, y + 12, 1.8, 1.8, C.white);
  }
  t.outline(C.ink).onto(l);

  const b = new Layer(l.w, l.h);
  b.ellipse(x + 1, y - 9, 12, 10, C.ginger); b.rect(x - 11, y - 6, 24, 6, C.ginger);
  b.ellipse(x - 1, y - 11, 8, 7, C.gingerL, [C.ginger]);
  b.poly([[x - 6, y], [x - 6, y - 9], [x, y - 13], [x + 4, y - 8], [x + 3, y]], away ? C.ginger : C.white, [C.ginger, C.gingerL]);
  for (const [sx, sy] of [[8, -16], [10, -11], [10, -6]] as const) b.stroke([[x + sx - 3, y + sy], [x + sx + 3, y + sy + 1]], 0.9, 0.7, C.goldD, [C.ginger, C.gingerL]);
  b.rect(x - 7, y - 3, 5, 3, C.white); b.rect(x + 1, y - 3, 5, 3, C.white); b.set(x - 5, y - 1, C.whiteD); b.set(x + 3, y - 1, C.whiteD);
  b.outline(C.ink).onto(l);

  const h = new Layer(l.w, l.h), hx = x - 2, hy = y - 24;
  if (cross) {
    h.poly([[hx - 8, hy - 3], [hx - 14, hy - 5], [hx - 6, hy - 8]], C.ginger); h.poly([[hx + 8, hy - 3], [hx + 14, hy - 5], [hx + 6, hy - 8]], C.ginger);
  } else {
    h.poly([[hx - 9, hy - 2], [hx - 8, hy - 13], [hx - 1, hy - 6]], C.ginger); h.poly([[hx + 9, hy - 2], [hx + 8, hy - 13], [hx + 1, hy - 6]], C.ginger);
    if (!away) { h.poly([[hx - 7, hy - 5], [hx - 7, hy - 10], [hx - 4, hy - 6]], C.redL, [C.ginger]); h.poly([[hx + 7, hy - 5], [hx + 7, hy - 10], [hx + 4, hy - 6]], C.redL, [C.ginger]); }
  }
  h.ellipse(hx, hy, 10, 8, C.ginger); h.ellipse(hx - 3, hy - 2, 6, 5, C.gingerL, [C.ginger]);
  for (const dx of [-3, 0, 3]) h.line(hx + dx, hy - 7, hx + dx, hy - 4, C.goldD, [C.ginger, C.gingerL]);
  if (!away) {
    h.ellipse(hx, hy + 4, 5, 3.4, C.white); h.poly([[hx - 1, hy + 2], [hx + 1, hy + 2], [hx, hy + 3]], C.red); h.set(hx, hy + 2, C.red);
    h.line(hx, hy + 4, hx, hy + 5, C.ink);
  }
  h.outline(C.ink);
  if (cross) {
    for (const s of [-1, 1]) {
      h.rect(hx + s * 5 - 2, hy - 1, 4, 3, C.greenL); h.line(hx + s * 7, hy - 3, hx + s * 2, hy - 1, C.ink); h.line(hx + s * 7, hy - 2, hx + s * 3, hy - 1, C.ink); h.rect(hx + s * 5 - (s > 0 ? 1 : 0), hy, 1, 2, C.ink);
    }
    h.line(hx - 3, hy + 6, hx, hy + 5, C.ink); h.line(hx + 3, hy + 6, hx, hy + 5, C.ink);
  } else if (happy) {
    for (const s of [-1, 1]) h.stroke([[hx + s * 5 - 2, hy + 1], [hx + s * 5, hy - 1], [hx + s * 5 + 2, hy + 1]], 0.6, 0.6, C.ink);
    h.stroke([[hx - 3, hy + 5], [hx - 1, hy + 6], [hx, hy + 5], [hx + 1, hy + 6], [hx + 3, hy + 5]], 0.5, 0.5, C.ink);
  } else if (!away) {
    for (const s of [-1, 1]) { h.ellipse(hx + s * 5, hy, 2, 2.4, C.greenL); h.rect(hx + s * 5, hy - 1, 1, 3, C.ink); }
    h.line(hx - 2, hy + 6, hx + 2, hy + 6, C.ink);
  }
  if (!away) for (const s of [-1, 1]) { h.line(hx + s * 6, hy + 4, hx + s * 13, hy + 2, C.whiteS); h.line(hx + s * 6, hy + 5, hx + s * 13, hy + 6, C.whiteS); }
  h.onto(l);
}

/** The scales on the counter. The cat's side hangs low when he is in it. */
export function scales(l: Layer, x: number, y: number, mood: Mood | null): void {
  const low = mood ? 6 : -4;
  const s = new Layer(l.w, l.h);
  // foot and column
  s.poly([[x - 12, y], [x + 12, y], [x + 8, y - 5], [x - 8, y - 5]], C.gold); s.rect(x - 8, y - 5, 17, 1, C.goldB);
  s.rect(x - 2, y - 62, 4, 57, C.gold); s.rect(x - 2, y - 62, 1, 57, C.goldB); s.rect(x + 1, y - 62, 1, 57, C.goldD);
  s.ellipse(x, y - 34, 4, 3, C.gold); s.set(x - 1, y - 35, C.spark); s.ellipse(x, y - 64, 4, 4, C.goldB); s.ellipse(x + 1, y - 63, 3, 3, C.gold); s.set(x - 1, y - 66, C.spark);
  // beam
  const L = { x: x - 25, y: y - 58 - low }, R = { x: x + 29, y: y - 58 + low };
  s.stroke([[L.x, L.y], [x, y - 60], [R.x, R.y]], 1.3, 1.3, C.goldB); s.stroke([[L.x, L.y + 1], [x, y - 59], [R.x, R.y + 1]], 0.6, 0.6, C.goldD, [C.goldB]);
  s.outline(C.ink).onto(l);
  // light pan: three weights and a coin
  const pan = (px: number, top: number, bottom: number, half: number) => {
    l.line(px, top, px - half + 1, bottom, C.goldD); l.line(px, top, px + half - 1, bottom, C.goldD); l.line(px, top, px, bottom, C.goldD);
  };
  const p1 = { x: L.x, y: L.y + 36 };
  pan(p1.x, L.y + 2, p1.y, 11);
  const a = new Layer(l.w, l.h); a.poly([[p1.x - 12, p1.y], [p1.x + 12, p1.y], [p1.x + 7, p1.y + 4], [p1.x - 7, p1.y + 4]], C.gold); a.rect(p1.x - 12, p1.y, 25, 1, C.goldB);
  a.rect(p1.x - 7, p1.y - 5, 5, 5, C.goldB); a.rect(p1.x - 5, p1.y - 7, 1, 2, C.goldB); a.rect(p1.x - 1, p1.y - 4, 4, 4, C.gold); a.rect(p1.x + 4, p1.y - 3, 3, 3, C.goldB); a.outline(C.ink).onto(l);
  // the cat's pan
  const p2 = { x: R.x, y: R.y + 44 };
  pan(p2.x, R.y + 2, p2.y, 17);
  if (mood) shopCat(l, p2.x, p2.y, mood);
  const c = new Layer(l.w, l.h); c.poly([[p2.x - 18, p2.y], [p2.x + 18, p2.y], [p2.x + 11, p2.y + 5], [p2.x - 11, p2.y + 5]], C.gold); c.rect(p2.x - 18, p2.y, 37, 1, C.goldB); c.rect(p2.x - 8, p2.y + 3, 17, 1, C.goldD); c.outline(C.ink).onto(l);
}
