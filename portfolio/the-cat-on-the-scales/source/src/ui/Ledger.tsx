import { fill } from '../app/i18n.ts';
import { bluffs, wilson, type Faces, type Ledger } from '../app/ledger.ts';
import { MOODS } from '../engine/types.ts';
import { coins, percent as pct, t } from './words.ts';

const w = t.ledger;

/** Her price as steps, the range that held her floor as a band, and her floor as a line. */
function Funnel({ ledger }: { ledger: Ledger }) {
  const { lines, floor } = ledger;
  const W = 640, H = 260, left = 56, right = 150, top = 16, bottom = 48;
  const high = lines[0]!.ask, low = Math.min(floor, ...lines.map((l) => l.floor[0])) - 60;
  const step = (W - left - right) / lines.length;
  const x = (i: number) => left + i * step;
  const y = (akce: number) => top + ((high - akce) / (high - low)) * (H - top - bottom);
  const ticks = [high, Math.round((high + floor) / 200) * 100, floor];
  const price = lines.map((l, i) => `${i ? 'L' : 'M'}${x(i)} ${y(l.ask)}H${x(i + 1)}`).join('');
  const last = lines.at(-1)!;
  return (
    <svg className="funnel" viewBox={`0 0 ${W} ${H}`} role="img"
      aria-label={fill(w.funnelAlt, { from: coins(high), to: coins(last.ask), floor: coins(floor) })}>
      {ticks.map((tick) => <g key={tick}><line className="grid" x1={left} x2={W - right} y1={y(tick)} y2={y(tick)} /><text className="tick" x={left - 8} y={y(tick) + 4} textAnchor="end">{coins(tick)}</text></g>)}
      {lines.map((l, i) => (
        <rect key={i} className="band" x={x(i) + 1} width={step - 2} y={y(l.floor[1]) - 2} height={y(l.floor[0]) - y(l.floor[1]) + 4}>
          <title>{fill(w.bandTip, { sips: l.sips, low: coins(l.floor[0]), high: coins(l.floor[1]) })}</title>
        </rect>
      ))}
      <line className="truth" x1={left} x2={W - right} y1={y(floor)} y2={y(floor)} />
      <path className="price" d={price} />
      {lines.map((l, i) => <text key={i} className="tick" x={x(i) + step / 2} y={H - 28} textAnchor="middle">{l.sips}</text>)}
      <text className="tick" x={left} y={H - 6}>{w.sipsAxis}</text>
      <text className="name" x={W - right + 8} y={y(last.ask) - 6}>{t.herPrice}</text>
      <text className="name red" x={W - right + 8} y={y(floor) + 14}>{fill(w.floorIs, { floor: coins(floor) })}</text>
      <text className="name soft" x={x(0) + 8} y={y(lines[0]!.floor[1]) + 18}>{w.floorRange}</text>
    </svg>
  );
}

/**
 * Shown after a haggle, never during one: what she hid, beside what a perfect reader would
 * have made of the same faces, cats and prices. Everything is a table first, so a screen
 * reader gets the same numbers as the eye. Every word comes from `i18n.ts`.
 */
export function LedgerView({ ledger, faces, name }: { ledger: Ledger; faces: Faces; name: string }) {
  const { lines, end, floor, won } = ledger;
  const moves = lines.filter((l) => l.sips > 0);
  const suited = moves.filter((l) => l.pressed === l.suited).length;
  const { seen, bluffed } = bluffs(faces);
  const [low, high] = wilson(bluffed, seen);
  return (
    <section className="ledger" aria-labelledby="ledger-title">
      <h2 id="ledger-title">{w.title}</h2>
      <p className="lead">{fill(w.lead, { name })}</p>

      <dl className="figures">
        <div><dt>{t.youPaid}</dt><dd>{end.result?.kind === 'deal' ? coins(end.result.price) : t.noDealShort}</dd></div>
        <div><dt>{t.herFloor}</dt><dd>{coins(floor)}</dd></div>
        <div><dt>{t.roomWon}</dt><dd>{pct(won)}</dd></div>
        <div><dt>{w.suited}</dt><dd>{fill(w.countOf, { k: suited, n: moves.length })}</dd></div>
      </dl>

      <h3>{w.moves}</h3>
      <p>{w.movesNote}</p>
      <div className="scroll">
        <table>
          <thead>
            <tr>
              <th scope="col">{w.sipsLeft}</th><th scope="col">{w.herFace}</th><th scope="col">{w.theCat}</th>
              {MOODS.map((m) => <th scope="col" key={m} className="num">{t.moods[m]}</th>)}
              <th scope="col">{w.youPressed}</th><th scope="col">{w.likeliest}</th>
              <th scope="col" className="num">{t.herPrice}</th><th scope="col" className="num">{w.floorRange}</th>
            </tr>
          </thead>
          <tbody>
            {lines.map((l, i) => (
              <tr key={i}>
                <th scope="row">{l.sips}</th>
                <td>{t.moods[l.face]}{l.face !== l.mood && <small> {w.bluff}</small>}</td>
                <td>{l.cat ? t.moods[l.cat] : w.none}</td>
                {MOODS.map((m, j) => (
                  <td key={m} className={m === l.mood ? 'num odds true' : 'num odds'}>
                    {pct(l.odds[j]!)}{m === l.mood && <span className="unseen"> {w.trueMood}</span>}
                    <i style={{ inlineSize: `${100 * l.odds[j]!}%` }} />
                  </td>
                ))}
                <td>{t[l.pressed]}</td>
                <td>{l.sips === 0 ? w.none : <>{t[l.suited]}{l.pressed !== l.suited && <small> {w.differs}</small>}</>}</td>
                <td className="num">{coins(l.ask)}</td>
                <td className="num">{l.floor[0] === l.floor[1] ? coins(l.floor[0]) : fill(w.range, { low: coins(l.floor[0]), high: coins(l.floor[1]) })}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="pair">
        <div>
          <h3>{w.funnel}</h3>
          <p>{w.funnelNote}</p>
          <Funnel ledger={ledger} />
        </div>
        <div>
          <h3>{w.faces}</h3>
          <p>{w.facesNote}</p>
          <table className="matrix">
            <thead>
              <tr><td /><th scope="colgroup" colSpan={4}>{w.faceShowed}</th></tr>
              <tr><th scope="col">{w.sheWas}</th>{MOODS.map((m) => <th scope="col" key={m} className="num">{t.moods[m]}</th>)}</tr>
            </thead>
            <tbody>
              {MOODS.map((m, i) => (
                <tr key={m}><th scope="row">{t.moods[m]}</th>{MOODS.map((f, j) => <td key={f} className={i === j ? 'num honest' : 'num'}>{faces[i]![j]}</td>)}</tr>
              ))}
            </tbody>
          </table>
          <p className="verdict">
            {fill(w.verdict, { bluffed, seen, share: seen ? pct(bluffed / seen) : w.none })}{' '}
            {fill(w.verdictRange, { seen, low: pct(low), high: pct(high) })}
          </p>
        </div>
      </div>
    </section>
  );
}
