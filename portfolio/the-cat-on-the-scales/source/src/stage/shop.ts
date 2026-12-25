import { C } from './palette.ts';
import { Layer } from './raster.ts';

export const W = 480;
export const H = 270;
/** The window in the tile frame where the high-resolution jewel is shown. */
export const JEWEL = { x: 142, y: 24, w: 98, h: 102 } as const;

/** One 24-pixel wall tile: a tulip between two leaves, quarter rosettes in the corners. */
function wallTile(l: Layer, x: number, y: number): void {
  l.rect(x, y, 24, 24, C.cobaltD);
  l.rect(x, y, 24, 1, C.night); l.rect(x, y, 1, 24, C.night);
  for (const [cx, cy] of [[x, y], [x + 24, y], [x, y + 24], [x + 24, y + 24]] as const) {
    for (let j = -5; j <= 5; j++) for (let i = -5; i <= 5; i++) {
      const px = cx + i, py = cy + j;
      if (px <= x || py <= y || px >= x + 24 || py >= y + 24) continue;
      const d = Math.hypot(i, j);
      if (d <= 5.2 && d > 3.6) l.set(px, py, C.cobalt);
      if (d <= 2.2) l.set(px, py, C.turqD);
    }
  }
  // tulip
  l.poly([[x + 12, y + 5], [x + 15, y + 9], [x + 14, y + 14], [x + 10, y + 14], [x + 9, y + 9]], C.cobalt);
  l.line(x + 12, y + 7, x + 12, y + 12, C.redD);
  l.line(x + 12, y + 14, x + 12, y + 19, C.turqD);
  l.stroke([[x + 12, y + 18], [x + 8, y + 16], [x + 6, y + 12]], 0.8, 0.4, C.turqD);
  l.stroke([[x + 12, y + 18], [x + 16, y + 16], [x + 18, y + 12]], 0.8, 0.4, C.turqD);
}

function wall(l: Layer): void {
  for (let y = 0; y < 168; y += 24) for (let x = 120; x < W; x += 24) wallTile(l, x, y);
}

/** Red and white stones round a pointed arch; a lit niche behind. */
function arch(l: Layer, cx: number): void {
  const ys = 84, half = 54, d = 16, band = 13;
  const Ri = half + d, Ro = half + band + d;
  const inside = (x: number, y: number, R: number, h: number): boolean =>
    y >= ys ? Math.abs(x - cx) <= h : Math.hypot(x - (cx + (x < cx ? d : -d)), y - ys) <= R;
  for (let y = 0; y < 168; y++) for (let x = cx - 80; x <= cx + 80; x++) {
    const inn = inside(x, y, Ri, half), out = inside(x, y, Ro, half + band);
    if (inn) l.set(x, y, C.woodD);
    else if (out) {
      const ox = cx + (x < cx ? d : -d);
      const s = y >= ys ? -Math.floor((y - ys) / 11) - 1 : Math.floor(Math.atan2(ys - y, Math.abs(x - ox)) * 7.4);
      const f = y >= ys ? ((y - ys) % 11) : ((Math.atan2(ys - y, Math.abs(x - ox)) * 7.4) % 1) * 11;
      const red = ((s % 2) + 2) % 2 === 0;
      l.set(x, y, f < 0.9 ? C.ink : red ? C.redD : C.whiteD);
      if (!red && f > 7) l.set(x, y, C.hairD);
    } else if (inside(x, y, Ro + 1.6, half + band + 1.6)) l.set(x, y, C.ink);
  }
  // inner line of the arch
  for (let y = 0; y < 168; y++) for (let x = cx - 80; x <= cx + 80; x++) {
    if (inside(x, y, Ri, half) && !inside(x, y, Ri - 1.5, half - 1.5)) l.set(x, y, C.ink);
  }
  // shelves with small gold pieces, kept dim so they stay behind the figure
  const over = [C.woodD, C.wood];
  l.glow(cx, 40, 74, C.wood, 0.75, [C.woodD]);
  for (const y of [52, 80, 108]) {
    l.rect(cx - half + 2, y, half * 2 - 3, 2, C.wood, over); l.rect(cx - half + 2, y + 2, half * 2 - 3, 1, C.ink, over);
    for (let i = 0; i < 9; i++) {
      const x = cx - half + 9 + i * 12;
      if (y === 52 && (i < 2 || i > 6)) continue;
      if ((i + y) % 3 === 0) { l.poly([[x - 3, y - 1], [x, y - 11], [x + 3, y - 1]], C.wood); l.ellipse(x, y - 7, 2, 1, C.gold); }
      else if ((i + y) % 3 === 1) { l.ellipse(x, y - 5, 4, 4, C.goldD); l.ellipse(x, y - 5, 2.4, 2.4, C.woodD); l.set(x - 2, y - 8, C.goldB); }
      else { l.rect(x - 3, y - 7, 7, 6, C.redD); l.set(x, y - 5, C.goldB); l.set(x + 1, y - 5, C.gold); l.rect(x - 3, y - 7, 7, 1, C.wood); }
    }
  }
}

