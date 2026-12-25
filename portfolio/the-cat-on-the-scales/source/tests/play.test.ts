/** Whole haggles in Chrome, played with the keyboard alone, beside the same haggles in the engine. */
import { readdirSync, readFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { chromium, type Browser, type BrowserContext, type Page } from 'playwright-core';
import { afterAll, beforeAll, describe, expect, test } from 'vitest';
import { beadsFor, bluffs, fits, gaveAway, noFaces, SUITS, tally, wilson, type Ledger, type Line } from '../src/app/ledger.ts';
import { openSession } from '../src/app/session.ts';
import { teller } from '../src/app/tell.ts';
import { FIRST_SEED, tip, type Step } from '../src/app/tips.ts';
import { usta } from '../src/content/usta.ts';
import { woven } from '../src/content/woven.ts';
import { MOODS, TOPICS, type Move, type Visible } from '../src/engine/types.ts';
import { beads, glasses } from '../src/stage/icons.ts';
import { paint } from '../src/stage/paint.ts';
import type { Layer } from '../src/stage/raster.ts';
import { crop, logoLayer, scene, shoutLayer, type Shot } from '../src/stage/screens.ts';
import en from '../src/words/en.ts';
import { fill, logoRows, shoutRows, TURKISH, type ShoutLine } from '../src/app/i18n.ts';
import { serveSite } from './site-server.ts';

const folder = new URL('../../', import.meta.url);
const say = teller(en, 'en-GB');
/** One browser without WebGL, and one that draws 3D in software. The page takes the second for too slow and shows a still
 *  picture there too, unless a test hides it. They are apart, because all pages of a browser wait for its slowest picture. */
const FLAT = ['--disable-3d-apis'], SOFTWARE = ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'];
const drawAnyway = () => {
  const ask = WebGL2RenderingContext.prototype.getParameter, NAME = 0x9246;
  WebGL2RenderingContext.prototype.getParameter = function (what: number) { return what === NAME ? 'a graphics chip' : ask.call(this, what); };
};

let site: Awaited<ReturnType<typeof serveSite>>;
const browsers = new Map<string[], Browser>();
beforeAll(async () => {
  site = await serveSite();
  for (const args of [FLAT, SOFTWARE]) browsers.set(args, await chromium.launch({ channel: 'chrome', args }));
});
afterAll(async () => { for (const browser of browsers.values()) await browser.close(); await site.stop(); });

interface Setting { width: number; height: number; dpr?: number; args?: string[]; seed?: number; still?: boolean; font?: number; forced?: boolean }

const it = test.extend<{ visit(setting: Setting): Promise<Page> }>({
  /** Opens the page for a new player, or with a `seed` for one who has played before. In the end nothing may have gone wrong. */
  visit: async ({}, use) => {
    const opened: BrowserContext[] = [], wrong: string[] = [];
    await use(async ({ width, height, dpr = 1, args = FLAT, seed, still = true, font, forced }) => {
      const context = await browsers.get(args)!.newContext({ viewport: { width, height }, deviceScaleFactor: dpr, reducedMotion: still ? 'reduce' : 'no-preference', forcedColors: forced ? 'active' : 'none' });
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
      await page.goto(`${site.origin}/portfolio/the-cat-on-the-scales/`);
      await page.locator('.stage').waitFor();
      return page;
    });
    for (const context of opened) await context.close();
    expect(wrong).toEqual([]);
  },
});

const settled = (page: Page) => page.locator('.stage:not([data-busy])').waitFor();
/** Waits until buttons that have just come take a press. */
const awake = (page: Page) => page.waitForFunction(() => !document.querySelector('.controls')!.getAnimations().length);
const VERBS = ['offer', 'refuse', 'renegotiate', 'inspect'] as const;
/** The name of what has the focus, as a screen reader says it: without the parts that are hidden from it. */
const focused = (page: Page) => page.evaluate(() => {
  const e = document.activeElement!.cloneNode(true) as HTMLElement;
  e.querySelectorAll('[aria-hidden="true"]').forEach((hidden) => hidden.remove());
  return (e.getAttribute('aria-label') ?? e.textContent!).trim().toLowerCase();
});
async function tabTo(page: Page, name: string) {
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
async function inOrder(page: Page, mayBreak = 'none') {
  // After a change of the window the stage needs a moment to find its new size.
  await page.waitForFunction(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth);
  const found = await page.evaluate((mayBreak) => {
    // A narrow ledger has the names of its columns in every row, and its head only for a screen reader.
    const inSight = (e: Element) => e.checkVisibility() && !e.closest('.visually-hidden') && (e.closest('thead')?.clientWidth ?? 9) > 1;
    const seen = (parts: string) => [...document.querySelectorAll<HTMLElement>(`.game :is(${parts})`)].filter(inSight);
    const broken: string[] = [], texts = document.createTreeWalker(document.querySelector('.game')!, NodeFilter.SHOW_TEXT), range = new Range();
    for (let text: Text; (text = texts.nextNode() as Text); ) {
      if (!inSight(text.parentElement!) || text.parentElement!.closest(mayBreak)) continue;
      for (const { 0: word, index } of text.data.matchAll(/[\p{L}\p{N}.,’]+/gu)) {
        range.setStart(text, index); range.setEnd(text, index + word.length);
        if (new Set([...range.getClientRects()].map((r) => Math.round(r.top))).size > 1) broken.push(word);
      }
    }
    return {
      broken, text: document.querySelector<HTMLElement>('.game')!.innerText,
      // The lines are set so close that the box of a letter can be up to three pixels higher than its line.
      cut: seen('.stage :is(p, button, li, small, .plaque), .beside').filter((e) => e.scrollWidth > e.clientWidth + 1 || e.scrollHeight > e.clientHeight + 3).map((e) => e.innerText),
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
const outOfPlace = (page: Page) => page.evaluate(() => {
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
/** The shop shows this pose, this cat and this much tea, and above them this shout with its meaning, or none. */
async function picture(page: Page, shot: Shot, shout?: ShoutLine) {
  const framed = await page.locator('.stage.small').count() === 0, shop = scene(shot, framed);
  if (framed) logoLayer(logoRows()).onto(shop);
  await painted(page, '.picture > canvas', (w, h) => crop(shop, shop.w - w, framed ? 0 : 2, w, h));
  expect(await page.locator('.meaning').allInnerTexts()).toEqual(shout ? [en.shouts[shout]] : []);
  if (shout) await painted(page, '.slam', (w, h) => crop(shoutLayer(shout, shoutRows(shout))!, shop.w - w, framed ? 0 : 2, w, h));
}

/** Plays one haggle to its end in the page, and the same moves in the engine. After each move both must agree. */
async function haggle(page: Page, seed: number, choose: (h: Visible, past: readonly Step[]) => Move, digits: boolean): Promise<Ledger> {
  const twin = openSession(woven, usta, seed, true), past: (Step & { move: Move })[] = [], log = page.locator('[role="log"] p');
  const teaches = (await page.locator('.game-bar p').innerText()) === en.bar.first, texts = (parts: string) => page.locator(parts).allInnerTexts();
  /** Her box has how the last move landed and what the loupe found, then her tag and her words, and how she and the cat look. */
  const box = async (landed: string, look: string) => expect(await texts('.box p')).toEqual([...(landed ? [landed] : []), expect.stringMatching(/^USTA ‘.+’$/), look]);
  /** What a screen reader hears has all of these in it. */
  const hears = async (...parts: string[]) => { const text = await log.last().innerText(); for (const part of parts) expect(text).toContain(part); };
  /** The texts of the parts of every element. */
  const parts = (every: string) => page.locator(every).evaluateAll((all) => all.map((e) => [...e.children].map((part) => part.textContent!).filter(Boolean)));
  let landed = teaches ? en.task : '', shout: ShoutLine | undefined, stretched = 0;
  expect(await parts('.beside tbody tr')).toEqual(MOODS.map((mood) => [en.moods[mood], en.catTells[mood], en[SUITS[mood]]]));
  await box('', en.task); await picture(page, { pose: 'warm', cat: 'businesslike', sips: 7 });
  await tabTo(page, en.sitDown);
  await page.keyboard.press('Enter');
  for (let h = twin.view(); !h.result; h = twin.view()) {
    await settled(page); await inOrder(page);
    await box(landed, say.look(h)); await picture(page, { pose: h.face, cat: h.cat, sips: h.sips }, shout);
    expect(await page.locator('.asks .price').innerText()).toContain(say.coins(h.ask));
    expect(await page.locator('.tea').innerText()).toMatch(new RegExp(say.sips(h), 'i')); await painted(page, '.tea canvas', () => glasses(h.sips));
    // What she claims now, and what is known about each of her claims
    expect(await page.locator('.claims :is(.said, .mark)').evaluateAll((parts) => parts.map((e) => e.textContent)))
      .toEqual(h.sips > 0 ? [en.marks[say.mark(h, h.claim)], fill(en.quote, { line: en.claims[h.claim] }), ...TOPICS.map((topic) => en.marks[say.mark(h, topic)])] : []);
    // What the player saw before each move, the move, and her price after it
    expect(await parts('.notes li')).toEqual(past.length ? [[en.beside.firstPrice, say.coins(woven.list)], ...past.map(({ before, move }, i) => [
      `${en.moods[before.face]}, ${before.cat ? fill(en.beside.catWas, { mood: en.moodWords[before.cat] }) : en.beside.noCat}`,
      en[move.verb] + (move.verb === 'offer' ? ` ${say.coins(move.amount)}` : ''), say.coins((past[i + 1]?.before ?? h).ask),
    ])] : []);
    // The first haggle has a tip for each move and a flag on its button. A screen reader hears the tip, and all that the eye sees.
    const hint = teaches ? tip(h, past) : null;
    expect(await page.locator('.tip').allInnerTexts()).toEqual(hint ? [`${en.tipLabel.toUpperCase()} ${say.tip(hint)}`] : []);
    expect(await parts('.controls button')).toEqual(h.sips > 0 ? VERBS.map((verb, i) => [en[verb], `${i + 1}`, ...(hint?.move.verb === verb ? [en.tipLabel] : [])]) : [[fill(en.takeIt, { price: say.coins(h.ask) }), '1'], [en.leave, '2']]);
    await hears(landed, say.look(h), `${say.sips(h)}.`, say.coins(h.ask), hint ? say.tip(hint) : '');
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
      await tabTo(page, h.sips > 0 ? en[move.verb] : move.verb === 'offer' ? en.takeIt.replace('{price}', say.coins(h.ask)) : en.leave);
      await page.keyboard.press('Space');
    }
    if (h.sips > 0 && move.verb === 'offer') {
      const slider = page.locator('.offering input');
      expect(await focused(page)).toBe(en.yourOffer.toLowerCase());
      if (hint?.move.verb === 'offer') expect(await slider.inputValue()).toBe(`${hint.move.amount}`);
      for (let at = Number(await slider.inputValue()); at !== move.amount; at += 10 * Math.sign(move.amount - at)) await page.keyboard.press(move.amount > at ? 'ArrowRight' : 'ArrowLeft');
      await inOrder(page);
      if (digits) await page.keyboard.press('Enter');
      else { await tabTo(page, fill(en.offerThis, { amount: say.coins(move.amount) })); await page.keyboard.press('Space'); }
    }
    const events = twin.press(move);
    expect(events.length).toBeGreaterThan(0);
    past.push({ before: h, move, how: events.find((e) => e.type === 'answer')?.how ?? null });
    const ledger = twin.ledger(), { label, finding } = ledger ? say.ending(h, events, ledger) : say.turn(move, events, twin.view());
    stretched += events.filter((e) => e.type === 'learnt' && e.truth === 'stretched').length;
    landed = [label, finding].filter(Boolean).join(' '); shout = events.findLast((e) => e.type === 'shout')?.line;
    // A screen reader hears one text for each move, and the shouts in it with a Turkish voice.
    await page.waitForFunction((n) => document.querySelectorAll('[role="log"] p').length === n, past.length + 1);
    expect(await log.last().locator('[lang="tr"]').allInnerTexts()).toEqual(events.filter((e) => e.type === 'shout').map((e) => TURKISH.shouts[e.line]));
    // The haggle is stored before its last scene, because the page may be closed during it.
    if (ledger) expect(await page.evaluate(() => JSON.parse(localStorage.getItem('terazideki-kedi')!).haggles)).toBe(teaches ? 1 : 4);
  }
  await settled(page); await inOrder(page);
  const ledger = twin.ledger()!, { result, sips } = ledger.end, deal = result?.kind === 'deal', won = deal ? beadsFor(ledger.won) : 0;
  await box(landed, en.heard.ledger); await picture(page, { pose: deal ? 'deal' : 'no-deal', cat: deal ? 'warm' : past.at(-1)!.before.cat, sips }, shout);
  await hears(landed, say.coins(ledger.floor), ...(deal ? [say.coins(result.price), fill(en.beads, { n: won })] : []), en.heard.ledger);
  expect(await texts('.ends .price')).toEqual([deal ? `${say.coins(result.price)} ${en.akce}` : en.noDealShort, `${say.coins(ledger.floor)} ${en.akce}`, `${Math.round(100 * ledger.won)}%`]);
  expect(await page.locator('.won').innerText()).toContain(fill(en.beads, { n: won })); await painted(page, '.won canvas', () => beads(won));
  return ledger;
}

const range = ([low, high]: Line['floor']): string => (low === high ? say.coins(low) : fill(en.ledger.range, { low: say.coins(low), high: say.coins(high) }));

/** A row of the ledger, as the page has to write it. */
function row(l: Line): string[] {
  const w = en.ledger, chance = (p: number) => (p > 1e-9 && p < 0.005 ? '<1%' : p > 0.995 && p < 1 - 1e-9 ? '>99%' : `${Math.round(100 * p)}%`);
  const pressed = l.amount === l.ask ? en.takeIt.replace('{price}', say.coins(l.ask)) : l.sips === 0 ? en.leave : l.amount === null ? en[l.pressed] : en.offerThis.replace('{amount}', say.coins(l.amount));
  return [
    String(l.sips), en.moods[l.face] + (l.face === l.mood ? '' : ` ${w.bluff}`), l.cat ? en.moods[l.cat] : w.none,
    ...MOODS.map((mood, i) => chance(l.odds[i]!) + (mood === l.mood ? ` ${w.trueMood}` : '')),
    pressed + (l.how === 'insult' ? ` ${w.insult}` : ''),
    l.sips === 0 ? w.none : en[l.suited] + (l.suited === 'offer' ? w.atMost.replace('{amount}', say.coins(l.most)) : '') + (fits(l) ? '' : ` ${w.differs}`),
    say.coins(l.ask), range(l.floor),
  ];
}

/** The ledger button takes the keyboard to the ledger, and the numbers there are those of `review`. */
async function readLedger(page: Page, ledger: Ledger, widths = [320, 360, 768, 1024, 1360, 1920]) {
  await tabTo(page, en.ledgerButton);
  await page.keyboard.press('Enter');
  expect(await focused(page)).toBe(en.ledger.title.toLowerCase());
  await page.waitForFunction(() => { const { top, bottom } = document.getElementById('ledger-title')!.getBoundingClientRect(); return top >= 0 && bottom <= innerHeight; });
  const figures = await page.locator('.ledger-figures dd').allInnerTexts(), { result } = ledger.end, moves = ledger.lines.filter((l) => l.sips > 0);
  expect(figures).toEqual([
    result?.kind === 'deal' ? say.coins(result.price) : en.noDealShort, say.coins(ledger.floor), `${Math.round(100 * ledger.won)}%`,
    en.ledger.countOf.replace('{k}', String(moves.filter(fits).length)).replace('{n}', String(moves.length)),
  ]);
  expect(await page.locator('.ledger').innerText()).toContain(fill(en.ledger.roomNote, { room: say.coins(woven.list - ledger.floor) }));
  const table = (name: string) => page.locator(`${name} tbody tr`).evaluateAll((rows) => rows.map((r) => [...r.children].map((cell) => cell.textContent!)));
  expect(await table('.ledger-moves')).toEqual(ledger.lines.map(row));
  expect(await page.locator('.ledger-moves .bar i').evaluateAll((bars) => bars.map((bar) => bar.clientWidth / bar.parentElement!.clientWidth))).toEqual(ledger.lines.flatMap(({ odds }) => odds.map((p) => expect.closeTo(p, 1))));
  const text = await page.locator('.ledger').innerText(), { lines } = ledger, end = result?.kind === 'deal' ? result.price : lines.at(-1)!.ask;
  expect(text).toContain(`${en.ledger.movesNote} ${en.ledger.movesLucky}`);
  // The chart in words
  const alt = { price: fill(lines.at(-1)!.ask < woven.list ? en.ledger.fell : en.ledger.stayed, { from: say.coins(woven.list), to: say.coins(lines.at(-1)!.ask) }), before: range(lines[0]!.floor), after: range(lines.at(-1)!.floor), floor: say.coins(ledger.floor) };
  expect(text).toContain(gaveAway(ledger) ? en.ledger.funnel : en.ledger.funnelStill);
  expect(await page.locator('.ledger-chart').getAttribute('aria-label')).toBe(fill(en.ledger.funnelAlt, alt));
  expect(await page.locator('.ledger-chart b').allInnerTexts()).toEqual([en.herPrice, result?.kind === 'deal' ? `${en.youPaid}\n${say.coins(result.price)}` : en.noDealShort, `${en.herFloor}\n${say.coins(ledger.floor)}`]);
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
  const teaches = (await page.locator('.game-bar p').innerText()) === en.bar.first;
  expect(await page.locator('.ledger-matrix').count()).toBe(teaches ? 0 : 1);
  if (!teaches) {
    const faces = tally(noFaces(), ledger.lines), { seen, bluffed } = bluffs(faces), [low, high] = wilson(bluffed, seen).map((p) => `${Math.round(100 * p)}%`);
    expect(await table('.ledger-matrix')).toEqual(MOODS.map((mood, i) => [en.moods[mood], ...faces[i]!.map(String)]));
    const verdict = await page.locator('.ledger-matrix + p').innerText();
    for (const part of [bluffed, seen, `${Math.round((100 * bluffed) / seen)}%`, low, high]) expect(verdict).toContain(String(part));
  } else expect(text).toContain(en.ledger.firstNote);
  for (const width of widths) { await page.setViewportSize({ width, height: 800 }); await inOrder(page); }
}

const stillPicture = async (page: Page) => expect(await page.locator('.jewel img').evaluate((img: HTMLImageElement) => img.decode().then(() => img.naturalWidth))).toBeGreaterThan(200);
/** Waits until the bracelet is drawn in 3D: jewel.js was found, the still picture is gone, and the canvas is not empty. */
const bracelet = (page: Page) => page.waitForFunction(() => {
  const canvas = document.querySelector<HTMLCanvasElement>('.jewel canvas'), small = document.createElement('canvas').getContext('2d')!;
  if (!canvas || document.querySelector('.jewel img')) return false;
  small.drawImage(canvas, 0, 0, 20, 20);
  return small.getImageData(0, 0, 20, 20).data.filter((value, i) => i % 4 === 3 && value > 200).length > 80;
});

describe.concurrent('a whole haggle with the keyboard alone', { timeout: 110_000 }, () => {
  it('the first one on a phone without WebGL, with the number keys and as the tips say', async ({ visit }) => {
    const page = await visit({ width: 360, height: 664, dpr: 3 });
    expect(await page.evaluate(() => document.createElement('canvas').getContext('webgl2'))).toBeNull();
    await stillPicture(page);
    const ledger = await haggle(page, FIRST_SEED, (h, past) => tip(h, past).move, true);
    expect(ledger.end.result).toEqual({ kind: 'deal', price: 2550 });
    await readLedger(page, ledger);
  });

  it('on a desk, with the Tab key and the space bar, from an insult to the door', async ({ visit }) => {
    const page = await visit({ width: 1360, height: 768, args: SOFTWARE, seed: 15, still: false });
    await bracelet(page);
    // From this seed she is insulted, she is caught once, the cat shows all his four moods, and nobody buys anything.
    const ledger = await haggle(page, 15, (h) => (h.sips === 7 ? { verb: 'offer', amount: 2000 }
      : h.sips === 0 ? { verb: 'refuse' }
      : h.notes[h.claim] === 'stretched' && !h.called.includes(h.claim) ? { verb: 'renegotiate' } : { verb: 'inspect' }), false);
    expect(ledger.end.result).toEqual({ kind: 'no-deal' });
    await readLedger(page, ledger, [1360]);
  });

  it('on a phone on its side, to her last price and no further', async ({ visit }) => {
    const page = await visit({ width: 844, height: 390, dpr: 3, seed: 7 });
    const ledger = await haggle(page, 7, (h) => (h.sips === 0 ? { verb: 'refuse' } : { verb: 'inspect' }), true);
    expect([ledger.end.result, ledger.lines.length]).toEqual([{ kind: 'no-deal' }, 8]);
    await readLedger(page, ledger);
  });
});

describe.concurrent('small things', { timeout: 110_000 }, () => {
  it('the slider closes with Escape or “Back”, and the focus goes back to the buttons', async ({ visit }) => {
    const page = await visit({ width: 1360, height: 768 });
    await tabTo(page, en.sitDown); await page.keyboard.press('Enter'); await settled(page);
    await page.keyboard.press('Digit1');
    // The first number is the one in the tip or 85% of her price, and an insult is announced before it is sent.
    expect(await page.locator('.offering input').getAttribute('aria-valuetext')).toBe('2,980 akçe');
    await page.getByRole('button', { name: en.more }).click();
    expect(await page.locator('.offering [role="status"]').innerText()).toBe('2,990 akçe');
    for (let i = 0; i < 2; i++) await page.getByRole('button', { name: en.less }).click();
    expect(await page.locator('.offering [role="status"]').innerText()).toBe('2,970 akçe');
    await page.locator('.offering input').focus();
    await page.keyboard.press('Home');
    expect(await page.locator('.offering .note').innerText()).toContain('1,750 akçe'.replace(' akçe', ''));
    for (const back of [false, true]) {
      if (back) { await page.keyboard.press('Digit1'); await page.getByRole('button', { name: en.back, exact: true }).click(); } else await page.keyboard.press('Escape');
      expect(await page.locator('.offering').count()).toBe(0);
      await page.waitForFunction(() => document.activeElement!.matches('.controls .offer'));
    }
    expect(await page.locator('.tea').innerText()).toMatch(/7 sips left/i);
  });

  it('a press ends the waiting in a turn, and no move is lost or made twice', async ({ visit }) => {
    const page = await visit({ width: 360, height: 664, dpr: 3, seed: 15, still: false });
    await page.locator('.controls button').click();
    // From here on the clock of the page stands still, so only the second press can end a turn.
    await page.clock.install(); await page.clock.pauseAt(Date.now() + 1000);
    for (let left = 6; left > 0; left--) {
      // First an insult, which shows on her at once.
      if (left === 6) for (const key of ['Digit1', 'Home', 'Enter']) await page.keyboard.press(key);
      else await page.locator('.controls .inspect').click();
      expect(await page.locator(`.stage[data-busy]${left === 6 ? '[data-pose="yok-artik"]' : ''}`).count()).toBe(1);
      await page.locator('.controls .inspect').click();
      await settled(page);
      expect(await page.locator('.tea').innerText()).toMatch(new RegExp(`${left} sips? left`, 'i'));
    }
  });

  it('on a phone the buttons stay where they are in a turn, and in most windows from turn to turn as well', async ({ visit }) => {
    for (const [width, height, dpr] of [[390, 664, 3], [375, 553, 2]] as const) {
      const page = await visit({ width, height, dpr, still: false }), turns: number[][] = [];
      await page.locator('.controls button').click();
      // Where the buttons are in every frame, from the one after the press to the first one of the next move
      for (const verb of ['refuse', 'inspect', 'renegotiate', 'inspect']) turns.push(await page.evaluate((verb) => new Promise<number[]>((done) => {
        const stage = document.querySelector('.stage')!, controls = document.querySelector('.controls')!, seen = new Set<number>();
        const look = () => {
          seen.add(Math.round(controls.getBoundingClientRect().top - stage.getBoundingClientRect().top));
          if (stage.matches('[data-busy]')) requestAnimationFrame(look); else done([...seen]);
        };
        controls.querySelector<HTMLElement>(`.${verb}`)!.click();
        requestAnimationFrame(look);
      }), verb));
      expect(turns.map((places) => places.length)).toEqual([1, 1, 1, 1]);
      if (height > 600) expect(new Set(turns.flat()).size).toBe(1);
      await page.close();
    }
  });

  it('after “Sit down” the whole stage is in the window, and it stays there', async ({ visit }) => {
    // Two of these windows are just high enough for the wide stage. The last one is a phone on its side.
    for (const [width, height, dpr] of [[1440, 789, 2], [1536, 695, 1.25], [1366, 607, 1], [1366, 572, 1], [1093, 468, 1.25], [1280, 552, 1.5], [1024, 690, 2], [768, 954, 2], [390, 664, 3], [844, 390, 3]] as const) {
      const page = await visit({ width, height, dpr }), whole = () => page.waitForFunction(() => {
        const { top, bottom } = document.querySelector('.stage')!.getBoundingClientRect();
        return top > -1 && bottom < innerHeight + 1 && document.querySelector('.tip');
      });
      // A player with a finger scrolls just as far as the first button needs.
      await page.evaluate(() => scrollBy(0, document.querySelector('.controls')!.getBoundingClientRect().bottom + 8 - innerHeight));
      await page.locator('.controls button').click();
      await whole(); await inOrder(page);
      // The second tip is one of the longest.
      await page.keyboard.press('Digit2'); await settled(page);
      await whole(); await inOrder(page);
      await page.close();
    }
  });

  it('every button is at least 44 pixels high, and with colours of the system nothing else lies on the picture or on her price', async ({ visit }) => {
    // In the first three windows a game pixel is less than two CSS pixels.
    for (const [width, height, dpr] of [[1745, 855, 1.1], [1000, 695, 1.25], [1205, 640, 2.125], [1360, 768, 1], [360, 664, 2], [844, 390, 3]] as const) {
      const page = await visit({ width, height, dpr, forced: true }), small = () => page.locator('.game :is(button, input)').evaluateAll((all) =>
        all.map((e) => ({ name: e.textContent, ...e.getBoundingClientRect().toJSON() })).filter((e) => Math.min(e.width, e.height) < 43.95));
      expect(await page.evaluate(() => { const [row, button] = ['.controls', '.controls button'].map((part) => document.querySelector(part)!.getBoundingClientRect()); return row!.width - button!.width; })).toBeLessThan(1);
      expect(await small()).toEqual([]);
      await page.locator('.controls button').click(); await settled(page); expect(await small()).toEqual([]);
      await page.keyboard.press('Digit1'); await page.locator('.offering').waitFor(); expect(await small()).toEqual([]);
      await awake(page); expect(await outOfPlace(page)).toEqual([]);
      await page.close();
    }
  });

  it('with letters up to twice as large, nothing is cut off, sticks out or lies on something else, from the door to the ledger', async ({ visit }) => {
    // Twice as large, a long word in what she says may be wider than her box. The last one is an ordinary size in a very narrow window.
    for (const [width, height, font, seed] of [[1360, 768, 24], [360, 664, 24], [320, 640, 32, 15], [430, 740, 32, 15], [844, 390, 24, 15], [667, 375, 32, 15], [280, 640, 16, 15]] as const) {
      const page = await visit({ width, height, font, ...(seed && { seed }) });
      const whole = async () => { await inOrder(page, font > 24 ? '.box, .tip' : 'none'); expect(await outOfPlace(page)).toEqual([]); };
      await whole(); await page.locator('.controls button').click(); await settled(page); await whole();
      await page.keyboard.press('Digit1'); await whole();
      // An insult, and then every move that is left. A second press ends the show of each turn.
      for (const key of ['Home', 'Enter', 'Digit4']) await page.keyboard.press(key);
      await settled(page); await whole();
      while (!(await page.locator('.ledger').count())) { await awake(page); await page.locator('.controls :is(.inspect, .refuse)').last().click(); await page.keyboard.press('Digit4'); await settled(page); await whole(); }
      await page.close();
    }
  });

  it('a key that is held down is one move', async ({ visit }) => {
    const page = await visit({ width: 1360, height: 768, seed: 7 }), tea = page.locator('.tea');
    const hold = async (key: string) => { for (let i = 0; i < 25; i++) await page.keyboard.down(key); await page.keyboard.up(key); await settled(page); };
    await tabTo(page, en.sitDown); await hold('Enter');
    expect(await tea.innerText()).toMatch(/7 sips left/i);
    await tabTo(page, en.inspect); await hold('Enter');
    expect(await tea.innerText()).toMatch(/6 sips left/i);
    await hold('Digit4');
    expect(await tea.innerText()).toMatch(/5 sips left/i);
    // The key that opens the slider does not send the offer too.
    await tabTo(page, en.offer); await hold('Enter');
    expect([await page.locator('.offering').count(), await tea.innerText()]).toEqual([1, expect.stringMatching(/5 sips left/i)]);
  });

  it('the number keys go on working after a click on the picture, on her words or on the sound', async ({ visit }) => {
    const page = await visit({ width: 1360, height: 768, seed: 7 });
    await page.locator('.controls button').click(); await settled(page);
    for (const [i, part] of ['.picture', '.box', '.tea', '.game-bar button'].entries()) {
      await page.locator(part).click(); await page.keyboard.press('Digit4'); await settled(page);
      expect(await page.locator('.tea').innerText()).toMatch(new RegExp(`${6 - i} sips? left`, 'i'));
    }
  });

  it('the second tap of a double tap does not press the button that comes next', async ({ visit }) => {
    const page = await visit({ width: 390, height: 664, dpr: 3, seed: 7 });
    await page.locator('.controls button').click();
    for (let left = 7; left > 0; left--) { await settled(page); await page.locator('.controls .inspect').click(); }
    await settled(page);
    // What a tap would hit in the moment when “Play again” comes to the place of “Take it”
    const hit = await page.evaluate(() => new Promise((done) => {
      const stage = document.querySelector('.stage')!;
      new MutationObserver((_, watcher) => {
        const again = document.querySelector('.again')?.getBoundingClientRect();
        if (again) { watcher.disconnect(); done(document.elementFromPoint(again.x + again.width / 2, again.y + again.height / 2)?.closest('button')?.className ?? 'no button'); }
      }).observe(stage, { childList: true, subtree: true });
      stage.querySelector<HTMLElement>('.controls .offer')!.click();
    }));
    expect(hit).toBe('no button');
    // A little later it works.
    await page.locator('.again').click(); await settled(page);
    expect(await page.locator('.tea').innerText()).toMatch(/7 sips left/i);
  });

  it('a second press of the same key does not leave the shop', async ({ visit }) => {
    for (const key of ['Digit2', 'Space']) {
      const page = await visit({ width: 1360, height: 768, seed: 5, still: false });
      await page.locator('.controls button').click(); await settled(page);
      for (let left = 7; left > 1; left--) { await page.keyboard.press('Digit4'); await page.keyboard.press('Digit4'); await settled(page); }
      if (key === 'Space') await tabTo(page, en.refuse);
      // The first press is a move, the second ends its show, and the third comes when “Leave” has just taken the place of “Refuse”.
      for (let i = 0; i < 3; i++) await page.keyboard.press(key);
      await settled(page);
      expect([await page.locator('.stage').getAttribute('data-moment'), await focused(page) === en.leave.toLowerCase()]).toEqual(['last', key === 'Space']);
      await awake(page); await page.keyboard.press(key); await page.locator('.ledger').waitFor();
      await page.close();
    }
  });

  it('a press between the end of a turn and the drawing of the new buttons does not leave the shop either', async ({ visit }) => {
    const page = await visit({ width: 1360, height: 768, seed: 5 });
    /** Refuses with the last sip, waits for the end of the turn, and says how many timers it had. After one of them, “Refuse” is pressed again at once. */
    const refuse = async (again: number) => {
      await page.locator('.controls button').first().click(); await settled(page);
      for (let left = 7; left > 1; left--) { await page.keyboard.press('Digit4'); await page.keyboard.press('Digit4'); await settled(page); }
      return page.evaluate((again) => new Promise<number>((done) => {
        const later = window.setTimeout, { port1, port2 } = new MessageChannel(), stage = document.querySelector<HTMLElement>('.stage')!, button = stage.querySelector<HTMLElement>('.refuse')!;
        let timers = 0;
        // This message comes before the one with which React begins to draw.
        port1.onmessage = () => button.click();
        window.setTimeout = ((run: () => void, ms: number) => later(() => { run(); if (++timers === again) port2.postMessage(0); }, ms)) as typeof setTimeout;
        new MutationObserver((_, watcher) => { if (!stage.dataset.busy) { watcher.disconnect(); window.setTimeout = later; done(timers); } }).observe(stage, { attributes: true });
        button.click();
      }), again);
    };
    const timers = await refuse(0);
    await awake(page); await page.locator('.controls .refuse').click(); await page.locator('.again').waitFor(); await awake(page);
    expect([await refuse(timers), await page.locator('.stage').getAttribute('data-moment')]).toEqual([timers, 'last']);
  });

  it('whoever leaves the game during a turn keeps the focus, and whoever stays gets it back', async ({ visit }) => {
    const page = await visit({ width: 1360, height: 768, seed: 7, still: false }), theme = page.locator('#theme-select');
    await page.locator('.controls button').click(); await settled(page);
    for (let left = 7; left > 1; left--) { await page.locator('.controls .inspect').click(); await page.locator('.controls .inspect').click(); await settled(page); }
    // With the last sip the buttons change. Then the group has the focus that the button had.
    await page.locator('.controls .inspect').click(); await settled(page);
    expect(await focused(page)).toBe(en.yourMove.toLowerCase());
    await page.locator('.controls .offer').click(); await theme.focus(); await settled(page);
    await page.locator('.again').waitFor();
    expect(await theme.evaluate((e) => e === document.activeElement)).toBe(true);
  });

  it('the tips come again until the first haggle has reached a deal or her last price', async ({ visit }) => {
    const page = await visit({ width: 390, height: 664, dpr: 3 }), bar = page.locator('.game-bar p');
    await page.locator('.controls button').click();
    // Whoever walks away three times is soon alone.
    while (!(await page.locator('.ledger').count())) { await page.locator('.controls .refuse').click(); await settled(page); }
    expect(await bar.innerText()).toBe(en.bar.first);
    await page.locator('.again').click(); await settled(page);
    expect(await page.locator('.tip').innerText()).toContain(en.tips.warm);
    for (let left = 7; left > 0; left--) { await page.locator('.controls .inspect').click(); await settled(page); }
    await page.locator('.controls .refuse').click(); await settled(page);
    await page.locator('.again').click(); await settled(page);
    expect([await bar.innerText(), await page.locator('.tip').count()]).toEqual([en.bar.other, 0]);
  });

  it('a second tab does not forget the haggles of the first', async ({ visit }) => {
    const page = await visit({ width: 390, height: 664, dpr: 3, seed: 7 }), other = await page.context().newPage();
    const stored = () => page.evaluate(() => { const { haggles, muted, faces } = JSON.parse(localStorage.getItem('terazideki-kedi')!); return [haggles, muted, faces.usta?.flat().reduce((a: number, b: number) => a + b) ?? 0]; });
    await other.goto(page.url()); await other.locator('.stage').waitFor();
    await page.locator('.controls button').click(); await settled(page);
    for (let left = 7; left > 0; left--) { await page.locator('.controls .inspect').click(); await settled(page); }
    await page.locator('.controls .offer').click(); await settled(page);
    expect(await stored()).toEqual([4, true, 8]);
    await other.locator('.game-bar button').click();
    expect(await stored()).toEqual([4, false, 8]);
    // After the first deal of the day she is no longer sure to be warm, and says so.
    expect(await page.locator('.ledger').innerText()).toContain(en.ledger.movesLucky);
    await page.reload(); expect(await page.locator('.box .line').innerText()).toContain(en.greeting.later);
  });

  it('the sound can be muted, and the choice stays after a reload', async ({ visit }) => {
    const page = await visit({ width: 1360, height: 768 }), sound = page.locator('.game-bar button');
    // Its name stays the same. Only its state changes.
    expect(await page.getByRole('button', { name: en.bar.sound, exact: true }).count()).toBe(1);
    expect([await sound.innerText(), await sound.getAttribute('aria-pressed')]).toEqual(['Sound on', 'true']);
    await page.addInitScript(() => { const made: AudioContext[] = [], Real = AudioContext; Object.assign(window, { made, AudioContext: class extends Real { constructor() { super(); made.push(this); } } }); });
    const sounds = () => page.evaluate(() => (window as unknown as { made: AudioContext[] }).made.filter(({ state }) => state === 'running').length);
    await sound.click();
    await page.reload();
    expect([await sound.innerText(), await sound.getAttribute('aria-pressed')]).toEqual(['Sound off', 'false']);
    await page.locator('.controls button').click(); await settled(page); expect(await sounds()).toBe(0);
    for (const on of [1, 0]) { await sound.click(); await expect.poll(sounds).toBe(on); }
    expect(await page.getByRole('button', { name: en.bar.sound, exact: true }).count()).toBe(1);
  });

  it('the bracelet in 3D is sharp, turns to the end, and gives way to the still picture when the graphics chip is taken away', async ({ visit }) => {
    const page = await visit({ width: 390, height: 664, dpr: 3, args: SOFTWARE, still: false }), canvas = page.locator('.jewel canvas');
    await bracelet(page);
    expect(await canvas.evaluate((c: HTMLCanvasElement) => [c.width / c.getBoundingClientRect().width, getComputedStyle(c).imageRendering])).toEqual([expect.closeTo(3, 1), 'auto']);
    await page.locator('.controls button').click();
    /** Inspects, and says when the bracelet was drawn for the last time. More presses can follow, each at its own moment. */
    const turns = (...more: number[]) => page.evaluate((more) => new Promise<number>((done) => {
      const gl = WebGL2RenderingContext.prototype, start = performance.now();
      let last = 0;
      // Without the triangles, software is as fast as a graphics chip.
      gl.drawElements = gl.drawElementsInstanced = () => { last = performance.now() - start; };
      for (const ms of [0, ...more]) setTimeout(() => document.querySelector<HTMLElement>('.controls .inspect')!.click(), ms);
      setTimeout(() => done(last), 2500);
    }), more);
    // The loupe comes after 450 ms, and the bracelet turns for 1100. The move is over before that, because her price stays.
    expect(await turns()).toBeGreaterThan(1500);
    // The second press ends the show, and the third is a move that needs the loupe again. The first turn goes on to its end.
    expect(await turns(500, 900)).toBeLessThan(2000);
    await settled(page); await page.emulateMedia({ reducedMotion: 'reduce' });
    expect(await turns()).toBe(0);
    await canvas.evaluate((c: HTMLCanvasElement) => c.getContext('webgl2')!.getExtension('WEBGL_lose_context')!.loseContext());
    await stillPicture(page);
    expect(await canvas.isVisible()).toBe(false);
  });

  it('the page also works when it is opened from the disk, and it does not wait for 3D that is drawn in software', async () => {
    const context = await browsers.get(SOFTWARE)!.newContext({ viewport: { width: 360, height: 664 } }), page = await context.newPage(), wrong: string[] = [];
    page.on('pageerror', (e) => wrong.push(e.message));
    await page.goto(new URL('index.html', folder).href);
    await stillPicture(page);
    await page.addInitScript(drawAnyway); await page.reload();
    await bracelet(page);
    await page.locator('.controls button').click();
    await page.keyboard.press('Digit2'); await settled(page);
    expect(await page.locator('.tea').innerText()).toMatch(/6 sips left/i);
    expect(wrong).toEqual([]);
    await context.close();
  });
});

test('THIRD-PARTY.txt has every package that the page uses, with its version and all of its licence', () => {
  const list = readFileSync(new URL('THIRD-PARTY.txt', folder), 'utf8');
  // The files of the fonts begin with the name of their package.
  const fonts = new Set(readdirSync(new URL('fonts/', folder)).map((file) => `@fontsource/${/^[a-z-]+?(-\d+)?(?=-latin)/.exec(file)![0]}`));
  expect(fonts.size).toBeGreaterThan(0);
  for (const name of ['react', 'react-dom', 'scheduler', 'three', ...fonts]) {
    const home = new URL(`source/node_modules/${name}/`, folder), { version, license } = JSON.parse(readFileSync(new URL('package.json', home), 'utf8'));
    const licence = readFileSync(new URL(readdirSync(home).find((file) => /^licen[cs]e/i.test(file))!, home), 'utf8').trim();
    expect([name, list.includes(`${name} ${version} (${license})`), list.includes(licence)]).toEqual([name, true, true]);
  }
});

test('the page weighs little, and app.js has no sentence of the page in it', () => {
  const [js, css, words] = ['app.js', 'app.css', 'words.en.js'].map((name) => readFileSync(new URL(name, folder)));
  const size = (file: Buffer) => gzipSync(file, { level: 9 }).length;
  expect(size(js!) + size(css!)).toBeLessThan(120_000);
  expect(size(words!)).toBeLessThan(20_000);
  const strings = (value: unknown): string[] => (typeof value === 'string' ? [value] : Object.values(value as object).flatMap(strings));
  for (const text of strings(en).filter((s) => s.length > 12)) expect(js!.includes(text), text).toBe(false);
});
