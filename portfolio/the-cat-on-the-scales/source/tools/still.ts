/** Draws woven.webp, the still picture for browsers that do not draw the bracelet in 3D: npm run still, after a build.
 *  It is the picture of jewel.js itself, for a screen with two pixels in each CSS pixel, on a clear background. */
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';
import { JEWEL } from '../src/stage/shop.ts';

const folder = new URL('../../', import.meta.url);
const browser = await chromium.launch({ channel: 'chrome', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await browser.newPage();
await page.setContent(`<canvas style="width: ${4 * JEWEL.w}px; height: ${4 * JEWEL.h}px"></canvas>`);
await page.addScriptTag({ path: fileURLToPath(new URL('jewel.js', folder)) });
const picture = await page.evaluate(async (rest) => {
  const canvas = document.querySelector('canvas')!, { jewelView, wovenBracelet } = globalThis.catJewel!;
  jewelView(canvas, wovenBracelet()).draw(...rest);
  const file = await new Promise<Blob | null>((done) => canvas.toBlob(done, 'image/webp', 0.8));
  return [...new Uint8Array(await file!.arrayBuffer())];
}, [-0.34, 0.33] as const);
await browser.close();
writeFileSync(new URL('woven.webp', folder), Buffer.from(picture));
console.log(`woven.webp has ${picture.length} bytes`);
