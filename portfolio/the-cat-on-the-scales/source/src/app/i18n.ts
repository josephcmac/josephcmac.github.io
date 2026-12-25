/**
 * What the program does with words. The words themselves are in `src/words/`, one file for each language. No picture has
 * a word fixed inside it: the painters in `src/stage/` draw art only, and the logo and the shouts are lettered from
 * strings onto a layer of their own.
 */
import en from '../words/en.ts';

/** The logo and the four shouts stay Turkish on every page. */
export const TURKISH = {
  logo: ['Terazideki', 'Kedi'],
  shouts: { 'yok-artik': 'Yok artık!', insaf: 'İnsaf!', 'son-fiyat': 'Son fiyat!', 'hayirli-olsun': 'Hayırlı olsun!' },
} as const;
export type ShoutLine = keyof typeof TURKISH.shouts;

export type Messages = typeof en;
/** For the tests. The program gets the words of its page from `src/ui/words.ts`, so app.js has no sentence in it. */
export const messages = { en };

/** Puts values into the braces of a string: fill('{n} sips left', { n: 3 }). */
export const fill = (text: string, values: Readonly<Record<string, string | number>>): string =>
  text.replace(/\{(\w+)\}/g, (whole, key: string) => String(values[key] ?? whole));

/** Picks the form for a count. English has two forms, and Arabic has six. */
export const plural = (forms: { one: string; other: string }, n: number, locale: string): string =>
  fill(new Intl.PluralRules(locale).select(n) === 'one' ? forms.one : forms.other, { n });

/** Turkish has two letters I. 'kedi'.toUpperCase() gives KEDI; this gives KEDİ. */
export const capitals = (text: string, locale: string): string => text.toLocaleUpperCase(locale);
export const money = (n: number, locale: string): string => new Intl.NumberFormat(locale).format(n);

/** The words of a shout as the tiles spell them: one row of capitals for each word. */
export const shoutRows = (line: ShoutLine): string[] => capitals(TURKISH.shouts[line], 'tr').split(' ');
export const logoRows = (): [string, string] => [capitals(TURKISH.logo[0], 'tr'), capitals(TURKISH.logo[1], 'tr')];
