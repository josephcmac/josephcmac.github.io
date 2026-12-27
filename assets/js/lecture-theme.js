/**
 * The theme of the site: light, dark, or the one of the visitor's system. The choice is kept in the browser.
 *
 * Load it in the <head> without `defer`, before the style sheets, so that no page flashes in the wrong colours.
 */
(() => {
    'use strict';

    const STORAGE_KEY = 'homepage-theme';
    const systemIsDark = window.matchMedia('(prefers-color-scheme: dark)');

    const address = new URL(window.location.href);
    const linkedChoice = address.searchParams.get('theme');
    const validChoice = (value) => ['light', 'dark', 'system'].includes(value);
    let choice = 'system';
    let storageAvailable = true;
    try {
        choice = window.localStorage.getItem(STORAGE_KEY) ?? choice;
        if (validChoice(linkedChoice)) {
            choice = linkedChoice;
            window.localStorage.setItem(STORAGE_KEY, choice);
        }
    } catch {
        storageAvailable = false;
        if (validChoice(linkedChoice)) choice = linkedChoice;
    }

    function apply() {
        const isDark = choice === 'system' ? systemIsDark.matches : choice === 'dark';
        document.documentElement.dataset.theme = isDark ? 'dark' : 'light';
        document.querySelector('meta[name="theme-color"]').content = isDark ? '#0c0c0c' : '#ffffff';
    }

    apply();
    systemIsDark.addEventListener('change', apply);

    document.addEventListener('DOMContentLoaded', () => {
        const select = document.getElementById('theme-select');
        select.value = choice;
        document.getElementById('theme-picker').classList.remove('is-pending');
        select.addEventListener('change', () => {
            choice = select.value;
            if (address.searchParams.has('theme')) {
                address.searchParams.set('theme', choice);
                try {
                    window.history.replaceState(window.history.state, '', address.href);
                } catch {
                    // Some local files do not allow history changes.
                }
            }
            apply();
            try {
                window.localStorage.setItem(STORAGE_KEY, choice);
            } catch {
                storageAvailable = false;
            }
        });
    });
    // Local files can have separate storage for each page. Preserve the choice in links.
    function carryTheme(event) {
        if (window.location.protocol !== 'file:' && storageAvailable) return;
        const link = event.target instanceof Element ? event.target.closest('a[href]') : null;
        if (!link || link.hasAttribute('download')) return;
        const destination = new URL(link.href, window.location.href);
        if (destination.protocol !== window.location.protocol || destination.host !== window.location.host ||
            !/\.html$/.test(destination.pathname) || destination.pathname === address.pathname) return;
        destination.searchParams.set('theme', choice);
        link.href = destination.href;
    }

    for (const type of ['click', 'auxclick', 'contextmenu']) {
        document.addEventListener(type, carryTheme, true);
    }
})();
