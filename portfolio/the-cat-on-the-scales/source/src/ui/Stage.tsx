import { useEffect, useRef, useState, type ReactNode } from 'react';
import { hasWebGL, loadJewel } from '../jewel/load.ts';
import { paint } from '../stage/paint.ts';
import type { Layer } from '../stage/raster.ts';

export const W = 480, H = 270;

/** The biggest scale at which every game pixel covers a whole number of screen pixels. */
export function unit(width: number, height: number, dpr = window.devicePixelRatio): number {
  return Math.max(1, Math.floor(Math.min(width / W, height / H) * dpr)) / dpr;
}

/**
 * `scene` is the art, with no word in it. `lettering` is the logo and the shout, drawn from
 * strings on a clear canvas above it. `children` are the same words, and all others, as HTML.
 */
export function Stage({ scene, lettering, children }: { scene: Layer; lettering: Layer; children: ReactNode }) {
  const box = useRef<HTMLDivElement>(null);
  const pixels = useRef<HTMLCanvasElement>(null);
  const words = useRef<HTMLCanvasElement>(null);
  const jewel = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const fit = () => box.current?.style.setProperty('--u', `${unit(innerWidth, innerHeight)}px`);
    fit(); addEventListener('resize', fit);
    return () => removeEventListener('resize', fit);
  }, []);

  useEffect(() => paint(pixels.current!, scene), [scene]);
  useEffect(() => paint(words.current!, lettering), [lettering]);

  // The bracelet comes once the shop is on screen. Without WebGL, or without its script, a still picture stays.
  const [still, setStill] = useState(false);
  useEffect(() => {
    if (!hasWebGL()) return setStill(true);
    let view: { draw(turn?: number, shift?: number): void; dispose(): void } | undefined;
    let gone = false;
    loadJewel().then((j) => {
      if (gone) return;
      view = j.jewelView(jewel.current!, j.wovenBracelet());
      view.draw(-0.34, 0.33);
    }, () => setStill(true));
    return () => { gone = true; view?.dispose(); };
  }, []);

  return (
    <div className="stage" ref={box}>
      <canvas ref={pixels} width={W} height={H} aria-hidden="true" />
      {still ? <img className="jewel" src="woven.webp" alt="" /> : <canvas ref={jewel} className="jewel" aria-hidden="true" />}
      <canvas ref={words} width={W} height={H} aria-hidden="true" />
      <div className="hud">{children}</div>
    </div>
  );
}
