(() => {
    'use strict';

    const storageKey = 'homepage-theme';
    const themes = ['light', 'dark', 'system'];
    const systemTheme = window.matchMedia('(prefers-color-scheme: dark)');
    const themeColor = document.querySelector('meta[name="theme-color"]');
    let preference = 'system';

    try {
        const saved = window.localStorage.getItem(storageKey);
        if (themes.includes(saved)) {
            preference = saved;
        }
    } catch {
        // The selector still works when browser storage is unavailable.
    }

    function applyTheme() {
        const theme = preference === 'system' ? (systemTheme.matches ? 'dark' : 'light') : preference;
        document.documentElement.dataset.theme = theme;
        themeColor?.setAttribute('content', theme === 'dark' ? '#040d1a' : '#f8faff');
    }

    applyTheme();
    if (typeof systemTheme.addEventListener === 'function') {
        systemTheme.addEventListener('change', applyTheme);
    } else {
        systemTheme.addListener(applyTheme);
    }

    document.addEventListener('DOMContentLoaded', () => {
        const picker = document.getElementById('theme-picker');
        const select = document.getElementById('theme-select');
        select.value = preference;
        picker.hidden = false;

        select.addEventListener('change', () => {
            if (!themes.includes(select.value)) {
                return;
            }

            preference = select.value;
            applyTheme();
            try {
                window.localStorage.setItem(storageKey, preference);
            } catch {
                // Keep the selected theme for the current page.
            }
        });
    }, { once: true });
})();
