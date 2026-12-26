// Screens, header, progress and the statistician's button. The nights themselves live in butler.js and bar.js.
const Game = (() => {
    const { get, calm, wait, fill } = UI;
    const scene = get('scene');
    const crown = get('crown');
    const sections = { title: 'stage', opening: 'stage', night1: 'night', night2: 'night', night3: 'night', night4: 'night', night5: 'night', daily: 'night', end: 'end' };
    const nights = () => ({ 1: Butler, 2: Bar, 3: Pots, 4: Charm, 5: Commission });
    const NIGHTS = [1, 2, 3, 4, 5];
    let screen = 'title';
    let current = null; // The night on screen
    let travel = 0; // A journey to another screen that a newer one may overtake
    let isTravelling = false;

    // --- Progress: it may not be possible to keep it, and then the game goes on without ---
    const progress = { nights: {}, tricks: [], second: false, told: false, tellOffered: false, daily: {} };
    try {
        const kept = JSON.parse(localStorage.getItem('bluff'));
        for (const n of NIGHTS) if (['won', 'called'].includes(kept?.nights?.[n])) progress.nights[n] = kept.nights[n];
        if (Array.isArray(kept?.tricks)) progress.tricks = Album.IDS.filter((id) => kept.tricks.includes(id));
        for (const key of ['second', 'told', 'tellOffered']) progress[key] = kept?.[key] === true;
        for (const [date, entry] of Object.entries(kept?.daily ?? {})) {
            if (typeof entry?.won === 'boolean' && Number.isInteger(entry.faults)) progress.daily[date] = { won: entry.won, faults: entry.faults };
        }
    } catch {
        // Nothing was kept, or it cannot be read
    }
    function keep() {
        try {
            localStorage.setItem('bluff', JSON.stringify(progress));
        } catch {
            // Private windows and full disks
        }
    }
    const hasProgress = () => Object.keys(progress.nights).length > 0 || progress.tricks.length > 0;
    const isOpen = (n) => n === 1 || Boolean(progress.nights[n - 1]) || Boolean(progress.nights[n]);
    const nextNight = () => NIGHTS.find((n) => !progress.nights[n]) ?? 'end';

    // --- The picture of the title and the end ---
    const RAYS = Array.from({ length: 24 }, (_, i) => {
        const [a, b] = [(i * 15 * Math.PI) / 180, ((i * 15 + 7.5) * Math.PI) / 180];
        return `M0 -40L${(2600 * Math.cos(a)).toFixed(0)} ${(2600 * Math.sin(a) - 40).toFixed(0)}L${(2600 * Math.cos(b)).toFixed(0)} ${(2600 * Math.sin(b) - 40).toFixed(0)}z`;
    }).join('');
    const CRATERS = [[-206, -120, 34], [-242, -34, 17], [-176, 70, 22], [-228, 76, 11], [196, -40, 30], [232, 62, 18], [178, 120, 12], [-120, -230, 20], [-30, -266, 12], [-256, 28, 9]];
    for (const [svg, id] of [[scene, 'lady'], [crown, 'end-lady']]) {
        svg.innerHTML = `<path d="${RAYS}" fill="#1b0a0e"/><circle cy="-40" r="306" fill="#f3e2c1"/>${CRATERS.map(([x, y, r]) => `<circle cx="${x}" cy="${y - 40}" r="${r}" fill="#e6d1a9"/>`).join('')}<circle cy="-40" r="326" fill="none" stroke="#d9001b" stroke-width="4"/>${Lady.draw({ mouth: 'smile', id })}`;
        svg.setAttribute('aria-label', TEXT.lady);
        UI.ladies.add(svg);
    }

    // --- The sound button lives in the footer of the title and in the header of the nights ---
    const soundButton = get('sound');
    const SPEAKER = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 9h4l6-5v16l-6-5H3z" fill="currentColor"/><path class="waves" d="M16 8q3 4 0 8M19 5q5 7 0 14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/><path class="cross" d="M16 9l6 6M22 9l-6 6" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>';
    function labelSound() {
        soundButton.setAttribute('aria-pressed', Sound.isOn);
        soundButton.innerHTML = `${SPEAKER}<span>${Sound.isOn ? TEXT.title.soundOn : TEXT.title.soundOff}</span>`;
    }
    soundButton.addEventListener('click', () => {
        Sound.isOn = !Sound.isOn;
        labelSound();
        if (Sound.isOn) Sound.trio();
    });
    const wake = () => { if (Sound.isOn) Sound.trio(); };
    document.addEventListener('click', (event) => { if (event.target.closest('button, input, .spot') && !event.target.closest('#sound')) wake(); }, true);
    addEventListener('keydown', (event) => { if (['Enter', ' '].includes(event.key) && !event.target.closest('#sound')) wake(); });

    // --- Header ---
    const moonShape = (kind) => `<svg viewBox="0 0 24 24" aria-hidden="true">${{
        won: '<circle cx="12" cy="12" r="9" fill="#f3e2c1"/>',
        called: '<circle cx="12" cy="12" r="9" fill="none" stroke="#f3e2c1" stroke-width="2"/><path d="M12 3a9 9 0 0 0 0 18z" fill="#f3e2c1"/>',
        open: '<circle cx="12" cy="12" r="9" fill="none" stroke="#f3e2c1" stroke-width="2"/>',
        locked: '<circle cx="12" cy="12" r="7" fill="none" stroke="#77707d" stroke-width="1.500" stroke-dasharray="3 3"/>',
    }[kind]}</svg>`;
    get('exit').innerHTML = `${Menus.DOOR}<span>${TEXT.exit.open}</span>`;
    get('exit').setAttribute('aria-label', TEXT.exit.open);
    get('help-open').innerHTML = `${Menus.ASK}<span>${TEXT.help.open}</span>`;
    get('help-open').setAttribute('aria-label', TEXT.help.open);
    get('skip').textContent = TEXT.skip;
    get('skip').addEventListener('click', UI.hurry);
    const isPlaying = () => sections[screen] === 'night';
    get('exit').addEventListener('click', () => {
        if (isPlaying()) Menus.ask();
        else home();
    });
    get('help-open').addEventListener('click', () => {
        if (isTravelling) return;
        if (!isPlaying()) Menus.introduce(false);
        else {
            const isDaily = screen === 'daily';
            Menus.assist(isDaily ? 5 : Number(screen.slice(5)), isDaily, !isDaily && !document.body.dataset.result);
        }
    });
    addEventListener('keydown', (event) => {
        if (event.key !== 'Escape' || event.defaultPrevented || event.repeat || !isPlaying() || isTravelling || document.querySelector('dialog[open]')) return;
        event.preventDefault();
        Menus.ask();
    });
    function header() {
        get('moons').innerHTML = TEXT.nights.map((night, i) => {
            const n = i + 1;
            const reached = isOpen(n) || screen === `night${n}`;
            const kind = progress.nights[n] ?? (reached ? 'open' : 'locked');
            const label = fill(TEXT.moon, { n, name: night.name, state: TEXT.marks[kind] });
            if (!reached) return `<span class="moon ${kind}" title="${night.name}">${moonShape(kind)}<span class="sr">${label}</span></span>`;
            return `<button type="button" class="moon ${kind}" data-night="${n}" title="${night.name}" aria-label="${label}"${screen === `night${n}` ? ' aria-current="page"' : ''}>${moonShape(kind)}</button>`;
        }).join('');
    }
    get('moons').setAttribute('aria-label', TEXT.header);
    get('moons').addEventListener('click', (event) => {
        const moon = event.target.closest('button[data-night]');
        if (moon) go(Number(moon.dataset.night));
    });
    get('call').textContent = TEXT.title.call;
    get('call').addEventListener('click', () => {
        if (isTravelling) return;
        if (current) current.call();
        else {
            const link = get('endwords').querySelector('a.ask');
            link.focus();
            link.scrollIntoView({ block: 'nearest' });
        }
    });

    // --- The reward for a night won alone: Art Deco diamonds fall through the room, and the moon glows up once ---
    let shower = null;
    function celebrate(svg, isLast = false) {
        clearShower();
        if (calm.matches) return;
        const box = get('roombox');
        const rain = document.createElement('div');
        rain.className = 'rain';
        rain.setAttribute('aria-hidden', 'true');
        rain.style.setProperty('--fall', `${box.offsetHeight + 40}px`);
        rain.innerHTML = Array.from({ length: isLast ? 120 : 40 }, (_, i) => {
            const color = ['#dcae55', '#fffaf2', '#d9001b'][i % 3];
            const at = ((i * 37) % 40) * 2.45 + 1 + Math.random() + (i % 3) * (isLast ? 0.6 : 0);
            return `<i style="inset-inline-start:${at.toFixed(1)}%;color:${color};animation-delay:${(Math.random() * (isLast ? 1.8 : 0.5)).toFixed(2)}s;animation-duration:${(0.8 + Math.random() * 0.3).toFixed(2)}s;--turn:${Math.round(Math.random() * 80 - 40)}deg;--size:${(0.7 + Math.random() * 0.6).toFixed(2)}"><svg viewBox="0 0 12 20"><path d="M6 0L12 10L6 20L0 10z" fill="currentColor"/><path d="M6 4L9 10L6 16L3 10z" fill="none" stroke="#0b0a0c" stroke-width="1"/></svg></i>`;
        }).join('');
        box.append(rain);
        svg.classList.add('glow');
        shower = { rain, svg, clock: setTimeout(clearShower, isLast ? 3200 : 1700) };
    }
    function clearShower() {
        if (!shower) return;
        clearTimeout(shower.clock);
        shower.rain.remove();
        shower.svg.classList.remove('glow');
        shower = null;
    }

    // --- Screens ---
    function result(kind) {
        document.body.classList.remove('hurry');
        if (kind) document.body.dataset.result = kind;
        else delete document.body.dataset.result;
    }
    function leave() {
        clearShower();
        if (current) current.leave();
        current = null;
        Menus.closeAll();
        Menus.forgetHint();
        Opening.stop();
        result(null);
        Sound.hush(false);
    }
    function place(name) {
        screen = name;
        document.body.dataset.screen = name;
        for (const id of ['stage', 'night', 'end']) get(id).hidden = sections[name] !== id;
        get('top').hidden = name === 'title';
        get('moons').hidden = name === 'opening';
        get('call').hidden = name === 'daily' || name === 'opening';
        get('title-exit').hidden = name !== 'title' || !document.querySelector('#back');
        if (name === 'title') get('stage').querySelector('footer').append(soundButton);
        else get('top').append(soundButton);
        header();
        scrollTo(0, 0);
    }
    function record(night, how) {
        if (progress.nights[night] !== 'won') progress.nights[night] = how;
        keep();
        header();
    }
    function learn(...ids) {
        progress.tricks = Album.IDS.filter((id) => progress.tricks.includes(id) || ids.includes(id));
        keep();
    }
    function unlock() {
        progress.second = true;
        keep();
    }
    function tell() {
        progress.told = true;
        keep();
    }
    function offerTell() {
        progress.tellOffered = true;
        keep();
    }
    function dailyDone(date, entry) {
        progress.daily[date] = entry;
        keep();
    }
    function announce(text) {
        get('announce').textContent = '';
        setTimeout(() => { get('announce').textContent = text; }, 30);
    }
    function focus(element) {
        element?.focus({ preventScroll: true });
        element?.scrollIntoView({ block: 'nearest', behavior: 'auto' });
    }

    // --- The browser's Back button leads to the title, like the buttons that leave ---
    let returning = null; // The clock of a step back that the game itself has asked for and that has not arrived
    function cleanAddress() {
        const url = new URL(location.href);
        url.searchParams.delete('day');
        if (url.hash.startsWith('#day=')) url.hash = '';
        return url.href;
    }
    /** One entry stands for all of the play */
    function enterPlay() {
        if (!history.state?.play) history.pushState({ play: true }, '');
    }

    // --- The iris of a silent film, and the card of a night ---
    const iris = get('iris');
    const hole = iris.firstElementChild;
    const nightcard = get('nightcard');
    /** The middle of her face on the screen that is shown */
    function face() {
        const lady = [...document.querySelectorAll('main section:not([hidden]) [data-part="face"]')][0];
        const box = lady?.getBoundingClientRect();
        const [x, y] = box && box.width ? [box.x + box.width / 2, box.y + box.height / 2] : [innerWidth / 2, innerHeight / 3];
        return [x, Math.min(Math.max(y, 0), innerHeight)];
    }
    function ringAt([x, y], size) {
        Object.assign(hole.style, { width: `${size}px`, height: `${size}px`, left: `${x - size / 2}px`, top: `${y - size / 2}px` });
    }
    const wide = ([x, y]) => 2 * Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y)) + 4;
    async function close(mine) {
        const at = face();
        iris.hidden = false;
        hole.classList.remove('moving');
        ringAt(at, wide(at));
        hole.getBoundingClientRect();
        hole.classList.add('moving');
        ringAt(at, 0);
        await wait(0.47);
        return mine === travel;
    }
    async function open(mine) {
        const at = face();
        hole.classList.remove('moving');
        ringAt(at, 0);
        hole.getBoundingClientRect();
        hole.classList.add('moving');
        ringAt(at, wide(at));
        await wait(0.47);
        if (mine === travel) iris.hidden = true;
    }
    let endCard = null;
    function card(n) {
        nightcard.innerHTML = `<div class="frame" role="dialog" aria-modal="true" aria-labelledby="card-name">
            <div class="inside" tabindex="0">${Menus.cardHtml(n)}</div><button type="button" id="ready" class="solid">${TEXT.help.ready}</button></div>`;
        nightcard.hidden = false;
        behind(true);
        nightcard.querySelector('#ready').focus({ preventScroll: true });
        return new Promise((done) => {
            const onKey = (event) => {
                if (event.key !== 'Escape') return;
                event.preventDefault();
                event.stopPropagation();
                endCard();
            };
            endCard = () => {
                endCard = null;
                removeEventListener('keydown', onKey, true);
                done();
            };
            nightcard.querySelector('#ready').addEventListener('click', () => endCard?.());
            addEventListener('keydown', onKey, true);
        });
    }
    /** What lies under the card cannot be reached */
    function behind(isCovered) {
        for (const element of [get('top'), document.querySelector('main')]) element.inert = isCovered;
    }
    function uncover() {
        nightcard.hidden = true;
        nightcard.innerHTML = '';
        behind(false);
    }
    /** A journey that is under way is given up */
    function abort() {
        travel += 1;
        isTravelling = false;
        endCard?.();
        uncover();
        iris.hidden = true;
    }
    /** To a night, through the iris and its card */
    async function go(n, options = {}) {
        if (isTravelling) return;
        const mine = ++travel;
        isTravelling = true;
        enterPlay();
        Menus.closeAll();
        if (current) current.pause();
        if (!calm.matches && !(await close(mine))) return;
        // Who has called the statistician is not kept waiting
        if (!options.called) await card(n);
        if (mine !== travel) return;
        leave();
        uncover();
        place(`night${n}`);
        if (n === 5) Commission.day(null);
        current = nights()[n];
        current.enter();
        isTravelling = false;
        focus(current.heading());
        if (!calm.matches) await open(mine);
        if (mine !== travel) return;
        if (options.called) current.call();
        else if (n === 5) Commission.hand();
    }
    /** To the commission of a day, without a card */
    async function goDaily(date = Commission.today()) {
        if (isTravelling) return;
        const mine = ++travel;
        isTravelling = true;
        enterPlay();
        Menus.closeAll();
        if (current) current.pause();
        if (!calm.matches && !(await close(mine))) return;
        leave();
        place('daily');
        Commission.day(date);
        current = Commission;
        current.enter();
        isTravelling = false;
        focus(current.heading());
        if (!calm.matches) await open(mine);
    }
    async function toEnd() {
        if (isTravelling) return;
        const mine = ++travel;
        isTravelling = true;
        enterPlay();
        if (current) current.pause();
        if (!calm.matches && !(await close(mine))) return;
        leave();
        showEnd();
        isTravelling = false;
        focus(get('endwords').querySelector('h1'));
        if (!calm.matches) await open(mine);
    }
    function showEnd() {
        place('end');
        const done = NIGHTS.filter((n) => progress.nights[n]).length;
        const state = !done ? 'none' : done < 5 ? 'some' : NIGHTS.every((n) => progress.nights[n] === 'won') ? 'all' : 'called';
        const buttons = NIGHTS.filter(isOpen).map((n) => `<button type="button" data-replay="${n}">${fill(progress.nights[n] ? TEXT.end.replay : TEXT.end.play, { n })}</button>`).join('');
        const daily = progress.nights[5] ? `<div class="today actions"><button type="button" class="solid" data-daily>${TEXT.end.daily}</button><span>${TEXT.end.dailyMore}</span></div>` : '';
        get('endwords').innerHTML = `<h1 tabindex="-1">${fill(TEXT.end.head[state], { n: done })}</h1>
            <p class="lead">${TEXT.end.text[state]}</p>
            ${Album.html(progress.tricks)}
            ${daily}
            <div class="actions">${buttons}<button type="button" id="home">${TEXT.home}</button></div>
            <p class="links"><a class="ask" href="${TEXT.statistician.url}" target="_blank" rel="noopener">${TEXT.statistician.link}<span class="sr"> (${TEXT.newTab})</span></a><button type="button" class="how">${TEXT.about.open}</button></p>`;
    }
    get('endwords').addEventListener('click', (event) => {
        const replay = event.target.closest('[data-replay]');
        if (replay) go(Number(replay.dataset.replay));
        if (event.target.closest('[data-daily]')) goDaily();
        if (event.target.closest('.how')) explain();
        if (event.target.closest('#home')) home();
    });

    // --- How the game counts ---
    const about = get('about');
    about.innerHTML = `<div class="paper"><h2 tabindex="-1">${TEXT.about.head}</h2>${TEXT.about.text.map((text) => `<p>${text}</p>`).join('')}</div><button type="button" class="close">${TEXT.about.close}</button>`;
    function explain() {
        Menus.show(about);
    }
    Menus.wire(about);
    Menus.wire(get('letterbox'));
    get('how').textContent = TEXT.about.open;
    get('how').addEventListener('click', explain);

    function home() {
        abort();
        // The day has been seen: it does not stay in the address
        history.replaceState(history.state, '', cleanAddress());
        showTitle();
        focus(get('name'));
        stepBack();
    }
    /** From the entry of the play to that of the title. Never two steps at once: the second one would leave the page */
    function stepBack() {
        if (!history.state?.play || returning) return;
        returning = setTimeout(() => { returning = null; }, 1000);
        history.back();
    }
    addEventListener('popstate', (event) => {
        // A new hash in the address has no state: that is not a step through the history
        if (!event.state) return;
        history.replaceState(event.state, '', cleanAddress());
        if (returning) {
            clearTimeout(returning);
            returning = null;
            // The player has begun again in the meantime
            if ((screen !== 'title' || isTravelling) && !event.state.play) history.pushState({ play: true }, '');
        } else if (screen !== 'title' || isTravelling) {
            abort();
            showTitle();
            focus(get('name'));
        }
    });
    function forget() {
        if (current) current.pause();
        Object.assign(progress, { nights: {}, tricks: [], second: false, told: false, tellOffered: false, daily: {} });
        try {
            localStorage.removeItem('bluff');
        } catch {
            // Nothing was kept
        }
        header();
    }
    function refocus() {
        const heading = document.querySelector('#night:not([hidden]) .result:not([hidden]) h2') ?? (current ? current.heading() : null);
        focus(heading?.checkVisibility() ? heading : get('first'));
    }
    Menus.init({
        hasProgress, forget, home, refocus, explain,
        start: () => startOpening(),
        jump: () => go(1),
        call: () => current?.call(),
    });

    // --- Title ---
    const [first, second, third] = ['first', 'second', 'third'].map(get);
    function showTitle() {
        leave();
        place('title');
        const next = nextNight();
        const line = get('line');
        line.textContent = TEXT.title.line;
        get('more').textContent = TEXT.title.more;
        UI.face(scene, 'smile');
        first.textContent = !hasProgress() ? TEXT.title.play : next === 'end' ? TEXT.title.toEnd : fill(TEXT.title.goOn, { n: next });
        second.textContent = TEXT.title.help;
        second.hidden = false;
        third.textContent = TEXT.title.opening;
        third.hidden = !hasProgress();
        const today = get('today');
        today.textContent = TEXT.end.daily;
        today.hidden = !isOpen(5);
        get('shelf').innerHTML = hasProgress() ? Album.html(progress.tricks, true) : '';
    }
    function startOpening() {
        enterPlay();
        place('opening');
        third.hidden = true;
        get('today').hidden = true;
        get('shelf').innerHTML = '';
        Opening.start();
        focus(first);
    }
    first.addEventListener('click', () => {
        if (isTravelling) return;
        if (screen === 'opening') Opening.first();
        else if (!hasProgress()) Menus.introduce(true);
        else if (nextNight() === 'end') toEnd();
        else go(nextNight());
    });
    second.addEventListener('click', () => {
        if (isTravelling) return;
        if (screen === 'opening') Opening.second();
        else Menus.introduce(!hasProgress());
    });
    third.addEventListener('click', startOpening);
    get('today').addEventListener('click', () => goDaily());

    // The way out of the title is that of the link which the site puts in the footer
    get('title-exit').innerHTML = `${Menus.DOOR}<span>${TEXT.exit.open}</span>`;
    get('title-exit').setAttribute('aria-label', TEXT.exit.open);
    if (document.querySelector('#back')) get('title-exit').href = document.querySelector('#back').getAttribute('href');

    // A reload keeps the state of the entry it happens on
    if (!history.state?.play) history.replaceState({ base: true }, '');
    document.title = TEXT.title.name;
    get('name').textContent = TEXT.title.name;
    get('footnote').textContent = TEXT.title.footer;
    labelSound();
    showTitle();
    // An address with a day opens the commission of that day, and never one of the future
    function follow() {
        const asked = new URLSearchParams(location.hash.slice(1)).get('day') ?? new URLSearchParams(location.search).get('day');
        if (asked === null) return;
        // An address typed into the open page is an entry of the play
        if (!history.state) history.replaceState({ play: true }, '');
        const now = Commission.today();
        const date = /^\d{4}-\d\d-\d\d$/.test(asked) && !Number.isNaN(Date.parse(asked)) && asked <= now ? asked : now;
        // A journey that is under way ends first
        if (isTravelling) setTimeout(follow, 200);
        else goDaily(date);
    }
    // After a reload in the middle of a play, the title is shown on the entry of the play
    stepBack();
    setTimeout(follow, 0);
    addEventListener('hashchange', follow);

    return {
        progress, go, goDaily, toEnd, home, record, learn, unlock, tell, offerTell, dailyDone, result, announce, focus, header, celebrate, clearShower,
        test: { plan: (plan) => Commission.decide(plan), commission: (index) => Commission.load(index) },
        busy: () => isTravelling,
        state() {
            const night = current ? current.state() : {};
            return JSON.parse(JSON.stringify({
                screen, night: screen === 'daily' ? 5 : Number(screen.match(/^night(\d)$/)?.[1] ?? 0) || null, result: document.body.dataset.result ?? null,
                leaks: null, things: null, changed: null, left: null, cups: null, bar: null, bluff: null, gift: null,
                ...night, second: progress.second, tricks: progress.tricks, nights: progress.nights,
            }));
        },
    };
})();
window.Game = Game;
