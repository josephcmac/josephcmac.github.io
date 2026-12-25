/** Whole haggles in Chrome, played with the keyboard alone, beside the same haggles in the engine. */
import { readFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { chromium, type Browser, type BrowserContext, type Page } from 'playwright-core';
import { afterAll, beforeAll, describe, expect, test } from 'vitest';
import type { Ledger } from '../src/app/ledger.ts';
import { openSession } from '../src/app/session.ts';
import { teller } from '../src/app/tell.ts';
import { FIRST_SEED, tip } from '../src/app/tips.ts';
import { usta } from '../src/content/usta.ts';
import { woven } from '../src/content/woven.ts';
import type { Move, Visible } from '../src/engine/types.ts';
import en from '../src/words/en.ts';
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

interface Setting { width: number; height: number; dpr?: number; args?: string[]; seed?: number; still?: boolean }

const it = test.extend<{ visit(setting: Setting): Promise<Page> }>({
  /** Opens the page for a new player, or with a `seed` for one who has played before. In the end nothing may have gone wrong. */
  visit: async ({}, use) => {
    const opened: BrowserContext[] = [], wrong: string[] = [];
    await use(async ({ width, height, dpr = 1, args = FLAT, seed, still = true }) => {
      const context = await browsers.get(args)!.newContext({ viewport: { width, height }, deviceScaleFactor: dpr, reducedMotion: still ? 'reduce' : 'no-preference' });
      const page = await context.newPage();
      page.setDefaultTimeout(30_000);
      opened.push(context);
      page.on('console', (m) => { if (m.type() === 'error') wrong.push(`console: ${m.text()}`); });
      page.on('pageerror', (e) => wrong.push(`error: ${e.message}`));
      page.on('request', (r) => { if (!r.url().startsWith(site.origin) && !/^(data|blob):/.test(r.url())) wrong.push(`another site: ${r.url()}`); });
      page.on('response', (r) => { if (r.status() >= 400) wrong.push(`${r.status()}: ${r.url()}`); });
      if (args === SOFTWARE) await page.addInitScript(drawAnyway);
      if (seed !== undefined) {
        await page.addInitScript((n) => {
          localStorage.setItem('terazideki-kedi', JSON.stringify({ v: 1, haggles: 3, lastDay: null, muted: true, faces: {} }));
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
/** The name of what has the focus, as a screen reader says it: without the parts that are hidden from it. */
const focused = (page: Page) => page.evaluate(() => {
  const e = document.activeElement!.cloneNode(true) as HTMLElement;
  e.querySelectorAll('[aria-hidden="true"]').forEach((hidden) => hidden.remove());
  return (e.getAttribute('aria-label') ?? e.textContent!).trim().toLowerCase();
});
async function tabTo(page: Page, name: string) {
  for (let i = 0; i < 30; i++) {
    await page.keyboard.press('Tab');
    if (await focused(page) === name.toLowerCase()) return;
  }
  throw new Error(`The Tab key never reaches “${name}”`);
}

/** Nothing sticks out to the side, no text has a gap in it, and every button and picture has a name or is hidden. */
async function inOrder(page: Page) {
  // After a change of the window the stage needs a moment to find its new size.
  await page.waitForFunction(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth);
  const found = await page.evaluate(() => ({
    cut: [...document.querySelectorAll<HTMLElement>('.stage :is(p, button, li, small, .plaque)')]
      .filter((e) => e.offsetParent && !e.closest('.visually-hidden') && (e.scrollWidth > e.clientWidth + 1 || e.scrollHeight > e.clientHeight + 1)).map((e) => e.innerText),
    nameless: [...document.querySelectorAll<HTMLElement>('.game :is(button, input, canvas, img, svg)')]
      .filter((e) => !e.closest('[aria-hidden="true"], [role="img"]') && !(e.innerText?.trim() || e.getAttribute('aria-label') || e.getAttribute('alt') === '')).map((e) => e.outerHTML),
    text: document.querySelector<HTMLElement>('.game')!.innerText,
    fonts: [...document.fonts].filter((f) => f.status === 'error').map((f) => f.family),
  }));
  expect(found.text).not.toMatch(/[{}]|undefined|NaN|\[object/);
  expect({ ...found, text: '' }).toEqual({ cut: [], nameless: [], text: '', fonts: [] });
}

/** Plays one haggle to its end in the page, and the same moves in the engine. After each move both must agree. */
async function haggle(page: Page, seed: number, choose: (h: Visible, before: readonly Visible[]) => Move, digits: boolean): Promise<Ledger> {
  const twin = openSession(woven, usta, seed, true), before: Visible[] = [];
  await tabTo(page, en.sitDown);
  await page.keyboard.press('Enter');
  for (let h = twin.view(); !h.result; h = twin.view()) {
    await settled(page); await inOrder(page);
    expect(await page.locator('.asks .price').innerText()).toContain(say.coins(h.ask));
    expect(await page.locator('.tea').innerText()).toMatch(new RegExp(say.sips(h), 'i'));
    expect(await page.locator('.box .look').innerText()).toBe(say.look(h));
    // Nothing gives her away before the end.
    expect(await page.locator('.ledger').count()).toBe(0);
    const move = choose(h, before);
    before.push(h);
    // At her last price the first two buttons take it or leave.
    if (digits) await page.keyboard.press(`Digit${['offer', 'refuse', 'renegotiate', 'inspect'].indexOf(move.verb) + 1}`);
    else {
      await tabTo(page, h.sips > 0 ? en[move.verb] : move.verb === 'offer' ? en.takeIt.replace('{price}', say.coins(h.ask)) : en.leave);
      await page.keyboard.press('Space');
    }
    if (h.sips > 0 && move.verb === 'offer') {
      const slider = page.locator('.offering input');
      expect(await focused(page)).toBe(en.yourOffer.toLowerCase());
      for (let at = Number(await slider.inputValue()); at !== move.amount; at += 10 * Math.sign(move.amount - at)) await page.keyboard.press(move.amount > at ? 'ArrowRight' : 'ArrowLeft');
      await inOrder(page);
      await page.keyboard.press('Enter');
    }
    const events = twin.press(move);
    expect(events.length).toBeGreaterThan(0);
    // A screen reader hears one text for each move.
    await page.waitForFunction((n) => document.querySelectorAll('[role="log"] p').length === n, before.length + 1);
  }
  await settled(page); await inOrder(page);
  return twin.ledger()!;
}

/** The ledger button takes the keyboard to the ledger, and the numbers there are those of `review`. */
async function readLedger(page: Page, ledger: Ledger, widths = [320, 360, 768, 1024, 1360, 1920]) {
  await tabTo(page, en.ledgerButton);
  await page.keyboard.press('Enter');
  expect(await focused(page)).toBe(en.ledger.title.toLowerCase());
  await page.waitForFunction(() => { const { top, bottom } = document.getElementById('ledger-title')!.getBoundingClientRect(); return top >= 0 && bottom <= innerHeight; });
  const figures = await page.locator('.ledger-figures dd').allInnerTexts(), { result } = ledger.end;
  expect(figures.slice(0, 3)).toEqual([result?.kind === 'deal' ? say.coins(result.price) : en.noDealShort, say.coins(ledger.floor), `${Math.round(100 * ledger.won)}%`]);
  const rows = page.locator('.ledger-moves tbody tr');
  expect(await rows.count()).toBe(ledger.lines.length);
  for (const [i, line] of ledger.lines.entries()) {
    const shown = await rows.nth(i).locator('.chance').allInnerTexts();
    line.odds.forEach((p, j) => { if (p > 0.005 && p < 0.995) expect(shown[j]).toBe(`${Math.round(100 * p)}%`); });
  }
  for (const width of widths) { await page.setViewportSize({ width, height: 800 }); await inOrder(page); }
}

const stillPicture = async (page: Page) => expect(await page.locator('.jewel img').evaluate((img: HTMLImageElement) => img.decode().then(() => img.naturalWidth))).toBeGreaterThan(200);
/** Waits until the bracelet is drawn in 3D: jewel.js was found, and its canvas is not empty. */
const bracelet = (page: Page) => page.waitForFunction(() => {
  const canvas = document.querySelector<HTMLCanvasElement>('.jewel canvas')!, small = document.createElement('canvas').getContext('2d')!;
  small.drawImage(canvas, 0, 0, 20, 20);
  return small.getImageData(0, 0, 20, 20).data.filter((value, i) => i % 4 === 3 && value > 200).length > 80;
});

describe.concurrent('a whole haggle with the keyboard alone', { timeout: 110_000 }, () => {
  it('the first one on a phone without WebGL, with the number keys and as the tips say', async ({ visit }) => {
    const page = await visit({ width: 360, height: 664, dpr: 3 });
    expect(await page.evaluate(() => document.createElement('canvas').getContext('webgl2'))).toBeNull();
    await stillPicture(page);
    const ledger = await haggle(page, FIRST_SEED, (h, before) => tip(h, before).move, true);
    expect(ledger.end.result).toEqual({ kind: 'deal', price: 2990 });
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
  it('the slider closes with Escape, and the focus goes back to the buttons', async ({ visit }) => {
    const page = await visit({ width: 1360, height: 768 });
    await tabTo(page, en.sitDown); await page.keyboard.press('Enter'); await settled(page);
    await page.keyboard.press('Digit1');
    // The first number is the one in the tip or 85% of her price, and an insult is announced before it is sent.
    expect(await page.locator('.offering input').getAttribute('aria-valuetext')).toBe('2,980 akçe');
    await page.keyboard.press('Home');
    expect(await page.locator('.offering .note').innerText()).toContain('1,750 akçe'.replace(' akçe', ''));
    await page.keyboard.press('Escape');
    expect(await page.locator('.offering').count()).toBe(0);
    await page.waitForFunction(() => document.activeElement!.matches('.controls .offer'));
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

  it('the sound can be muted, and the choice stays after a reload', async ({ visit }) => {
    const page = await visit({ width: 1360, height: 768 }), sound = page.locator('.game-bar button');
    expect([await sound.innerText(), await sound.getAttribute('aria-pressed')]).toEqual(['Sound on', 'true']);
    await sound.click();
    await page.reload();
    expect([await sound.innerText(), await sound.getAttribute('aria-pressed')]).toEqual(['Sound off', 'false']);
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

test('the page weighs little, and app.js has no sentence of the page in it', () => {
  const [js, css, words] = ['app.js', 'app.css', 'words.en.js'].map((name) => readFileSync(new URL(name, folder)));
  const size = (file: Buffer) => gzipSync(file, { level: 9 }).length;
  expect(size(js!) + size(css!)).toBeLessThan(120_000);
  expect(size(words!)).toBeLessThan(20_000);
  const strings = (value: unknown): string[] => (typeof value === 'string' ? [value] : Object.values(value as object).flatMap(strings));
  for (const text of strings(en).filter((s) => s.length > 12)) expect(js!.includes(text), text).toBe(false);
});
