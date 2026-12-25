import { useEffect, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { bazaarDay } from '../app/daily.ts';
import { direct } from '../app/director.ts';
import { fill, TURKISH, type ShoutLine } from '../app/i18n.ts';
import { beadsFor, tally, type Faces, type Ledger } from '../app/ledger.ts';
import { facesOf, load, store, type Save } from '../app/save.ts';
import { openSession, type Session } from '../app/session.ts';
import { createSound } from '../app/sound.ts';
import type { Told } from '../app/tell.ts';
import { FIRST_SEED, tip } from '../app/tips.ts';
import { usta } from '../content/usta.ts';
import { woven } from '../content/woven.ts';
import { SIPS } from '../engine/haggle.ts';
import { TOPICS, type Mood, type Move, type Visible } from '../engine/types.ts';
import { beads, glasses, sign, type Sign } from '../stage/icons.ts';
import type { Pose } from '../stage/poses.ts';
import { Beside, type Note } from './Beside.tsx';
import { fitStage, type Fit } from './fit.ts';
import { LedgerView } from './Ledger.tsx';
import { OfferPanel } from './Offer.tsx';
import { Picture, Pixels } from './Picture.tsx';
import { coins, percent, say, t } from './words.ts';
import './game.css';

const VERBS = ['offer', 'refuse', 'renegotiate', 'inspect'] as const;
const stillness = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

/** One haggle: the first one of a new player always has the same course, so that its tips can teach. */
interface Round { first: boolean; lucky: boolean; session: Session }
function newRound(save: Save): Round {
  const first = save.haggles === 0, lucky = first || save.lastDay !== bazaarDay();
  const seed = first ? FIRST_SEED : crypto.getRandomValues(new Uint32Array(1))[0]!;
  return { first, lucky, session: openSession(woven, usta, seed, lucky) };
}

/** What is on the stage right now. While a turn is played, it changes beat by beat from one view to the next. */
interface Shown {
  h: Visible; pose: Pose; cat: Mood | null; price: number;
  /** Her words and how the move landed. */
  told: Told | null;
  shout: ShoutLine | null; turning: boolean;
}
const settled = (h: Visible, told: Told | null, shout: ShoutLine | null = null): Shown =>
  ({ h, pose: h.face, cat: h.cat, price: h.ask, told, shout, turning: false });

/** The clock of a turn. A press in the meantime ends all waiting, so nobody has to watch. */
function beats() {
  let hurried = false, wake = () => {};
  return {
    wait: (ms: number) => (hurried ? Promise.resolve() : new Promise<void>((done) => { const timer = setTimeout(done, ms); wake = () => { clearTimeout(timer); done(); }; })),
    hurry() { hurried = true; wake(); },
  };
}

function useFit() {
  const box = useRef<HTMLDivElement>(null), [fit, setFit] = useState<Fit | null>(null);
  useLayoutEffect(() => {
    // The height of the page's window does not change when a phone hides its address bar.
    const measure = () => { const width = box.current!.clientWidth; if (width) setFit(fitStage(width, document.documentElement.clientHeight, devicePixelRatio)); };
    const seen = new ResizeObserver(measure);
    seen.observe(box.current!); addEventListener('resize', measure);
    return () => { seen.disconnect(); removeEventListener('resize', measure); };
  }, []);
  return [box, fit] as const;
}

function Plaque({ name, label, children }: { name: string; label: string; children: ReactNode }) {
  return <div className={`plaque ${name}`}><p className="k">{label}</p>{children}</div>;
}

export function Game() {
  const save = useRef<Save>(null!);
  save.current ??= load();
  const [round, setRound] = useState(() => newRound(save.current));
  const [seated, setSeated] = useState(false);
  const [shown, setShown] = useState(() => settled(round.session.view(), null));
  const [busy, setBusy] = useState(false);
  const [offering, setOffering] = useState(false);
  const [heard, setHeard] = useState<string[]>([]);
  const [notes, setNotes] = useState<Note[]>([]);
  const [books, setBooks] = useState<{ ledger: Ledger; faces: Faces } | null>(null);
  const [muted, setMuted] = useState(save.current.muted);
  const sound = useMemo(() => createSound(save.current.muted), []);
  const clock = useRef<ReturnType<typeof beats> | null>(null);
  const [box, fit] = useFit();
  const stage = useRef<HTMLDivElement>(null), controls = useRef<HTMLDivElement>(null);

  const { h, told } = shown, over = h.result !== null, last = !over && h.sips === 0;
  const hint = round.first && seated && !over ? tip(h, notes.map((note) => note.before)) : null;
  const show = (part: Partial<Shown>) => setShown((now) => ({ ...now, ...part }));
  const keep = (part: Partial<Save>) => store((save.current = { ...save.current, ...part }));

  const moment = !seated ? 'door' : over ? 'over' : last ? 'last' : 'haggle';

  // Some buttons go away when they are pressed. Whoever plays with the keyboard then goes on from the new ones.
  const focused = useRef<Element | null>(null);
  useEffect(() => {
    if (!focused.current || focused.current.isConnected) return;
    focused.current = null; controls.current!.focus({ preventScroll: true });
  });

  function sit(next: Round) {
    const view = next.session.view(), opening = say.opening(view);
    sound.start(); sound.cue('sit'); sound.purr(view.cat === 'warm');
    setRound(next); setSeated(true); setShown(settled(view, opening)); setHeard([opening.heard]); setNotes([]); setBooks(null);
    stage.current!.scrollIntoView({ block: fit!.layout === 'wide' ? 'end' : 'start', behavior: stillness() ? 'auto' : 'smooth' });
  }

  async function press(move: Move) {
    sound.start();
    if (clock.current) return clock.current.hurry();
    const { session, first } = round, before = session.view(), events = session.press(move), after = session.view(), ledger = session.ledger();
    if (!events.length) return;
    const words = ledger ? say.ending(before, events, ledger) : say.turn(move, events, after);
    const now = (clock.current = beats());
    setBusy(true); setOffering(false); setHeard((all) => [...all, words.heard]); setNotes((all) => [...all, { before, move, after }]);
    sound.purr(false);
    show({ told: words, cat: null, shout: null });
    await direct(events, {
      async say(how) {
        sound.cue(how);
        if (how === 'insult') show({ pose: 'yok-artik' }); else if (!ledger) show({ pose: after.face });
        await now.wait(450);
      },
      async note(_topic, truth) { sound.cue(truth); show({ turning: true }); await now.wait(650); },
      async price(from, to) {
        sound.cue('price');
        const steps = stillness() ? 1 : 10;
        for (let i = 1; i <= steps; i++) { show({ price: Math.round((from + ((to - from) * i) / steps) / 10) * 10 }); await now.wait(400 / steps); }
      },
      async shout(line) { sound.cue(line); show({ shout: line, ...(line === 'hayirli-olsun' && { pose: 'deal' }) }); await now.wait(900); },
      async putAway() { sound.cue('left'); show({ pose: 'no-deal' }); await now.wait(600); },
    });
    const deal = after.result?.kind === 'deal';
    if (ledger) {
      // Her moods come out only now, so only now can her faces be counted. The first haggle was chosen, so it does not count.
      const faces = first ? facesOf(save.current, usta.id) : tally(facesOf(save.current, usta.id), ledger.lines);
      keep({ haggles: save.current.haggles + 1, faces: { ...save.current.faces, [usta.id]: faces }, ...(deal && { lastDay: bazaarDay() }) });
      setBooks({ ledger, faces });
      show({ h: after, cat: deal ? 'warm' : before.cat, turning: false });
    } else {
      sound.cue('sip');
      setShown((was) => settled(after, words, was.shout));
    }
    sound.purr(deal || after.cat === 'warm');
    clock.current = null; setBusy(false);
  }

  function onKey(e: KeyboardEvent) {
    if (e.key === 'Escape' && offering) return back();
    const n = Number(/^(?:Digit|Numpad)([1-4])$/.exec(e.code)?.[1]) - 1;
    const move = moment === 'haggle' ? VERBS[n] && (() => choose(VERBS[n]!)) : moment === 'last' ? [take, leave][n] : undefined;
    if (!move || e.repeat || e.ctrlKey || e.altKey || e.metaKey || offering) return;
    e.preventDefault(); void move();
  }
  const take = () => press({ verb: 'offer', amount: h.ask }), leave = () => press({ verb: 'refuse' });
  function choose(verb: Move['verb']) {
    if (clock.current) clock.current.hurry();
    else if (verb === 'offer') setOffering(true);
    else void press({ verb });
  }
  function back() { setOffering(false); requestAnimationFrame(() => controls.current!.querySelector('button')!.focus()); }
  function quiet() { sound.mute(!muted); sound.start(); setMuted(!muted); keep({ muted: !muted }); }
  function openLedger() { const title = document.getElementById('ledger-title')!; title.focus({ preventScroll: true }); title.scrollIntoView({ behavior: stillness() ? 'auto' : 'smooth' }); }

  const button = (name: Sign, text: string, press: () => void, key = '', hinted = false) => (
    <button key={name} type="button" className={`big ${name === 'ledger' ? 'ledger-button' : name}`} onClick={press} aria-keyshortcuts={key || undefined} data-hint={hinted || undefined}>
      <Pixels layer={SIGNS[name]} /><span>{text}</span>{key && <kbd aria-hidden="true">{key}</kbd>}
    </button>
  );
  const beside = fit?.layout === 'wide' && box.current!.clientWidth - 480 * fit.u >= 264;
  const { ledger } = books ?? {}, won = ledger && ledger.end.result?.kind === 'deal' ? ledger : null;

  return (
    <div className="game" ref={box} onFocus={(e) => { focused.current = e.target; }}>
      <h2 className="visually-hidden">{t.game}</h2>
      <div className="game-bar">
        <p>{round.first ? t.bar.first : t.bar.other}</p>
        <button type="button" className="button-plain" aria-pressed={!muted} onClick={quiet}>{t.bar.sound} {muted ? t.bar.off : t.bar.on}</button>
      </div>
      <div className={beside ? 'table has-beside' : 'table'}>
        {fit && (
          <div className={`stage ${fit.layout}${fit.framed ? '' : ' small'}${round.first && !over ? ' teaches' : ''}`} ref={stage} style={{ '--u': `${fit.u}px`, '--picture': `${fit.w * fit.u}px` } as React.CSSProperties} data-moment={moment} data-pose={shown.pose} data-busy={busy || undefined} onKeyDown={onKey}>
            <Picture fit={fit} shout={shown.shout} meaning={shown.shout ? t.shouts[shown.shout] : ''} turning={shown.turning}
              shot={seated ? { pose: shown.pose, cat: shown.cat, sips: h.sips } : { pose: 'warm', cat: 'businesslike', sips: SIPS }} />
            {fit.framed && <p className="k english">{t.title}</p>}
            <p className="visually-hidden" lang="tr">{TURKISH.logo.join(' ')}</p>

            <div className={ledger ? 'plaques ends' : 'plaques'}>
              {ledger ? <>
                <Plaque name="paid" label={t.youPaid}><p className="price">{won ? <>{coins(h.result!.kind === 'deal' ? h.result!.price : 0)} <small>{t.akce}</small></> : t.noDealShort}</p></Plaque>
                <Plaque name="floor" label={t.herFloor}><p className="price">{coins(ledger.floor)} <small>{t.akce}</small></p></Plaque>
                <Plaque name="won" label={`${t.roomWon} ${percent(ledger.won)}`}>
                  <Pixels layer={BEADS[won ? beadsFor(won.won) : 0]!} /><p className="visually-hidden">{fill(t.beads, { n: won ? beadsFor(won.won) : 0 })}</p>
                </Plaque>
              </> : <>
                <Plaque name="piece" label={t.piece}><p>{t.pieces.woven}</p></Plaque>
                <Plaque name="asks" label={t.herPrice}><p className="price">{coins(shown.price)} <small>{t.akce}</small></p></Plaque>
                <Plaque name="tea" label={say.sips(h)}><Pixels layer={GLASSES[h.sips]!} /></Plaque>
              </>}
            </div>

            <div className="box">
              {seated && told ? <>
                {(told.label || told.finding) && <p className="label">{told.label && <strong>{told.label}</strong>} {told.finding}</p>}
                <p className="line">{told.line}</p>
                {!busy && <p className="look">{over ? t.heard.ledger : say.look(h)}</p>}
              </> : <>
                <p className="line">{say.greeting(round.lucky)}</p>
                <p className="look">{t.task}</p>
              </>}
            </div>

            {moment === 'haggle' && !offering && (
              <div className="claims">
                <p className="claim"><span className="k">{t.herClaim}</span> <span className="mark">{t.marks[say.mark(h, h.claim)]}</span> <span className="said">{fill(t.quote, { line: t.claims[h.claim] })}</span></p>
                <ul role="list">{TOPICS.map((topic) => <li key={topic} className={`is-${say.mark(h, topic)}${topic === h.claim ? ' now' : ''}`}><span className="k">{t.topics[topic]}</span> <span className="mark">{t.marks[say.mark(h, topic)]}</span></li>)}</ul>
              </div>
            )}
            {hint && !busy && <p className="tip"><strong className="k">{t.tipLabel}</strong> {say.tip(hint, h)}</p>}

            <div className="controls" ref={controls} role="group" tabIndex={-1} aria-label={over ? t.itIsOver : t.yourMove}>
              {moment === 'door' ? <button type="button" className="big offer" onClick={() => sit(round)}><span>{t.sitDown}</span></button>
                : moment === 'over' ? <>{button('again', t.playAgain, () => sit(newRound(save.current)))}{button('ledger', t.ledgerButton, openLedger)}</>
                : moment === 'last' ? <>{button('offer', fill(t.takeIt, { price: coins(h.ask) }), take, '1')}{button('refuse', t.leave, leave, '2')}</>
                : offering ? <OfferPanel ask={h.ask} offered={h.offered} start={hint?.move.verb === 'offer' ? hint.move.amount : Math.round(h.ask * 0.085) * 10} onOffer={(amount) => press({ verb: 'offer', amount })} onBack={back} />
                : VERBS.map((verb, i) => button(verb, t[verb], () => choose(verb), String(i + 1), hint?.move.verb === verb && !busy))}
            </div>
          </div>
        )}
        {fit && (beside || !books) && <Beside notes={books ? null : notes} list={woven.list} />}
      </div>
      <div className="visually-hidden" role="log">{heard.map((text, i) => <p key={i}>{text}</p>)}</div>
      {books && !busy && <>
        <LedgerView ledger={books.ledger} faces={books.faces} name={t.hagglers.usta} first={round.first} />
        <p className="once-more"><button type="button" className="button-plain" onClick={() => sit(newRound(save.current))}>{t.playAgain}</button></p>
      </>}
    </div>
  );
}

const SIGNS = Object.fromEntries((['offer', 'refuse', 'renegotiate', 'inspect', 'again', 'ledger'] as const).map((name) => [name, sign(name)])) as Record<Sign, ReturnType<typeof sign>>;
const GLASSES = Array.from({ length: SIPS + 1 }, (_, left) => glasses(left));
const BEADS = Array.from({ length: 6 }, (_, won) => beads(won));
