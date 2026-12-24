/**
 * Amounts, rates and dates as text, as in `Rainproof/File/Text.lean`.
 *
 * The interface never holds an amount as a number. It sends what the user typed and shows what comes back. The text here
 * is neutral (`-400.01`, `2027-05-01`). The interface adds the currency sign and the words, in the visitor's language.
 */

import { type Day, dateOf, dayOf, isReal } from "./calendar.ts";
import { type Rational, floor, ratio, times, whole } from "./rational.ts";

const withoutDecimals = "BIF CLP DJF GNF ISK JPY KMF KRW PYG RWF UGX VND VUV XAF XOF XPF";
const withThreeDecimals = "BHD IQD JOD KWD LYD OMR TND";
const withTwoDecimals =
  "AED AFN ALL AMD AOA ARS AUD AWG AZN BAM BBD BDT BMD BND BOB BRL BSD BTN BWP BYN BZD CAD CDF " +
  "CHF CNY COP CRC CUP CVE CZK DKK DOP DZD EGP ERN ETB EUR FJD FKP GBP GEL GHS GIP GMD GTQ GYD " +
  "HKD HNL HTG HUF IDR ILS INR IRR JMD KES KGS KHR KPW KYD KZT LAK LBP LKR LRD LSL MAD MDL MGA " +
  "MKD MMK MNT MOP MRU MUR MVR MWK MXN MYR MZN NAD NGN NIO NOK NPR NZD PAB PEN PGK PHP PKR PLN " +
  "QAR RON RSD RUB SAR SBD SCR SDG SEK SGD SHP SLE SOS SRD SSP STN SVC SYP SZL THB TJS TMT TOP " +
  "TRY TTD TWD TZS UAH USD UYU UZS VES WST XCD XCG YER ZAR ZMW ZWG";

const decimals = new Map<string, number>([
  ...withoutDecimals.split(" ").map((c) => [c, 0] as const),
  ...withThreeDecimals.split(" ").map((c) => [c, 3] as const),
  ...withTwoDecimals.split(" ").map((c) => [c, 2] as const),
]);

/** How many decimals amounts in a currency have (ISO 4217), or `null` for a code that is not known. */
export const decimalsOf = (currency: string): number | null => decimals.get(currency) ?? null;

export const tenTo = (n: number): bigint => 10n ** BigInt(n);

/** The text without the spaces at both ends. */
const trimmed = (text: string): string => text.replace(/^[ \t\r\n]+/, "").replace(/[ \t\r\n]+$/, "");

/** Reads the whole part and at most `places` decimals, as a number of the smallest unit. */
function readAmount(places: number, text: string): bigint | null {
  const parts = /^([0-9]{1,13})(?:\.([0-9]+))?$/.exec(text);
  if (!parts) return null;
  const [, units = "", part = ""] = parts;
  return part.length > places ? null : BigInt(units + part.padEnd(places, "0"));
}

/** Reads an amount that is not negative, such as `1100` or `1100.5`, exactly. Anything else is refused, thousands
 * separators included, because `1,100` means different things in different countries. */
export const parseAmount = (places: number, text: string): bigint | null => readAmount(places, trimmed(text));

/** Reads an amount that may be negative, such as `-400.01`. */
export function parseSigned(places: number, text: string): bigint | null {
  const clean = trimmed(text);
  const amount = readAmount(places, clean.startsWith("-") ? clean.slice(1) : clean);
  return amount !== null && clean.startsWith("-") ? -amount : amount;
}

/** Reads a rate that is not negative, such as `1.0690` or `1069/1000`, as an exact fraction. */
export function parseRate(text: string): Rational | null {
  const clean = trimmed(text);
  const decimal = readAmount(12, clean);
  if (decimal !== null) return ratio(decimal, tenTo(12));
  const parts = /^([0-9]{1,40})\/([0-9]{1,40})$/.exec(clean);
  if (!parts || BigInt(parts[2]!) === 0n) return null;
  return ratio(BigInt(parts[1]!), BigInt(parts[2]!));
}

/** Reads a percentage, such as `12` or `2.75`, as an exact fraction. */
export function parsePercent(text: string): Rational | null {
  const rate = parseRate(text);
  return rate && ratio(rate.num, rate.den * 100n);
}

/** Writes an amount with all its decimals: `-400.01`. */
export function formatAmount(places: number, amount: bigint): string {
  const digits = String(amount < 0n ? -amount : amount).padStart(places + 1, "0");
  const units = digits.slice(0, digits.length - places);
  return (amount < 0n ? "-" : "") + (places === 0 ? units : `${units}.${digits.slice(digits.length - places)}`);
}

/** Writes an exact fraction as `3/4`, or as `1` when it is whole. */
export const formatRational = (q: Rational): string => (q.den === 1n ? String(q.num) : `${q.num}/${q.den}`);

/** Writes a rate that is not negative, with as few decimals as it needs, or as a fraction if no decimals are enough:
 * `1.069`, `1/3`. */
export function formatRate(q: Rational): string {
  for (let places = 0; places <= 12; places += 1) {
    if (tenTo(places) % q.den !== 0n) continue;
    const text = formatAmount(places, q.num * (tenTo(places) / q.den));
    // A number that is too long to be read back is written as a fraction.
    return parseRate(text) ? text : `${q.num}/${q.den}`;
  }
  return `${q.num}/${q.den}`;
}

/** Writes a share as a percentage: `2.75`. */
export const formatPercent = (q: Rational): string => formatRate(times(q, whole(100n)));

/** An exact number, or one that is rounded down. */
export type Amount = { amount: string; exact: boolean };

/** Writes an average in full if at most four more decimals are enough, and says whether it did. If not, it is rounded
 * down. */
export function formatAverage(places: number, q: Rational): Amount {
  for (let more = 0; more < 5; more += 1) {
    if (tenTo(more) % q.den === 0n) {
      return { amount: formatAmount(places + more, q.num * (tenTo(more) / q.den)), exact: true };
    }
  }
  return { amount: formatAmount(places, floor(q)), exact: false };
}

const inRange = (year: number): boolean => 1900 <= year && year <= 2199;

/** Reads a date such as `2027-05-01`. Dates that do not exist are refused, and so are those before 1900 or after
 * 2199. */
export function parseDay(text: string): Day | null {
  const parts = /^([0-9]{4})-([0-9]{2})-([0-9]{2})$/.exec(text);
  if (!parts) return null;
  const date = { year: Number(parts[1]), month: Number(parts[2]), day: Number(parts[3]) };
  return inRange(date.year) && 1 <= date.month && date.month <= 12 && isReal(date) ? dayOf(date) : null;
}

/** An amount below ten million million, in a currency with this many decimals. */
export const fitsAmount = (places: number, amount: bigint): boolean => amount < tenTo(13 + places);

/** A rate that is not negative, with at most 40 digits above and below the line. */
export const fitsRate = (q: Rational): boolean => q.num >= 0n && q.num < tenTo(40) && q.den < tenTo(40);

/** A day between 1900 and 2199. */
export const fitsDay = (day: Day): boolean => inRange(dateOf(day).year);

/** What one unit of home money buys, in main units as banks and newspapers write it, as the engine counts it: in the
 * smallest units of both. */
export const inSmallest = (home: number, foreign: number, units: Rational): Rational =>
  ratio(units.num * tenTo(foreign), units.den * tenTo(home));
