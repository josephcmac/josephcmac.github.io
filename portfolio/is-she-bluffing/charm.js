// Night 4: six wishes, one at a time. Some break the test, others a real gift needs.
const Charm = (() => {
    const T = TEXT.charm;
    const B = TEXT.bar;
    const { get, fill, random, calm, wait } = UI;
    const HARMFUL = ['again', 'cold', 'swap', 'maid', 'tell', 'almost'];
    const HARMLESS = ['rinse', 'compare', 'window', 'slow'];
    const CUPS = 18;
    let room = null;
    let asks = [];
    let previous = '';
    let answers = {}; // true: allowed, false: refused
    let current = 0;
    let phase = 'off'; // plan, stat, evening, result
    let step = 0;
    let turn = 0;
    let run = null;
    let moving = 0; // While she replies, the next wish waits

    const panel = () => get('panel');
    const find = (selector) => panel().querySelector(selector);
    const lady = () => room.svg;
    const say = (text, mouth) => Walls.say(lady(), text, mouth);
    const granted = () => asks.filter((id) => answers[id] === true);
    const done = () => asks.every((id) => id in answers);

    function deals() {
        let next;
        do next = Rules.shuffle([...Rules.shuffle(HARMFUL, random).slice(0, 3), ...Rules.shuffle(HARMLESS, random).slice(0, 3)], random);
        while ([...next].sort().join() === previous);
        previous = [...next].sort().join();
        asks = next;
        answers = {};
        current = 0;
    }
    function paint() {
        const props = granted().map((id) => Props.WISHES[id]);
        room.show({ cups: Room.rows(CUPS), back: props.map((one) => one.back ?? '').join(''), front: props.map((one) => one.front ?? '').join('') });
    }
    function build() {
        panel().innerHTML = `
            <div class="plan">
                <h1 class="place" tabindex="-1"><small>${fill(TEXT.night, { n: 4 })}</small> ${TEXT.nights[3].name}</h1>
                <p class="brief">${T.brief}</p>
                <p class="goal">${T.goal}</p>
                <p class="steps" hidden></p>
                <div class="scene"><p class="count"></p><h2></h2><p class="said echo"></p><p class="reply" aria-live="polite"></p>
                    <div class="answers"><button type="button" id="allow">${T.allow}</button><button type="button" id="refuse">${T.refuse}</button></div></div>
                <ul class="wishes">${asks.map((id) => `<li><button type="button" data-wish="${id}"><b>${T.wishes[id].name}</b><small></small></button></li>`).join('')}</ul>
                <p class="rest"></p>
                <div class="go"><button type="button" id="begin" class="solid">${TEXT.begin}</button><button type="button" id="step" class="solid" hidden></button></div>
            </div>
            <div class="evening" hidden><h2 tabindex="-1"></h2><ol class="named" aria-hidden="true"></ol><p class="running" aria-live="polite"></p><p class="truth" aria-live="polite"></p></div>
            <div class="result" hidden></div>`;
        find('#allow').addEventListener('click', () => answer(true));
        find('#refuse').addEventListener('click', () => answer(false));
        find('#begin').addEventListener('click', () => begin(false));
        find('#step').addEventListener('click', onward);
        for (const button of panel().querySelectorAll('[data-wish]')) {
            button.addEventListener('click', () => {
                if (phase !== 'plan') return;
                ask(asks.indexOf(button.dataset.wish));
                find('.scene').scrollIntoView({ block: 'nearest', behavior: calm.matches ? 'auto' : 'smooth' });
            });
        }
    }
    function view(name) {
        for (const part of ['plan', 'evening', 'result']) find(`.${part}`).hidden = part !== name;
    }
    function update() {
        const id = asks[current];
        find('.count').textContent = fill(T.wish, { n: current + 1 });
        find('.scene h2').textContent = T.wishes[id].name;
        find('.scene .said').textContent = T.wishes[id].says;
        for (const [name, value] of [['allow', true], ['refuse', false]]) {
            const button = find(`#${name}`);
            button.setAttribute('aria-pressed', answers[id] === value);
            UI.setReady(button, phase === 'plan' && !moving);
        }
        for (const button of panel().querySelectorAll('[data-wish]')) {
            const one = button.dataset.wish;
            const state = one in answers ? (answers[one] ? 'allowed' : 'refused') : 'open';
            button.className = state;
            button.querySelector('small').textContent = T[state];
            button.setAttribute('aria-current', one === id);
        }
        find('.rest').textContent = done() ? T.all : T.rest;
        UI.setReady(find('#begin'), done());
        paint();
    }
    /** She leans in and asks, and looks straight at the player */
    function ask(index) {
        clearTimeout(moving);
        moving = 0;
        current = index;
        find('.reply').textContent = '';
        lady().dataset.busy = 'yes';
        UI.gaze(lady(), 0, 0);
        lady().classList.add('leaning');
        say(T.wishes[asks[current]].says, 'smile');
        get('say').classList.add('echo');
        update();
    }
    function answer(isAllowed) {
        if (phase !== 'plan' || moving) return;
        const id = asks[current];
        answers[id] = isAllowed;
        const reply = T.wishes[id][isAllowed ? 'yes' : 'no'];
        say(reply, isAllowed ? 'grin' : 'oh');
        get('say').classList.add('echo');
        find('.reply').textContent = reply;
        Sound.play(isAllowed ? [[0, 'bell', 7, 0.14]] : [[0, 'piano', -5, 0.16]]);
        const next = asks.findIndex((one) => !(one in answers));
        // The reply stays a moment, then the next wish comes
        moving = next < 0 ? 0 : setTimeout(() => ask(next), 1600);
        update();
        if (next < 0) Game.announce(`${reply} ${T.all}`);
    }

    // --- One evening with what she was allowed ---
    function draw(judged) {
        const lowered = ['cold', 'almost'].filter((id) => answers[id]).length;
        const need = 7 - lowered;
        const gifted = random() < 0.5;
        const passes = random() < (gifted ? judged.found : judged.fooled);
        const ways = (r) => Chances.choose(9, r) ** 2;
        const [from, to] = passes ? [need, 9] : [0, need - 1];
        let total = 0;
        for (let r = from; r <= to; r += 1) total += ways(r);
        let at = random() * total;
        let r = from;
        while (r < to && (at -= ways(r)) > 0) r += 1;
        const named = Rules.shuffle(Array.from({ length: CUPS }, (_, i) => i), random).slice(0, 9);
        const right = Rules.shuffle(named.map((_, i) => i < r), random);
        return { gifted, passes, r, m: 9, named, right, truth: `${gifted ? 'gift' : 'bluff'}${passes ? 'Pass' : 'Fail'}`, fits: gifted === passes };
    }
    async function begin(isStatistician) {
        if (!['plan', 'stat'].includes(phase) || !done()) return;
        cancel();
        const mine = turn;
        phase = 'evening';
        run = UI.skipper();
        const judged = Engine.judgeCharm(asks, granted());
        const evening = draw(judged);
        say();
        Walls.hide();
        view('evening');
        document.body.classList.add('running');
        const title = find('.evening h2');
        const [list, running, truth] = [find('.named'), find('.running'), find('.truth')];
        title.textContent = fill(B.cupsValue, { n: CUPS, m: CUPS / 2 });
        running.textContent = '';
        truth.textContent = '';
        list.innerHTML = '';
        Game.focus(title);
        get('roombox').scrollIntoView({ block: 'nearest' });
        Sound.hush(true);
        room.fx.innerHTML = '';
        lady().dataset.busy = 'yes';
        UI.face(lady(), 'smile');
        const cup = lady().querySelector('[data-part="cup"]');
        const spots = Room.rows(CUPS);
        for (let j = 0; j < 9; j += 1) {
            const i = evening.named[j];
            UI.gaze(lady(), (spots[i][0] - 600) / 300, 0.9);
            cup.style.transform = Lady.cupAt(1);
            if (!run.skipped) Sound.play([[0, 'clink', (j % 3) - 1, 0.13]]);
            await run.wait(0.22);
            if (mine !== turn) return;
            cup.style.transform = Lady.cupAt(0.25);
            room.fx.insertAdjacentHTML('beforeend', Walls.cupMark(spots[i][0], spots[i][1], evening.right[j]));
            list.insertAdjacentHTML('beforeend', Walls.mark(evening.right[j]));
            running.textContent = fill(B.named, { n: i + 1, verdict: evening.right[j] ? TEXT.right : TEXT.wrong });
            await run.wait(0.18);
            if (mine !== turn) return;
        }
        UI.gaze(lady(), 0, 0);
        running.textContent = fill(evening.passes ? B.passes : B.fails, { r: evening.r, m: evening.m });
        truth.textContent = B.truth[evening.truth];
        UI.face(lady(), evening.passes ? 'grin' : 'oh');
        await run.wait(1.6);
        if (mine !== turn) return;
        title.textContent = B.thousand;
        list.innerHTML = '';
        running.textContent = '';
        truth.textContent = '';
        run.stop();
        run = UI.skipper();
        await Walls.thousand([{ name: 'bluff', title: B.wallBluff, text: B.wallBluffNumber, p: judged.fooled }, { name: 'gift', title: B.wallGift, text: B.wallGiftNumber, p: judged.found }], run, () => mine === turn);
        if (mine !== turn) return;
        finish(evening, judged, isStatistician);
    }
    function finish(evening, judged, isStatistician) {
        run.stop();
        phase = 'result';
        document.body.classList.remove('running');
        delete lady().dataset.busy;
        Sound.hush(false);
        const isWon = judged.wins;
        const kind = isStatistician ? 'called' : isWon ? 'won' : 'lost';
        Game.learn(...asks.filter((id) => HARMFUL.includes(id)));
        if (isWon) Game.record(4, kind);
        const tonight = `<p class="tonight">${fill(evening.passes ? B.passes : B.fails, { r: evening.r, m: evening.m })} ${B.truth[evening.truth]}</p>`;
        const nextButton = `<button type="button" id="next" class="solid">${T.next}</button>`;
        const againButton = `<button type="button" id="again"${isWon ? '' : ' class="solid"'}>${TEXT.again}</button>`;
        const box = find('.result');
        let speech = T.wonSay;
        if (kind === 'called') {
            box.innerHTML = `<h2 tabindex="-1">${TEXT.statistician.won}</h2><p class="said echo">${speech}</p><p>${T.wonNumber}</p>${Walls.statistician()}${tonight}<div class="actions">${nextButton}${againButton}</div>`;
        } else if (isWon) {
            box.innerHTML = `<h2 tabindex="-1">${T.won}</h2><p class="said echo">${speech}</p><p>${T.wonNumber}</p>${tonight}<div class="actions">${nextButton}</div>`;
        } else {
            const fooled = judged.fooled > 0.05 + 1e-9;
            const found = Walls.ofThousand(judged.found, 'gift');
            speech = fooled ? T.fooledSay : T.deafSay;
            const faults = judged.faults.map((id, i) => {
                const wish = T.wishes[id];
                const line = fill(answers[id] ? T.wrongYes : T.wrongNo, { name: wish.name });
                const short = i >= 2 && judged.faults.length > 3;
                return `<div class="fault" data-fault="${id}"><p class="missed">${line}</p><p>${wish.why}</p>${short ? '' : `<p class="number-line">${wish.number}</p>`}</div>`;
            }).join('');
            const twin = judged.faults.map((id) => T.wishes[id].twin).find(Boolean);
            box.innerHTML = `<h2 tabindex="-1">${fooled ? T.fooled : T.deaf}</h2><p class="said echo">${speech}</p>
                <p>${fooled ? fill(T.fooledNumber, { n: UI.number(Walls.ofThousand(judged.fooled, 'bluff')) }) : fill(T.deafNumber, { n: UI.number(found), rest: UI.number(1000 - found) })}</p>
                <h3>${TEXT.missed}</h3>${faults}${Walls.twin(twin)}<h3>${TEXT.would}</h3><p>${T.would}</p>${tonight}
                <div class="actions">${againButton}<button type="button" class="ask-help">${TEXT.title.call}</button></div>`;
        }
        view('result');
        Game.result(kind);
        say(speech, isWon ? 'oh' : 'grin');
        get('say').classList.add('echo');
        get('roombox').classList.add('judged');
        if (kind === 'won') Game.celebrate(room.svg);
        UI.tune(isWon);
        box.querySelector('#again')?.addEventListener('click', () => {
            cancel();
            deals();
            build();
            reset();
            Game.focus(find('.place'));
        });
        box.querySelector('#next')?.addEventListener('click', () => Game.go(5));
        box.querySelector('.ask-help')?.addEventListener('click', () => call());
        Walls.reveal(box);
    }
    function reset() {
        phase = 'plan';
        document.body.classList.remove('running');
        Sound.hush(false);
        Game.result(null);
        Walls.hide();
        room.fx.innerHTML = '';
        view('plan');
        find('.plan').classList.remove('helped');
        find('.steps').hidden = true;
        find('#begin').hidden = false;
        find('#step').hidden = true;
        find('.answers').hidden = false;
        const next = asks.findIndex((id) => !(id in answers));
        ask(next < 0 ? 0 : next);
    }
    function cancel() {
        Game.clearShower();
        clearTimeout(moving);
        moving = 0;
        turn += 1;
        run?.stop();
        run = null;
        if (room) {
            delete lady().dataset.busy;
            lady().classList.remove('leaning');
            lady().querySelector('[data-part="cup"]').style.transform = Lady.cupAt(0.25);
        }
        document.body.classList.remove('running');
        Sound.hush(false);
    }

    // --- The statistician goes through the six, one by one ---
    function call() {
        if (phase === 'stat') {
            find('#step').focus();
            return;
        }
        cancel();
        answers = {};
        current = 0;
        reset();
        phase = 'stat';
        step = 0;
        say();
        find('.plan').classList.add('helped');
        find('.answers').hidden = true;
        find('.steps').textContent = T.steps;
        find('.steps').hidden = false;
        find('#begin').hidden = true;
        const button = find('#step');
        button.textContent = TEXT.statistician.next;
        button.hidden = false;
        UI.face(lady(), 'oh');
        Sound.play([[0, 'bell', 4, 0.2], [0.12, 'bell', 11, 0.16]]);
        update();
        Game.focus(button);
        get('roombox').scrollIntoView({ block: 'nearest' });
    }
    function onward() {
        if (phase !== 'stat') return;
        const button = find('#step');
        const text = find('.steps');
        if (step < 6) {
            const id = asks[step];
            current = step;
            step += 1;
            answers[id] = Engine.REQUESTS[id].isHarmless;
            text.textContent = T.wishes[id].why;
            update();
            Game.announce(`${T.wishes[id].name}. ${T.wishes[id].why}`);
        } else if (step === 6) {
            step = 7;
            text.textContent = T.done;
            button.textContent = TEXT.statistician.run;
            Game.announce(T.done);
        } else begin(true);
    }

    return {
        enter() {
            room ??= (() => {
                const holder = document.createElement('div');
                const made = Room.build(holder);
                made.holder = holder;
                return made;
            })();
            get('room').replaceChildren(room.holder);
            UI.ladies.add(room.svg);
            deals();
            build();
            reset();
        },
        leave() {
            cancel();
            phase = 'off';
            say();
            Walls.hide();
            UI.ladies.delete(room.svg);
        },
        pause() {
            cancel();
        },
        call,
        heading: () => find('.place'),
        state: () => ({ asks, granted: granted(), answered: asks.filter((id) => id in answers).length }),
    };
})();
