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
    const siteRoot = new URL('../../', document.currentScript.src);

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
            return true;
        } catch {
            // The address and links can still carry the choice.
            return false;
        }
    }

    /** Remove the language from the address only when it has been saved. */
    function takeLinked() {
        const address = new URL(window.location.href);
        const linked = known(address.searchParams.get('lang'));
        if (linked && saveChoice(linked)) {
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
        visitTexts((key, _read, write) => write(messages[language][key]));
    }

    // --- Every other page: one file for each language ---

    /** The address of this page in another language. The versions of a page are in the same folder. */
    function versionIn(language) {
        const version = document.querySelector(`link[rel="alternate"][hreflang="${language}"]`);
        const address = nameIndex(new URL(version.href.split('/').pop() || './', window.location.href));
        address.search = window.location.search;
        // Without this, two versions could send the visitor to each other for ever where storage is blocked.
        address.searchParams.set('lang', language);
        address.searchParams.set('theme', page.dataset.themeChoice);
        address.hash = window.location.hash;
        return address.href;
    }

    // --- Both ---

    const linked = takeLinked();
    // A translated file is also an explicit language choice when opened directly.
    const inAddress = !messages && page.lang !== 'en-GB' ? known(page.lang) : undefined;
    if (!linked && inAddress) {
        saveChoice(inAddress);
    }
    const wanted = linked ?? inAddress ?? readChoice() ?? navigator.languages.map(known).find(Boolean) ?? 'en-GB';

    if (messages) {
        messages['en-GB'] = {};
        visitTexts((key, read) => { messages['en-GB'][key] = read(); });
        // The HTML already contains English. Avoid rewriting the entire homepage on an English visit.
        if (wanted !== 'en-GB') {
            translate(wanted);
        }
    } else if (wanted !== page.lang) {
        window.location.replace(versionIn(wanted));
        return;
    }

    const select = document.getElementById('language-select');
    select.value = page.lang;
    document.getElementById('language-picker').classList.remove('is-pending');
    select.addEventListener('change', () => {
        const saved = saveChoice(select.value);
        if (messages) {
            translate(select.value);
            if (!saved) {
                const address = new URL(window.location.href);
                address.searchParams.set('lang', select.value);
                try {
                    window.history.replaceState(window.history.state, '', address);
                } catch {
                    // The links still carry the choice.
                }
            }
        } else {
            window.location.assign(versionIn(select.value));
        }
    });

    // Storage can be blocked or separate for each file on the disk. Links carry both choices so they survive
    // navigation anyway. Read the current choices when the link is used, including links added by translations.
    function carryLanguage(event) {
        const link = event.target instanceof Element ? event.target.closest('a[href]:not([download])') : null;
        if (!link) {
            return;
        }
        const address = new URL(link.href);
        const isPage = address.protocol === window.location.protocol && address.host === window.location.host &&
            (address.protocol !== 'file:' || address.pathname.startsWith(siteRoot.pathname)) &&
            /(\/|\.html)$/.test(address.pathname);
        const isPlaceHere = address.hash !== '' && address.pathname === window.location.pathname &&
            address.search === window.location.search;
        if (isPage && !isPlaceHere) {
            nameIndex(address).searchParams.set('lang', page.lang);
            if (page.dataset.themeChoice) {
                address.searchParams.set('theme', page.dataset.themeChoice);
            }
            link.href = address.href;
        }
    }

    for (const type of ['mousedown', 'click', 'contextmenu', 'touchstart', 'focusin']) {
        document.addEventListener(type, carryLanguage, true);
    }
})();
