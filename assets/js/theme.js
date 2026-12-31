/**
 * The theme of the site: light, dark, or the one of the visitor's system. The choice is kept in the browser.
 *
 * Load it in the <head> without `defer`, before the style sheets, so that no page flashes in the wrong colours.
 */
(() => {
    'use strict';

    const STORAGE_KEY = 'homepage-theme';
    const systemIsDark = window.matchMedia('(prefers-color-scheme: dark)');

    const THEMES = ['light', 'dark', 'system'];
    const address = new URL(window.location.href);
    const linked = address.searchParams.get('theme');
    let choice = 'system';
    try {
        const saved = window.localStorage.getItem(STORAGE_KEY);
        choice = THEMES.includes(saved) ? saved : choice;
    } catch {
        // The address can still carry the choice between pages.
    }

    function save() {
        try {
            window.localStorage.setItem(STORAGE_KEY, choice);
            return true;
        } catch {
            // Keep the choice in the address so a reload can retain it.
            return false;
        }
    }

    if (THEMES.includes(linked)) {
        choice = linked;
        if (save()) {
            address.searchParams.delete('theme');
            try {
                window.history.replaceState(window.history.state, '', address);
            } catch {
                // Some browsers refuse this for files on the disk.
            }
        }
    }

    function apply() {
        const isDark = choice === 'system' ? systemIsDark.matches : choice === 'dark';
        document.documentElement.dataset.themeChoice = choice;
        document.documentElement.dataset.theme = isDark ? 'dark' : 'light';
        const color = document.querySelector('meta[name="theme-color"]:not([data-fixed-theme])');
        if (color) {
            color.content = isDark ? '#0c0c0c' : '#ffffff';
        }
    }

    apply();
    systemIsDark.addEventListener('change', apply);

    document.addEventListener('DOMContentLoaded', () => {
        const select = document.getElementById('theme-select');
        // Some games have a fixed palette and no theme picker.
        if (!select) {
            return;
        }
        select.value = choice;
        document.getElementById('theme-picker').classList.remove('is-pending');
        select.addEventListener('change', () => {
            choice = select.value;
            apply();
            if (!save()) {
                const address = new URL(window.location.href);
                address.searchParams.set('theme', choice);
                try {
                    window.history.replaceState(window.history.state, '', address);
                } catch {
                    // The links still carry the choice.
                }
            }
        });
    });
})();
