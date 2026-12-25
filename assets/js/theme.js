/**
 * The theme of the site: light, dark, or the one of the visitor's system. The choice is kept in the browser.
 *
 * Load it in the <head> without `defer`, before the style sheets, so that no page flashes in the wrong colours.
 */
(() => {
    'use strict';

    const STORAGE_KEY = 'homepage-theme';
    const systemIsDark = window.matchMedia('(prefers-color-scheme: dark)');

    let choice = 'system';
    try {
        choice = window.localStorage.getItem(STORAGE_KEY) ?? choice;
    } catch {
        // Without storage, every page begins with the theme of the system.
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
            apply();
            try {
                window.localStorage.setItem(STORAGE_KEY, choice);
            } catch {
                // The choice still holds for this page.
            }
        });
    });
})();
