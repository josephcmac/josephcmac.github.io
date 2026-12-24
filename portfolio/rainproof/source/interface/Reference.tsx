import { useEffect, useState } from "react";
import { type Reference, rates } from "./api";
import type { Quote } from "./plan";
import { decimal, fill, longDay, text } from "./text";

/** The European Central Bank's rates that the page carries, for a home currency, once the plan needs any. */
export function useReference(home: string, needed: boolean): Reference | null {
  const [found, setFound] = useState<Reference | null>(null);
  useEffect(() => {
    let left = false;
    setFound(null);
    if (needed) {
      void rates(home).then((r) => {
        if (!left && r.ok) setFound(r.answer);
      });
    }
    return () => {
      left = true;
    };
  }, [home, needed]);
  return found;
}

/** Offers the bank's rate for one currency. The plan changes only when the user takes it. */
export function ReferenceRate({
  quote,
  found,
  onUse,
}: {
  quote: Quote;
  found: Reference | null;
  onUse: (fields: Partial<Quote>) => void;
}) {
  const rate = found?.rates.find((r) => r.currency === quote.currency);
  if (!found || !rate) return null;
  const day = longDay(found.day);
  const used =
    quote.units === rate.units && quote.source === found.source && quote.sourceDay === found.day;
  if (used) return <small>{fill(text.forms.referenceUsed, { day })}</small>;
  return (
    <div className="buttons">
      <button
        type="button"
        className="small"
        onClick={() => onUse({ units: rate.units, source: found.source, sourceDay: found.day })}
      >
        {fill(text.forms.reference, { units: decimal(rate.units), day })}
      </button>
    </div>
  );
}
