(() => {
    'use strict';

    /** Opens the section that a link leads into. Returns the place to scroll to, and what gets the focus: the row of
     * the section, or the place itself if it is inside the section. */
    function revealFragment(hash: string): { target: HTMLElement; focus: HTMLElement | null } | null {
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
        if (target === details) {
            return { target, focus: details.querySelector<HTMLElement>('summary') };
        }
        if (target.tabIndex < 0 && !target.hasAttribute('tabindex')) {
            target.tabIndex = -1;
        }
        return { target, focus: target };
    }

    function followLocation(): void {
        revealFragment(window.location.hash)?.target.scrollIntoView();
    }

    followLocation();
    window.addEventListener('hashchange', followLocation);

    document.addEventListener('click', (event: Event) => {
        if (!(event instanceof MouseEvent) || !(event.target instanceof Element)) {
            return;
        }
        const link = event.target.closest<HTMLAnchorElement>('a[href^="#"]');
        if (!link || event.defaultPrevented || event.button !== 0 ||
            event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) {
            return;
        }

        const focus = revealFragment(link.hash)?.focus;
        if (focus) {
            // Let native fragment navigation update the URL before transferring focus.
            window.requestAnimationFrame(() => focus.focus({ preventScroll: true }));
        }
    });

    // Chrome's file:// directory URLs show a directory listing instead of
    // automatically selecting index.html. Preserve clean directory links for
    // hosted sites while adding explicit index targets for local-file viewing.
    document.addEventListener('click', (event: Event) => {
        if (window.location.protocol !== 'file:' ||
            !(event instanceof MouseEvent) ||
            !(event.target instanceof Element) ||
            event.defaultPrevented || event.button !== 0 ||
            event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) {
            return;
        }

        const link = event.target.closest<HTMLAnchorElement>('a[href]');
        const rawHref = link?.getAttribute('href');
        if (!link || !rawHref || link.target === '_blank' || link.hasAttribute('download')) {
            return;
        }

        let directoryUrl: URL;
        try {
            directoryUrl = new URL(rawHref, window.location.href);
        } catch {
            return;
        }

        if (directoryUrl.protocol !== 'file:' || !directoryUrl.pathname.endsWith('/')) {
            return;
        }

        const indexUrl = new URL(directoryUrl.href);
        indexUrl.pathname = directoryUrl.pathname + 'index.html';
        event.preventDefault();
        window.location.assign(indexUrl.href);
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
