import { H, JEWEL, W } from '../stage/shop.ts';

/** How the stage uses its place. wide: everything lies on the picture. tall: the picture above, the rest below. side: the
 *  picture beside the rest, for a phone on its side. */
export interface Fit {
  layout: 'wide' | 'tall' | 'side';
  /** The size of a game pixel in CSS pixels. It always covers a whole number of screen pixels, so that all are alike. On the
   *  buttons below a big picture the game pixels are smaller. */
  u: number; icon: number;
  /** The part of the shop that is shown, in game pixels. */
  x: number; y: number; w: number; h: number;
  /** Where the bracelet is in that part, and whether its big tile frame is in the picture. */
  jewel: { x: number; y: number; w: number; h: number }; framed: boolean;
}

/** The wide stage may be this much wider than its column. The two or three game pixels that are cut off are wall. */
const SPARE = 1.006;
/** The height of the wide stage in the first haggle, which has a tip below the text. Its buttons take 22 of it, but never less
 *  than 44 CSS pixels. */
const TAUGHT = 284, BUTTON = 22;

/** The stage for a column of this width, in a window that has this height left for it. */
export function fitStage(column: number, height: number, dpr: number): Fit {
  const whole = (u: number): number => Math.max(1, Math.floor(u * dpr + 1e-9)) / dpr;
  // With smaller game pixels the words on the wide stage would be too small.
  const wide = whole(Math.min((column * SPARE) / W, height / TAUGHT, (height - 44) / (TAUGHT - BUTTON)));
  if (wide >= 1.6) return { layout: 'wide', u: wide, icon: wide, x: 0, y: 0, w: W, h: H, jewel: JEWEL, framed: true };
  // The picture is 160 game pixels high. Usta, the glass and the cat need 240 of its width, and with 350 there is room for the
  // big frame too. Beside or below it, the words and the buttons need `rest` of the window's height. Beside it they need 340
  // pixels of the width, so a narrow phone always has them below.
  const largest = (room: number, least: number, rest: number): number => whole(Math.min(room / least, (height - rest) / 160));
  const phone = column < 240 + 340, half = Math.min(column * 0.52, column - 340);
  const framedAbove = largest(column, 350, 420), closeAbove = phone ? whole(Math.min(column / 240, Math.max(1, height / 320))) : largest(column, 240, 360);
  const above = phone || closeAbove > 1.5 * framedAbove ? closeAbove : framedAbove, beside = largest(half, 240, 190);
  const side = !phone && (beside > above || height < 160 * above + 360), room = side ? half : column;
  // Even in the lowest window a game pixel is about as large as a CSS pixel, if there is room for that at the side.
  const u = side ? Math.max(beside, Math.min(whole(half / 240), Math.max(1, Math.round(dpr)) / dpr)) : above;
  // At 358 the picture begins just beside the border of the sign. The tiny part keeps 240 from turning into 239.99….
  const w = Math.min(358, Math.floor(room / u + 1e-9)), framed = w >= 343, x = W - w;
  return {
    layout: side ? 'side' : 'tall', u, icon: whole(Math.min(u, 1.5)), x, y: framed ? 0 : 2, w, h: 160, framed,
    jewel: framed ? { ...JEWEL, x: JEWEL.x - x } : { x: Math.max(6, w - 234), y: 6, w: 50, h: 52 },
  };
}
