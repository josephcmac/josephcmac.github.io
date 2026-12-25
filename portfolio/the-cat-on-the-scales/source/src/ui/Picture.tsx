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

/** The bracelet. A still picture stands in its place until it is drawn in 3D, and stays where that cannot be done. In 3D it
 *  turns once under the loupe. */
function Bracelet({ turning }: { turning: boolean }) {
  const canvas = useRef<HTMLCanvasElement>(null), view = useRef<{ draw(turn: number): void; dispose(): void } | null>(null);
  const [solid, setSolid] = useState(false), angle = useRef(REST), frame = useRef(0);

  useEffect(() => {
    const place = canvas.current!, draw = () => view.current?.draw(angle.current), seen = new ResizeObserver(draw);
    let gone = false;
    const end = () => { gone = true; seen.disconnect(); view.current?.dispose(); view.current = null; };
    const begin = async () => {
      const { jewelView, wovenBracelet } = await loadJewel(), made = await jewelView(place, wovenBracelet());
      if (gone) return made.dispose();
      view.current = made; draw(); seen.observe(place); setSolid(true);
    };
    // The shop is painted first. If the script does not come, the still picture stays.
    requestAnimationFrame(() => setTimeout(() => { if (!gone && drawsIn3D()) begin().catch(() => {}); }));
    // A phone may take the graphics chip away from a page in the background.
    place.addEventListener('webglcontextlost', () => { end(); setSolid(false); });
    return end;
  }, []);

  // Once it turns, it goes all the way back to its rest, even if the next move is made before that.
  useEffect(() => {
    if (!turning || frame.current || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const from = performance.now();
    const step = (now: number) => {
      const part = Math.min(1, (now - from) / 1100);
      view.current?.draw(angle.current = REST + 0.7 * Math.sin(part * Math.PI));
      frame.current = part < 1 ? requestAnimationFrame(step) : 0;
    };
    frame.current = requestAnimationFrame(step);
  }, [turning]);

  return <><canvas ref={canvas} aria-hidden="true" />{!solid && <img src="woven.webp" alt="" />}</>;
}

const at = ({ x, y, w, h }: Fit['jewel']) =>
  ({ left: `calc(${x} * var(--u))`, top: `calc(${y} * var(--u))`, inlineSize: `calc(${w} * var(--u))`, blockSize: `calc(${h} * var(--u))` });

/** The shop: the painted scene with the logo, the bracelet on it, and above both the shout. Logo and shout are lettered from
 *  their strings. */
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
