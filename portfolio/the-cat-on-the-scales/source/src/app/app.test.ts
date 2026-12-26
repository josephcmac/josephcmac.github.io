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
  const { 'en-GB': en, ...others } = messages;
  expect(fill(en.heard.stays, { price: money(3500, 'en-GB') })).toBe('Her price stays at 3,500 akçe.');
  expect([1, 6].map((n) => plural(en.sipsLeft, n, 'en-GB'))).toEqual(['1 sip left', '6 sips left']);
  expect([0, 1, 2, 3, 7].map((n) => plural(messages.ar.sipsLeft, n, 'ar'))).toEqual(['لم تبقَ أي رشفة', 'بقيت رشفة واحدة', 'بقيت رشفتان', 'بقيت 3 رشفات', 'بقيت 7 رشفات']);
  expect([0, 1, 2, 3, 7].map((n) => plural(messages['he-IL'].sipsLeft, n, 'he-IL'))).toEqual(['נותרו 0 לגימות', 'נותרה לגימה אחת', 'נותרו שתי לגימות', 'נותרו 3 לגימות', 'נותרו 7 לגימות']);
  expect(logoRows()).toEqual(['TERAZİDEKİ', 'KEDİ']); expect(logoLetterable(logoRows())).toBe(true);
  expect(shoutRows('hayirli-olsun')).toEqual(['HAYIRLI', 'OLSUN!']);
  for (const line of Object.keys(TURKISH.shouts) as (keyof typeof TURKISH.shouts)[]) {
    expect(shoutLayer(line, shoutRows(line))!.px.some((c) => c >= 0)).toBe(true);
    for (const t of Object.values(others)) expect(t.shouts[line]).not.toBe(en.shouts[line]);
  }
  // A word with a letter that has no drawing is not lettered.
  expect(shoutLayer('insaf', ['QUOI!'])).toBeNull();
});
