import { Fragment, type CSSProperties, type ReactNode } from 'react';
import { fill, plural } from '../app/i18n.ts';
import { bluffs, fits, gaveAway, wilson, type Faces, type Ledger, type Line } from '../app/ledger.ts';
import { MOODS } from '../engine/types.ts';
import { coins, gap, locale, percent, t } from './words.ts';
import './ledger.css';

const w = t.ledger;

/** A chance in whole per cent. It says 0% only of what was impossible, and 100% only of what was certain. */
function chance(p: number): string {
  if (p > 1e-9 && p < 0.005) return fill(w.under, { chance: percent(0.01) });
  return p > 0.995 && p < 1 - 1e-9 ? fill(w.over, { chance: percent(0.99) }) : percent(p);
}

const range = ([low, high]: Line['floor']): string =>
  low === high ? coins(low) : fill(w.range, { low: coins(low), high: coins(high) });

/** What you pressed, in the words of the button. */
function pressed(l: Line): string {
  if (l.amount === l.ask) return fill(t.takeIt, { price: coins(l.ask) });
  if (l.sips === 0) return t.leave;
  return l.amount === null ? t[l.pressed] : fill(t.offerThis, { amount: coins(l.amount) });
}

/**
 * Her price as steps, the range that held her floor as a band, and her floor as a line. The columns of a grid are the
 * scale from left to right, one for each sip, and only the two shapes are stretched to fit it. So words keep their size
 * at every width, and the browser finds the room for them.
 */
function Chart({ ledger: { lines, floor, end } }: { ledger: Ledger }) {
  const first = lines[0]!, last = lines.at(-1)!, top = first.ask;
  const paid = end.result?.kind === 'deal' ? end.result.price : null, to = paid ?? last.ask;
  // Prices come in tens, so each floor in a range takes up ten akçe.
  const depth = top - Math.min(floor, ...lines.map((l) => l.floor[0])) + 5;
  const at = (akce: number) => `${(100 * (top - akce)) / depth}%`;
  const step = [50, 100, 200, 500, 1000, 2000].find((akce) => depth / akce < 5)!;
  const ticks = Array.from({ length: 5 }, (_, i) => (Math.floor(top / step) - i) * step).filter((akce) => top - akce < depth);
  const over = lines.map((l, i) => `V${top - l.floor[1] - 5}H${i + 1}`), under = lines.map((l, i) => `V${top - l.floor[0] + 5}H${i}`).reverse();
  return (
    <div className="ledger-chart" role="img" aria-label={fill(w.funnelAlt, {
      price: fill(last.ask < top ? w.fell : w.stayed, { from: coins(top), to: coins(last.ask) }), before: range(first.floor), after: range(last.floor), floor: coins(floor),
    })}>
      <b className="price">{t.herPrice}</b>
      {ticks.map((akce) => <Fragment key={akce}><i style={{ top: at(akce) }} /><span className="tick" style={{ top: at(akce) }}>{coins(akce)}</span></Fragment>)}
      <svg viewBox={`0 0 8 ${depth}`} preserveAspectRatio="none">
        <path className="band" d={`M0 ${top - first.floor[1]}${over.join('')}${under.join('')}Z`} />
        <path className="steps" d={`M0 0${lines.map((l, i) => `V${top - l.ask}H${i + 1}`).join('')}V${top - to}`} />
      </svg>
      <i className="floor" style={{ top: at(floor) }} />
      <i className="end" style={{ gridColumnStart: lines.length + 2, top: at(to) }} />
      {/* The label of the end stays above the line of her floor, whose own label hangs under it. So the two never meet. */}
      <b className="end" style={{ gridColumnStart: lines.length + 2, top: `min(${at(to)} - 0.65em, ${at(floor)} - ${paid === null ? 1.5 : 2.75}em)` }}>{paid === null ? t.noDealShort : <>{t.youPaid}<br />{coins(paid)}</>}</b>
      <b className="floor" style={{ top: at(floor) }}>{t.herFloor}<br />{coins(floor)}</b>
      <span className="range">{w.floorRange}</span>
      {Array.from({ length: 8 }, (_, i) => {
        const l = lines[i];
        return <span key={i} className="sip" style={{ gridColumnStart: i + 2 }} title={l && fill(w.slotTip, { left: plural(t.sipsLeft, l.sips, locale), price: coins(l.ask), range: range(l.floor) })}>{7 - i}</span>;
      })}
      <span className="axis">{w.sipsAxis}</span>
    </div>
  );
}

const Head = ({ children }: { children: ReactNode }) => <th role="columnheader" scope="col" rowSpan={2}>{children}</th>;
/** A cell that knows the name of its column. Where the ledger is narrow, a row becomes a list of names and values. */
const Cell = ({ name, className, children }: { name: string; className?: string; children: ReactNode }) =>
  <td role="cell" className={className} data-name={name}>{children}</td>;
/** A remark after a value. It never breaks, but the line can break before it. */
const Remark = ({ children }: { children: string }) => <>{gap}<small>{children}</small></>;