/** Rows of bangles on rods: the classic goldsmith's window. */
function bangles(l: Layer, x: number, y: number, w: number, rows: number): void {
  const h = rows * 21 + 6;
  l.rect(x, y, w, h, C.ink); l.rect(x + 2, y + 2, w - 4, h - 4, C.redD);
  l.frame(x, y, w, h, C.goldD); l.frame(x + 1, y + 1, w - 2, h - 2, C.gold);
  for (let r = 0; r < rows; r++) {
    const y0 = y + 5 + r * 21;
    l.rect(x + 3, y0 + 7, w - 6, 3, C.ink);
    for (let i = x + 6; i < x + w - 6; i += 4) {
      if ((i * 7 + r * 13) % 31 < 3) continue;
      const tall = 15 - ((i * 5 + r * 3) % 3);
      l.rect(i, y0, 3, tall, C.gold); l.rect(i + 2, y0 + 1, 1, tall - 1, C.goldD); l.rect(i, y0 + 2, 1, 4, C.goldB);
      if ((i + r) % 3 === 0) l.set(i, y0 + 3, C.spark);
    }
  }
}

function lamp(l: Layer, x: number, y: number, r: number, main: number, second: number, spark: number): void {
  l.line(x, 0, x, y - r - 4, C.goldD);
  l.glow(x, y, r * 2.6, C.gold, 0.42);
  const g = new Layer(l.w, l.h);
  g.ellipse(x, y, r, r, main);
  for (let j = -r; j <= r; j += 4) for (let i = -r; i <= r; i += 5) {
    const ox = x + i + (((j / 4) | 0) % 2 ? 2 : 0), oy = y + j;
    if (Math.hypot(ox - x, oy - y) < r - 1.5) { g.poly([[ox, oy - 2], [ox + 2, oy], [ox, oy + 2], [ox - 2, oy]], ((i + j) & 3) ? second : spark); }
  }
  g.ellipse(x - r * 0.35, y - r * 0.4, 1.6, 1.6, C.white);
  g.rect(x - 4, y - r - 3, 9, 3, C.gold); g.rect(x - 4, y - r - 3, 3, 3, C.goldB);
  g.rect(x - 3, y + r - 1, 7, 2, C.gold); g.rect(x - 1, y + r + 1, 3, 3, C.goldB);
  g.outline(C.ink).onto(l);
}

