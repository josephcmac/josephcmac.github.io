/** The nine translations: their pages have all the parts of the English one, and whole haggles in Chrome show the words, the
 *  numbers and the pictures of the same haggles in the engine. Some letters are wider or higher than those of English, so
 *  every step also looks for what is cut off or sticks out. */
import { readFileSync } from 'node:fs';
import { describe, expect, test } from 'vitest';
import { messages } from '../src/app/i18n.ts';
import { FIRST_SEED, tip } from '../src/app/tips.ts';
import { awake, file, folder, inOrder, it, outOfPlace, player, settled, type Locale } from './player.ts';

const locales = Object.keys(messages) as Locale[], others = locales.filter((locale) => locale !== 'en-GB');
const read = (name: string): string => readFileSync(new URL(name, folder), 'utf8');

describe.concurrent.each(others)('%s', { timeout: 110_000 }, (locale) => {
  const { t, haggle, readLedger } = player(locale), language = locale.slice(0, 2);

  it('the first haggle on a phone, with the number keys and as the tips say, and its ledger', async ({ visit }) => {
    const page = await visit({ locale, width: 360, height: 664, dpr: 3 });
    expect(await page.evaluate(() => { const { lang, dir } = document.documentElement; return [lang, dir, document.querySelector('.title, h1')!.textContent]; })).toEqual([locale, ['he', 'ar'].includes(language) ? 'rtl' : '', expect.stringContaining('Terazideki Kedi')]);
    const ledger = await haggle(page, FIRST_SEED, (h, past) => tip(h, past).move, true);
    expect(ledger.end.result).toEqual({ kind: 'deal', price: 2550 });
    await readLedger(page, ledger);
    // Nobody waits for the words or the letters of another language.
    const loaded = await page.evaluate(() => performance.getEntriesByType('resource').map(({ name }) => new URL(name).pathname.split('/the-cat-on-the-scales/')[1] ?? ''));
    const letters = { he: 'handjet-hebrew', ar: 'handjet-arabic', zh: 'fusion-pixel', ja: 'dotgothic16' }[language], families = letters ? [letters, 'jersey'] : ['jersey'];
    expect(loaded.filter((name) => name.startsWith('words.'))).toEqual([`words.${language}.js`]);
    expect(loaded.filter((name) => name.startsWith('fonts.'))).toEqual(['fonts.css', ...(letters ? [`fonts.${language}.css`] : [])]);
    expect([...new Set(loaded.filter((name) => name.startsWith('fonts/')).map((name) => families.find((family) => name.startsWith(`fonts/${family}`)) ?? name))].sort()).toEqual(families);
  });

  it('a haggle on a desk, with the Tab key and the space bar, from an insult to the door, and its ledger', async ({ visit }) => {
    const page = await visit({ locale, width: 1360, height: 768, seed: 15 });
    const ledger = await haggle(page, 15, (h) => (h.sips === 7 ? { verb: 'offer', amount: 2000 }
      : h.sips === 0 ? { verb: 'refuse' }
      : h.notes[h.claim] === 'stretched' && !h.called.includes(h.claim) ? { verb: 'renegotiate' } : { verb: 'inspect' }), false);
    expect(ledger.end.result).toEqual({ kind: 'no-deal' });
    await readLedger(page, ledger, [1360]);
  });

  it('after “Sit down” the whole stage is in the window, also with the second tip, and nothing lies on something else, also with colours of the system', async ({ visit }) => {
    for (const [width, height, dpr, forced] of [[1440, 789, 2, false], [1366, 572, 1, true], [768, 954, 2, false], [390, 664, 3, true], [844, 390, 3, true]] as const) {
      const page = await visit({ locale, width, height, dpr, forced }), whole = () => page.waitForFunction(() => {
        const { top, bottom } = document.querySelector('.stage')!.getBoundingClientRect();
        return top > -1 && bottom < innerHeight + 1 && document.querySelector('.tip');
      });
      await page.evaluate(() => scrollBy(0, document.querySelector('.controls')!.getBoundingClientRect().bottom + 8 - innerHeight));
      await page.locator('.controls button').click(); await whole(); await inOrder(page);
      await page.keyboard.press('Digit2'); await settled(page); await whole(); await inOrder(page);
      await page.keyboard.press('Digit1'); await awake(page); expect(await outOfPlace(page)).toEqual([]);
      await page.close();
    }
  });

  it('with letters up to twice as large, nothing is cut off, sticks out or lies on something else, from the door to the ledger', async ({ visit }) => {
    // Twice as large, the longest words of some languages are wider than the whole column.
    for (const [width, height, font, seed] of [[1360, 768, 24], [360, 664, 24], [320, 640, 32, 15], [844, 390, 24, 15]] as const) {
      const page = await visit({ locale, width, height, font, ...(seed && { seed }) });
      const whole = async () => { await inOrder(page, font > 24 ? '.box, .tip, .claims, .ledger' : 'none'); expect(await outOfPlace(page)).toEqual([]); };
      await whole(); await page.locator('.controls button').click(); await settled(page); await whole();
      await page.keyboard.press('Digit1'); await whole();
      for (const key of ['Home', 'Enter', 'Digit4']) await page.keyboard.press(key);
      await settled(page); await whole();
      while (!(await page.locator('.ledger').count())) { await awake(page); await page.locator('.controls :is(.inspect, .refuse)').last().click(); await page.keyboard.press('Digit4'); await settled(page); await whole(); }
      await page.close();
    }
  });

  test('its page has the parts, the links and the numbers of the English page, and calls the buttons and the moods what the game calls them', () => {
    const [english, own] = [read('index.html'), read(file(locale))];
    /** Every element, with what leads somewhere or gives it a name, but without what differs between languages. */
    const shape = (page: string) => [...page.matchAll(/<(\/?[a-z][a-z0-9]*)([^>]*)>/g)].map(([, tag, rest]) => [tag, ...[...rest!.matchAll(/ (?:class|id|href|src|hreflang|value|role|rel|for|type)="[^"]*"/g)].map(([part]) => part.replace(/\?[^#"]*|index(\.[a-z]{2})?\.html|(?<=words)\.[a-z]{2}/g, ''))].join('')).filter((part) => !/^(\/?span$|link .*\/?fonts\.[a-z]{2}\.css)/.test(part));
    expect(shape(own)).toEqual(shape(english));
    // “3D” is a word: Hebrew and Arabic write it without a digit.
    const numbers = (page: string) => [...page.slice(page.indexOf('<main')).replaceAll('&#8239;', '').replace(/<[^>]*>|&\w+;|3D/g, ' ').matchAll(/\d[\d.,]*/g)].map(([n]) => n.replace(/[.,]/g, '')).sort();
    expect(numbers(own)).toEqual(numbers(english));
    const rules = own.slice(own.indexOf('id="rules"'), own.indexOf('id="making"'));
    expect([...rules.matchAll(/<li><strong>([^<]*)<\/strong>/g)].map(([, name]) => name)).toEqual([t.offer, t.refuse, t.renegotiate, t.inspect]);
    for (const mood of Object.values(t.moodWords)) expect(rules).toContain(mood);
    // Every version is known to the search engines, and to the menu that changes the language.
    for (const other of locales) expect(own).toContain(`hreflang="${other}" href="https://josephcmac.github.io/portfolio/the-cat-on-the-scales/${other === 'en-GB' ? '' : file(other)}"`);
  });
});
