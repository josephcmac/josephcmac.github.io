import { expect, test, vi } from 'vitest';
import { bazaarDay, duelLink, readDuel, seedFrom } from './daily.ts';
import { capitals, money } from './i18n.ts';
test('the day turns at midnight in Istanbul', () => {
  expect(bazaarDay(new Date('2026-12-24T20:59:00Z'))).toBe('2026-12-24');
  expect(bazaarDay(new Date('2026-12-24T21:00:00Z'))).toBe('2026-12-25');
});
test('a duel link survives the trip, and a bad one is refused', () => {
  vi.stubGlobal('location', { origin: 'https://terazideki-kedi.example', pathname: '/' });
  const duel = { piece: 'woven', seed: 4294967295, firstOfTheDay: true, price: 2530 };
  const link = duelLink(duel);
  expect(link).toBe('https://terazideki-kedi.example/#duel=woven.1z141z3.1.2530');
  expect(readDuel(new URL(link).hash, ['woven'])).toEqual(duel);
  for (const bad of ['', '#duel=woven', '#duel=gold.1.1.1', '#duel=woven.1.2.1', '#duel=woven.1.1.<b>']) expect(readDuel(bad, ['woven'])).toBeNull();
});
test('Turkish capitals and numbers', () => {
  expect(capitals('kedi', 'tr')).toBe('KEDİ'); expect('kedi'.toUpperCase()).toBe('KEDI');
  expect(money(3500, 'tr')).toBe('3.500'); expect(money(3500, 'en-GB')).toBe('3,500'); expect(seedFrom('a')).toBe(0xe40c292c);
});
test('every word is a string, and the stage can letter the Turkish ones', async () => {
  const { fill, logoRows, messages, plural, shoutRows, TURKISH } = await import('./i18n.ts');
  const { logoLetterable, shoutLayer } = await import('../stage/screens.ts');
  expect(fill(messages.en.herPriceIs, { price: money(3500, 'en-GB') })).toBe('Her price: 3,500 akçe');
  expect([plural(messages.en.sipsLeft, 1, 'en'), plural(messages.en.sipsLeft, 6, 'en')]).toEqual(['1 sip left', '6 sips left']);
  expect(logoRows()).toEqual(['TERAZİDEKİ', 'KEDİ']); expect(logoLetterable(logoRows())).toBe(true);
  expect(shoutRows('hayirli-olsun')).toEqual(['HAYIRLI', 'OLSUN!']);
  for (const line of Object.keys(TURKISH.shouts) as (keyof typeof TURKISH.shouts)[]) {
    expect(shoutLayer(line, shoutRows(line))!.px.some((c) => c >= 0)).toBe(true);
    expect(messages.en.shouts[line]).not.toBe('');
  }
  // A word with a letter that has no drawing is not lettered: the page shows it as text.
  expect(shoutLayer('insaf', ['QUOI!'])).toBeNull();
});
