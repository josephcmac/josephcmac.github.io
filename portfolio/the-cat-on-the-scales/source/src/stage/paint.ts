import { HEX } from './palette.ts';
import type { Layer } from './raster.ts';

/** Puts a layer on a canvas. Empty pixels stay clear, so a layer of lettering can lie over the art. */
export function paint(canvas: HTMLCanvasElement, layer: Layer): void {
  canvas.width = layer.w; canvas.height = layer.h;
  const ctx = canvas.getContext('2d')!, image = ctx.createImageData(layer.w, layer.h);
  layer.px.forEach((c, i) => {
    if (c < 0) return;
    const n = parseInt(HEX[c]!.slice(1), 16);
    image.data.set([n >> 16, (n >> 8) & 255, n & 255, 255], i * 4);
  });
  ctx.putImageData(image, 0, 0);
}
