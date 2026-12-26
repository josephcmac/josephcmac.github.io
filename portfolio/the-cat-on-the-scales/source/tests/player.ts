/** A player in Chrome, who can read any language of the page: plays whole haggles, and compares all that the page shows with
 *  the same haggles in the engine. */
import { chromium, type Browser, type BrowserContext, type Page } from 'playwright-core';
import { afterAll, beforeAll, expect, test } from 'vitest';
import { between, fill, logoRows, messages, shoutRows, TURKISH, type ShoutLine } from '../src/app/i18n.ts';
import { beadsFor, bluffs, fits, gaveAway, noFaces, SUITS, tally, wilson, type Ledger, type Line } from '../src/app/ledger.ts';
import { openSession } from '../src/app/session.ts';
import { teller } from '../src/app/tell.ts';
import { tip, type Step } from '../src/app/tips.ts';
import { usta } from '../src/content/usta.ts';
import { woven } from '../src/content/woven.ts';
import { MOODS, TOPICS, type Move, type Visible } from '../src/engine/types.ts';
import { beads, glasses } from '../src/stage/icons.ts';
import { paint } from '../src/stage/paint.ts';
import type { Layer } from '../src/stage/raster.ts';
import { crop, logoLayer, scene, shoutLayer, type Shot } from '../src/stage/screens.ts';
import { serveSite } from './site-server.ts';

export type Locale = keyof typeof messages;
/** The folder of the page, and the file of a language in it. */
export const folder = new URL('../../', import.meta.url);
export const file = (locale: Locale): string => (locale === 'en-GB' ? 'index.html' : `index.${locale.slice(0, 2)}.html`);
/** One browser without WebGL, and one that draws 3D in software. The page takes the second for too slow and shows a still
 *  picture there too, unless a test hides it. They are apart, because all pages of a browser wait for its slowest picture. */
export const FLAT = ['--disable-3d-apis'], SOFTWARE = ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'];
export const drawAnyway = () => {
  const ask = WebGL2RenderingContext.prototype.getParameter, NAME = 0x9246;
  WebGL2RenderingContext.prototype.getParameter = function (what: number) { return what === NAME ? 'a graphics chip' : ask.call(this, what); };
};

let site: Awaited<ReturnType<typeof serveSite>>;
const browsers = new Map<string[], Promise<Browser>>();
/** The browser with these switches. It starts when the first test asks for it. */
export function browser(args: string[]): Promise<Browser> {
  if (!browsers.has(args)) browsers.set(args, chromium.launch({ channel: 'chrome', args }));
  return browsers.get(args)!;
}
beforeAll(async () => { site = await serveSite(); });
afterAll(async () => { for (const open of browsers.values()) await (await open).close(); await site.stop(); });

interface Setting { locale?: Locale; width: number; height: number; dpr?: number; args?: string[]; seed?: number; still?: boolean; font?: number; forced?: boolean }

