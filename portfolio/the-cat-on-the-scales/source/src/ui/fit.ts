import { H, JEWEL, W } from '../stage/shop.ts';

/** How the stage uses its place. wide: everything lies on the picture. tall: the picture above, the rest below. side: the
 *  picture beside the rest, for a phone on its side. */
export interface Fit {
  layout: 'wide' | 'tall' | 'side';
  /** The size of a game pixel in CSS pixels. It always covers a whole number of screen pixels, so that all are alike. */
  u: number;
  /** The part of the shop that is shown, in game pixels. */
  x: number; y: number; w: number; h: number;
  /** Where the bracelet is in that part, and whether its big tile frame is in the picture. */
  jewel: { x: number; y: number; w: number; h: number }; framed: boolean;
}

/** The wide stage may be this much wider than its column. The two or three game pixels that are cut off are wall. */
const SPARE = 1.006;

export function fitStage(column: number, height: number, dpr: number): Fit {
  const whole = (u: number): number => Math.max(1, Math.floor(u * dpr)) / dpr;
  const wide = whole(Math.min((column * SPARE) / W, (height - 16) / H));
  if (wide >= 1.9) return { layout: 'wide', u: wide, x: 0, y: 0, w: W, h: H, jewel: JEWEL, framed: true };
  const side = column >= 640 && height < 620, room = side ? column * 0.52 : column;
  // Usta, the glass and the cat need 240 game pixels. With 350 there is room for the big frame too.
  // On a phone on its side, 190 pixels of the window's height are left for the price, the tip and the buttons.
  const u = whole(side ? Math.max(1, Math.min(room / 240, (height - 190) / 160)) : room / (room >= 600 ? 350 : 240));
  // At 358 the picture begins just beside the border of the sign.
  const w = Math.min(358, Math.floor(room / u)), framed = w >= 343, x = W - w;
  return {
    layout: side ? 'side' : 'tall', u, x, y: framed ? 0 : 2, w, h: 160, framed,
    jewel: framed ? { ...JEWEL, x: JEWEL.x - x } : { x: Math.max(6, w - 234), y: 6, w: 50, h: 52 },
  };
}
