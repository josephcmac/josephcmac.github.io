/**
 * The European Central Bank's reference rates, as in `App/Reference.lean`.
 *
 * The page carries the rates of one day, those of `data/ecb-rates.xml` of the original. It may not ask the bank for new
 * ones. A rate is only a suggestion: the user puts it into the plan with a click, and sees its source and date.
 */

import { type Rational, floor, one, over, plus, ratio, times, whole } from "./rational.ts";
import { formatRate, parseRate, tenTo } from "./text.ts";

/** The day of the rates. */
const day = "2026-12-22";

/** Units of each currency for one euro on that day, in the bank's order. */
const table =
  "USD 1.0690, JPY 172.84, CZK 24.435, DKK 7.4757, GBP 0.83609, HUF 366.55, PLN 4.4338, RON 5.3490, " +
  "SEK 11.2555, CHF 0.9247, ISK 136.00, NOK 10.6090, TRY 55.0132, AUD 1.6458, BRL 6.0686, CAD 1.5345, " +
  "CNY 7.1692, HKD 8.3749, IDR 19702.15, ILS 3.5820, INR 99.1975, KRW 1431.26, MXN 21.4137, MYR 4.4636, " +
  "NZD 1.9870, PHP 68.657, SGD 1.3909, THB 36.448, ZAR 19.0987";

const forOneEuro = new Map<string, Rational>([
  ["EUR", one],
  ...table.split(", ").map((entry) => {
    const [currency = "", rate = ""] = entry.split(" ");
    return [currency, parseRate(rate)!] as const;
  }),
]);

/** A number rounded to six digits that count, like the longest of the bank's own. */
function sixDigits(q: Rational): Rational {
  let places = 0;
  while (places < 12 && q.num * tenTo(places) < 100_000n * q.den) places += 1;
  const scale = tenTo(places);
  return ratio(floor(plus(times(q, whole(scale)), ratio(1n, 2n))), scale);
}

/** The answer to `rates`: what one unit of `home` buys of each other currency. The bank gives that for the euro. For
 * another home currency it is worked out from two of its rates and rounded. A currency that the bank does not give has
 * no rates. */
export function ratesAnswer(home: string) {
  const base = forOneEuro.get(home);
  const others = base === undefined ? [] : [...forOneEuro].filter(([currency]) => currency !== home);
  return {
    day,
    source: "European Central Bank, reference rates",
    rates: others.map(([currency, rate]) => ({
      currency,
      units: formatRate(home === "EUR" ? rate : sixDigits(over(rate, base!))),
    })),
  };
}