export const it = test.extend<{ visit(setting: Setting): Promise<Page> }>({
  /** Opens the page for a new player, or with a `seed` for one who has played before. In the end nothing may have gone wrong. */
  visit: async ({}, use) => {
    const opened: BrowserContext[] = [], wrong: string[] = [];
    await use(async ({ locale = 'en-GB', width, height, dpr = 1, args = FLAT, seed, still = true, font, forced }) => {
      const context = await (await browser(args)).newContext({ viewport: { width, height }, deviceScaleFactor: dpr, reducedMotion: still ? 'reduce' : 'no-preference', forcedColors: forced ? 'active' : 'none' });
      const page = await context.newPage();
      page.setDefaultTimeout(30_000);
      opened.push(context);
      page.on('console', (m) => { if (m.type() === 'error') wrong.push(`console: ${m.text()}`); });
      page.on('pageerror', (e) => wrong.push(`error: ${e.message}`));
      page.on('request', (r) => { if (!r.url().startsWith(site.origin) && !/^(data|blob):/.test(r.url())) wrong.push(`another site: ${r.url()}`); });
      page.on('response', (r) => { if (r.status() >= 400) wrong.push(`${r.status()}: ${r.url()}`); });
      // The size of the letters, as a visitor sets it in the browser.
      if (font) await (await context.newCDPSession(page)).send('Page.setFontSizes', { fontSizes: { standard: font, fixed: font } });
      if (args === SOFTWARE) await page.addInitScript(drawAnyway);
      // Two sounds that tell something can be known by how fast they fade: the purr, and the string that gives way when a claim is stretched.
      await page.addInitScript(() => {
        const heard = { purr: 0, bent: 0 }, fade = AudioParam.prototype.setTargetAtTime;
        AudioParam.prototype.setTargetAtTime = function (value, at, time) { if (time === 0.4) heard.purr = value; if (time === 0.1) heard.bent++; return fade.call(this, value, at, time); };
        Object.assign(window, { heard });
      });
      if (seed !== undefined) {
        await page.addInitScript((n) => {
          if (!localStorage.getItem('terazideki-kedi')) localStorage.setItem('terazideki-kedi', JSON.stringify({ v: 1, haggles: 3, lastDay: null, muted: true, faces: {} }));
          crypto.getRandomValues = ((a: Uint32Array) => { a[0] = n; return a; }) as typeof crypto.getRandomValues;
        }, seed);
      }
      // Whoever has chosen a language on another page of the site comes with it in the address.
      await page.goto(`${site.origin}/portfolio/the-cat-on-the-scales/${locale === 'en-GB' ? '' : `${file(locale)}?lang=${locale.slice(0, 2)}`}`);
      await page.locator('.stage').waitFor();
      return page;
    });
    for (const context of opened) await context.close();
    expect(wrong).toEqual([]);
  },
});

export const settled = (page: Page) => page.locator('.stage:not([data-busy])').waitFor();
/** Waits until buttons that have just come take a press. */
export const awake = (page: Page) => page.waitForFunction(() => !document.querySelector('.controls')!.getAnimations().length);
export const VERBS = ['offer', 'refuse', 'renegotiate', 'inspect'] as const;
/** The name of what has the focus, as a screen reader says it: without the parts that are hidden from it. */
export const focused = (page: Page) => page.evaluate(() => {
  const e = document.activeElement!.cloneNode(true) as HTMLElement;
  e.querySelectorAll('[aria-hidden="true"]').forEach((hidden) => hidden.remove());
  return (e.getAttribute('aria-label') ?? e.textContent!).trim().toLowerCase();
});
export async function tabTo(page: Page, name: string) {
  for (let i = 0; i < 30; i++) {
    await page.keyboard.press('Tab');
    if (await focused(page) !== name.toLowerCase()) continue;
    expect(await page.evaluate(() => getComputedStyle(document.activeElement!).outlineStyle), `${name} shows that it has the focus`).not.toBe('none');
    return;
  }
  throw new Error(`The Tab key never reaches “${name}”`);
}

/** Nothing sticks out to the side or is cut off, and no text is missing, has a gap in it or breaks inside a word, except in
 *  the part that may do so. Every button and picture has a name or is hidden, and a finger can hit every button. */
