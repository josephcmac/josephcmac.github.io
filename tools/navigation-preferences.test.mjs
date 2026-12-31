/** Run with: node --test tools/navigation-preferences.test.mjs */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';

const themeScript = readFileSync(new URL('../assets/js/theme.js', import.meta.url), 'utf8');
const languageScript = readFileSync(new URL('../assets/js/i18n.js', import.meta.url), 'utf8');
const languages = ['en-GB', 'pt-PT', 'fr-FR', 'es-ES', 'it-IT', 'de-DE', 'he-IL', 'ar', 'zh-CN', 'ja-JP'];

class Element {
    constructor(href) {
        this.href = href;
        this.dataset = {};
        this.listeners = {};
        this.classList = { remove() {} };
    }

    closest() { return this; }
    addEventListener(type, handler) { this.listeners[type] = handler; }
    change(value) {
        this.value = value;
        this.listeners.change();
    }
}

function openPage(href, { storage, blocked = false, language = 'en-GB', home = false, fixed = false } = {}) {
    let address = new URL(href);
    let redirect;
    const handlers = {};
    const page = { lang: language, dataset: {} };
    const theme = fixed ? null : new Element();
    const picker = new Element();
    const color = { content: fixed ? '#0b0d1a' : '' };
    const elements = {
        'theme-select': theme, 'theme-picker': picker,
        'language-select': new Element(), 'language-picker': picker
    };
    const media = { matches: false, addEventListener(_type, handler) { this.change = handler; } };
    const location = {
        get href() { return address.href; },
        get search() { return address.search; },
        get hash() { return address.hash; },
        get protocol() { return address.protocol; },
        get host() { return address.host; },
        get pathname() { return address.pathname; },
        replace(url) { redirect = url; },
        assign(url) { redirect = url; }
    };
    const document = {
        documentElement: page,
        currentScript: { src: 'https://example.test/assets/js/i18n.js' },
        title: 'Title',
        getElementById(id) { return elements[id]; },
        querySelector(selector) {
            if (selector.startsWith('meta[name="theme-color"]')) return fixed ? null : color;
            if (selector.startsWith('meta[name="description"]')) return { content: 'Description' };
            const match = selector.match(/hreflang="([^"]+)"/);
            if (match && languages.includes(match[1])) {
                const code = match[1].split('-')[0];
                const file = code === 'en' ? './' : 'index.' + code + '.html';
                return { href: new URL(file, 'https://example.test/services/').href };
            }
            return null;
        },
        querySelectorAll() { return []; },
        addEventListener(type, handler) { (handlers[type] ??= []).push(handler); }
    };
    const window = {
        location,
        matchMedia() { return media; },
        history: { state: null, replaceState(_, __, url) { address = new URL(url); } },
        get localStorage() {
            if (blocked) throw new Error('Storage unavailable');
            return { getItem(key) { return storage[key] ?? null; }, setItem(key, value) { storage[key] = value; } };
        }
    };
    storage ??= {};
    if (home) {
        window.homepageMessages = Object.fromEntries(languages.map(code => [code, { 'meta.title': code, 'meta.description': code }]));
    }
    const context = { window, document, URL, Element, navigator: { languages: ['en-GB'] } };
    runInNewContext(themeScript, context);
    runInNewContext(languageScript, context);
    for (const handler of handlers.DOMContentLoaded ?? []) handler();
    return {
        page, elements, color, media, location,
        get redirect() { return redirect; },
        useLink(href, event = 'click') {
            const link = new Element(href);
            for (const handler of handlers[event] ?? []) handler({ target: link });
            return new URL(link.href);
        }
    };
}

test('choices survive navigation with storage blocked, including language switches', () => {
    const home = openPage('https://example.test/', { home: true, blocked: true });
    home.elements['theme-select'].change('dark');
    home.elements['language-select'].change('es-ES');
    const reloaded = openPage(home.location.href, { home: true, blocked: true });
    assert.equal(reloaded.page.lang, 'es-ES');
    assert.equal(reloaded.page.dataset.theme, 'dark');
    const link = home.useLink('https://example.test/services/#find');
    assert.equal(link.searchParams.get('lang'), 'es-ES');
    assert.equal(link.searchParams.get('theme'), 'dark');
    assert.equal(link.hash, '#find');

    const services = openPage(link.href, { blocked: true });
    assert.equal(services.page.dataset.theme, 'dark');
    assert.equal(new URL(services.location.href).searchParams.get('theme'), 'dark');
    assert.equal(new URL(services.location.href).searchParams.get('lang'), 'es-ES');
    const translated = new URL(services.redirect);
    assert.equal(translated.pathname, '/services/index.es.html');
    assert.equal(translated.searchParams.get('theme'), 'dark');
    const spanish = openPage(translated.href, { language: 'es-ES', blocked: true });
    spanish.elements['language-select'].change('fr-FR');
    const french = new URL(spanish.redirect);
    assert.equal(french.searchParams.get('theme'), 'dark');
    const page = openPage(french.href, { language: 'fr-FR', blocked: true });
    const next = page.useLink('https://example.test/terms/', 'contextmenu');
    assert.equal(next.searchParams.get('lang'), 'fr-FR');
    assert.equal(next.searchParams.get('theme'), 'dark');
});

test('saved choices and explicit links take precedence over defaults', () => {
    const storage = { 'homepage-theme': 'light', 'site-language': 'pt-PT' };
    const page = openPage('https://example.test/services/index.fr.html?theme=dark&lang=fr', { storage, language: 'fr-FR' });
    assert.equal(page.page.dataset.theme, 'dark');
    assert.equal(storage['homepage-theme'], 'dark');
    assert.equal(storage['site-language'], 'fr-FR');
    assert.equal(page.location.search, '');
    const direct = openPage('https://example.test/services/index.es.html', { storage, language: 'es-ES' });
    assert.equal(direct.redirect, undefined);
    assert.equal(storage['site-language'], 'es-ES');
});

test('system choice follows changes and fixed palettes retain the site choice', () => {
    const game = openPage('https://example.test/game/?theme=system&lang=ar', { language: 'ar', fixed: true, blocked: true });
    game.media.matches = true;
    game.media.change();
    assert.equal(game.page.dataset.theme, 'dark');
    assert.equal(game.page.dataset.themeChoice, 'system');
    assert.equal(game.color.content, '#0b0d1a');
    const link = game.useLink('https://example.test/#portfolio');
    assert.equal(link.searchParams.get('theme'), 'system');
    assert.equal(link.searchParams.get('lang'), 'ar');
});

test('same-page anchors and external links are left alone', () => {
    const page = openPage('https://example.test/', { home: true });
    assert.equal(page.useLink('https://example.test/#contact').search, '');
    assert.equal(page.useLink('https://elsewhere.test/').search, '');
});
