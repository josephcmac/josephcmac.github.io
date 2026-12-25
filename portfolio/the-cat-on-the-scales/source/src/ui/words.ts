import { fill, money, type Messages } from '../app/i18n.ts';

declare global { var catWords: Messages | undefined }

/** The words of this page. A script of its own, words.<language>.js, has put them here before app.js runs. */
export const t: Messages = globalThis.catWords!;
export const locale = document.documentElement.lang;
export const coins = (n: number): string => money(n, locale);
export const percent = (share: number): string => fill(t.percent, { n: Math.round(100 * share) });
