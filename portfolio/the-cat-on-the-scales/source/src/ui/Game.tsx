import { useEffect, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { bazaarDay } from '../app/daily.ts';
import { direct } from '../app/director.ts';
import { fill, TURKISH, type ShoutLine } from '../app/i18n.ts';
import { beadsFor, tally, type Faces, type Ledger } from '../app/ledger.ts';
import { facesOf, load, store, type Save } from '../app/save.ts';
import { openSession, type Session } from '../app/session.ts';
import { createSound } from '../app/sound.ts';
import type { Told } from '../app/tell.ts';
import { FIRST_SEED, tip, type Tip } from '../app/tips.ts';
import { usta } from '../content/usta.ts';
import { woven } from '../content/woven.ts';
import { SIPS } from '../engine/haggle.ts';
import { TOPICS, type Mood, type Move, type Visible } from '../engine/types.ts';
import { beads, flower, glasses, sign, type Sign } from '../stage/icons.ts';
import type { Pose } from '../stage/poses.ts';
import { Beside, type Note } from './Beside.tsx';
import { fitStage, type Fit } from './fit.ts';
import { LedgerView } from './Ledger.tsx';
import { OfferPanel } from './Offer.tsx';
import { Picture, Pixels } from './Picture.tsx';
import { coins, gap, percent, say, t } from './words.ts';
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
  /** Her words with how the move landed, and how she and the cat look now. */
  told: Told | null; look: string;
  shout: ShoutLine | null; turning: boolean;
  /** The tip for the next move, in the first haggle. */
  hint: Tip | null;
}
const settled = (h: Visible, told: Told | null, hint: Tip | null, shout: ShoutLine | null = null): Shown =>
  ({ h, pose: h.face, cat: h.cat, price: h.ask, told, look: say.look(h), shout, turning: false, hint });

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
    const measure = () => {
      // The header can stay in sight, and the site keeps some space below it. Of that, the stage leaves a quarter of a rem.
      // The height of the root does not change when a phone hides its address bar.
      const root = document.documentElement, { scrollPaddingBlockStart, fontSize } = getComputedStyle(root);
      const { width } = box.current!.getBoundingClientRect(), covered = (parseFloat(scrollPaddingBlockStart) || 0) - parseFloat(fontSize);
      if (width) setFit(fitStage(width, root.clientHeight - covered, devicePixelRatio));
    };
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
  const [shown, setShown] = useState(() => settled(round.session.view(), null, null));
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

  const { h, told, hint } = shown, over = h.result !== null, last = !over && h.sips === 0;
  const show = (part: Partial<Shown>) => setShown((now) => ({ ...now, ...part }));
  /** Another tab may have been played in, so a change starts from what is stored now. */
  const keep = (change: (now: Save) => Partial<Save>) => { const now = load(save.current); store((save.current = { ...now, ...change(now) })); };
  /** What a screen reader hears. In the first haggle the tip belongs to it. */
  const spoken = (heard: string, hint: Tip | null): string => (hint ? heard + gap + fill(t.heard.tip, { tip: say.tip(hint) }) : heard);

  const moment = !seated ? 'door' : over ? 'over' : last ? 'last' : 'haggle';

  // The second tap of a double tap must not press a button that has just come in the place of another.
  useLayoutEffect(() => { controls.current?.animate({ pointerEvents: ['none', 'none'] }, 600); }, [moment, offering]);

  // Some buttons go away when they are pressed. Whoever plays with the keyboard then goes on from the new ones, unless they
  // have left the game in the meantime.
  const focused = useRef<Element | null>(null);
  useEffect(() => {
    if (!focused.current || focused.current.isConnected) return;
    focused.current = null;
    if (document.activeElement === document.body) controls.current!.focus({ preventScroll: true });
  });

  function sit() {
    // Since the page was opened, the bazaar's day may have turned.
    const next = newRound((save.current = load(save.current))), view = next.session.view();
    const opening = say.opening(view, next.first), hint = next.first ? tip(view, []) : null;
    sound.start(); sound.cue('sit'); sound.purr(view.cat === 'warm');
    setRound(next); setSeated(true); setShown(settled(view, opening, hint)); setHeard([spoken(opening.heard, hint)]); setNotes([]); setBooks(null);
    // When the stage has its new height, all of it comes into the window.
    requestAnimationFrame(() => stage.current!.scrollIntoView({ block: fit!.layout === 'wide' ? 'nearest' : 'start', behavior: stillness() ? 'auto' : 'smooth' }));
  }

  async function press(move: Move) {
    sound.start();
    if (clock.current) return clock.current.hurry();
    const { session, first } = round, before = session.view(), events = session.press(move), after = session.view(), ledger = session.ledger();
    if (!events.length) return;
    const words = ledger ? say.ending(before, events, ledger) : say.turn(move, events, after), deal = after.result?.kind === 'deal';
    const past = [...notes, { before, move, how: events.find((e) => e.type === 'answer')?.how ?? null, after }];
    const hint = first && !ledger ? tip(after, past) : null;
    // Stored before the last scene, because the page may be closed during it. Her moods come out only now, so only now can her
    // faces be counted. The first haggle was chosen, so its faces do not count.
    if (ledger) keep((stored) => ({
      haggles: stored.haggles + (first && !deal && before.sips > 0 ? 0 : 1), ...(deal && { lastDay: bazaarDay() }),
      ...(!first && { faces: { ...stored.faces, [usta.id]: tally(facesOf(stored, usta.id), ledger.lines) } }),
    }));
    const now = (clock.current = beats());
    setBusy(true); setOffering(false); setHeard((all) => [...all, spoken(words.heard, hint)]); setNotes(past);
    sound.purr(false);
    // What she looks like now and the next tip are still hidden, but take their place already, so the buttons move only once.
    show({ told: words, look: ledger ? t.heard.ledger : say.look(after), cat: null, shout: null, ...(hint && { hint }) });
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
    if (ledger) {
      setBooks({ ledger, faces: facesOf(save.current, usta.id) });
      show({ h: after, cat: deal ? 'warm' : before.cat, turning: false, hint: null });
    } else {
      sound.cue('sip');
      setShown((was) => settled(after, words, hint, was.shout));
    }
    sound.purr(deal || after.cat === 'warm');
    clock.current = null; setBusy(false);
  }

  function onKey(e: KeyboardEvent) {
    // One press is one move, however long the key is held.
    if (e.key === 'Enter' && e.repeat) return e.preventDefault();
    if (e.key === 'Escape' && offering) return back();
    const n = Number(/^(?:Digit|Numpad)([1-4])$/.exec(e.code)?.[1]) - 1;
    const move = moment === 'haggle' ? VERBS[n] && (() => choose(VERBS[n]!)) : moment === 'last' ? [take, leave][n] : undefined;
    if (!move || e.repeat || e.ctrlKey || e.altKey || e.metaKey || offering) return;
    e.preventDefault(); void move();
  }
  const take = () => press({ verb: 'offer', amount: h.ask });
  // “Leave” comes in the place of “Refuse”, and both have the key 2. So it takes no key either until the pause is over.
  const leave = () => { if (!controls.current!.getAnimations().length) void press({ verb: 'refuse' }); };
  function choose(verb: Move['verb']) {
    if (clock.current) return clock.current.hurry();
    // The new position is drawn a moment after the turn has ended. A press before that was meant for the old one.
    if (round.session.view().sips !== h.sips) return;
    if (verb === 'offer') setOffering(true);
    else void press({ verb });
  }
  function back() { setOffering(false); requestAnimationFrame(() => controls.current!.querySelector('button')!.focus()); }
  function quiet() { sound.mute(!muted); sound.start(); setMuted(!muted); keep(() => ({ muted: !muted })); }
  function openLedger() { const title = document.getElementById('ledger-title')!; title.focus({ preventScroll: true }); title.scrollIntoView({ behavior: stillness() ? 'auto' : 'smooth' }); }

  const button = (name: Sign, text: string, press: () => void, key = '', hinted = false) => (
    <button key={name} type="button" className={`big ${name === 'ledger' ? 'ledger-button' : name}`} onClick={press} aria-keyshortcuts={key || undefined} data-hint={hinted || undefined}>
      <Pixels layer={SIGNS[name]} /><span>{text}</span>{key && <kbd aria-hidden="true">{key}</kbd>}{hinted && <span className="flag" aria-hidden="true">{t.tipLabel}</span>}
    </button>
  );
  const beside = fit?.layout === 'wide' && box.current!.clientWidth - 480 * fit.u >= 16.5 * parseFloat(getComputedStyle(document.documentElement).fontSize);
  const who = <><span className="k who">{t.hagglers.usta}</span> </>;
  const { ledger } = books ?? {}, won = ledger && ledger.end.result?.kind === 'deal' ? ledger : null;

  return (
    // It takes the focus when the picture is clicked, so that the keys go on working.
    <div className="game" ref={box} tabIndex={-1} onKeyDown={onKey} onFocus={(e) => { focused.current = e.target; }}>
      <h2 className="visually-hidden">{t.game}</h2>
      <div className="game-bar">
        <p>{round.first ? t.bar.first : t.bar.other}</p>
        <button type="button" className="button-plain" aria-pressed={!muted} onClick={quiet}>{t.bar.sound} <span aria-hidden="true">{muted ? t.bar.off : t.bar.on}</span></button>
      </div>
      <div className={beside ? 'table has-beside' : 'table'}>
        {fit && (
          <div className={`stage ${fit.layout}${fit.framed ? '' : ' small'}${round.first && !over ? ' teaches' : ''}`} ref={stage} style={{ '--u': `${fit.u}px`, '--icon': `${fit.icon}px`, '--picture': `${fit.w * fit.u}px` } as React.CSSProperties} data-moment={moment} data-pose={shown.pose} data-busy={busy || undefined}>
            <Picture fit={fit} shout={shown.shout} meaning={shown.shout ? t.shouts[shown.shout] : ''} turning={shown.turning}
              shot={seated ? { pose: shown.pose, cat: shown.cat, sips: h.sips } : { pose: 'warm', cat: 'businesslike', sips: SIPS }} />
            {/* The name on the sign is Turkish, and this is what it means. Only the wide picture has room for it. */}
            {fit.layout === 'wide' && <p className="k title">{t.title}</p>}
            <p className="visually-hidden" lang="tr">{TURKISH.logo.join(' ')}</p>

            <div className={ledger ? 'plaques ends' : 'plaques'}>
              {ledger ? <>
                <Plaque name="paid" label={t.youPaid}><p className="price">{won ? <>{coins(h.result!.kind === 'deal' ? h.result!.price : 0)} <small>{t.akce}</small></> : t.noDealShort}</p></Plaque>
                <Plaque name="floor" label={t.herFloor}><p className="price">{coins(ledger.floor)} <small>{t.akce}</small></p></Plaque>
                <Plaque name="won" label={t.roomWon}><p className="price">{percent(ledger.won)}</p>
                  <Pixels layer={BEADS[won ? beadsFor(won.won) : 0]!} /><p className="visually-hidden">{fill(t.beads, { n: won ? beadsFor(won.won) : 0 })}</p>
                </Plaque>
              </> : <>
                <Plaque name="piece" label={t.piece}><p>{t.pieces.woven}</p></Plaque>
                <Plaque name="asks" label={t.herPrice}><p className="price">{coins(shown.price)} <small>{t.akce}</small></p></Plaque>
                <Plaque name="tea" label={fit.layout === 'tall' && !fit.framed ? say.tea(h) : say.sips(h)}><Pixels layer={GLASSES[h.sips]!} /></Plaque>
              </>}
            </div>

            <div className="box">
              {[0, 1, 2, 3].map((corner) => <Pixels key={corner} layer={FLOWER} />)}
              {seated && told ? <>
                {(told.label || told.finding) && <p className="label">{told.label && <strong>{told.label}</strong>}{gap}{told.finding}</p>}
                <p className="line">{who}{told.line}</p>
                <p className="look">{shown.look}</p>
              </> : <>
                <p className="line">{who}{say.greeting(round.lucky)}</p>
                <p className="look">{t.task}</p>
              </>}
            </div>

            {moment === 'haggle' && !offering && (
              <div className="claims">
                <p className="claim"><span className="k">{t.herClaim}</span> <span className="mark">{t.marks[say.mark(h, h.claim)]}</span> <span className="said">{fill(t.quote, { line: t.claims[h.claim] })}</span></p>
                <ul role="list">{TOPICS.map((topic) => <li key={topic} className={topic === h.claim ? 'now' : ''} aria-current={topic === h.claim || undefined}><span className="k">{t.topics[topic]}</span> <span className="mark">{t.marks[say.mark(h, topic)]}</span></li>)}</ul>
              </div>
            )}
            {hint && <p className="tip"><strong className="k">{t.tipLabel}</strong> {say.tip(hint)}</p>}

            <div className="controls" ref={controls} role="group" tabIndex={-1} aria-label={over ? t.itIsOver : t.yourMove}>
              {moment === 'door' ? <button type="button" className="big offer" onClick={sit}><span>{t.sitDown}</span></button>
                : moment === 'over' ? <>{button('again', t.playAgain, sit)}{button('ledger', t.ledgerButton, openLedger)}</>
                : moment === 'last' ? <>{button('offer', fill(t.takeIt, { price: coins(h.ask) }), take, '1')}{button('refuse', t.leave, leave, '2')}</>
                : offering ? <OfferPanel ask={h.ask} offered={h.offered} start={hint?.move.verb === 'offer' ? hint.move.amount : Math.round(h.ask * 0.085) * 10} onOffer={(amount) => press({ verb: 'offer', amount })} onBack={back} />
                : VERBS.map((verb, i) => button(verb, t[verb], () => choose(verb), String(i + 1), hint?.move.verb === verb && !busy))}
            </div>
          </div>
        )}
        {fit && (beside || !books) && <Beside notes={books ? null : notes} list={woven.list} />}
      </div>
      <div className="visually-hidden" role="log">{heard.map((text, i) => <p key={i}>{text.split(SHOUTS).map((part, j) => (j % 2 ? <span key={j} lang="tr">{part}</span> : part))}</p>)}</div>
      {books && !busy && <>
        <LedgerView ledger={books.ledger} faces={books.faces} name={t.hagglers.usta} first={round.first} lucky={round.lucky} />
        <p className="once-more"><button type="button" className="button-plain" onClick={sit}>{t.playAgain}</button></p>
      </>}
    </div>
  );
}

const SIGNS = Object.fromEntries((['offer', 'refuse', 'renegotiate', 'inspect', 'again', 'ledger'] as const).map((name) => [name, sign(name)])) as Record<Sign, ReturnType<typeof sign>>;
const FLOWER = flower();
const GLASSES = Array.from({ length: SIPS + 1 }, (_, left) => glasses(left));
const BEADS = Array.from({ length: 6 }, (_, won) => beads(won));
/** Splits a text at the shouts, which are Turkish in every language of the page. */
const SHOUTS = new RegExp(`(${Object.values(TURKISH.shouts).join('|')})`);
