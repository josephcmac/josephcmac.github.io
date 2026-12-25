import { HEX } from './palette.ts';
import type { Layer } from './raster.ts';

/** The colours as a canvas stores them: alpha, blue, green, red. */
const COLOURS = HEX.map((hex) => { const n = parseInt(hex.slice(1), 16); return ((255 << 24) | ((n & 255) << 16) | (n & 0xff00) | (n >> 16)) >>> 0; });

/** Puts a layer on a canvas. Empty pixels stay clear, so a layer of lettering can lie over the art. */
export function paint(canvas: HTMLCanvasElement, layer: Layer): void {
  canvas.width = layer.w; canvas.height = layer.h;
  const ctx = canvas.getContext('2d')!, image = ctx.createImageData(layer.w, layer.h);
  const pixels = new Uint32Array(image.data.buffer);
  layer.px.forEach((c, i) => { if (c >= 0) pixels[i] = COLOURS[c]!; });
  ctx.putImageData(image, 0, 0);
}
