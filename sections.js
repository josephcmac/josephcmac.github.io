(() => {
    'use strict';

    const disclosures = new Map();

    for (const section of document.querySelectorAll('.content-section')) {
        const heading = section.querySelector('.section-title');
        const panel = section.querySelector('.section-content');
        if (!heading || !panel?.id) {
            continue;
        }

        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'section-toggle';
        button.textContent = heading.textContent;
        button.setAttribute('aria-controls', panel.id);

        const indicator = document.createElement('span');
        indicator.className = 'section-indicator';
        indicator.setAttribute('aria-hidden', 'true');
        button.append(indicator);

        const setExpanded = (expanded) => {
            button.setAttribute('aria-expanded', String(expanded));
            if (expanded) {
                panel.removeAttribute('hidden');
            } else {
                panel.setAttribute('hidden', 'until-found');
            }
        };

        button.addEventListener('click', () => setExpanded(panel.hasAttribute('hidden')));
        // Browsers that support find-in-page in collapsed sections also update the button state.
        panel.addEventListener('beforematch', () => setExpanded(true));
        heading.replaceChildren(button);
        section.classList.add('has-disclosure');
        setExpanded(false);
        disclosures.set(section, { button, panel, setExpanded });
    }

    function revealFragment(hash) {
        let id;
        try {
            id = decodeURIComponent(hash.slice(1));
        } catch {
            return null;
        }

        const target = document.getElementById(id);
        const disclosure = disclosures.get(target?.closest('.content-section'));
        if (!disclosure) {
            return null;
        }

        disclosure.setExpanded(true);
        return { target, button: disclosure.button };
    }

    function followLocation() {
        revealFragment(window.location.hash)?.target.scrollIntoView();
    }

    followLocation();
    window.addEventListener('hashchange', followLocation);

    document.querySelector('.site-nav').addEventListener('click', (event) => {
        const link = event.target.closest('a[href^="#"]');
        if (!link || event.defaultPrevented || event.button !== 0 ||
            event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) {
            return;
        }

        const disclosure = revealFragment(link.hash);
        if (disclosure) {
            // Let native fragment navigation update the URL before transferring focus.
            window.requestAnimationFrame(() => disclosure.button.focus({ preventScroll: true }));
        }
    });

    let collapsedBeforePrint = [];
    window.addEventListener('beforeprint', () => {
        if (collapsedBeforePrint.length) {
            return;
        }

        collapsedBeforePrint = [...disclosures.values()].filter(({ panel }) => panel.hasAttribute('hidden'));
        for (const { setExpanded } of collapsedBeforePrint) {
            setExpanded(true);
        }
    });

    window.addEventListener('afterprint', () => {
        for (const { setExpanded } of collapsedBeforePrint) {
            setExpanded(false);
        }
        collapsedBeforePrint = [];
    });
})();
