// Night 1: who knows which cup is which? The player looks around, changes up to three things, and the evening runs.
const Butler = (() => {
    const T = TEXT.butler;
    const { get, fill, random, quote, calm } = UI;
    const SOUNDS = {
        butler: [[0, 'voice', -17, 0.3], [0.18, 'voice', -19, 0.3]],
        mirror: [[0, 'bell', 19, 0.12], [0.07, 'bell', 24, 0.08]],
        order: [[0, 'tap', 7, 0.12], [0.07, 'tap', 9, 0.12], [0.14, 'tap', 8, 0.12], [0.21, 'tap', 11, 0.14]],
        steam: [[0, 'hiss', 0, 0.16]],
        saucers: [[0, 'clink', -5, 0.2], [0.11, 'clink', -9, 0.12]],
        pianist: [[0, 'piano', 12, 0.2], [0.22, 'piano', 15, 0.2]],
        nose: [[0, 'sweep', 14, 0.14], [0.2, 'sweep', 17, 0.18]],
        numbers: [[0, 'sweep', 8, 0.1], [0.09, 'tap', 15, 0.07], [0.16, 'sweep', 11, 0.1]],
        cat: [[0, 'purr', 0, 0.35]],
    };
    let room = null;
    let deal = null;
    let previous = null;
    let changed = [];
    let seen = [];
    let selected = null;
    let phase = 'off'; // plan, stat, evening, result
    let step = 0;
    let turn = 0;
    let run = null;

    const panel = () => get('panel');
    const find = (selector) => panel().querySelector(selector);
    const lady = () => room.svg;
    const isLeak = (id) => deal.leaks.includes(id);
    const fact = (id) => T.things[id][isLeak(id) ? 'leak' : 'fine'];

    function say(text = '', mouth = 'smile') {
        get('say').textContent = text;
        get('say').classList.remove('echo');
        get('say').hidden = !text;
        if (text) UI.talk(lady(), text, mouth);
    }
    function deals() {
        previous = deal?.leaks ?? previous;
        deal = Rules.dealButler(random, previous);
        changed = [];
        seen = [];
        selected = null;
    }

    // --- The room follows what was dealt and what was changed ---
    function paint() {
        const cups = Rules.cupsFor(deal, changed);
        const has = (id) => changed.includes(id);
        room.show({
            mirror: has('mirror') ? 'back' : isLeak('mirror') ? 'kitchen' : 'fireplace',
            man: has('butler') ? 'waiter' : isLeak('butler') ? 'list' : 'plain',
            player: has('pianist') ? 'gone' : isLeak('pianist') ? 'looks' : 'closed',
            hasCat: deal.things.includes('cat') && !has('cat'),
            hasPeg: has('nose'),
            order: has('order') ? { kind: 'shuffled' } : { kind: 'drops', order: cups.order },
            numbers: deal.things.includes('numbers') ? (has('numbers') ? 'crossed' : 'plain') : null,
            cups: Room.row(cups.steam.map((steam, i) => ({ steam, red: cups.red[i] }))),
        });
    }

    // --- The panel ---
    function build() {
        panel().innerHTML = `
            <div class="plan">
                <h1 class="place" tabindex="-1"><small>${fill(TEXT.nightOf, { n: 1 })}</small> ${TEXT.nights[0].name}</h1>
                <p class="task"><b>${TEXT.task}:</b> ${TEXT.tasks[0]}</p>
                <p class="goal">${T.goal}</p>
                <p class="steps" hidden></p>
                <div class="detail"><h2></h2><p></p><button type="button" id="change" class="solid" hidden></button></div>
                <p class="left" aria-live="polite"></p>
                <ul id="list">${deal.things.map((id) => `<li><button type="button" data-thing="${id}"><b>${T.things[id].name}</b><small></small></button></li>`).join('')}</ul>
                <div class="go"><button type="button" id="begin" class="solid">${TEXT.begin}</button><button type="button" id="step" class="solid" hidden></button></div>
            </div>
            <div class="evening" hidden><h2 tabindex="-1"></h2><ol class="named" aria-hidden="true"></ol><p aria-live="polite"></p></div>
            <div class="result" hidden></div>`;
        find('#begin').addEventListener('click', () => begin(false));
        find('#change').addEventListener('click', change);
        find('#step').addEventListener('click', onward);
        for (const button of panel().querySelectorAll('[data-thing]')) {
            const id = button.dataset.thing;
            button.addEventListener('click', () => select(id));
            button.addEventListener('focus', () => room.mark('hover', id));
            button.addEventListener('blur', () => room.mark('hover', null));
            button.addEventListener('pointerenter', () => room.mark('hover', id));
            button.addEventListener('pointerleave', () => room.mark('hover', null));
        }
    }
    function view(name) {
        for (const part of ['plan', 'evening', 'result']) find(`.${part}`).hidden = part !== name;
    }
    function update() {
        const left = Rules.CHANGES - changed.length;
        const detail = find('.detail');
        const [title, text, button] = [detail.querySelector('h2'), detail.querySelector('p'), find('#change')];
        detail.classList.toggle('empty', !selected);
        title.textContent = selected ? T.things[selected].name : '';
        const isChanged = changed.includes(selected);
        if (phase === 'stat') text.textContent = selected ? T.things[selected].why : '';
        else text.textContent = !selected ? T.choose : isChanged ? T.things[selected].change : fact(selected);
        button.hidden = !selected || phase !== 'plan';
        button.textContent = isChanged ? T.back : T.change;
        button.classList.toggle('solid', !isChanged);
        find('.left').textContent = T.left[left];
        for (const item of panel().querySelectorAll('[data-thing]')) {
            const id = item.dataset.thing;
            // While the statistician explains, nothing is held against the player
            const note = changed.includes(id) ? T.changed : seen.includes(id) || phase === 'stat' ? '' : T.unseen;
            item.querySelector('small').textContent = note;
            item.className = changed.includes(id) ? 'changed' : seen.includes(id) || phase === 'stat' ? 'seen' : 'new';
            item.setAttribute('aria-pressed', id === selected);
        }
        room.mark('selected', selected);
        paint();
    }
    function select(id, quiet = false) {
        if (!['plan', 'stat'].includes(phase) || !deal.things.includes(id) || (phase === 'stat' && !quiet)) return;
        selected = id;
        if (!seen.includes(id)) seen.push(id);
        Sound.play(SOUNDS[id]);
        update();
    }
    /** After a tap in the picture, the card with the fact and its button comes wholly into view, and no further */
    function reveal() {
        find('.detail').scrollIntoView({ block: 'nearest', behavior: calm.matches ? 'auto' : 'smooth' });
    }
    function change() {
        if (phase !== 'plan' || !selected) return;
        if (changed.includes(selected)) {
            changed = changed.filter((id) => id !== selected);
            Sound.play([[0, 'tap', -3, 0.2], [0.08, 'piano', -5, 0.1]]);
        } else if (changed.length >= Rules.CHANGES) {
            find('.left').textContent = T.full;
            Sound.play([[0, 'bass', -5, 0.5]]);
            return;
        } else {
            changed.push(selected);
            Sound.play([[0, 'sweep', 4, 0.2], [0.12, 'clink', 2, 0.14]]);
        }
        update();
    }
    function plan() {
        phase = 'plan';
        document.body.classList.remove('running');
        Sound.hush(false);
        Game.result(null);
        room.fx.innerHTML = '';
        room.ringCups([]);
        room.mark('missed', null);
        room.mark('point', null);
        room.offer(deal.things);
        say();
        UI.face(lady(), 'smile');
        UI.gaze(lady(), 0, 0);
        view('plan');
        find('.plan').classList.remove('helped');
        find('.steps').hidden = true;
        find('#begin').hidden = false;
        find('#step').hidden = true;
        update();
    }
    function cancel() {
        Game.clearShower();
        turn += 1;
        run?.stop();
        run = null;
        if (room) {
            delete lady().dataset.busy;
            lady().querySelector('[data-part="cup"]').style.transform = Lady.cupAt(0.25);
        }
        document.body.classList.remove('running');
        Sound.hush(false);
    }

    // --- The statistician ---
    function call() {
        if (phase === 'stat') {
            find('#step').focus();
            return;
        }
        cancel();
        if (phase === 'result') {
            deals();
            build();
        }
        plan();
        phase = 'stat';
        step = 0;
        changed = [];
        selected = null;
        find('.plan').classList.add('helped');
        phase = 'stat';
        UI.face(lady(), 'oh');
        Sound.play([[0, 'bell', 4, 0.2], [0.12, 'bell', 11, 0.16]]);
        find('.steps').textContent = T.steps;
        find('.steps').hidden = false;
        find('#begin').hidden = true;
        const button = find('#step');
        button.textContent = TEXT.statistician.next;
        button.hidden = false;
        update();
        Game.focus(button);
        get('roombox').scrollIntoView({ block: 'nearest' });
    }
    function onward() {
        if (phase !== 'stat') return;
        const button = find('#step');
        if (step < 3) {
            const id = deal.leaks[step];
            step += 1;
            changed.push(id);
            select(id, true);
            room.mark('point', id);
            find('.steps').hidden = true;
            Game.announce(`${T.things[id].name}. ${T.things[id].why}`);
        } else if (step === 3) {
            step = 4;
            selected = null;
            room.mark('point', null);
            find('.steps').textContent = T.done;
            find('.steps').hidden = false;
            button.textContent = TEXT.statistician.run;
            update();
            Game.announce(T.done);
        } else begin(true);
    }

    // --- The evening: eight cups ---
    const MARK_Y = 448;
    function cupMark(i, milk, isRight) {
        return `<g transform="translate(${Room.CUP_X(i)} ${MARK_Y})"><g class="pop"><circle r="28" fill="#0b0a0c" stroke="#dcae55" stroke-width="3"/>${room.drop(milk, 0, 1, 1.1)}
            <circle cx="21" cy="20" r="13" fill="${isRight ? '#fffaf2' : '#d9001b'}" stroke="#0b0a0c" stroke-width="2.500"/><path d="${UI.tick(isRight)}" transform="translate(21 20)" fill="none" stroke="${isRight ? '#0b0a0c' : '#fffaf2'}" stroke-width="3.500"/></g></g>`;
    }
    /** While she names all eight, the leak that helps her can be seen or heard */
    function signs(i, evening, cups) {
        const svg = lady();
        const milk = evening.order[i];
        const open = (id) => evening.open.includes(id);
        const brow = svg.querySelector('[data-part="butler-brow"]');
        if (brow) brow.style.transform = open('butler') && milk ? 'translateY(-11px)' : '';
        let extra = '';
        const x = Room.CUP_X(i);
        if (open('order')) {
            room.card.querySelectorAll('[data-drop]').forEach((drop, j) => drop.classList.toggle('lit', j === i));
            extra += `<circle cx="${370 + 40 * i}" cy="621" r="23" fill="none" stroke="#dcae55" stroke-width="4"/>`;
        }
        if (open('steam') && !cups.steam[i]) extra += `<g class="pop-at" fill="none" stroke="#d9001b" stroke-width="3" stroke-dasharray="5 4"><path d="M${x - 9} 508c-8-9 8-14 0-24M${x + 9} 508c-8-7 8-12 0-20"/></g>`;
        if (open('saucers') && cups.red[i]) extra += `<ellipse cx="${x}" cy="${Room.CUP_Y}" rx="38" ry="14" fill="none" stroke="#d9001b" stroke-width="5"/>`;
        if (open('pianist') && cups.high) {
            const y = cups.high[i] ? 305 : 380;
            extra += `<g class="pop-at" transform="translate(${990 + 10 * (i % 3)} ${y})" fill="none" stroke="#fffaf2" stroke-width="4"><ellipse cx="0" cy="24" rx="10" ry="8" fill="#fffaf2"/><path d="M9 24V-14q16 4 18 18"/></g>`;
            if (!run.skipped) Sound.play([[0.08, 'piano', cups.high[i] ? 19 : -2, 0.3]]);
        }
        if (open('mirror')) {
            UI.gaze(svg, -1, -0.15);
            extra += `<path d="M350 244L${x} ${Room.CUP_Y - 46}" stroke="#f3e2c1" stroke-width="3" stroke-dasharray="3 9" opacity="0.8"/>`;
        } else if (open('steam') || open('saucers')) UI.gaze(svg, (x - 600) / 420, 0.9);
        else if (open('order')) UI.gaze(svg, -0.3, 1);
        room.fx.querySelector('.signs').innerHTML = extra;
    }
    async function begin(isStatistician) {
        if (!['plan', 'stat'].includes(phase)) return;
        cancel();
        const mine = turn;
        phase = 'evening';
        run = UI.skipper();
        const evening = Rules.eveningButler(deal, changed, random);
        const cups = Rules.cupsFor(deal, changed);
        selected = null;
        room.mark('selected', null);
        room.mark('point', null);
        room.mark('hover', null);
        room.offer([]);
        say();
        view('evening');
        document.body.classList.add('running');
        const [title, said] = [find('.evening h2'), find('.evening p')];
        title.textContent = fill(T.cup, { n: 1 });
        said.textContent = '';
        const list = find('.named');
        list.innerHTML = '';
        Game.focus(title);
        get('roombox').scrollIntoView({ block: 'nearest' });
        Sound.hush(true);
        room.fx.innerHTML = '<g class="signs"></g><g class="marks"></g>';
        const marks = room.fx.querySelector('.marks');
        const cup = lady().querySelector('[data-part="cup"]');
        lady().dataset.busy = 'yes';
        UI.face(lady(), 'smile');
        for (let i = 0; i < 8; i += 1) {
            const isRight = evening.says[i] === evening.order[i];
            title.textContent = fill(T.cup, { n: i + 1 });
            cup.style.transform = Lady.cupAt(1);
            if (!run.skipped) Sound.play([[0.1, 'clink', (i % 3) - 1, 0.14]]);
            if (evening.open.length) signs(i, evening, cups);
            await run.wait(0.32);
            if (mine !== turn) return;
            marks.insertAdjacentHTML('beforeend', cupMark(i, evening.says[i], isRight));
            list.insertAdjacentHTML('beforeend', `<li class="${isRight ? 'ok' : ''}"><svg viewBox="-12 -12 24 24"><circle r="11"/><path d="${UI.tick(isRight)}"/></svg></li>`);
            said.textContent = fill(T.said, { kind: evening.says[i] ? TEXT.milkFirst : TEXT.teaFirst, verdict: isRight ? TEXT.right : TEXT.wrong });
            cup.style.transform = Lady.cupAt(0.25);
            await run.wait(0.3);
            if (mine !== turn) return;
        }
        await run.wait(0.5);
        if (mine !== turn) return;
        finish(evening, isStatistician, mine);
    }

    /** Where the clue is: the cold cups and the red saucers are ringed one by one, any other thing as a whole */
    function ringClue(id) {
        if (id !== 'steam' && id !== 'saucers') {
            room.mark('missed', id);
            return;
        }
        const cups = Rules.cupsFor(deal, changed);
        const gives = (i) => (id === 'steam' ? !cups.steam[i] : cups.red[i]);
        room.ringCups(cups.order.map((_, i) => i).filter(gives).map((i) => (id === 'steam' ? [Room.CUP_X(i), Room.CUP_Y - 38, 35, 50] : [Room.CUP_X(i), Room.CUP_Y - 3, 37, 21])));
        // The marks above the cups would hide that the steam is missing
        if (id === 'steam') room.fx.querySelector('.marks').classList.add('faded');
    }
    async function finish(evening, isStatistician, mine) {
        const isWon = evening.won;
        run.stop();
        phase = 'result';
        document.body.classList.remove('running');
        delete lady().dataset.busy;
        room.fx.querySelector('.signs').innerHTML = '';
        const brow = lady().querySelector('[data-part="butler-brow"]');
        if (brow) brow.style.transform = '';
        room.card.querySelectorAll('[data-drop]').forEach((drop) => drop.classList.remove('lit'));
        UI.gaze(lady(), 0, 0);
        Sound.hush(false);
        const kind = isStatistician ? 'called' : isWon ? 'won' : 'lost';
        const closed = deal.leaks.filter((id) => changed.includes(id));
        Game.learn(...closed, ...(evening.confess ? [evening.confess] : []));
        if (isWon) Game.record(1, isStatistician ? 'called' : 'won');
        const wonSay = evening.right === 8 ? T.wonLuck : fill(T.wonSay, { n: evening.right });
        const speech = isWon ? wonSay : T.claim;
        if (isWon) {
            say(speech, 'oh');
            UI.tune(true);
        } else {
            say(speech, 'smile');
            await UI.wait(run.skipped ? 0 : 1.2);
            if (mine !== turn) return;
            UI.tune(false);
            UI.face(lady(), 'grin');
            ringClue(evening.confess);
        }
        const box = find('.result');
        const helpButton = `<button type="button" class="ask-help">${TEXT.title.call}</button>`;
        const nextButton = `<button type="button" id="next" class="solid">${T.next}</button>`;
        const againButton = `<button type="button" id="again"${isWon ? '' : ' class="solid"'}>${TEXT.again}</button>`;
        if (kind === 'called') {
            box.innerHTML = `<h2 tabindex="-1">${TEXT.statistician.won}</h2><p class="said echo">${wonSay}</p><p>${T.wonNumber}</p>
                <p><a href="${TEXT.statistician.url}" target="_blank" rel="noopener">${TEXT.statistician.link}<span class="sr"> (${TEXT.newTab})</span></a></p><div class="actions">${nextButton}${againButton}</div>`;
        } else if (isWon) {
            box.innerHTML = `<h2 tabindex="-1">${T.won}</h2><p class="said echo">${wonSay}</p><p>${T.wonNumber}</p><div class="actions">${nextButton}</div>`;
        } else {
            const thing = T.things[evening.confess];
            const twin = thing.twin;
            box.innerHTML = `<h2 tabindex="-1">${T.lost}</h2><p class="said">${thing.confess}</p>
                <h3>${TEXT.missed}</h3><p class="missed">${thing.leak}</p>
                <p>${T.lostNumber}${closed.length ? ` ${fill(T.closed, { n: closed.length })}` : ''}</p>
                <h3>${TEXT.would}</h3><p>${thing.why}</p>
                ${twin ? `<p class="twin"><b>${TEXT.twin}.</b> ${twin[0]} <a href="${TEXT.blog}${twin[2]}" target="_blank" rel="noopener">${twin[1]}<span class="sr"> (${TEXT.newTab})</span></a></p>` : ''}
                ${changed.filter((id) => !isLeak(id)).map((id) => `<p class="wasted">${fill(T.wasted, { name: T.things[id].name, why: T.things[id].waste })}</p>`).join('')}
                <div class="actions">${againButton}${helpButton}</div>`;
        }
        view('result');
        Game.result(kind);
        get('say').classList.toggle('echo', isWon);
        if (kind === 'won') Game.celebrate(room.svg);
        box.querySelector('#again')?.addEventListener('click', () => {
            cancel();
            deals();
            build();
            plan();
            Game.focus(find('.place'));
        });
        box.querySelector('#next')?.addEventListener('click', () => Game.go(2));
        box.querySelector('.ask-help')?.addEventListener('click', () => call());
        Game.focus(box.querySelector('h2'));
        // The bubble announces itself where it can be seen
        Game.announce([...box.querySelectorAll(get('say').checkVisibility?.() ? 'p:not(.echo)' : 'p')].map((p) => p.textContent).join(' '));
    }
    return {
        enter() {
            room ??= (() => {
                const holder = document.createElement('div');
                const made = Room.build(holder);
                made.holder = holder;
                made.svg.addEventListener('click', (event) => {
                    const spot = event.target.closest('.spot.on');
                    if (!spot || phase !== 'plan') return;
                    select(spot.dataset.room);
                    reveal();
                });
                return made;
            })();
            get('room').replaceChildren(room.holder);
            UI.ladies.add(room.svg);
            deals();
            build();
            plan();
        },
        leave() {
            cancel();
            phase = 'off';
            say();
            UI.ladies.delete(room.svg);
        },
        pause() {
            cancel();
        },
        call,
        heading: () => find('.place'),
        state: () => ({ leaks: deal.leaks, things: deal.things, changed, left: Rules.CHANGES - changed.length }),
    };
})();
