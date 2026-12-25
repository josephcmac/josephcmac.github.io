/** A tiny software painter: palette indices on a pixel grid, no antialiasing. */
export type P2 = readonly [number, number];

export class Layer {
  readonly px: Int16Array;
  readonly w: number;
  readonly h: number;
  /** The corner points of the painted part, so that `outline` and `onto` need not look at the rest. */
  private x0 = Infinity; private y0 = Infinity; private x1 = -1; private y1 = -1;
  constructor(w: number, h: number) { this.w = w; this.h = h; this.px = new Int16Array(w * h).fill(-1); }

  get(x: number, y: number): number { return x < 0 || y < 0 || x >= this.w || y >= this.h ? -1 : this.px[y * this.w + x]!; }
  set(x: number, y: number, c: number, over?: readonly number[]): void {
    x = Math.round(x); y = Math.round(y);
    if (x < 0 || y < 0 || x >= this.w || y >= this.h) return;
    const i = y * this.w + x;
    if (over && !over.includes(this.px[i]!)) return;
    this.px[i] = c;
    if (x < this.x0) this.x0 = x;
    if (x > this.x1) this.x1 = x;
    if (y < this.y0) this.y0 = y;
    if (y > this.y1) this.y1 = y;
  }
  rect(x: number, y: number, w: number, h: number, c: number, over?: readonly number[]): void {
    for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) this.set(i, j, c, over);
  }
  frame(x: number, y: number, w: number, h: number, c: number): void {
    this.rect(x, y, w, 1, c); this.rect(x, y + h - 1, w, 1, c); this.rect(x, y, 1, h, c); this.rect(x + w - 1, y, 1, h, c);
  }
  ellipse(cx: number, cy: number, rx: number, ry: number, c: number, over?: readonly number[]): void {
    for (let y = Math.floor(cy - ry); y <= cy + ry; y++) for (let x = Math.floor(cx - rx); x <= cx + rx; x++) {
      if (((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 <= 1) this.set(x, y, c, over);
    }
  }
  poly(pts: readonly P2[], c: number, over?: readonly number[]): void {
    const ys = pts.map((p) => p[1]);
    for (let y = Math.floor(Math.min(...ys)); y <= Math.ceil(Math.max(...ys)); y++) {
      const hits: number[] = [];
      const yy = y + 0.001;
      pts.forEach(([x1, y1], i) => {
        const [x2, y2] = pts[(i + 1) % pts.length]!;
        if ((y1 <= yy && y2 > yy) || (y2 <= yy && y1 > yy)) hits.push(x1 + ((yy - y1) / (y2 - y1)) * (x2 - x1));
      });
      hits.sort((a, b) => a - b);
      for (let i = 0; i + 1 < hits.length; i += 2) for (let x = Math.round(hits[i]!); x <= Math.round(hits[i + 1]!); x++) this.set(x, y, c, over);
    }
  }
  line(x1: number, y1: number, x2: number, y2: number, c: number, over?: readonly number[]): void {
    const n = Math.max(Math.abs(x2 - x1), Math.abs(y2 - y1), 1);
    for (let i = 0; i <= n; i++) this.set(x1 + ((x2 - x1) * i) / n, y1 + ((y2 - y1) * i) / n, c, over);
  }
  /** A smooth curve through points, drawn with a round brush that can taper. */
  stroke(pts: readonly P2[], r1: number, r2: number, c: number, over?: readonly number[]): void {
    const path = smooth(pts);
    path.forEach(([x, y], i) => {
      const r = r1 + ((r2 - r1) * i) / (path.length - 1);
      if (r < 0.75) this.set(x, y, c, over);
      else this.ellipse(x, y, r, r, c, over);
    });
  }
  /** One-pixel outline around everything painted on this layer. */
  outline(c: number, corners = false): this {
    const add: P2[] = [];
    for (let y = this.y0 - 1; y <= this.y1 + 1; y++) for (let x = this.x0 - 1; x <= this.x1 + 1; x++) {
      if (this.get(x, y) !== -1) continue;
      const near = this.get(x - 1, y) !== -1 || this.get(x + 1, y) !== -1 || this.get(x, y - 1) !== -1 || this.get(x, y + 1) !== -1
        || (corners && (this.get(x - 1, y - 1) !== -1 || this.get(x + 1, y - 1) !== -1 || this.get(x - 1, y + 1) !== -1 || this.get(x + 1, y + 1) !== -1));
      if (near) add.push([x, y]);
    }
    for (const [x, y] of add) this.set(x, y, c);
    return this;
  }
  /** Ordered dither between two colours: t = 0 gives a, t = 1 gives b. */
  dither(x: number, y: number, w: number, h: number, a: number, b: number, t: (x: number, y: number) => number, over?: readonly number[]): void {
    for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) this.set(i, j, t(i, j) > (BAYER[(j & 3) * 4 + (i & 3)]! + 0.5) / 16 ? b : a, over);
  }
  /** Dither one colour over what is already there. */
  glow(cx: number, cy: number, r: number, c: number, strength: number, over?: readonly number[]): void {
    for (let y = Math.floor(cy - r); y <= cy + r; y++) for (let x = Math.floor(cx - r); x <= cx + r; x++) {
      const d = Math.hypot(x - cx, y - cy) / r;
      if (d < 1 && (1 - d) * strength > (BAYER[(y & 3) * 4 + (x & 3)]! + 0.5) / 16) this.set(x, y, c, over);
    }
  }
  onto(dst: Layer, dx = 0, dy = 0): void {
    for (let y = this.y0; y <= this.y1; y++) for (let x = this.x0; x <= this.x1; x++) { const c = this.px[y * this.w + x]!; if (c !== -1) dst.set(x + dx, y + dy, c); }
  }
}

const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];

export function smooth(pts: readonly P2[], steps = 12): P2[] {
  if (pts.length < 3) {
    const [a, b] = [pts[0]!, pts.at(-1)!];
    const n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) * 1.5));
    return Array.from({ length: n + 1 }, (_, i): P2 => [a[0] + ((b[0] - a[0]) * i) / n, a[1] + ((b[1] - a[1]) * i) / n]);
  }
  const out: P2[] = [];
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[Math.max(0, i - 1)]!, p1 = pts[i]!, p2 = pts[i + 1]!, p3 = pts[Math.min(pts.length - 1, i + 2)]!;
    for (let s = 0; s < steps; s++) {
      const t = s / steps, t2 = t * t, t3 = t2 * t;
      const f = (a: number, b: number, c: number, d: number) => 0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t2 + (3 * b - a - 3 * c + d) * t3);
      out.push([f(p0[0], p1[0], p2[0], p3[0]), f(p0[1], p1[1], p2[1], p3[1])]);
    }
  }
  out.push(pts.at(-1)!);
  return out;
}
