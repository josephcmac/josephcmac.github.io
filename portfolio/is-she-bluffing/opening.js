// The opening: five cups, and a coin decides in secret whether she tasted it or is bluffing.
const Opening = (() => {
    const T = TEXT.opening;
    const { get, calm, random, fill, wait, quote } = UI;
    const [scene, line, more, marks, first, second] = ['scene', 'line', 'more', 'marks', 'first', 'second'].map(get);
    const ANSWERS = {
        true: { true: [T.rightTasted, 'smile'], false: [T.wrongTasted, 'smile'] },
        false: { true: [T.wrongBluff, 'grin'], false: [T.rightBluff, 'oh'] },
    };
    const COIN = [100, 97, 81, 50, 19, 3]; // How many of 100 coins do at least as well
    let state = 'off';
    let turn = 0; // Everything that waits checks whether it is still its turn
    let claims = [];
    let rights = [];
    let tasted = false;
    let ready = true;
    const cup = () => scene.querySelector('[data-part="cup"]');

    function say(text, mouth, after = '') {
        line.textContent = text;
        more.textContent = after;
        UI.talk(scene, text, mouth);
    }
    function setReady(value) {
        ready = value;
        for (const button of [first, second]) UI.setReady(button, value);
    }
    function buttons(one, two) {
        first.textContent = one;
        if (!two && document.activeElement === second) first.focus();
        second.hidden = !two;
        if (two) second.textContent = two;
    }
    const small = (isRight) => `<svg viewBox="0 0 34 34" aria-hidden="true"><path d="M4 10H26C26 22 21 28 15 28S4 22 4 10zM26 13C33 12 32 21 24 21" fill="${isRight ? '#d9001b' : 'none'}" stroke="${isRight === undefined ? '#6d6260' : isRight ? '#d9001b' : '#fffaf2'}" stroke-width="2.500" stroke-linejoin="round"/>${isRight === false ? '<path d="M10 14l10 9M20 14l-10 9" stroke="#fffaf2" stroke-width="2.500"/>' : ''}</svg>`;
    function count() {
        marks.hidden = false;
        marks.innerHTML = Array.from({ length: 5 }, (_, i) => `<li>${small(rights[i])}</li>`).join('');
        marks.setAttribute('aria-label', fill(T.marks, { right: rights.filter(Boolean).length, wrong: rights.filter((isRight) => !isRight).length, left: 5 - rights.length }));
    }
    /** She drinks, and says what she tastes. A coin has decided whether she knows. */
    async function pour() {
        state = 'pour';
        setReady(false);
        tasted = random() < 0.5;
        count();
        const mine = ++turn;
        UI.face(scene, 'smile');
        line.textContent = fill(T.cup, { n: rights.length + 1 });
        more.textContent = '';
        buttons(T.tasted, T.bluffing);
        cup().style.transform = Lady.cupAt(1);
        Sound.play([[0.42, 'clink', 0, 0.12]]);
        await wait(calm.matches ? 0.5 : 1.05);
        if (mine !== turn) return;
        cup().style.transform = Lady.cupAt(0);
        await wait(0.25);
        if (mine !== turn) return;
        state = 'claim';
        setReady(true);
        say(quote(claims[rights.length]), 'smile', rights.length ? '' : T.ask);
    }
    function answer(saysTasted) {
        const isRight = saysTasted === tasted;
        rights.push(isRight);
        count();
        state = 'answer';
        const [text, mouth] = ANSWERS[tasted][saysTasted];
        Sound.play(isRight ? [[0, 'bell', 0, 0.2], [0.09, 'bell', 7, 0.16]] : [[0, 'piano', -11, 0.22], [0.12, 'piano', -12, 0.22]]);
        say(quote(text), mouth);
        buttons(rights.length < 5 ? T.nextCup : T.last);
        hold();
    }
    function verdict() {
        state = 'end';
        const right = rights.filter(Boolean).length;
        const coin = right ? fill(T.coin, { n: COIN[right] }) : T.coinZero;
        say(fill(T.verdict, { right, coin }), 'grin', T.need);
        buttons(T.design, TEXT.title.call);
        hold();
    }
    /** A second click that comes too soon must not skip what she says */
    async function hold() {
        const mine = turn;
        ready = false;
        await wait(0.45);
        if (mine === turn) ready = true;
    }
    return {
        start() {
            turn += 1;
            rights = [];
            claims = Rules.shuffle(T.claims, random);
            pour();
        },
        stop() {
            turn += 1;
            state = 'off';
            marks.hidden = true;
            setReady(true);
            if (cup()) cup().style.transform = Lady.cupAt(0);
        },
        first() {
            if (!ready) return;
            if (state === 'claim') answer(true);
            else if (state === 'answer') (rights.length < 5 ? pour : verdict)();
            else if (state === 'end') Game.go(1);
        },
        second() {
            if (!ready) return;
            if (state === 'claim') answer(false);
            else if (state === 'end') Game.go(1, { called: true });
        },
    };
})();
