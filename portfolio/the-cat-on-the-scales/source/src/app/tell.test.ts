import * as fc from 'fast-check';
import { expect, test } from 'vitest';
import { usta } from '../content/usta.ts';
import { woven } from '../content/woven.ts';
import type { Move } from '../engine/types.ts';
import { fill, messages, type Messages } from './i18n.ts';
import { beadsFor } from './ledger.ts';
import { openSession } from './session.ts';
import { picker, teller } from './tell.ts';
import { tip, type Step } from './tips.ts';

const strings = (value: unknown): string[] => (typeof value === 'string' ? [value] : Object.values(value as object).flatMap(strings));
const move: fc.Arbitrary<Move> = fc.oneof(
  fc.record({ verb: fc.constant('offer' as const), amount: fc.integer({ min: 100, max: 400 }).map((n) => 10 * n) }),
  fc.constantFrom<Move>({ verb: 'refuse' }, { verb: 'renegotiate' }, { verb: 'inspect' }),
);

test.each(Object.entries(messages))('%s: a haggle never says a word with a gap in it', async (locale, t) => {
  const say = teller(t, locale);
  await fc.assert(fc.property(fc.integer({ min: 0, max: 2 ** 32 - 1 }), fc.boolean(), fc.array(move, { minLength: 8, maxLength: 8 }), (seed, lucky, moves) => {
    const session = openSession(woven, usta, seed, lucky), past: Step[] = [];
    const said = [say.greeting(lucky), ...Object.values(say.opening(session.view(), lucky))];
    /** Whoever only listens gets all that the eye sees. */
    const sees = () => { const h = session.view(); return [say.coins(h.ask), say.look(h), say.sips(h), ...(h.sips > 0 ? [t.claims[h.claim], t.marks[say.mark(h, h.claim)]] : [])]; };
    for (const part of sees()) expect(said.at(-1)).toContain(part);
    for (const m of moves) {
      const h = session.view();
      if (h.result) break;
      const events = session.press(m), ledger = session.ledger();
      if (!events.length) continue;
      said.push(say.look(h), say.sips(h));
      // The tips are for the first haggle, which always starts warm.
      if (lucky) said.push(say.tip(tip(h, past)));
      const how = events.find((e) => e.type === 'answer')?.how ?? null, after = session.view(), result = after.result, deal = result?.kind === 'deal' ? result : null;
      past.push({ before: h, how });
      const told = ledger ? say.ending(h, events, ledger) : say.turn(m, events, after);
      said.push(...Object.values(told));
      // Her line belongs to what has happened.
      const lines = deal ? [t.fullPrice, ...t.deals[beadsFor(ledger!.won) - 1]!] : result ? t.noDeal[h.sips > 0 ? 'putAway' : 'left'] : after.sips > 0 ? t.lines[how!][after.face] : t.lastPrice;
      expect(lines.map((line) => fill(t.quote, { line: fill(line, { offer: say.coins(after.offered), price: say.coins(after.ask), floor: say.coins(ledger?.floor ?? 0) }) }))).toContain(told.line);
      const end = ledger && [say.coins(ledger.floor), t.heard.ledger, ...(deal ? [say.coins(deal.price), fill(t.percent, { n: Math.round(100 * ledger.won) }), fill(t.beads, { n: beadsFor(ledger.won) })] : [])];
      for (const part of [told.label, told.finding, fill(t.heard.says, { name: t.hagglers.usta, line: told.line }), ...(end ?? sees())]) expect(told.heard).toContain(part);
    }
    for (const text of said) expect(text).not.toMatch(/[{}]|undefined|NaN|\bnull\b|\s\s/);
  }), { numRuns: 500 });
});

/** The braces of every text by its place, such as 'heard.falls': '{price}'. The versions of a line are one place, because a
 *  language can have more of them or fewer. A place may use only what the program puts in there. */
const braces = (value: unknown, place = ''): [string, string[]][] =>
  typeof value === 'string' ? [[place, [...value.matchAll(/\{\w+\}/g)].map(String)]]
    : Array.isArray(value) && typeof value[0] === 'string' ? [[place, value.flatMap((text) => braces(text)[0]![1])]]
    : Object.entries(value as object).flatMap(([key, part]) => braces(part, `${place}.${key}`));
const places = (t: Messages) => Object.fromEntries(braces({ ...t, sipsLeft: t.sipsLeft.other, tea: t.tea.other }).map(([place, found]) => [place, [...new Set(found)].sort()]));

test.each(Object.entries(messages))('%s: no text is missing, and none asks for what it does not get', (_, t) => {
  for (const text of strings(t)) expect(text.trim()).toBe(text);
  expect(strings(t)).not.toContain('');
  expect(places(t)).toEqual(places(messages['en-GB']));
  // Whoever buys hears her floor, and the first and the last price are always said.
  for (const line of [...t.deals.flat(), t.fullPrice]) expect(line.match(/\{floor\}/g)).toHaveLength(1);
  for (const line of [...t.firstWords, ...t.lastPrice]) expect(line.match(/\{price\}/g)).toHaveLength(1);
});