export async function inOrder(page: Page, mayBreak = 'none') {
  // After a change of the window the stage needs a moment to find its new size.
  await page.waitForFunction(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth);
  const found = await page.evaluate((mayBreak) => {
    // A narrow ledger has the names of its columns in every row, and its head only for a screen reader.
    const inSight = (e: Element) => e.checkVisibility() && !e.closest('.visually-hidden') && (e.closest('thead')?.clientWidth ?? 9) > 1;
    const seen = (parts: string) => [...document.querySelectorAll<HTMLElement>(`.game :is(${parts})`)].filter(inSight);
    const broken: string[] = [], texts = document.createTreeWalker(document.querySelector('.game')!, NodeFilter.SHOW_TEXT), range = new Range();
    for (let text: Text; (text = texts.nextNode() as Text); ) {
      if (!inSight(text.parentElement!) || text.parentElement!.closest(mayBreak)) continue;
      // Chinese and Japanese may break after every letter, but not inside a number or a word in Latin letters.
      for (const { 0: word, index } of text.data.matchAll(/(?:(?![\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}ー])[\p{L}\p{M}\p{N}.,’׳])+/gu)) {
        range.setStart(text, index); range.setEnd(text, index + word.length);
        if (new Set([...range.getClientRects()].map((r) => Math.round(r.top))).size > 1) broken.push(word);
      }
    }
    /** The lines are set so close that the box of a letter is higher than its line. This much of it, only air, is over each edge. */
    const air = (e: Element) => {
      const inside = document.createTreeWalker(e, NodeFilter.SHOW_TEXT);
      let most = 0;
      while (inside.nextNode()) {
        range.selectNodeContents(inside.currentNode);
        most = Math.max(most, ((range.getClientRects()[0]?.height ?? 0) - parseFloat(getComputedStyle(inside.currentNode.parentElement!).lineHeight)) / 2);
      }
      return Math.ceil(most);
    };
    return {
      broken, text: document.querySelector<HTMLElement>('.game')!.innerText,
      cut: seen('.stage :is(p, button, li, small, .plaque), .beside').filter((e) => e.scrollWidth > e.clientWidth + 1 || e.scrollHeight > e.clientHeight + Math.max(3, air(e))).map((e) => e.innerText),
      empty: seen('h2, h3, p, b, strong, small, span, li, dt, dd, th, button').filter((e) => !e.textContent!.trim() && !e.querySelector('canvas, img, i')).map((e) => e.outerHTML),
      nameless: [...document.querySelectorAll<HTMLElement>('.game :is(button, input, canvas, img, svg, [role="img"], [role="group"])')]
        .filter((e) => !e.parentElement!.closest('[aria-hidden="true"], [role="img"]') && e.ariaHidden !== 'true' && !(e.matches('button') && e.innerText.trim() || e.ariaLabel || e.getAttribute('alt') === '')).map((e) => e.outerHTML),
      small: seen('button, input').filter((e) => { const { width, height } = e.getBoundingClientRect(); return Math.min(width, height) < 43.95; }).map((e) => e.outerHTML),
      fonts: [...document.fonts].filter((f) => f.status === 'error').map((f) => f.family),
    };
  }, mayBreak);
  expect(found.text).not.toMatch(/[{}]|undefined|NaN|\[object/);
  expect({ ...found, text: '' }).toEqual({ broken: [], cut: [], empty: [], nameless: [], small: [], text: '', fonts: [] });
}

