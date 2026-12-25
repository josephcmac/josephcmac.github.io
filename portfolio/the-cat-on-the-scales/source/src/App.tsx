import { useMemo, useRef, useState } from 'react';
import { direct, type Cast } from './app/director.ts';
import { capitals, fill, logoRows, shoutRows, TURKISH, type ShoutLine } from './app/i18n.ts';
import { noFaces, review, tally } from './app/ledger.ts';
import { facesOf, load, store } from './app/save.ts';
import { bazaarDay, seedOfTheDay } from './app/daily.ts';
import { usta } from './content/usta.ts';
import { begin, play, visible } from './engine/haggle.ts';
import type { Move, Piece } from './engine/types.ts';
import { logoLayer, screen, shoutLayer } from './stage/screens.ts';
import { LedgerView } from './ui/Ledger.tsx';
import { Shout } from './ui/Shout.tsx';
import { Stage } from './ui/Stage.tsx';
import { coins, t } from './ui/words.ts';
import './ui/game.css';

const woven: Piece = { id: 'woven', list: 3500, room: [15, 35] };
const pause = (ms: number) => new Promise<void>((done) => setTimeout(done, ms));

export function App() {
  const [start] = useState(() => ({ seed: seedOfTheDay(), siftah: load().lastDay !== bazaarDay() }));
  const [game, setGame] = useState(() => begin(woven, usta, start.seed, start.siftah));
  const [moves, setMoves] = useState<Move[]>([]);
  const [faces, setFaces] = useState(noFaces);
  const [shout, setShout] = useState<ShoutLine | null>(null);
  const [said, setSaid] = useState('');
  const busy = useRef(false);
  const h = visible(game);

  const cast: Cast = {
    say: async (how) => { setSaid(how); await pause(200); },
    note: async (topic, truth) => { setSaid(`${topic}: ${truth}`); await pause(200); },
    price: async (_from, to) => { setSaid(fill(t.herPriceIs, { price: coins(to) })); await pause(200); },
    shout: async (line) => { setShout(line); await pause(900); setShout(null); },
    putAway: async () => { setSaid('…'); },
  };

  async function press(move: Move) {
    if (busy.current || h.result) return;
    busy.current = true;
    const { next, events } = play(game, move, usta);
    await direct(events, cast);
    setGame(next); setMoves([...moves, move]);
    if (next.result) {
      // Her moods come out only now, so only now can her faces be counted.
      const save = load(), all = tally(facesOf(save, usta.id), review(woven, usta, start.seed, [...moves, move], start.siftah).lines);
      setFaces(all);
      store({ ...save, faces: { ...save.faces, [usta.id]: all }, ...(next.result.kind === 'deal' ? { lastDay: bazaarDay() } : {}) });
    }
    busy.current = false;
  }

  const scene = useMemo(() => screen({ pose: h.result ? 'deal' : 'yok-artik', cat: h.cat, tea: h.sips, screen: h.result ? 'deal' : 'haggle' }), [h.cat, h.sips, h.result]);
  // The logo and the shout are lettered from their strings, on a layer above the art.
  const tiles = useMemo(() => (shout ? shoutLayer(shout, shoutRows(shout)) : null), [shout]);
  const lettering = useMemo(() => { const l = logoLayer(logoRows()); tiles?.onto(l); return l; }, [tiles]);
  return (<>
    <Stage scene={scene} lettering={lettering}>
      <h2 className="unseen" lang="tr">{capitals(TURKISH.logo.join(' '), 'tr')} <small lang="en">{t.title}</small></h2>
      {shout && <Shout line={shout} meaning={t.shouts[shout]} lettered={tiles !== null} />}
      <p aria-live="polite">{said}</p>
      <button onClick={() => press({ verb: 'offer', amount: h.ask * 0.85 })}>{t.offer}</button>
      <button onClick={() => press({ verb: 'refuse' })}>{t.refuse}</button>
      <button onClick={() => press({ verb: 'renegotiate' })}>{t.renegotiate}</button>
      <button onClick={() => press({ verb: 'inspect' })}>{t.inspect}</button>
    </Stage>
    {h.result && <LedgerView ledger={review(woven, usta, start.seed, moves, start.siftah)} faces={faces} name={t.hagglers.usta} />}
  </>);
}