/** The frame round the jewel: a border of tiles with carnations. */
function tileFrame(l: Layer, at: { x: number; y: number; w: number; h: number } = JEWEL): void {
  const { x, y, w, h } = at, b = 11;
  const X = x - b, Y = y - b, Wd = w + b * 2, Hd = h + b * 2;
  l.rect(X - 2, Y - 2, Wd + 4, Hd + 4, C.ink); l.rect(X - 1, Y - 1, Wd + 2, Hd + 2, C.gold); l.rect(X, Y, Wd, Hd, C.white);
  const flower = (cx: number, cy: number, k: number) => {
    if (k % 2) {
      // carnation: a fringed fan on a green calyx
      ['R.R.R.R', 'RRRRRRR', '.RDRDR.', '.RRRRR.', '..DRD..', '...G...', '..GG...'].forEach((row, j) => [...row].forEach((ch, i) => {
        if (ch !== '.') l.set(cx - 3 + i, cy - 4 + j, ch === 'R' ? C.red : ch === 'D' ? C.redD : C.turqD);
      }));
    } else {
      l.poly([[cx, cy - 4], [cx + 3, cy], [cx + 1, cy + 4], [cx - 1, cy + 4], [cx - 3, cy]], C.cobalt); l.line(cx, cy - 2, cx, cy + 2, C.turqL);
    }
  };
  const leaf = (cx: number, cy: number) => { l.set(cx, cy, C.turq); l.set(cx + 1, cy - 1, C.turq); l.set(cx - 1, cy + 1, C.turq); l.set(cx + 1, cy + 1, C.turq); l.set(cx - 1, cy - 1, C.turq); };
  const nx = 9, ny = 9, sx = (Wd - b) / nx, sy = (Hd - b) / ny;
  for (let i = 0; i <= nx; i++) for (const cy of [Y + 5, Y + Hd - 6]) { flower(Math.round(X + 5 + i * sx), cy, i); if (i < nx) leaf(Math.round(X + 5 + (i + 0.5) * sx), cy); }
  for (let j = 1; j < ny; j++) for (const cx of [X + 5, X + Wd - 6]) { flower(cx, Math.round(Y + 5 + j * sy), j); }
  for (let j = 0; j < ny; j++) for (const cx of [X + 5, X + Wd - 6]) leaf(cx, Math.round(Y + 5 + (j + 0.5) * sy));
  l.frame(X, Y, Wd, Hd, C.cobaltD);
  l.rect(x - 2, y - 2, w + 4, h + 4, C.cobaltD); l.rect(x - 1, y - 1, w + 2, h + 2, C.gold); l.rect(x, y, w, h, C.ink);
}

function counter(l: Layer): void {
  l.rect(120, 150, 360, 9, C.woodL); l.rect(120, 150, 360, 1, C.redL); l.rect(120, 157, 360, 2, C.wood); l.rect(120, 159, 360, 1, C.ink);
  l.rect(120, 160, 360, 50, C.wood);
  // inlaid star panels
  for (let x = 128; x < 480; x += 44) {
    l.rect(x, 164, 38, 34, C.woodD); l.frame(x, 164, 38, 34, C.woodL);
    const cx = x + 19, cy = 181;
    l.poly([[cx, cy - 13], [cx + 4, cy - 4], [cx + 13, cy], [cx + 4, cy + 4], [cx, cy + 13], [cx - 4, cy + 4], [cx - 13, cy], [cx - 4, cy - 4]], C.woodL);
    l.poly([[cx - 8, cy - 8], [cx, cy - 5], [cx + 8, cy - 8], [cx + 5, cy], [cx + 8, cy + 8], [cx, cy + 5], [cx - 8, cy + 8], [cx - 5, cy]], C.woodL);
    l.ellipse(cx, cy, 4, 4, C.woodD); l.ellipse(cx, cy, 2, 2, C.gold); l.set(cx - 1, cy - 1, C.spark);
  }
}

/** The left column carries the title, her price and the tea. */
function column(l: Layer): void {
  l.rect(0, 0, 122, 210, C.night);
  l.dither(0, 0, 122, 210, C.night, C.ink, (_x, y) => Math.max(0, (y - 60) / 200));
  l.rect(118, 0, 1, 210, C.goldD); l.rect(119, 0, 2, 210, C.gold); l.rect(121, 0, 1, 210, C.ink); l.rect(119, 0, 1, 210, C.goldB);
}

/** The empty shop. Without the frame and the left column the wall goes on, for a screen that shows only a part of it. */
export function shop(framed: boolean): Layer {
  const l = new Layer(W, H);
  l.rect(0, 0, W, H, C.ink);
  wall(l);
  bangles(l, 396, 10, 78, 3);
  arch(l, 322);
  lamp(l, 262, 34, 10, C.red, C.gold, C.goldB);
  lamp(l, 387, 30, 9, C.turq, C.cobalt, C.white);
  if (framed) tileFrame(l);
  counter(l);
  if (framed) column(l);
  return l;
}
