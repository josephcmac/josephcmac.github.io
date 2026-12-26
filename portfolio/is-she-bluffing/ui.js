// What all screens share: texts, waiting, chance and the lady's eyes.
const UI = (() => {
    const get = (id) => document.getElementById(id);
    const calm = matchMedia('(prefers-reduced-motion: reduce)');
    /** Room above, panel below: the same question as in style.css */
    const narrow = matchMedia('(max-width: 899px) and (orientation: portrait), (max-width: 899px) and (min-height: 481px)');
    const query = new URLSearchParams(location.search);
    const seed = query.has('seed') ? Number(query.get('seed')) : crypto.getRandomValues(new Uint32Array(1))[0];
    const random = Rules.generator(seed);
    const fill = (text, values = {}) => text.replace(/\{(\w+)\}/g, (all, name) => values[name] ?? all);
    const wait = (seconds) => new Promise((done) => setTimeout(done, 1000 * seconds));
    const quote = (text) => fill(TEXT.quote, { text });
    /** Texts that bring their own marks keep them */
    const escape = (text) => String(text).replace(/&/g, '&amp;').replace(/</g, '&lt;');

    // --- Her eyes follow the pointer, and she blinks ---
    const ladies = new Set();
    function look(x, y) {
        if (calm.matches) return;
        for (const svg of ladies) {
            if (svg.dataset.busy) continue;
            const both = svg.querySelector('[data-part="eyes"]');
            const box = both && both.getBoundingClientRect();
            if (!box || !box.width) continue;
            const [dx, dy] = [x - box.x - box.width / 2, y - box.y - box.height / 2];
            const far = Math.hypot(dx, dy) || 1;
            const much = Math.min(1, far / 160);
            gaze(svg, (much * dx) / far, (much * dy) / far);
        }
    }
    /** Turns her eyes: -1 … 1 in both directions */
    function gaze(svg, x, y) {
        svg.querySelectorAll('[data-part="gaze"]').forEach((eye, i) => { eye.style.transform = `translate(${(i ? -1 : 1) * 6.5 * x}px, ${3.6 * y}px)`; });
    }
    addEventListener('pointermove', (event) => look(event.clientX, event.clientY));
    addEventListener('pointerdown', (event) => look(event.clientX, event.clientY));
    setInterval(() => {
        if (calm.matches || document.hidden || Math.random() < 0.35) return;
        for (const svg of ladies) {
            svg.classList.add('blink');
            setTimeout(() => svg.classList.remove('blink'), 180);
        }
    }, 2300);

    /** Moves her mouth while a text is read, and hums it */
    const talks = new WeakMap();
    async function talk(svg, text, mouth) {
        const mine = (talks.get(svg) ?? 0) + 1;
        talks.set(svg, mine);
        const syllables = Math.min(9, Math.round(text.length / 5));
        Sound.play(Array.from({ length: syllables }, (_, i) => [0.085 * i, 'voice', [0, 2, 3, 5, 7][Math.floor(Math.random() * 5)] + (text.includes('?') && i > syllables - 3 ? 5 : 0), 0.13]));
        for (let i = 0; i < syllables && !calm.matches; i += 1) {
            Lady.face(svg, i % 2 ? 'smile' : 'oh');
            await wait(0.085);
            if (talks.get(svg) !== mine) return;
        }
        Lady.face(svg, mouth);
    }
    function face(svg, mouth) {
        talks.set(svg, (talks.get(svg) ?? 0) + 1);
        Lady.face(svg, mouth);
    }
    /** Buttons that wait look as if they wait, but keep the focus */
    function setReady(button, ready) {
        if (ready) button.removeAttribute('aria-disabled');
        else button.setAttribute('aria-disabled', 'true');
    }
    let current = null; // Ends the wait that is under way
    /** To the result: every wait of this evening, also those still to come */
    function hurry() {
        document.body.classList.add('hurry');
        current?.();
    }

    /** The waits of an evening. A click, Enter or the space bar ends them all. */
    function skipper() {
        let skipped = false;
        let release = null;
        const hurried = () => document.body.classList.contains('hurry');
        const skip = () => {
            skipped = true;
            release?.();
        };
        // What the header, a dialog or a link is pressed for is not to hurry; the button Skip hurries all of the evening
        const elsewhere = (event) => event.target.closest('#top, a, dialog');
        const onClick = (event) => { if (!elsewhere(event)) skip(); };
        const onKey = (event) => {
            if (!['Enter', ' '].includes(event.key) || elsewhere(event) || event.target.closest('#skip')) return;
            event.preventDefault();
            if (!event.repeat) skip();
        };
        // Not at once: the click that began the evening must not end it
        const timer = setTimeout(() => {
            addEventListener('click', onClick);
            addEventListener('keydown', onKey);
        }, 150);
        current = skip;
        return {
            get skipped() { return skipped || hurried() || calm.matches; },
            wait(seconds) {
                if (skipped || hurried() || calm.matches) return Promise.resolve();
                return new Promise((done) => {
                    const clock = setTimeout(done, 1000 * seconds);
                    release = () => {
                        clearTimeout(clock);
                        done();
                    };
                });
            },
            /** No more listening; what still waits stays quiet for ever if the turn has passed */
            stop() {
                clearTimeout(timer);
                removeEventListener('click', onClick);
                removeEventListener('keydown', onKey);
            },
        };
    }
    /** The line of a mark: a tick or a cross, so that nothing depends on colour */
    const tick = (ok) => (ok ? 'M-7 0l5 6 9-12' : 'M-6-6l12 12M6-6l-12 12');
    /** The end of an evening: rising bells with a last chord, or a falling bass and a brush */
    function tune(isWon) {
        Sound.play(isWon ? [...[0, 4, 7, 12, 16].map((pitch, i) => [0.11 * i, 'bell', pitch, 0.22]), ...[0, 7, 12, 16].map((pitch) => [0.68, 'bell', pitch, 0.13])]
            : [[0, 'bass', 7, 0.5], [0.2, 'bass', 5, 0.5], [0.4, 'bass', 3, 0.5], [0.66, 'bass', -2, 0.6], [0.66, 'sweep', -5, 0.18]]);
    }
    /** A number with its decimals and thousands as the language of the page writes them */
    function number(value, decimals = 0) {
        return new Intl.NumberFormat(document.documentElement.lang || 'en', { useGrouping: 'always', numberingSystem: 'latn', minimumFractionDigits: decimals, maximumFractionDigits: decimals }).format(value);
    }
    return { number, hurry, skipper, tick, tune, get, calm, narrow, seed, random, fill, wait, quote, escape, ladies, gaze, talk, face, setReady };
})();
