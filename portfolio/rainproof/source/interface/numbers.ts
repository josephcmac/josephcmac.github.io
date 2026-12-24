/** How a language writes numbers. The separators and the place of the currency sign are learnt from `Intl`, but an
 * amount is only ever rearranged as text: it never becomes a number. */

const part = (parts: Intl.NumberFormatPart[], type: Intl.NumberFormatPartTypes): string | undefined =>
  parts.find((p) => p.type === type)?.value;

type Shape = { decimal: string; group: string; fewest: number; percent: string };
const shapes = new Map<string, Shape>();

function shapeOf(locale: string): Shape {
  let shape = shapes.get(locale);
  if (!shape) {
    const format = new Intl.NumberFormat(locale);
    const long = format.formatToParts(1234567.5);
    // Some languages do not group four digits: European Portuguese writes 1234 but 12 345.
    const fewest = part(format.formatToParts(1000), "group") === undefined ? 5 : 4;
    const share = new Intl.NumberFormat(locale, { style: "percent" }).formatToParts(0.5);
    const digits = share.findLastIndex((p) => p.type === "integer");
    shape = {
      decimal: part(long, "decimal") ?? ".",
      group: part(long, "group") ?? ",",
      fewest,
      percent: share.slice(digits + 1).map((p) => p.value).join(""),
    };
    shapes.set(locale, shape);
  }
  return shape;
}

export const decimalSign = (locale: string): string => shapeOf(locale).decimal;
export const percentSuffix = (locale: string): string => shapeOf(locale).percent;

/** Groups the digits of a whole number, given as text. */
export function grouped(locale: string, whole: string): string {
  const { group, fewest } = shapeOf(locale);
  return whole.length < fewest ? whole : whole.replace(/\B(?=(\d{3})+$)/g, group);
}

const signs = new Map<string, { before: string; after: string }>();

/** What stands before and after the digits of an amount of a currency. */
export function moneyParts(locale: string, currency: string): { before: string; after: string } {
  const key = `${locale} ${currency}`;
  let found = signs.get(key);
  if (!found) {
    try {
      const parts = new Intl.NumberFormat(locale, { style: "currency", currency }).formatToParts(1);
      const first = parts.findIndex((p) => p.type === "integer");
      const last = parts.findLastIndex((p) => p.type === "integer" || p.type === "fraction");
      const join = (some: Intl.NumberFormatPart[]) => some.map((p) => p.value).join("");
      found = { before: join(parts.slice(0, first)), after: join(parts.slice(last + 1)) };
    } catch {
      // Not the code of a currency, as while a file is damaged.
      found = { before: `${currency}\u00a0`, after: "" };
    }
    signs.set(key, found);
  }
  return found;
}

/** `-3241.34` in euros is `−€3,241.34` in English and `−3241,34 €` in Portuguese. */
export function moneyIn(locale: string, amount: string, currency: string): string {
  const negative = amount.startsWith("-");
  const [whole = "", fraction] = (negative ? amount.slice(1) : amount).split(".");
  const { before, after } = moneyParts(locale, currency);
  const digits = `${grouped(locale, whole)}${fraction ? `${shapeOf(locale).decimal}${fraction}` : ""}`;
  const amountText = `${negative ? "−" : ""}${before}${digits}${after}`;
  // Among Hebrew or Arabic words, a minus sign would move to the wrong side of its number: the amount is isolated.
  return /^(he|ar)\b/.test(locale) ? `\u2066${amountText.replace(/[\u200e\u200f]/g, "")}\u2069` : amountText;
}

/** Digits in another script, and the minus sign of mathematics, become the ones the engine reads. */
const plain = (typed: string): string =>
  [...typed]
    .map((c) => {
      const code = c.codePointAt(0) ?? 0;
      const zero = [0x0660, 0x06f0, 0xff10].find((first) => code >= first && code <= first + 9);
      if (zero !== undefined) return String(code - zero);
      if (c === "\u2212") return "-";
      if (c === "\u066b") return ".";
      // Marks that only steer the direction of text are dropped.
      return ["\u061c", "\u200e", "\u200f"].includes(c) ? "" : c;
    })
    .join("")
    .trim();