/** What sticks out of its place, or covers what somebody wants to read. */
export const outOfPlace = (page: Page) => page.evaluate(() => {
  const box = (e: Element) => e.getBoundingClientRect(), all = (parts: string) => [...document.querySelectorAll(parts)].filter((e) => e.checkVisibility());
  /** Where the words of an element are, line by line. */
  const words = (e: Element) => { const r = new Range(); r.selectNodeContents(e); return [...r.getClientRects()]; };
  const touch = (p: DOMRect, q: DOMRect) => Math.min(p.right, q.right) - Math.max(p.left, q.left) > 1 && Math.min(p.bottom, q.bottom) - Math.max(p.top, q.top) > 3;
  const meet = (row: Element[]) => row.filter((e, i) => row.slice(i + 1).some((f) => words(e).some((p) => words(f).some((q) => touch(p, q)))));
  const picture = box(document.querySelector('.picture')!);
  return [
    ...all('.game *').filter((e) => !e.closest('.picture, .visually-hidden') && (box(e).left < -1 || box(e).right > innerWidth + 1)),
    ...meet(all('.ledger-matrix thead span')), ...meet(all('.ledger-chart .sip')),
    // The box under a shout ends above the cat's ears. In the small picture they begin 102 game pixels from its top.
    ...all('.meaning').filter((e) => box(e).bottom > picture.top + 102.5 * parseFloat(getComputedStyle(e).getPropertyValue('--u')) || box(e).right > picture.right + 1),
    // The note about an offer hides nothing of what she says and how she looks.
    ...all('.offering .note').filter((e) => all('.box p').flatMap(words).some((r) => r.bottom > box(e).top + 1 && r.top < box(e).bottom && r.right > box(e).left)),
    // Nothing with a ground of its own lies on her price or on the tea.
    ...all('.plaque').filter((e) => {
      const { x, y, width, height } = box(e), above = document.elementsFromPoint(x + width / 2, y + height / 2), own = above.findIndex((part) => e.contains(part));
      return own > 0 && above.slice(0, own).some((part) => !getComputedStyle(part).backgroundColor.endsWith(', 0)'));
    }),
    // The table of faces is not wider than the ledger.
    ...all('.ledger-matrix').filter((e) => e.clientWidth > e.closest('.ledger')!.clientWidth),
    // The bar has one line, or a second one for its button.
    ...all('.game-bar').filter((e) => e.clientHeight > 8 * parseFloat(getComputedStyle(e).fontSize)),
  ].map((e) => e.outerHTML.slice(0, 200));
});

