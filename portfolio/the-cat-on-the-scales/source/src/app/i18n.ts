/**
 * What the program does with words. The words themselves are in `src/words/`, one file for each language. No picture has
 * a word fixed inside it: the painters in `src/stage/` draw art only, and the logo and the shouts are lettered from
 * strings onto a layer of their own.
 */
import ar from '../words/ar.ts';
import de from '../words/de.ts';
import en from '../words/en.ts';
import es from '../words/es.ts';
import fr from '../words/fr.ts';
import he from '../words/he.ts';
import it from '../words/it.ts';
import ja from '../words/ja.ts';
import pt from '../words/pt.ts';
import zh from '../words/zh.ts';

/** The logo and the four shouts stay Turkish on every page. */
export const TURKISH = {
  logo: ['Terazideki', 'Kedi'],
  shouts: { 'yok-artik': 'Yok artık!', insaf: 'İnsaf!', 'son-fiyat': 'Son fiyat!', 'hayirli-olsun': 'Hayırlı olsun!' },
} as const;
export type ShoutLine = keyof typeof TURKISH.shouts;

/** The forms of a text for a count. Which ones a language needs is up to its grammar. */
export type Forms = { readonly [form in Intl.LDMLPluralRule]?: string } & { readonly other: string };
export type Messages = Omit<typeof en, 'sipsLeft' | 'tea'> & Record<'sipsLeft' | 'tea', Forms>;
/** For the tests, by the language of the page. The program gets the words of its page from `src/ui/words.ts`, so app.js has
 *  no sentence in it. */
export const messages: Readonly<Record<'en-GB' | 'pt-PT' | 'fr-FR' | 'es-ES' | 'it-IT' | 'de-DE' | 'he-IL' | 'ar' | 'zh-CN' | 'ja-JP', Messages>> = {
  'en-GB': en, 'pt-PT': pt, 'fr-FR': fr, 'es-ES': es, 'it-IT': it, 'de-DE': de, 'he-IL': he, ar, 'zh-CN': zh, 'ja-JP': ja,
};

/** Puts values into the braces of a string: fill('{n} sips left', { n: 3 }). */
export const fill = (text: string, values: Readonly<Record<string, string | number>>): string =>
  text.replace(/\{(\w+)\}/g, (whole, key: string) => String(values[key] ?? whole));

/** Picks the form for a count. English has two forms, and Arabic has six. */
export const plural = (forms: Forms, n: number, locale: string): string =>
  fill(forms[new Intl.PluralRules(locale).select(n)] ?? forms.other, { n });

/** What stands between two sentences. The full stop of Chinese and Japanese has this space in itself. */
export const between = ({ stop }: Messages): string => (stop === '.' ? ' ' : '');

/** Turkish has two letters I. 'kedi'.toUpperCase() gives KEDI; this gives KEDİ. */
export const capitals = (text: string, locale: string): string => text.toLocaleUpperCase(locale);
/** A number as the pages of the site write it: also in Arabic with the digits 0 to 9, which the pixel fonts have. */
export const money = (n: number, locale: string): string => new Intl.NumberFormat(`${locale}-u-nu-latn`).format(n);

/** The words of a shout as the tiles spell them: one row of capitals for each word. */
export const shoutRows = (line: ShoutLine): string[] => capitals(TURKISH.shouts[line], 'tr').split(' ');
export const logoRows = (): [string, string] => [capitals(TURKISH.logo[0], 'tr'), capitals(TURKISH.logo[1], 'tr')];
