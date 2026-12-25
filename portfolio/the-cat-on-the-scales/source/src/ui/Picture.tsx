import { useEffect, useRef, useState } from 'react';
import { logoRows, shoutRows, type ShoutLine } from '../app/i18n.ts';
import { drawsIn3D, loadJewel } from '../jewel/load.ts';
import { paint } from '../stage/paint.ts';
import type { Layer } from '../stage/raster.ts';
import { crop, logoLayer, scene, shoutLayer, type Shot } from '../stage/screens.ts';
import type { Fit } from './fit.ts';

/** A small painted picture, as wide as its game pixels. */
export function Pixels({ layer }: { layer: Layer }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => paint(canvas.current!, layer), [layer]);
  return <canvas ref={canvas} aria-hidden="true" style={{ inlineSize: `calc(${layer.w} * var(--u))`, blockSize: `calc(${layer.h} * var(--u))` }} />;
}

/** How the bracelet stands on its cushion. */
const REST = -0.34;

/** The bracelet, in 3D where the browser can. It turns once under the loupe. Elsewhere, or without its script, a still picture
 *  is shown. */
function Bracelet({ turning }: { turning: boolean }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [still, setStill] = useState(() => !drawsIn3D());
  const view = useRef<{ draw(turn?: number, shift?: number): void; dispose(): void } | null>(null);

  useEffect(() => {
    if (still) return;
    let gone = false;
    const draw = () => view.current?.draw(REST, 0.33);
    const seen = new ResizeObserver(draw);
    loadJewel().then((j) => {
      if (gone) return;
      view.current = j.jewelView(canvas.current!, j.wovenBracelet());
      seen.observe(canvas.current!);
    }).catch(() => setStill(true));
    return () => { gone = true; seen.disconnect(); view.current?.dispose(); view.current = null; };
  }, [still]);

  useEffect(() => {
    if (!turning || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    let frame = 0;
    const from = performance.now();
    const step = (now: number) => {
      const part = Math.min(1, (now - from) / 1100);
      view.current?.draw(REST + 0.7 * Math.sin(part * Math.PI), 0.33);
      if (part < 1) frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => { cancelAnimationFrame(frame); view.current?.draw(REST, 0.33); };
  }, [turning]);

  return still ? <img src="woven.webp" alt="" /> : <canvas ref={canvas} aria-hidden="true" />;
}

const at = ({ x, y, w, h }: Fit['jewel']) =>
  ({ left: `calc(${x} * var(--u))`, top: `calc(${y} * var(--u))`, inlineSize: `calc(${w} * var(--u))`, blockSize: `calc(${h} * var(--u))` });

/** The shop: the painted scene, the bracelet, and above both the logo and the shout, lettered from their strings. */
export function Picture({ fit, shot, shout, meaning, turning }: { fit: Fit; shot: Shot; shout: ShoutLine | null; meaning: string; turning: boolean }) {
  const art = useRef<HTMLCanvasElement>(null), letters = useRef<HTMLCanvasElement>(null);
  const { x, y, w, h, framed } = fit, { pose, cat, sips } = shot;
  useEffect(() => {
    const l = scene({ pose, cat, sips }, framed);
    if (framed) logoLayer(logoRows()).onto(l);
    paint(art.current!, crop(l, x, y, w, h));
  }, [pose, cat, sips, x, y, w, h, framed]);
  useEffect(() => { if (shout) paint(letters.current!, crop(shoutLayer(shout, shoutRows(shout))!, x, y, w, h)); }, [shout, x, y, w, h]);

  return (
    <div className="picture" style={{ inlineSize: `calc(${w} * var(--u))`, blockSize: `calc(${h} * var(--u))` }}>
      <canvas ref={art} aria-hidden="true" />
      <div className={`jewel${framed ? '' : ' small'}${pose === 'no-deal' ? ' put-away' : ''}`} style={at(fit.jewel)}><Bracelet turning={turning} /></div>
      {shout && <canvas ref={letters} key={shout} className="slam" aria-hidden="true" />}
      {shout && <p className="meaning" style={{ left: `calc(${419 - x} * var(--u))` }}>{meaning}</p>}
    </div>
  );
}
