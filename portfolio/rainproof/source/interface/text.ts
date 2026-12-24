import english from "./text.en.json";
import french from "./text.fr.json";
import portuguese from "./text.pt.json";
import spanish from "./text.es.json";
import italian from "./text.it.json";
import german from "./text.de.json";
import hebrew from "./text.he.json";
import arabic from "./text.ar.json";
import chinese from "./text.zh.json";
import japanese from "./text.ja.json";
import { decimalSign, grouped, moneyIn, moneyParts, percentSuffix, typedDecimalIn } from "./numbers.ts";
import { shareOf } from "./scale.ts";

type Words = typeof english;
/** Each translation has to have every key of the English words, or this does not compile. */
const all = {
  "en-GB": english,
  "pt-PT": portuguese,
  "fr-FR": french,
  "es-ES": spanish,
  "it-IT": italian,
  "de-DE": german,
  "he-IL": hebrew,
  ar: arabic,
  "zh-CN": chinese,
  "ja-JP": japanese,
} satisfies Record<string, Words>;

/** The language of the page. Anything that is not one of the languages above is English. */
export const locale: keyof typeof all = (() => {
  const asked = typeof document === "undefined" ? "" : document.documentElement.lang;
  return Object.hasOwn(all, asked) ? (asked as keyof typeof all) : "en-GB";
})();
export const language = locale.slice(0, 2) as "en" | "pt" | "fr" | "es" | "it" | "de" | "he" | "ar" | "zh" | "ja";

export const text: Words = all[locale];

/** Fills the gaps in a sentence: `{day}` becomes the value of `day`. */
export function fill(sentence: string, values: Record<string, string | number>): string {
  return sentence.replace(/\{(\w+)\}/g, (gap, name: string) => String(values[name] ?? gap));
}

/** A chance such as `1/4`, or a word if it is no chance at all or a certainty. */
export const chanceText = (chance: string): string =>
  chance === "0" ? text.checks.never : chance === "1" ? text.checks.certain : chance;

/** A chance such as `1/4` with its share and the fraction itself: `25% (1/4)`, `under 0.1% (1/5000)`. */
export function shareText(chance: string): string {
  if (chance === "0") return text.checks.never;
  if (chance === "1") return text.checks.certain;
  const { percent, side } = shareOf(chance);
  const shown = percentText(percent);
  return fill(text.checks.share, {
    percent: side ? fill(text.checks[side], { percent: shown }) : shown,
    chance,
  });
}

/** The words for a key that is only known when the program runs. */
export const word = (words: Record<string, string>, name: string): string => words[name] ?? name;

/** The currencies for which the European Central Bank publishes a rate, and the euro. */
export const currencies = (
  "EUR USD GBP CHF AUD BRL CAD CNY CZK DKK HKD HUF IDR ILS INR ISK JPY KRW MXN MYR NOK NZD " +
  "PHP PLN RON SEK SGD THB TRY ZAR"
).split(" ");

const names = new Intl.DisplayNames(locale, { type: "currency" });
export const currencyName = (code: string): string => `${code}${text.punctuation.list}${names.of(code) ?? code}`;

/** Where the sign of a currency goes, and what it is, such as `€` or `US$`. */
export const signOf = (currency: string): { sign: string; after: boolean } => {
  const { before, after } = moneyParts(locale, currency);
  return after ? { sign: after.trim(), after: true } : { sign: before.trim(), after: false };
};

/** A decimal number, such as a rate or hours, as the language writes it: `4.25` or `4,25`. */
export const decimal = (number: string): string => number.replace(".", decimalSign(locale));

/** What a visitor types in a number field, as the document holds it. In languages with a decimal comma, such as
 * Portuguese and French, the decimal sign may be a comma. In the others a comma stays, and is then a mistake that is
 * explained. */
export const typedDecimal = (typed: string): string => typedDecimalIn(typed, locale);

/** A number of a document in a field that shows it: with a comma where the language has one. */
export const shownDecimal = (value: string): string => (decimalSign(locale) === "," ? value.replaceAll(".", ",") : value);

/** A percentage such as `33.3` or `≈33.3`, with the percent sign of the language. */
export const percentText = (number: string): string => `${decimal(number)}${percentSuffix(locale)}`;

/** A whole number, or one of any length as text, with its digits in groups. */
export const wholeNumber = (n: number | string): string => grouped(locale, String(n));

/** Adds the currency sign and thousands separators to an amount such as `-3241.34`. It only
 * rearranges characters: amounts are never numbers in the browser. */
export const money = (amount: string, currency: string): string => moneyIn(locale, amount, currency);

/** An amount with a sign before it. If the amount is isolated from the words around it, the sign goes with it. */
export const signed = (sign: string, amount: string): string =>
  amount.startsWith("\u2066") ? `\u2066${sign}${amount.slice(1)}` : `${sign}${amount}`;

/** An amount as the user typed it, or dots while it is not one yet. */
export const typedMoney = (amount: unknown, currency: string): string =>
  typeof amount === "string" && /^-?\d+(\.\d+)?$/.test(amount) ? money(amount, currency) : "…";

const long = new Intl.DateTimeFormat(locale, { dateStyle: "long", timeZone: "UTC" });
const short = new Intl.DateTimeFormat(locale, { day: "numeric", month: "short", timeZone: "UTC" });

const written = (format: Intl.DateTimeFormat, day: string): string => {
  const date = new Date(`${day}T00:00:00Z`);
  return Number.isNaN(date.getTime()) ? "…" : format.format(date);
};

/** Writes `2027-05-01` as `1 May 2027`. */
export const longDay = (day: string): string => written(long, day);

/** Writes `2027-05-01` as `1 May`. */
export const shortDay = (day: string): string => written(short, day);

/** Joins what happens along a branch: `A steady job, then The client pays`. */
export const trailText = (trail: string[]): string => trail.join(text.punctuation.then);

export const listText = (entries: string[]): string => entries.join(text.punctuation.list);

const pad = (n: number, width: number) => String(n).padStart(width, "0");

/** The user's date, some years from now if asked. */
export function today(yearsOn = 0): string {
  const now = new Date();
  return `${pad(now.getFullYear() + yearsOn, 4)}-${pad(now.getMonth() + 1, 2)}-${pad(
    Math.min(now.getDate(), yearsOn && now.getMonth() === 1 ? 28 : 31),
    2,
  )}`;
}
