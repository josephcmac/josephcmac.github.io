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
