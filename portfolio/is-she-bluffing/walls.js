// What the nights with gauges share: the brass gauges with their lamps, the two walls of a thousand cups, and her bubble.
const Walls = (() => {
    const { get, fill } = UI;
    const limit = { fooled: 0.05, found: 0.8 };

    // --- Her bubble ---
    function say(svg, text = '', mouth = 'smile') {
        get('say').textContent = text;
        get('say').classList.remove('echo');
        get('say').hidden = !text;
        if (text) UI.talk(svg, text, mouth);
    }

    // --- The brass calculator ---
    const gauge = (name, ask, most, at) => `<div class="gauge" data-gauge="${name}">
        <p class="ask">${ask}</p>
        <div class="scale" aria-hidden="true"><i class="fill"></i><i class="mark" style="inset-inline-start:${at}%"></i></div>
        <p class="number"><b></b><span>${most}</span><span class="lamp"><svg viewBox="-12 -12 24 24" aria-hidden="true"><circle r="11"/><path d=""/></svg><span class="sr"></span></span></p>
    </div>`;
    const lampShape = '<span class="lamp" hidden><svg viewBox="-12 -12 24 24" aria-hidden="true"><circle r="11"/><path d=""/></svg><span class="sr"></span></span>';
    function lamp(element, ok) {
        element.classList.toggle('ok', ok);
        element.querySelector('path').setAttribute('d', UI.tick(ok));
        element.querySelector('.sr').textContent = ok ? TEXT.bar.holds : TEXT.bar.breaks;
    }
    const chime = (ok) => Sound.play(ok ? [[0, 'bell', 12, 0.14]] : [[0, 'bass', -4, 0.4]]);
    /** A rounded number never looks as if it kept a limit that it breaks */
    function ofThousand(p, side) {
        const count = Math.round(1000 * p);
        if (side === 'bluff' && p > limit.fooled + 1e-9) return Math.max(51, count);
        if (side === 'gift' && p < limit.found) return Math.min(799, count);
        return count;
    }
    const ofHundred = (p) => fill(TEXT.bar.ofHundred, { p: UI.number(100 * p, 1) });
    /** Sets a gauge; a lamp that changes its mind chimes */
    function set(box, p, ok) {
        box.querySelector('.fill').style.width = p === null ? '0%' : `${100 * p}%`;
        box.querySelector('b').textContent = p === null ? '–' : ofHundred(p);
        const light = box.querySelector('.lamp');
        light.style.visibility = p === null ? 'hidden' : '';
        if (p === null) return;
        const was = light.classList.contains('ok');
        lamp(light, ok);
        if (was !== ok && !box.hidden && box.dataset.drawn) chime(ok);
        box.dataset.drawn = 'yes';
    }

    // --- The walls of a thousand evenings ---
    function raise(sides) {
        const box = get('walls');
        box.innerHTML = `<p class="thousand" aria-hidden="true">${TEXT.bar.thousand}</p><div class="pair">${sides.map((side) => `<figure data-wall="${side.name}"><figcaption><b>${side.title}</b><span class="count"></span>${lampShape}</figcaption><canvas role="img"></canvas></figure>`).join('')}</div>`;
        box.hidden = false;
        get('roombox').classList.add('walled');
        return [...box.querySelectorAll('figure')];
    }
    function hide() {
        get('walls').hidden = true;
        get('walls').innerHTML = '';
        get('roombox').classList.remove('walled', 'judged');
        watcher.disconnect();
    }
    /** The bubble sits just above the walls, so it needs their height */
    const watcher = new ResizeObserver((entries) => {
        for (const { target } of entries) target.redraw?.();
        const figure = get('walls').querySelector('figure');
        if (figure) get('roombox').style.setProperty('--walls', `${figure.offsetHeight}px`);
    });
    /** A thousand tiny cups. places: the ones that pass, in the order in which they light up. */
    function wall(figure, color) {
        const canvas = figure.querySelector('canvas');
        const places = Rules.shuffle(Array.from({ length: 1000 }, (_, i) => i), Math.random);
        let lit = 0;
        const draw = () => {
            // Flat on a phone, wider than high on a tablet, upright beside her
            const shape = canvas.clientWidth / Math.max(1, canvas.clientHeight);
            const [columns, rows] = shape > 2 ? [50, 20] : shape > 1 ? [40, 25] : [25, 40];
            const ratio = devicePixelRatio || 1;
            canvas.width = Math.max(1, Math.round(canvas.clientWidth * ratio));
            canvas.height = Math.max(1, Math.round(canvas.clientHeight * ratio));
            const pen = canvas.getContext('2d');
            const size = Math.min(canvas.width / columns, canvas.height / rows);
            const [left, top] = [(canvas.width - size * columns) / 2, (canvas.height - size * rows) / 2];
            const on = new Set(places.slice(0, lit));
            for (let i = 0; i < 1000; i += 1) {
                const [x, y] = [left + size * (i % columns), top + size * Math.floor(i / columns)];
                pen.fillStyle = on.has(i) ? color : '#4a3b42';
                pen.beginPath();
                pen.moveTo(x + size * 0.14, y + size * 0.22);
                pen.lineTo(x + size * 0.74, y + size * 0.22);
                pen.quadraticCurveTo(x + size * 0.74, y + size * 0.84, x + size * 0.44, y + size * 0.84);
                pen.quadraticCurveTo(x + size * 0.14, y + size * 0.84, x + size * 0.14, y + size * 0.22);
                pen.fill();
                pen.fillRect(x + size * 0.7, y + size * 0.34, size * 0.2, size * 0.2);
            }
        };
        canvas.redraw = draw;
        watcher.observe(canvas);
        return (count) => {
            lit = count;
            draw();
        };
    }
    /**
     * Raises two walls and lets their cups light up. sides: [{ name: bluff | gift, title, text, p }].
     * run: the skipper of the evening; alive: whether it is still its turn.
     */
    async function thousand(sides, run, alive) {
        const figures = raise(sides);
        const colors = { bluff: '#d9001b', gift: '#fffaf2' };
        const walls = sides.map((side, i) => ({ ...side, figure: figures[i], total: ofThousand(side.p, side.name), ok: side.name === 'bluff' ? side.p <= limit.fooled + 1e-9 : side.p >= limit.found, paint: wall(figures[i], colors[side.name]) }));
        // On a phone or a tablet: the lady, the title and both walls in one view
        if (UI.narrow.matches) scrollTo(0, 0);
        const STEPS = 20;
        for (let s = 1; s <= STEPS; s += 1) {
            const at = run.skipped ? STEPS : s;
            for (const side of walls) {
                const count = Math.round((side.total * at) / STEPS);
                side.paint(count);
                side.figure.querySelector('.count').textContent = fill(side.text, { n: UI.number(count) });
            }
            if (run.skipped) break;
            if (s % 2) Sound.play([[0, 'piano', [0, 3, 5, 7, 10, 12, 15, 17, 19, 22][(s - 1) / 2], 0.12]]);
            await run.wait(0.1);
            if (!alive()) return;
        }
        for (const side of walls) {
            const light = side.figure.querySelector('.lamp');
            light.hidden = false;
            lamp(light, side.ok);
            side.figure.classList.toggle('ok', side.ok);
            side.figure.querySelector('canvas').setAttribute('aria-label', `${side.title}. ${side.figure.querySelector('.count').textContent}`);
            chime(side.ok);
            await run.wait(0.3);
            if (!alive()) return;
        }
        await run.wait(0.4);
    }

    // --- Parts of a result ---
    const link = (address, name) => `<a href="${address}" target="_blank" rel="noopener">${name}<span class="sr"> (${TEXT.newTab})</span></a>`;
    const twin = (one) => (one ? `<p class="twin"><b>${TEXT.twin}.</b> ${one[0]} ${link(`${TEXT.blog}${one[2]}`, one[1])}</p>` : '');
    const statistician = () => `<p>${link(TEXT.statistician.url, TEXT.statistician.link)}</p>`;
    /** The heading gets the focus, and what the bubble does not show is announced */
    function reveal(box) {
        const heading = box.querySelector('h2');
        heading.focus({ preventScroll: true });
        // Under the walls on a phone, the walls stay in sight above the result; on a wide screen nothing moves
        heading.scrollIntoView({ block: UI.narrow.matches ? 'center' : 'nearest' });
        Game.announce([...box.querySelectorAll(get('say').checkVisibility?.() ? 'p:not(.echo)' : 'p')].filter((p) => !p.closest('details:not([open])')).map((p) => p.textContent).join(' '));
    }
    const mark = (isRight) => `<li class="${isRight ? 'ok' : ''}"><svg viewBox="-12 -12 24 24"><circle r="11"/><path d="${UI.tick(isRight)}"/></svg></li>`;
    /** A tick or a cross on a cup in the room */
    const cupMark = (x, y, isRight, size = 1) => `<g transform="translate(${x} ${y - 24}) scale(${size})"><g class="pop"><circle r="19" fill="${isRight ? '#fffaf2' : '#d9001b'}" stroke="#0b0a0c" stroke-width="3"/><path d="${UI.tick(isRight)}" transform="scale(1.4)" fill="none" stroke="${isRight ? '#0b0a0c' : '#fffaf2'}" stroke-width="3"/></g></g>`;

    // --- The desk under the room: on a wide screen something lies on it, otherwise it stays in the panel ---
    const wide = matchMedia('(min-width: 900px) and (min-height: 481px), (min-width: 900px) and (orientation: portrait)');
    let kept = []; // [element, the mark where it stands in the panel]
    function arrange() {
        for (const [element, home] of kept) {
            if (wide.matches) get('desk').append(element);
            else home.after(element);
        }
    }
    wide.addEventListener('change', arrange);
    function clearDesk() {
        kept = [];
        get('desk').replaceChildren();
    }
    function desk(...elements) {
        clearDesk();
        kept = elements.map((element) => {
            const home = document.createComment('desk');
            element.before(home);
            return [element, home];
        });
        arrange();
    }

    return { desk, clearDesk, say, gauge, lamp, chime, set, thousand, hide, ofThousand, twin, link, statistician, reveal, mark, cupMark };
})();
