/** The sections of a page that open and close: links open the section that they lead into, and on paper all are open. */
(() => {
    'use strict';

    /** Opens the section that a link leads into. Returns the place that the link means, or null if it is in no section. */
    function openSection(hash) {
        const target = document.getElementById(hash.slice(1));
        const section = target?.closest('details.content-section');
        if (!section) {
            return null;
        }
        section.open = true;
        return target;
    }

    function followLocation() {
        openSection(window.location.hash)?.scrollIntoView();
    }

    followLocation();
    window.addEventListener('hashchange', followLocation);

    document.addEventListener('click', (event) => {
        const link = event.target instanceof Element ? event.target.closest('a[href^="#"]') : null;
        if (!link || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) {
            return;
        }
        const target = openSection(link.hash);
        if (!target) {
            return;
        }
        // The keyboard goes to the row of the section, or to the place itself if it is inside the section.
        const focus = target.matches('details') ? target.querySelector('summary') : target;
        if (focus === target && target.tabIndex < 0) {
            target.tabIndex = -1;
        }
        // First the browser follows the link.
        window.requestAnimationFrame(() => focus.focus({ preventScroll: true }));
    });

    let closed = [];
    window.addEventListener('beforeprint', () => {
        closed = [...document.querySelectorAll('details.content-section:not([open])')];
        for (const section of closed) {
            section.open = true;
        }
    });
    window.addEventListener('afterprint', () => {
        for (const section of closed) {
            section.open = false;
        }
    });
})();