/** A rate or another plain number as typed: a comma becomes a dot where the language has a decimal comma. */
export const typedDecimalIn = (typed: string, locale: string): string =>
  decimalSign(locale) === "," ? typed.replaceAll(",", ".") : typed;

const currencyWords = new Map<string, string[]>();

/** The ways a currency is written in a language, longest first: its symbols and its three-letter code. */
function signsOf(locale: string, currency: string): string[] {
  const key = `${locale} ${currency}`;
  let found = currencyWords.get(key);
  if (!found) {
    try {
      const words = new Set([currency]);
      for (const currencyDisplay of ["symbol", "narrowSymbol"] as const) {
        const parts = new Intl.NumberFormat(locale, { style: "currency", currency, currencyDisplay }).formatToParts(1);
        for (const p of parts) if (p.type === "currency") words.add(p.value);
      }
      found = [...words]
        .map((word) => plain(word).toLowerCase())
        .filter((word) => word !== "")
        .sort((a, b) => b.length - a.length);
    } catch {
      // A damaged code has no signs, so none is taken away and the amount is explained.
      found = [];
    }
    currencyWords.set(key, found);
  }
  return found;
}

/** Takes one sign of the currency off the start or the end of the text. */
function withoutSign(text: string, signs: string[]): string {
  for (const sign of signs) {
    if (text.slice(0, sign.length).toLowerCase() === sign) return text.slice(sign.length).trim();
    if (text.slice(text.length - sign.length).toLowerCase() === sign) {
      return text.slice(0, text.length - sign.length).trim();
    }
  }
  return text;
}

const escaped = (text: string): string => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** What a visitor typed as an amount of money in the currency, written the way the engine reads it: `1100.50`.
 * Only text is rearranged, and anything that is not clearly an amount is returned as it was typed, so the page can
 * explain it instead of taking it for another amount. */
export function typedAmount(typed: string, locale: string, currency: string): string {
  const decimal = plain(decimalSign(locale)) === "," ? "," : ".";
  const group = decimal === "." ? "," : ".";
  let body = plain(typed);
  let negative = false;
  if (body.startsWith("-")) {
    negative = true;
    body = body.slice(1).trim();
  }
  body = withoutSign(body, signsOf(locale, currency));
  if (body.startsWith("-")) {
    if (negative) return typed;
    negative = true;
    body = body.slice(1).trim();
  }
  const sign = negative ? "-" : "";

  // Thousands are separated by the other sign, a space, an apostrophe or the Arabic sign for it, always the same one.
  // No amount in thousands begins with a zero: 0.500 is a half and not five hundred, so it is left to be explained.
  const separator = /^[1-9]\d{0,2}(\D)\d{3}/.exec(body)?.[1];
  if (separator !== undefined && (separator === group || /^[\s'\u2019\u066c]$/.test(separator))) {
    if (!new RegExp(`^\\d{1,3}(?:${escaped(separator)}\\d{3})+(?:${escaped(decimal)}\\d*)?$`).test(body)) return typed;
    const at = body.indexOf(decimal);
    const whole = (at < 0 ? body : body.slice(0, at)).split(separator).join("");
    return `${sign}${whole}${at < 0 ? "" : `.${body.slice(at + 1)}`}`;
  }
  // In a language with a decimal comma, a comma or a dot with at most two decimals is the decimal sign.
  const comma = decimal === "," ? /^(\d+)[.,](\d{0,2})$/.exec(body) : null;
  if (comma) return `${sign}${comma[1]}.${comma[2]}`;
  if (/^\d+(\.\d+)?$/.test(body)) return `${sign}${body}`;
  return typed;
}