/** What the rules of a language ask of a text, with a number in the place of every brace. */
const WIDE = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]/u;
const spelt: Partial<Record<keyof typeof messages, RegExp>> = {
  // A thin or no-break space stands before a high mark, and inside the quotation marks.
  'fr-FR': /[^\u00a0][:;!?%»]|«(?!\u00a0)|\u00a0(?![:;!?%»«\d]|[^\s])/u,
  // A question and an exclamation have a mark on both sides.
  'es-ES': /^[^¿]*\?|^[^¡]*!|[^\u00a0]%/u,
  'de-DE': /[^\u00a0-]%/u,
  'pt-PT': /\s%/u, 'it-IT': /\s%|\b(?:l|un|c|dell|all|quest)'\p{L}/iu,
  // The marks of Arabic, and none of Latin.
  ar: /\p{L},|\?|;/u, 'he-IL': /[?!.,]\p{L}/u,
  // The marks of Chinese and Japanese have their own space.
  'zh-CN': /\p{Script=Han}[,.!?:;()]|[，。！？：；（）、]\s/u, 'ja-JP': /[\p{Script=Hiragana}\p{Script=Han}][,.!?:;()]|[、。！？：；（）]\s/u,
};
test.each(Object.entries(messages))('%s: the marks are those of the language', (locale, t) => {
  for (const text of strings(t)) {
    const seen = text.replace(/\{\w+\}/g, '2370');
    expect(seen).not.toMatch(/["'`]|\.\.|--|\s\s|\s[,.]/);
    const wrong = spelt[locale as keyof typeof messages];
    if (wrong) expect(seen).not.toMatch(wrong);
    if (WIDE.test(seen)) expect(['zh-CN', 'ja-JP']).toContain(locale);
  }
});

const en = messages['en-GB'];
test('a stretched claim that was called before is not found stretched again, and never called true', () => {
  const say = teller(en, 'en-GB', (all) => all[0]!), { called: _, ...h } = openSession(woven, usta, 1, true).view();
  const told = (how: 'caught' | 'wrong', truth: 'stretched' | 'true') => say.turn({ verb: 'renegotiate' }, [{ type: 'answer', how }, { type: 'learnt', topic: 'age', truth }], { ...h, called: ['age'] });
  expect([told('caught', 'stretched').finding, told('wrong', 'true').finding]).toEqual([en.findings.age.stretched, en.findings.age.true]);
  const again = told('wrong', 'stretched');
  expect([again.label, again.finding]).toEqual([`${en.landings.again}.`, '']);
  expect(again.heard).not.toContain(en.findings.age.stretched);
});

test.each(Object.entries(messages))('%s: every line of hers is short, and none comes twice', (_, t) => {
  const { lines, lastPrice, deals, fullPrice, noDeal, greeting, firstWords } = t;
  const all = strings({ lines, lastPrice, deals, fullPrice, noDeal, greeting, firstWords });
  expect(new Set(all).size).toBe(all.length);
  for (const line of all) {
    const text = t.quote.replace('{line}', line.replace(/\{(offer|price|floor)\}/g, '2,370'));
    // One letter of Chinese or Japanese takes the place of two or three others.
    expect([...text].length, text).toBeLessThanOrEqual(t.stop === '.' ? 140 : 62);
    expect(text.split(/[.!?…。！？؟]+/).filter((part) => /\p{L}|\d/u.test(part)).length, text).toBeLessThanOrEqual(3);
  }
});

test('her lines in English keep away from the words of the courtroom and of the tourist trap', () => {
  const { lines, lastPrice, deals, noDeal, greeting, firstWords } = en;
  for (const line of strings({ lines, lastPrice, deals, noDeal, greeting, firstWords })) {
    expect(line).not.toMatch(/objection|evidence|guilty|testimon|court|judge|jury|witness|defen[cs]e|prosecut|verdict|case closed|my friend|special price/i);
  }
});

test('no version of a line comes again before all have been said, or soon after', async () => {
  const dice = fc.array(fc.double({ min: 0, max: 1, maxExcluded: true, noNaN: true }), { minLength: 28, maxLength: 28 });
  await fc.assert(fc.property(fc.integer({ min: 1, max: 7 }), dice, (n, rolls) => {
    const versions = Array.from({ length: n }, (_, i) => `line ${i}`), left = [...rolls], pick = picker(() => left.shift()!);
    const said = rolls.map(() => pick(versions));
    expect(new Set(said.slice(0, n)).size).toBe(n);
    said.forEach((line, i) => expect(said.slice(Math.max(0, i - Math.floor(n / 2)), i)).not.toContain(line));
  }));
});