/** The roles are there because a table whose rows are drawn as lists is no longer a table for every screen reader. */
function Moves({ lines }: { lines: readonly Line[] }) {
  return (
    <table className="data-table ledger-moves" role="table" aria-labelledby="ledger-moves">
      <thead role="rowgroup">
        <tr role="row">
          <Head>{w.sipsLeft}</Head><Head>{w.herFace}</Head><Head>{w.theCat}</Head>
          <th role="columnheader" scope="colgroup" colSpan={4}>{w.chances}</th>
          <Head>{w.youPressed}</Head><Head>{w.likeliest}</Head><Head>{t.herPrice}</Head><Head>{w.floorRange}</Head>
        </tr>
        <tr role="row">{MOODS.map((m) => <th role="columnheader" scope="col" key={m} className="odds">{t.moods[m]}</th>)}</tr>
      </thead>
      <tbody role="rowgroup">
        {lines.map((l) => (
          <tr role="row" key={l.sips}>
            <th role="rowheader" scope="row" data-name={w.sipsLeft}>{l.sips}</th>
            <Cell name={w.herFace}>{t.moods[l.face]}{l.face !== l.mood && <Remark>{w.bluff}</Remark>}</Cell>
            <Cell name={w.theCat}>{l.cat ? t.moods[l.cat] : w.none}</Cell>
            {MOODS.map((m, j) => (
              <Cell key={m} name={t.moods[m]} className={m === l.mood ? 'odds is-true' : 'odds'}>
                <span className="chance">{chance(l.odds[j]!)}</span>
                {m === l.mood && <span className="visually-hidden"> {w.trueMood}</span>}
                <span className="bar"><i style={{ inlineSize: `${100 * l.odds[j]!}%` }} /></span>
              </Cell>
            ))}
            <Cell name={w.youPressed}>{pressed(l)}{l.how === 'insult' && <Remark>{w.insult}</Remark>}</Cell>
            <Cell name={w.likeliest}>
              {l.sips === 0 ? w.none : <>{t[l.suited]}{l.suited === 'offer' && fill(w.atMost, { amount: coins(l.most) })}{!fits(l) && <Remark>{w.differs}</Remark>}</>}
            </Cell>
            <Cell name={t.herPrice}>{coins(l.ask)}</Cell>
            <Cell name={w.floorRange}>{range(l.floor)}</Cell>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

/** Her true mood in the rows, her face in the columns, and what the count says about how often she bluffs. */
function Matrix({ faces }: { faces: Faces }) {
  const { seen, bluffed } = bluffs(faces), [low, high] = wilson(bluffed, seen);
  return (<>
    <table className="ledger-matrix" aria-labelledby="ledger-faces">
      <thead>
        <tr><td /><th scope="colgroup" colSpan={4}>{w.faceShowed}</th></tr>
        <tr><th scope="col">{w.sheWas}</th>{MOODS.map((m) => <th key={m} scope="col"><span>{t.moods[m]}</span></th>)}</tr>
      </thead>
      <tbody>
        {MOODS.map((m, i) => <tr key={m}><th scope="row">{t.moods[m]}</th>{faces[i]!.map((n, j) => <td key={j} className={i === j ? 'honest' : ''}>{coins(n)}</td>)}</tr>)}
      </tbody>
    </table>
    <p className="text">
      <strong>{fill(w.verdict, { bluffed: coins(bluffed), seen: coins(seen), share: percent(bluffed / seen) })}</strong>{gap}
      {fill(w.verdictRange, { low: percent(low), high: percent(high) })}
    </p>
  </>);
}

/**
 * Shown after a haggle, never during one: what she hid, beside what a perfect reader would have made of the same faces,
 * cats and prices. Everything is a table first, so a screen reader gets the same numbers as the eye.
 */
export function LedgerView({ ledger, faces, name, first, lucky }: { ledger: Ledger; faces: Faces; name: string; first: boolean; lucky: boolean }) {
  const { lines, end, floor, won } = ledger;
  const moves = lines.filter((l) => l.sips > 0);
  const figures = [
    [t.youPaid, end.result?.kind === 'deal' ? coins(end.result.price) : t.noDealShort],
    [t.herFloor, coins(floor)],
    [t.roomWon, percent(won)],
    [w.suited, fill(w.countOf, { k: moves.filter(fits).length, n: moves.length })],
  ] as const;
  return (
    <section className="ledger" aria-labelledby="ledger-title">
      <div className="ledger-part">
        <h2 id="ledger-title" className="section-title" tabIndex={-1}>{w.title}</h2>
        <p className="lead">{fill(w.lead, { name })}</p>
        <dl className="ledger-figures">{figures.map(([what, figure]) => <div key={what} className="fact"><dt>{what}</dt><dd>{/\d/.test(figure) ? figure : <span className="word" style={{ '--letters': figure.length } as CSSProperties}>{figure}</span>}</dd></div>)}</dl>
        <p className="text">{fill(w.roomNote, { room: coins(lines[0]!.ask - floor) })}</p>
      </div>
      <div className="ledger-part">
        <h3 id="ledger-moves" className="subsection-title">{w.moves}</h3>
        <p className="text">{w.movesNote}{lucky && gap + w.movesLucky}</p>
        <Moves lines={lines} />
        <p className="ledger-rule"><strong>{w.likeliest}</strong> <span>{w.ruleNote}</span></p>
      </div>
      <div className="ledger-part">
        <h3 className="subsection-title">{gaveAway(ledger) ? w.funnel : w.funnelStill}</h3>
        <p className="text">{w.funnelNote}</p>
        <Chart ledger={ledger} />
      </div>
      <div className="ledger-part">
        <h3 id="ledger-faces" className="subsection-title">{w.faces}</h3>
        {first && <p className="text">{w.firstNote}</p>}
        {bluffs(faces).seen > 0 && <><p className="text">{w.facesNote}</p><Matrix faces={faces} /></>}
      </div>
    </section>
  );
}
