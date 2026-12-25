import { fill } from '../app/i18n.ts';
import { SUITS } from '../app/ledger.ts';
import type { Step } from '../app/tips.ts';
import { MOODS, type Move, type Visible } from '../engine/types.ts';
import { coins, t } from './words.ts';

const w = t.beside;

/** What you saw, what you pressed, how it landed, and her price after it. */
export interface Note extends Step { move: Move; after: Visible }

/** Beside the stage, in the style of the site: how to read her, and your own notes until the ledger has them. It never says
 *  how likely anything is. */
export function Beside({ notes, list }: { notes: readonly Note[] | null; list: number }) {
  return (
    <div className="beside">
      <section aria-labelledby="reading">
        <h3 id="reading">{w.reading}</h3>
        <table>
          <thead><tr><th scope="col">{w.mood}</th><th scope="col">{w.cat}</th><th scope="col">{w.button}</th></tr></thead>
          <tbody>{MOODS.map((m) => <tr key={m}><th scope="row">{t.moods[m]}</th><td>{t.catTells[m]}</td><td>{t[SUITS[m]]}</td></tr>)}</tbody>
        </table>
        <p>{w.bluff}</p>
      </section>
      {notes && <section aria-labelledby="so-far">
        <h3 id="so-far">{w.soFar}</h3>
        {notes.length === 0 ? <p>{w.nothing}</p> : (
          <ol className="notes">
            <li><span className="sum">{w.firstPrice}</span><span className="price">{coins(list)}</span></li>
            {notes.map(({ before, move, after }, i) => (
              <li key={i}>
                <span className="seen">{t.moods[before.face]}, {before.cat ? fill(w.catWas, { mood: t.moodWords[before.cat] }) : w.noCat}</span>
                <span className="sum">{t[move.verb]}{move.verb === 'offer' && ` ${coins(move.amount)}`}</span>
                <span className="price">{after.result?.kind === 'no-deal' ? t.noDealShort : coins(after.result?.price ?? after.ask)}</span>
              </li>
            ))}
          </ol>
        )}
      </section>}
    </div>
  );
}
