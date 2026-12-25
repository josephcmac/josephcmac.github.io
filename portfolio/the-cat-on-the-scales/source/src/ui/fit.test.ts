import * as fc from 'fast-check';
import { expect, test } from 'vitest';
import { H, W } from '../stage/shop.ts';
import { fitStage } from './fit.ts';

const screen = fc.record({
  column: fc.integer({ min: 280, max: 1300 }), height: fc.integer({ min: 320, max: 1400 }), dpr: fc.constantFrom(1, 1.25, 1.5, 1.75, 2, 2.625, 3, 3.5),
});

test('on every screen the game pixels are whole, and Usta, the tea, the cat and the bracelet are in the picture', async () => {
  await fc.assert(fc.property(screen, ({ column, height, dpr }) => {
    const { layout, u, x, y, w, h, jewel } = fitStage(column, height, dpr);
    expect(u * dpr).toBeCloseTo(Math.round(u * dpr), 9);
    expect(Math.min(x, y)).toBeGreaterThanOrEqual(0);
    expect([x + w <= W, y + h <= H]).toEqual([true, true]);
    // Usta throws her arms out as far as 250, and the cat sits with his tail as far as 473.
    expect(x).toBeLessThanOrEqual(240);
    expect(x + Math.min(w, column / u)).toBeGreaterThanOrEqual(477);
    expect([jewel.x >= 0, jewel.y >= 0, jewel.x + jewel.w <= w, jewel.y + jewel.h <= h]).toEqual([true, true, true, true]);
    if (layout === 'side') expect([w * u < 0.6 * column, h * u <= Math.max(h, height - 190)]).toEqual([true, true]);
  }), { numRuns: 2000 });
});

test('the layouts of common screens', () => {
  const layout = (...screen: [number, number, number]) => { const { layout: name, u, w, framed } = fitStage(...screen); return [name, u, w, framed]; };
  expect(layout(1296, 900, 1)).toEqual(['wide', 2, 480, true]);       // a desk
  expect(layout(954.4, 768, 1)).toEqual(['wide', 2, 480, true]);      // a small laptop
  expect(layout(716, 1024, 2)).toEqual(['tall', 2, 358, true]);       // a tablet
  expect(layout(350, 664, 3)).toEqual(['tall', 4 / 3, 262, false]);   // phones
  expect(layout(320, 640, 3)).toEqual(['tall', 4 / 3, 240, false]);
  expect(layout(700, 360, 2)).toEqual(['side', 1, 358, true]);        // phones on their side
  expect(layout(804, 390, 3)).toEqual(['side', 1, 358, true]);
  expect(layout(892, 430, 3)).toEqual(['side', 4 / 3, 347, true]);
});
