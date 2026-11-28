(() => {
    'use strict';

    function revealFragment(hash) {
        if (!hash || hash.length < 2) {
            return null;
        }

        let id;
        try {
            id = decodeURIComponent(hash.slice(1));
        } catch {
            return null;
        }

        const target = document.getElementById(id);
        const details = target?.closest('details.content-section');
        if (!details) {
            return null;
        }

        details.open = true;
        return { target, summary: details.querySelector('summary') };
    }

    function followLocation() {
        revealFragment(window.location.hash)?.target.scrollIntoView();
    }

    followLocation();
    window.addEventListener('hashchange', followLocation);

    document.querySelector('.site-nav')?.addEventListener('click', (event) => {
        const link = event.target.closest('a[href^="#"]');
        if (!link || event.defaultPrevented || event.button !== 0 ||
            event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) {
            return;
        }

        const revealed = revealFragment(link.hash);
        if (revealed?.summary) {
            // Let native fragment navigation update the URL before transferring focus.
            window.requestAnimationFrame(() => revealed.summary.focus({ preventScroll: true }));
        }
    });

    let closedBeforePrint = [];
    window.addEventListener('beforeprint', () => {
        if (closedBeforePrint.length) {
            return;
        }

        closedBeforePrint = [...document.querySelectorAll('details.content-section:not([open])')];
        for (const details of closedBeforePrint) {
            details.open = true;
        }
    });

    window.addEventListener('afterprint', () => {
        for (const details of closedBeforePrint) {
            details.open = false;
        }
        closedBeforePrint = [];
    });
})();
