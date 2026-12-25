/** Whole haggles in Chrome, played with the keyboard alone, beside the same haggles in the engine. */
import { readdirSync, readFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { chromium, type Browser, type BrowserContext, type Page } from 'playwright-core';
import { afterAll, beforeAll, describe, expect, test } from 'vitest';
import { bluffs, fits, noFaces, tally, wilson, type Ledger, type Line } from '../src/app/ledger.ts';
import { openSession } from '../src/app/session.ts';
import { teller } from '../src/app/tell.ts';
import { FIRST_SEED, tip, type Step } from '../src/app/tips.ts';
import { usta } from '../src/content/usta.ts';
import { woven } from '../src/content/woven.ts';
import { MOODS, type Move, type Visible } from '../src/engine/types.ts';
import en from '../src/words/en.ts';
import { TURKISH } from '../src/app/i18n.ts';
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

interface Setting { width: number; height: number; dpr?: number; args?: string[]; seed?: number; still?: boolean; font?: number }

const it = test.extend<{ visit(setting: Setting): Promise<Page> }>({
  /** Opens the page for a new player, or with a `seed` for one who has played before. In the end nothing may have gone wrong. */
  visit: async ({}, use) => {
    const opened: BrowserContext[] = [], wrong: string[] = [];
    await use(async ({ width, height, dpr = 1, args = FLAT, seed, still = true, font }) => {
      const context = await browsers.get(args)!.newContext({ viewport: { width, height }, deviceScaleFactor: dpr, reducedMotion: still ? 'reduce' : 'no-preference' });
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

/** Nothing sticks out to the side or is cut off, and no text is missing, has a gap in it or breaks inside a word. Every
 *  button and picture has a name or is hidden. */
async function inOrder(page: Page) {
  // After a change of the window the stage needs a moment to find its new size.
  await page.waitForFunction(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth);
  const found = await page.evaluate(() => {
    // A narrow ledger has the names of its columns in every row, and its head only for a screen reader.
    const inSight = (e: Element) => e.checkVisibility() && !e.closest('.visually-hidden') && (e.closest('thead')?.clientWidth ?? 9) > 1;
    const seen = (parts: string) => [...document.querySelectorAll<HTMLElement>(`.game :is(${parts})`)].filter(inSight);
    const broken: string[] = [], texts = document.createTreeWalker(document.querySelector('.game')!, NodeFilter.SHOW_TEXT), range = new Range();
    for (let text: Text; (text = texts.nextNode() as Text); ) {
      if (!inSight(text.parentElement!)) continue;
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
      fonts: [...document.fonts].filter((f) => f.status === 'error').map((f) => f.family),
    };
  });
  expect(found.text).not.toMatch(/[{}]|undefined|NaN|\[object/);
  expect({ ...found, text: '' }).toEqual({ broken: [], cut: [], empty: [], nameless: [], text: '', fonts: [] });
}

/** Plays one haggle to its end in the page, and the same moves in the engine. After each move both must agree. */
async function haggle(page: Page, seed: number, choose: (h: Visible, past: readonly Step[]) => Move, digits: boolean): Promise<Ledger> {
  const twin = openSession(woven, usta, seed, true), past: Step[] = [], log = page.locator('[role="log"] p');
  const teaches = (await page.locator('.game-bar p').innerText()) === en.bar.first;
  await tabTo(page, en.sitDown);
  await page.keyboard.press('Enter');
  for (let h = twin.view(); !h.result; h = twin.view()) {
    await settled(page); await inOrder(page);
    expect(await page.locator('.asks .price').innerText()).toContain(say.coins(h.ask));
    expect(await page.locator('.tea').innerText()).toMatch(new RegExp(say.sips(h), 'i'));
    expect(await page.locator('.box .look').innerText()).toBe(say.look(h));
    // The first haggle has a tip for each move, and a screen reader hears it too.
    expect(await page.locator('.tip').allInnerTexts()).toEqual(teaches ? [`${en.tipLabel.toUpperCase()} ${say.tip(tip(h, past))}`] : []);
    if (teaches) expect(await log.last().innerText()).toContain(say.tip(tip(h, past)));
    // Nothing gives her away before the end.
    expect(await page.locator('.ledger').count()).toBe(0);
    const move = choose(h, past);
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
    past.push({ before: h, how: events.find((e) => e.type === 'answer')?.how ?? null });
    // A screen reader hears one text for each move, and the shouts in it with a Turkish voice.
    await page.waitForFunction((n) => document.querySelectorAll('[role="log"] p').length === n, past.length + 1);
    expect(await log.last().locator('[lang="tr"]').allInnerTexts()).toEqual(events.filter((e) => e.type === 'shout').map((e) => TURKISH.shouts[e.line]));
  }
  await settled(page); await inOrder(page);
  return twin.ledger()!;
}

/** A row of the ledger, as the page has to write it. */
function row(l: Line): string[] {
  const w = en.ledger, chance = (p: number) => (p > 1e-9 && p < 0.005 ? '<1%' : p > 0.995 && p < 1 - 1e-9 ? '>99%' : `${Math.round(100 * p)}%`);
  const pressed = l.amount === l.ask ? en.takeIt.replace('{price}', say.coins(l.ask)) : l.sips === 0 ? en.leave : l.amount === null ? en[l.pressed] : en.offerThis.replace('{amount}', say.coins(l.amount));
  return [
    String(l.sips), en.moods[l.face] + (l.face === l.mood ? '' : ` ${w.bluff}`), l.cat ? en.moods[l.cat] : w.none,
    ...MOODS.map((mood, i) => chance(l.odds[i]!) + (mood === l.mood ? ` ${w.trueMood}` : '')),
    pressed + (l.how === 'insult' ? ` ${w.insult}` : ''),
    l.sips === 0 ? w.none : en[l.suited] + (l.suited === 'offer' ? w.atMost.replace('{amount}', say.coins(l.most)) : '') + (fits(l) ? '' : ` ${w.differs}`),
    say.coins(l.ask), l.floor[0] === l.floor[1] ? say.coins(l.floor[0]) : w.range.replace('{low}', say.coins(l.floor[0])).replace('{high}', say.coins(l.floor[1])),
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
  const table = (name: string) => page.locator(`${name} tbody tr`).evaluateAll((rows) => rows.map((r) => [...r.children].map((cell) => cell.textContent!)));
  expect(await table('.ledger-moves')).toEqual(ledger.lines.map(row));
  // Her faces are counted from the second haggle on. The players of these tests have seen no other ones.
  if (await page.locator('.ledger-matrix').count()) {
    const faces = tally(noFaces(), ledger.lines), { seen, bluffed } = bluffs(faces), [low, high] = wilson(bluffed, seen).map((p) => `${Math.round(100 * p)}%`);
    expect(await table('.ledger-matrix')).toEqual(MOODS.map((mood, i) => [en.moods[mood], ...faces[i]!.map(String)]));
    const verdict = await page.locator('.ledger-matrix + p').innerText();
    for (const part of [bluffed, seen, `${Math.round((100 * bluffed) / seen)}%`, low, high]) expect(verdict).toContain(String(part));
  } else expect(await page.locator('.ledger').innerText()).toContain(en.ledger.firstNote);
  for (const width of widths) { await page.setViewportSize({ width, height: 800 }); await inOrder(page); }
}

const stillPicture = async (page: Page) => expect(await page.locator('.jewel img').evaluate((img: HTMLImageElement) => img.decode().then(() => img.naturalWidth))).toBeGreaterThan(200);
/** Waits until the bracelet is drawn in 3D: jewel.js was found, and its canvas is not empty. */
const bracelet = (page: Page) => page.waitForFunction(() => {
  const canvas = document.querySelector<HTMLCanvasElement>('.jewel canvas'), small = document.createElement('canvas').getContext('2d')!;
  if (!canvas) return false;
  small.drawImage(canvas, 0, 0, 20, 20);
  return small.getImageData(0, 0, 20, 20).data.filter((value, i) => i % 4 === 3 && value > 200).length > 80;
});

describe.concurrent('a whole haggle with the keyboard alone', { timeout: 110_000 }, () => {
  it('the first one on a phone without WebGL, with the number keys and as the tips say', async ({ visit }) => {
    const page = await visit({ width: 360, height: 664, dpr: 3 });
    expect(await page.evaluate(() => document.createElement('canvas').getContext('webgl2'))).toBeNull();
    await stillPicture(page);
    const ledger = await haggle(page, FIRST_SEED, (h, past) => tip(h, past).move, true);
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
    await page.getByRole('button', { name: en.more }).click();
    expect(await page.locator('.offering [role="status"]').innerText()).toBe('2,990 akçe');
    await page.locator('.offering input').focus();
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

  it('after “Sit down” the whole stage is in the window', async ({ visit }) => {
    for (const [width, height, dpr] of [[1440, 789, 2], [1536, 695, 1.25], [1366, 607, 1], [1280, 552, 1.5], [1024, 690, 2], [768, 954, 2], [390, 664, 3]] as const) {
      const page = await visit({ width, height, dpr });
      await page.locator('.controls button').click();
      await page.waitForFunction(() => { const { top, bottom } = document.querySelector('.stage')!.getBoundingClientRect(); return top > -1 && bottom < innerHeight + 1 && document.querySelector('.tip'); });
      await inOrder(page);
      await page.close();
    }
  });

  it('with much larger letters nothing is cut off or sticks out', async ({ visit }) => {
    for (const [width, height] of [[1360, 768], [360, 664]] as const) {
      const page = await visit({ width, height, font: 24 }), whole = () => page.waitForFunction(() => {
        const inside = (e: Element) => { const { left, right } = e.getBoundingClientRect(); return left > -1 && right < innerWidth + 1; };
        return document.documentElement.scrollWidth <= innerWidth && [...document.querySelectorAll('.game *')].every(inside);
      });
      await whole();
      for (const key of ['Digit1', 'Escape', 'Digit2']) { await (await page.locator('.controls .big').count() > 1 ? page.keyboard.press(key) : page.locator('.controls button').click()); await settled(page); await whole(); }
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
  });

  it('the sound can be muted, and the choice stays after a reload', async ({ visit }) => {
    const page = await visit({ width: 1360, height: 768 }), sound = page.locator('.game-bar button');
    // Its name stays the same. Only its state changes.
    expect(await page.getByRole('button', { name: en.bar.sound, exact: true }).count()).toBe(1);
    expect([await sound.innerText(), await sound.getAttribute('aria-pressed')]).toEqual(['Sound on', 'true']);
    await sound.click();
    await page.reload();
    expect([await sound.innerText(), await sound.getAttribute('aria-pressed')]).toEqual(['Sound off', 'false']);
    expect(await page.getByRole('button', { name: en.bar.sound, exact: true }).count()).toBe(1);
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
