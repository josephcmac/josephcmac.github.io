(() => {
    'use strict';

    function revealFragment(hash: string): { target: HTMLElement; summary: HTMLElement | null } | null {
        if (!hash || hash.length < 2) {
            return null;
        }

        let id: string;
        try {
            id = decodeURIComponent(hash.slice(1));
        } catch {
            return null;
        }

        const target = document.getElementById(id);
        const details = target?.closest<HTMLDetailsElement>('details.content-section');
        if (!target || !details) {
            return null;
        }

        details.open = true;
        return { target, summary: details.querySelector<HTMLElement>('summary') };
    }

    function followLocation(): void {
        revealFragment(window.location.hash)?.target.scrollIntoView();
    }

    followLocation();
    window.addEventListener('hashchange', followLocation);

    document.querySelector('.site-nav')?.addEventListener('click', (event: Event) => {
        if (!(event instanceof MouseEvent) || !(event.target instanceof Element)) {
            return;
        }
        const link = event.target.closest<HTMLAnchorElement>('a[href^="#"]');
        if (!link || event.defaultPrevented || event.button !== 0 ||
            event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) {
            return;
        }

        const revealed = revealFragment(link.hash);
        if (revealed?.summary) {
            // Let native fragment navigation update the URL before transferring focus.
            const summary = revealed.summary;
            window.requestAnimationFrame(() => summary.focus({ preventScroll: true }));
        }
    });

    let closedBeforePrint: HTMLDetailsElement[] = [];
    window.addEventListener('beforeprint', () => {
        if (closedBeforePrint.length) {
            return;
        }

        closedBeforePrint = Array.from(
            document.querySelectorAll<HTMLDetailsElement>('details.content-section:not([open])'),
        );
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
