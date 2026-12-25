import * as fc from 'fast-check';
import { expect, test } from 'vitest';
import { usta } from '../content/usta.ts';
import { woven } from '../content/woven.ts';
import type { Move } from '../engine/types.ts';
import { fill, messages } from './i18n.ts';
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
      for (const part of [told.label, told.finding, `${t.hagglers.usta}: ${told.line}`, ...(end ?? sees())]) expect(told.heard).toContain(part);
    }
    for (const text of said) expect(text).not.toMatch(/[{}]|undefined|NaN|null|\s\s/);
  }), { numRuns: 500 });
});

test.each(Object.entries(messages))('%s: no text is missing', (_, t) => {
  for (const text of strings(t)) expect(text.trim()).toBe(text);
  expect(strings(t)).not.toContain('');
});

test('a stretched claim that was called before is not found stretched again, and never called true', () => {
  const say = teller(messages.en, 'en-GB', (all) => all[0]!), { called: _, ...h } = openSession(woven, usta, 1, true).view();
  const told = (how: 'caught' | 'wrong', truth: 'stretched' | 'true') => say.turn({ verb: 'renegotiate' }, [{ type: 'answer', how }, { type: 'learnt', topic: 'age', truth }], { ...h, called: ['age'] });
  expect([told('caught', 'stretched').finding, told('wrong', 'true').finding]).toEqual([messages.en.findings.age.stretched, messages.en.findings.age.true]);
  const again = told('wrong', 'stretched');
  expect([again.label, again.finding]).toEqual([`${messages.en.landings.again}.`, '']);
  expect(again.heard).not.toContain(messages.en.findings.age.stretched);
});

test.each(Object.entries(messages))('%s: every line of hers is short, and none comes twice', (_, t) => {
  const { lines, lastPrice, deals, fullPrice, noDeal, greeting, firstWords } = t;
  const all = strings({ lines, lastPrice, deals, fullPrice, noDeal, greeting, firstWords });
  expect(new Set(all).size).toBe(all.length);
  for (const line of all) {
    const text = t.quote.replace('{line}', line.replace(/\{(offer|price|floor)\}/g, '2,370'));
    expect([...text].length, text).toBeLessThanOrEqual(140);
    expect(text.split(/[.!?…]+/).filter((part) => /\p{L}|\d/u.test(part)).length, text).toBeLessThanOrEqual(3);
  }
});

test('her lines in English keep away from the words of the courtroom and of the tourist trap', () => {
  const { lines, lastPrice, deals, noDeal, greeting, firstWords } = messages.en;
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
