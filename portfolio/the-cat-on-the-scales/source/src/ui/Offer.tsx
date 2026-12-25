import { useEffect, useRef, useState } from 'react';
import { fill } from '../app/i18n.ts';
import { INSULT, tidy } from '../engine/haggle.ts';
import { coins, t } from './words.ts';

/** The slider of an offer, from half her price, or from your best offer if that is higher, up to her price. */
export function OfferPanel({ ask, offered, start, onOffer, onBack }: { ask: number; offered: number; start: number; onOffer(amount: number): void; onBack(): void }) {
  const least = Math.max(offered, tidy(ask / 2)), line = tidy(ask * INSULT);
  const [amount, setAmount] = useState(Math.max(least, start));
  const slider = useRef<HTMLInputElement>(null);
  useEffect(() => slider.current!.focus(), []);
  const move = (by: number) => setAmount(Math.min(ask, Math.max(least, amount + by)));
  return (
    <form className="offering" onSubmit={(e) => { e.preventDefault(); onOffer(amount); }}>
      <p className="note" id="offer-note">
        {amount < line ? <strong>{fill(t.insultNow, { amount: coins(amount) })}</strong> : least < line && fill(t.insultLine, { amount: coins(line) })}{' '}{t.offerRule}
      </p>
      <button type="button" className="step" aria-label={t.less} onClick={() => move(-10)}>−</button>
      {/* Enter on the slider sends the offer. Chrome does this by itself, but Firefox does not. */}
      <input ref={slider} type="range" min={least} max={ask} step={10} value={amount} onChange={(e) => setAmount(Number(e.target.value))}
        onKeyDown={(e) => { if (e.key === 'Enter' && !e.repeat) { e.preventDefault(); onOffer(amount); } }}
        aria-label={t.yourOffer} aria-valuetext={`${coins(amount)} ${t.akce}`} aria-describedby="offer-note"
        style={{ '--insult': `${(100 * Math.max(0, line - least)) / Math.max(1, ask - least)}%` } as React.CSSProperties} />
      <button type="button" className="step" aria-label={t.more} onClick={() => move(10)}>+</button>
      <button type="button" className="big back" onClick={onBack}>{t.back}</button>
      <button type="submit" className="big offer">{fill(amount >= ask ? t.takeIt : t.offerThis, { amount: coins(amount), price: coins(ask) })}</button>
    </form>
  );
}
