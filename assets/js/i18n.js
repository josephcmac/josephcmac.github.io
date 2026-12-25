/**
 * The languages of the site.
 *
 * The language of a page is the one in ?lang=, or else the saved choice, or else that of the browser, or else English.
 * - The homepage is one file, with its English text in it. The other languages are in messages.js.
 * - Every other page is one file for each language, and lists its versions with <link rel="alternate" hreflang="…">.
 *
 * Load it at the end of the <body>, without `defer`, so that the first paint is already in the right language.
 */
(() => {
    'use strict';

    const STORAGE_KEY = 'site-language';
    const LANGUAGES = ['en-GB', 'pt-PT', 'fr-FR', 'es-ES', 'it-IT', 'de-DE', 'he-IL', 'ar', 'zh-CN', 'ja-JP'];
    const page = document.documentElement;
    const messages = window.homepageMessages;

    /** The language of the site for a language tag. Only the language counts, not the country: pt-BR gets pt-PT. */
    function known(tag) {
        const wanted = tag?.toLowerCase().split('-')[0];
        return LANGUAGES.find((language) => language.split('-')[0] === wanted);
    }

    function readChoice() {
        try {
            return known(window.localStorage.getItem(STORAGE_KEY));
        } catch {
            return undefined;
        }
    }

    function saveChoice(language) {
        try {
            window.localStorage.setItem(STORAGE_KEY, language);
        } catch {
            // The links still carry the choice to the next page.
        }
    }

    /** The language in the address, which is then removed from there. */
    function takeLinked() {
        const address = new URL(window.location.href);
        const linked = known(address.searchParams.get('lang'));
        if (linked) {
            address.searchParams.delete('lang');
            try {
                window.history.replaceState(window.history.state, '', address);
            } catch {
                // Some browsers refuse this for files on the disk.
            }
        }
        return linked;
    }

    /** Opened from the disk, the address of a folder shows a list of its files instead of its page. */
    function nameIndex(address) {
        if (address.protocol === 'file:' && address.pathname.endsWith('/')) {
            address.pathname += 'index.html';
        }
        return address;
    }

    // --- The homepage: one file for all languages ---

    /** Calls `visit` for each text that can be translated, with its key, and with ways to read and to write it. */
    function visitTexts(visit) {
        const description = document.querySelector('meta[name="description"]');
        visit('meta.title', () => document.title, (text) => { document.title = text; });
        visit('meta.description', () => description.content, (text) => { description.content = text; });
        for (const element of document.querySelectorAll('[data-i18n]')) {
            const property = element.hasAttribute('data-i18n-html') ? 'innerHTML' : 'textContent';
            visit(element.dataset.i18n, () => element[property], (text) => { element[property] = text; });
        }
        for (const element of document.querySelectorAll('[data-i18n-attr]')) {
            for (const pair of element.dataset.i18nAttr.split(';')) {
                const [attribute, key] = pair.split(':');
                visit(key, () => element.getAttribute(attribute), (text) => element.setAttribute(attribute, text));
            }
        }
    }

    function translate(language) {
        page.lang = language;
        page.dir = ['he-IL', 'ar'].includes(language) ? 'rtl' : 'ltr';
        visitTexts((key, read, write) => write(messages[language][key]));
    }

    // --- Every other page: one file for each language ---

    /** The address of this page in another language. The versions of a page are in the same folder. */
    function versionIn(language) {
        const version = document.querySelector(`link[rel="alternate"][hreflang="${language}"]`);
        const address = nameIndex(new URL(version.href.split('/').pop() || './', window.location.href));
        // Without this, two versions could send the visitor to each other for ever where storage is blocked.
        address.searchParams.set('lang', language);
        address.hash = window.location.hash;
        return address.href;
    }

    // --- Both ---

    const linked = takeLinked();
    if (linked) {
        saveChoice(linked);
    }
    const wanted = linked ?? readChoice() ?? navigator.languages.map(known).find(Boolean) ?? 'en-GB';

    if (messages) {
        messages['en-GB'] = {};
        visitTexts((key, read) => { messages['en-GB'][key] = read(); });
        translate(wanted);
    } else if (wanted !== page.lang) {
        window.location.replace(versionIn(wanted));
        return;
    }

    const select = document.getElementById('language-select');
    select.value = page.lang;
    document.getElementById('language-picker').classList.remove('is-pending');
    select.addEventListener('change', () => {
        saveChoice(select.value);
        if (messages) {
            translate(select.value);
        } else {
            window.location.assign(versionIn(select.value));
        }
    });

    // Storage can be blocked, or separate for each file on the disk. So the links to other pages of the site carry the
    // language too. They get it just before they are used, because a translation can bring new links.
    function carryLanguage(event) {
        const link = event.target instanceof Element ? event.target.closest('a[href]:not([download])') : null;
        if (!link) {
            return;
        }
        const address = new URL(link.href);
        const isPage = address.protocol === window.location.protocol && address.host === window.location.host &&
            /(\/|\.html)$/.test(address.pathname);
        const isPlaceHere = address.hash !== '' && address.pathname === window.location.pathname;
        if (isPage && !isPlaceHere) {
            nameIndex(address).searchParams.set('lang', page.lang);
            link.href = address.href;
        }
    }

    for (const type of ['mousedown', 'click', 'contextmenu', 'touchstart', 'focusin']) {
        document.addEventListener(type, carryLanguage, true);
    }
})();