/** A canvas of the page shows this layer, pixel for pixel. All pixels together become one number. */
async function painted(page: Page, canvas: string, layer: (w: number, h: number) => Layer) {
  const [w, h, seen] = await page.locator(canvas).first().evaluate((c: HTMLCanvasElement) =>
    [c.width, c.height, new Uint32Array(c.getContext('2d')!.getImageData(0, 0, c.width, c.height).data.buffer).reduce((sum, p) => Math.imul(sum ^ p, 16777619), 1)] as const);
  const data = new Uint8ClampedArray(4 * w * h), paper = { getContext: () => ({ createImageData: () => ({ data }), putImageData() {} }) };
  paint(paper as unknown as HTMLCanvasElement, layer(w, h));
  expect(seen, canvas).toBe(new Uint32Array(data.buffer).reduce((sum, p) => Math.imul(sum ^ p, 16777619), 1));
}
/** Somebody who plays in one language, and knows all that its page has to say. */
export function player(locale: Locale) {
  const t = messages[locale], say = teller(t, locale), gap = between(t), rtl = ['he-IL', 'ar'].includes(locale);
  const percent = (share: number): string => fill(t.percent, { n: Math.round(100 * share) });
  /** Her tag and her words. */
  const HERS = new RegExp(`^${t.hagglers.usta.toLocaleUpperCase(locale)} ${t.quote.replace('{line}', '.+')}$`);

  /** The shop shows this pose, this cat and this much tea, and above them this shout with its meaning, or none. */
  async function picture(page: Page, shot: Shot, shout?: ShoutLine) {
    const framed = await page.locator('.stage.small').count() === 0, shop = scene(shot, framed);
    if (framed) logoLayer(logoRows()).onto(shop);
    await painted(page, '.picture > canvas', (w, h) => crop(shop, shop.w - w, framed ? 0 : 2, w, h));
    expect(await page.locator('.meaning').allInnerTexts()).toEqual(shout ? [t.shouts[shout]] : []);
    if (shout) await painted(page, '.slam', (w, h) => crop(shoutLayer(shout, shoutRows(shout))!, shop.w - w, framed ? 0 : 2, w, h));
  }

  /** Plays one haggle to its end in the page, and the same moves in the engine. After each move both must agree. */
  async function haggle(page: Page, seed: number, choose: (h: Visible, past: readonly Step[]) => Move, digits: boolean): Promise<Ledger> {
    const twin = openSession(woven, usta, seed, true), past: (Step & { move: Move })[] = [], log = page.locator('[role="log"] p');
    const teaches = (await page.locator('.game-bar p').innerText()) === t.bar.first, texts = (parts: string) => page.locator(parts).allInnerTexts();
    /** Her box has how the last move landed and what the loupe found, then her tag and her words, and how she and the cat look. */
    const box = async (landed: string, look: string) => expect(await texts('.box p')).toEqual([...(landed ? [landed] : []), expect.stringMatching(HERS), look]);
    /** What a screen reader hears has all of these in it. */
    const hears = async (...parts: string[]) => { const text = await log.last().innerText(); for (const part of parts) expect(text).toContain(part); };
    /** The texts of the parts of every element. */
    const parts = (every: string) => page.locator(every).evaluateAll((all) => all.map((e) => [...e.children].map((part) => part.textContent!).filter(Boolean)));
    let landed = teaches ? t.task : '', shout: ShoutLine | undefined, stretched = 0;
    expect(await parts('.beside tbody tr')).toEqual(MOODS.map((mood) => [t.moods[mood], t.catTells[mood], t[SUITS[mood]]]));
    await box('', t.task); await picture(page, { pose: 'warm', cat: 'businesslike', sips: 7 });
    await tabTo(page, t.sitDown);
    await page.keyboard.press('Enter');
    for (let h = twin.view(); !h.result; h = twin.view()) {
      await settled(page); await inOrder(page);
      await box(landed, say.look(h)); await picture(page, { pose: h.face, cat: h.cat, sips: h.sips }, shout);
      expect(await page.locator('.asks .price').innerText()).toContain(say.coins(h.ask));
      // On the small picture of a phone the plaque has room for fewer letters.
      const tea = await page.locator('.tall.small').count() ? say.tea(h) : say.sips(h);
      expect((await page.locator('.tea').innerText()).toLowerCase()).toContain(tea.toLowerCase()); await painted(page, '.tea canvas', () => glasses(h.sips));
      // What she claims now, and what is known about each of her claims
      expect(await page.locator('.claims :is(.said, .mark)').evaluateAll((parts) => parts.map((e) => e.textContent)))
        .toEqual(h.sips > 0 ? [t.marks[say.mark(h, h.claim)], fill(t.quote, { line: t.claims[h.claim] }), ...TOPICS.map((topic) => t.marks[say.mark(h, topic)])] : []);
      // What the player saw before each move, the move, and her price after it
      expect(await parts('.notes li')).toEqual(past.length ? [[t.beside.firstPrice, say.coins(woven.list)], ...past.map(({ before, move }, i) => [
        fill(t.beside.seen, { face: t.moods[before.face], cat: before.cat ? fill(t.beside.catWas, { mood: t.moodWords[before.cat] }) : t.beside.noCat }),
        t[move.verb] + (move.verb === 'offer' ? ` ${say.coins(move.amount)}` : ''), say.coins((past[i + 1]?.before ?? h).ask),
      ])] : []);
      // The first haggle has a tip for each move and a flag on its button. A screen reader hears the tip, and all that the eye sees.
      const hint = teaches ? tip(h, past) : null;
      expect(await page.locator('.tip').allInnerTexts()).toEqual(hint ? [`${t.tipLabel.toLocaleUpperCase(locale)} ${say.tip(hint)}`] : []);
      expect(await parts('.controls button')).toEqual(h.sips > 0 ? VERBS.map((verb, i) => [t[verb], `${i + 1}`, ...(hint?.move.verb === verb ? [t.tipLabel] : [])]) : [[fill(t.takeIt, { price: say.coins(h.ask) }), '1'], [t.leave, '2']]);
      await hears(landed, say.look(h), say.sips(h) + t.stop, say.coins(h.ask), hint ? say.tip(hint) : '');
      // The cat purrs when he is warm, whatever her face says, and the loupe sounds as it finds. The other players have the sound off.
      const { purr, bent } = await page.evaluate(() => (window as unknown as { heard: { purr: number; bent: number } }).heard);
      expect([purr > 0, bent]).toEqual(teaches ? [h.cat === 'warm', stretched] : [false, 0]);
      // Nothing gives her away before the end.
      expect(await page.locator('.ledger').count()).toBe(0);
      const move = choose(h, past);
      // At her last price the first two buttons take it or leave.
      if (h.sips === 0) await awake(page);
      if (digits) await page.keyboard.press(`Digit${VERBS.indexOf(move.verb) + 1}`);
      else {
        await tabTo(page, h.sips > 0 ? t[move.verb] : move.verb === 'offer' ? t.takeIt.replace('{price}', say.coins(h.ask)) : t.leave);
        await page.keyboard.press('Space');
      }
      if (h.sips > 0 && move.verb === 'offer') {
        const slider = page.locator('.offering input');
        expect(await focused(page)).toBe(t.yourOffer.toLowerCase());
        if (hint?.move.verb === 'offer') expect(await slider.inputValue()).toBe(`${hint.move.amount}`);
        for (let at = Number(await slider.inputValue()); at !== move.amount; at += 10 * Math.sign(move.amount - at)) await page.keyboard.press((move.amount > at) === !rtl ? 'ArrowRight' : 'ArrowLeft');
        await inOrder(page);
        if (digits) await page.keyboard.press('Enter');
        else { await tabTo(page, fill(t.offerThis, { amount: say.coins(move.amount) })); await page.keyboard.press('Space'); }
      }
      const events = twin.press(move);
      expect(events.length).toBeGreaterThan(0);
      past.push({ before: h, move, how: events.find((e) => e.type === 'answer')?.how ?? null });
      const ledger = twin.ledger(), { label, finding } = ledger ? say.ending(h, events, ledger) : say.turn(move, events, twin.view());
      stretched += events.filter((e) => e.type === 'learnt' && e.truth === 'stretched').length;
      landed = [label, finding].filter(Boolean).join(gap); shout = events.findLast((e) => e.type === 'shout')?.line;
      // A screen reader hears one text for each move, and the shouts in it with a Turkish voice.
      await page.waitForFunction((n) => document.querySelectorAll('[role="log"] p').length === n, past.length + 1);
      expect(await log.last().locator('[lang="tr"]').allInnerTexts()).toEqual(events.filter((e) => e.type === 'shout').map((e) => TURKISH.shouts[e.line]));
      // The haggle is stored before its last scene, because the page may be closed during it.
      if (ledger) expect(await page.evaluate(() => JSON.parse(localStorage.getItem('terazideki-kedi')!).haggles)).toBe(teaches ? 1 : 4);
    }
    await settled(page); await inOrder(page);
    const ledger = twin.ledger()!, { result, sips } = ledger.end, deal = result?.kind === 'deal', won = deal ? beadsFor(ledger.won) : 0;
    await box(landed, t.heard.ledger); await picture(page, { pose: deal ? 'deal' : 'no-deal', cat: deal ? 'warm' : past.at(-1)!.before.cat, sips }, shout);
    await hears(landed, say.coins(ledger.floor), ...(deal ? [say.coins(result.price), fill(t.beads, { n: won })] : []), t.heard.ledger);
    expect(await texts('.ends .price')).toEqual([deal ? `${say.coins(result.price)} ${t.akce}` : t.noDealShort, `${say.coins(ledger.floor)} ${t.akce}`, percent(ledger.won)]);
    expect(await page.locator('.won').innerText()).toContain(fill(t.beads, { n: won })); await painted(page, '.won canvas', () => beads(won));
    return ledger;
  }

  const range = ([low, high]: Line['floor']): string => (low === high ? say.coins(low) : fill(t.ledger.range, { low: say.coins(low), high: say.coins(high) }));

  /** A row of the ledger, as the page has to write it. */
  function row(l: Line): string[] {
    const w = t.ledger, chance = (p: number) => (p > 1e-9 && p < 0.005 ? fill(w.under, { chance: percent(0.01) }) : p > 0.995 && p < 1 - 1e-9 ? fill(w.over, { chance: percent(0.99) }) : percent(p));
    const pressed = l.amount === l.ask ? t.takeIt.replace('{price}', say.coins(l.ask)) : l.sips === 0 ? t.leave : l.amount === null ? t[l.pressed] : t.offerThis.replace('{amount}', say.coins(l.amount));
    return [
      String(l.sips), t.moods[l.face] + (l.face === l.mood ? '' : gap + w.bluff), l.cat ? t.moods[l.cat] : w.none,
      ...MOODS.map((mood, i) => chance(l.odds[i]!) + (mood === l.mood ? ` ${w.trueMood}` : '')),
      pressed + (l.how === 'insult' ? gap + w.insult : ''),
      l.sips === 0 ? w.none : t[l.suited] + (l.suited === 'offer' ? w.atMost.replace('{amount}', say.coins(l.most)) : '') + (fits(l) ? '' : gap + w.differs),
      say.coins(l.ask), range(l.floor),
    ];
  }

  /** The ledger button takes the keyboard to the ledger, and the numbers there are those of `review`. */
  async function readLedger(page: Page, ledger: Ledger, widths = [320, 360, 768, 1024, 1360, 1920]) {
    await tabTo(page, t.ledgerButton);
    await page.keyboard.press('Enter');
    expect(await focused(page)).toBe(t.ledger.title.toLowerCase());
    await page.waitForFunction(() => { const { top, bottom } = document.getElementById('ledger-title')!.getBoundingClientRect(); return top >= 0 && bottom <= innerHeight; });
    const figures = await page.locator('.ledger-figures dd').allInnerTexts(), { result } = ledger.end, moves = ledger.lines.filter((l) => l.sips > 0);
    expect(figures).toEqual([
      result?.kind === 'deal' ? say.coins(result.price) : t.noDealShort, say.coins(ledger.floor), percent(ledger.won),
      t.ledger.countOf.replace('{k}', String(moves.filter(fits).length)).replace('{n}', String(moves.length)),
    ]);
    expect(await page.locator('.ledger').innerText()).toContain(fill(t.ledger.roomNote, { room: say.coins(woven.list - ledger.floor) }));
    const table = (name: string) => page.locator(`${name} tbody tr`).evaluateAll((rows) => rows.map((r) => [...r.children].map((cell) => cell.textContent!)));
    expect(await table('.ledger-moves')).toEqual(ledger.lines.map(row));
    expect(await page.locator('.ledger-moves .bar i').evaluateAll((bars) => bars.map((bar) => bar.clientWidth / bar.parentElement!.clientWidth))).toEqual(ledger.lines.flatMap(({ odds }) => odds.map((p) => expect.closeTo(p, 1))));
    const text = await page.locator('.ledger').innerText(), { lines } = ledger, end = result?.kind === 'deal' ? result.price : lines.at(-1)!.ask;
    expect(text).toContain(t.ledger.movesNote + gap + t.ledger.movesLucky);
    // The chart in words
    const alt = { price: fill(lines.at(-1)!.ask < woven.list ? t.ledger.fell : t.ledger.stayed, { from: say.coins(woven.list), to: say.coins(lines.at(-1)!.ask) }), before: range(lines[0]!.floor), after: range(lines.at(-1)!.floor), floor: say.coins(ledger.floor) };
    expect(text).toContain(gaveAway(ledger) ? t.ledger.funnel : t.ledger.funnelStill);
    expect(await page.locator('.ledger-chart').getAttribute('aria-label')).toBe(fill(t.ledger.funnelAlt, alt));
    expect(await page.locator('.ledger-chart b').allInnerTexts()).toEqual([t.herPrice, result?.kind === 'deal' ? `${t.youPaid}\n${say.coins(result.price)}` : t.noDealShort, `${t.herFloor}\n${say.coins(ledger.floor)}`]);
    // And its drawing. Two numbers of its scale say how many akçe a height is.
    const drawn = await page.locator('.ledger-chart').evaluate((chart) => {
      const top = (part: string) => [...chart.querySelectorAll(part)].map((e) => e.getBoundingClientRect().top), scale = top('i:not([class])'), numbers = [...chart.querySelectorAll('.tick')].map((e) => Number(e.textContent!.replace(/\D/g, '')));
      const akce = (y: number) => numbers[0]! + ((y - scale[0]!) * (numbers.at(-1)! - numbers[0]!)) / (scale.at(-1)! - scale[0]!), svg = chart.querySelector('svg')!;
      const heights = (path: string) => [...chart.querySelector(path)!.getAttribute('d')!.matchAll(/V([\d.]+)H/g)].map(([, y]) => akce(top('svg')[0]! + (Number(y) * svg.clientHeight) / svg.viewBox.baseVal.height));
      return { price: heights('.steps'), band: heights('.band'), floor: akce(top('i.floor')[0]! + 1), end: akce(top('i.end')[0]! + 4) };
    });
    // The band goes along the upper ends of the ranges and back along the lower ones, both five akçe wider, because prices come in tens.
    const wanted = { price: lines.map((l) => l.ask), band: [...lines.map((l) => l.floor[1] + 5), ...lines.map((l) => l.floor[0] - 5).reverse()], floor: ledger.floor, end };
    for (const part of ['price', 'band', 'floor', 'end'] as const) [drawn[part]].flat().forEach((akce, i) => expect(Math.abs(akce - [wanted[part]].flat()[i]!), `${part} ${i}`).toBeLessThan(1));
    expect([drawn.price.length, drawn.band.length]).toEqual([lines.length, 2 * lines.length]);
    // Her faces are counted from the second haggle on. The players of these tests have seen no other ones.
    const teaches = (await page.locator('.game-bar p').innerText()) === t.bar.first;
    expect(await page.locator('.ledger-matrix').count()).toBe(teaches ? 0 : 1);
    if (!teaches) {
      const faces = tally(noFaces(), ledger.lines), { seen, bluffed } = bluffs(faces), [low, high] = wilson(bluffed, seen).map(percent);
      expect(await table('.ledger-matrix')).toEqual(MOODS.map((mood, i) => [t.moods[mood], ...faces[i]!.map(String)]));
      const verdict = await page.locator('.ledger-matrix + p').innerText();
      for (const part of [bluffed, seen, percent(bluffed / seen), low, high]) expect(verdict).toContain(String(part));
    } else expect(text).toContain(t.ledger.firstNote);
    for (const width of widths) { await page.setViewportSize({ width, height: 800 }); await inOrder(page); }
  }

  return { t, say, haggle, readLedger };
}

export const stillPicture = async (page: Page) => expect(await page.locator('.jewel img').evaluate((img: HTMLImageElement) => img.decode().then(() => img.naturalWidth))).toBeGreaterThan(200);
/** Waits until the bracelet is drawn in 3D: jewel.js was found, the still picture is gone, and the canvas is not empty. */
export const bracelet = (page: Page) => page.waitForFunction(() => {
  const canvas = document.querySelector<HTMLCanvasElement>('.jewel canvas'), small = document.createElement('canvas').getContext('2d')!;
  if (!canvas || document.querySelector('.jewel img')) return false;
  small.drawImage(canvas, 0, 0, 20, 20);
  return small.getImageData(0, 0, 20, 20).data.filter((value, i) => i % 4 === 3 && value > 200).length > 80;
});
