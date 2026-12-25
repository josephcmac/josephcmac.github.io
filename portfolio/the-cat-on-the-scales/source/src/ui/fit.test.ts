import * as fc from 'fast-check';
import { expect, test } from 'vitest';
import { H, W } from '../stage/shop.ts';
import { fitStage } from './fit.ts';

const screen = fc.record({
  column: fc.integer({ min: 240, max: 1300 }), height: fc.integer({ min: 300, max: 1400 }), dpr: fc.constantFrom(0.9, 1, 1.1, 1.25, 1.5, 1.75, 2, 2.625, 3, 3.5),
});

test('on every screen the game pixels are whole, and Usta, the tea, the cat and the bracelet are in the picture', async () => {
  await fc.assert(fc.property(screen, ({ column, height, dpr }) => {
    const { layout, u, icon, x, y, w, h, jewel } = fitStage(column, height, dpr);
    for (const size of [u, icon]) expect(size * dpr).toBeCloseTo(Math.round(size * dpr), 9);
    expect(icon).toBeLessThanOrEqual(u);
    expect(Math.min(x, y)).toBeGreaterThanOrEqual(0);
    expect([x + w <= W, y + h <= H]).toEqual([true, true]);
    // Usta throws her arms out as far as 250, and the cat sits with his tail as far as 473.
    if (u * dpr > 1.001) expect(x).toBeLessThanOrEqual(240);
    expect(x + Math.min(w, column / u)).toBeGreaterThanOrEqual(477);
    expect([jewel.x >= 0, jewel.y >= 0, jewel.x + jewel.w <= w, jewel.y + jewel.h <= h]).toEqual([true, true, true, true]);
    // The stage never takes more height than the window has, except on small phones and in the lowest windows.
    if (layout === 'wide') expect(262 * u + Math.max(44, 22 * u)).toBeLessThanOrEqual(height + 1e-9);
    if (layout === 'side') expect([w * u <= 0.52 * column + u, h * u <= Math.max(1.34 * h, height - 190)]).toEqual([true, true]);
    if (layout === 'tall' && column >= 580) expect(h * u).toBeLessThanOrEqual(height - 360);
  }), { numRuns: 5000 });
});

test('the layouts of common screens', () => {
  // The column of the site, the height of the window without the header where that stays in sight, and the pixels of the screen.
  const layout = (...screen: [number, number, number]) => { const { layout: name, u, w, framed } = fitStage(...screen); return [name, u, w, framed]; };
  expect(layout(1296, 876, 1)).toEqual(['wide', 2, 480, true]);         // a desk
  expect(layout(1296, 720, 2)).toEqual(['wide', 2.5, 480, true]);       // laptops
  expect(layout(1296, 691, 1.25)).toEqual(['wide', 2.4, 480, true]);
  expect(layout(1296, 656, 1.25)).toEqual(['wide', 1.6, 480, true]);
  expect(layout(1193, 589, 1.5)).toEqual(['wide', 2, 480, true]);
  expect(layout(1273, 603, 1)).toEqual(['wide', 2, 480, true]);
  expect(layout(1193, 548, 1.5)).toEqual(['side', 2, 310, false]);
  expect(layout(954.375, 764, 1)).toEqual(['wide', 2, 480, true]);      // a tablet on its side
  expect(layout(716, 950, 2)).toEqual(['tall', 2, 358, true]);          // tablets held upright
  expect(layout(746, 1206, 4 / 3)).toEqual(['tall', 3, 248, false]);
  expect(layout(350, 660, 3)).toEqual(['tall', 4 / 3, 262, false]);     // phones
  expect(layout(320, 636, 3)).toEqual(['tall', 4 / 3, 240, false]);
  expect(layout(560, 900, 3)).toEqual(['tall', 7 / 3, 240, false]);     // 560 / (7 / 3) is a little under 240 for a computer
  expect(layout(622, 327, 2)).toEqual(['side', 1, 282, false]);         // phones on their side
  expect(layout(597, 356, 3)).toEqual(['side', 1, 257, false]);
  expect(layout(787, 386, 3)).toEqual(['side', 1, 358, true]);
  expect(layout(869, 426, 3)).toEqual(['side', 4 / 3, 338, false]);
});
