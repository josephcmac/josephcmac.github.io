import { between, fill, type Messages } from '../app/i18n.ts';
import { teller } from '../app/tell.ts';

declare global { var catWords: Messages | undefined }

/** The words of this page. A script of its own, words.<language>.js, has put them here before app.js runs. */
export const t: Messages = globalThis.catWords!;
export const locale = document.documentElement.lang;
export const say = teller(t, locale);
export const coins = say.coins;
/** What stands between two sentences. */
export const gap = between(t);
export const percent = (share: number): string => fill(t.percent, { n: Math.round(100 * share) });
