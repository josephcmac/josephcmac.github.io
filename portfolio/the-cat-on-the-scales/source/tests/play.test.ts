/** Whole haggles in Chrome, played with the keyboard alone, beside the same haggles in the engine. */
import { readdirSync, readFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { describe, expect, test } from 'vitest';
import { FIRST_SEED, tip } from '../src/app/tips.ts';
import en from '../src/words/en.ts';
import { messages } from '../src/app/i18n.ts';
import { awake, bracelet, browser, drawAnyway, focused, folder, inOrder, it, outOfPlace, player, settled, SOFTWARE, stillPicture, tabTo } from './player.ts';

const { haggle, readLedger } = player('en-GB');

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
    const context = await (await browser(SOFTWARE)).newContext({ viewport: { width: 360, height: 664 } }), page = await context.newPage(), wrong: string[] = [];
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
  const packages = Object.keys(JSON.parse(readFileSync(new URL('source/package.json', folder), 'utf8')).dependencies);
  const fonts = new Set(readdirSync(new URL('fonts/', folder)).map((file) => packages.find((name) => file.startsWith(`${name.replace('@fontsource/', '')}-`)) ?? `the package of ${file}`));
  expect([...fonts].sort()).toEqual(['dotgothic16', 'fusion-pixel-12px-proportional-sc', 'handjet', 'jersey-10', 'jersey-20'].map((name) => `@fontsource/${name}`));
  for (const name of ['react', 'react-dom', 'scheduler', 'three', ...fonts]) {
    const home = new URL(`source/node_modules/${name}/`, folder), { version, license } = JSON.parse(readFileSync(new URL('package.json', home), 'utf8'));
    const licence = readFileSync(new URL(readdirSync(home).find((file) => /^licen[cs]e/i.test(file))!, home), 'utf8').trim();
    expect([name, list.includes(`${name} ${version} (${license})`), list.includes(licence)]).toEqual([name, true, true]);
  }
});

test('the page weighs little, and app.js has no sentence of the page in it, in any language', () => {
  const [js, css] = ['app.js', 'app.css'].map((name) => readFileSync(new URL(name, folder)));
  const size = (file: Buffer) => gzipSync(file, { level: 9 }).length;
  expect(size(js!) + size(css!)).toBeLessThan(120_000);
  const strings = (value: unknown): string[] => (typeof value === 'string' ? [value] : Object.values(value as object).flatMap(strings));
  for (const [locale, words] of Object.entries(messages)) {
    const own = readFileSync(new URL(`words.${locale.slice(0, 2)}.js`, folder));
    expect([locale, size(own) < 20_000, own.includes(words.sitDown)]).toEqual([locale, true, true]);
    for (const text of strings(words).filter((s) => s.length > (/^(zh|ja)/.test(locale) ? 6 : 12))) expect(js!.includes(text), text).toBe(false);
  }
});
