// Night 2: how many cups, and how many must she find? Two dials, a brass calculator, one evening and then a thousand.
const Bar = (() => {
    const T = TEXT.bar;
    const { get, fill, random, calm, wait } = UI;
    let room = null;
    let n = Rules.CUPS.min;
    let k = n / 2;
    let phase = 'off'; // plan, stat, evening, result
    let step = 0;
    let turn = 0;
    let run = null;
    let hasSecond = false;
    let offered = false; // The calculator offers a second question after she was wronged

    const panel = () => get('panel');
    const find = (selector) => panel().querySelector(selector);
    const lady = () => room.svg;
    const say = (text, mouth) => Walls.say(lady(), text, mouth);
    function paint() {
        room.show({ cups: Room.rows(n) });
    }

    function build() {
        const dial = (id, label) => `<div class="dial"><label for="${id}">${label}</label><output for="${id}"></output><input type="range" id="${id}" step="${id === 'cups' ? Rules.CUPS.step : 1}"></div>`;
        panel().innerHTML = `
            <div class="plan">
                <h1 class="place" tabindex="-1"><small>${fill(TEXT.nightOf, { n: 2 })}</small> ${TEXT.nights[1].name}</h1>
                <p class="task"><b>${TEXT.task}:</b> ${TEXT.tasks[1]}</p>
                <div class="goals"><p>${T.goal}</p><p data-goal="bluff">${T.goalBluff}</p><p data-goal="gift">${T.goalGift}</p></div>
                <p class="steps" hidden></p>
                <div class="machine">
                    ${dial('cups', T.cups)}${dial('bar', T.bar)}
                    <p class="never">${T.machine}</p>
                    ${Walls.gauge('bluff', T.askBluff, T.most, 100 * Rules.LIMITS.bluff)}
                    <div class="second">${Walls.gauge('gift', T.askGift, T.least, 100 * Rules.LIMITS.gift)}<button type="button" id="ask" hidden>${T.askMore}</button></div>
                </div>
                <div class="go"><button type="button" id="begin" class="solid">${TEXT.begin}</button><button type="button" id="step" class="solid" hidden></button></div>
            </div>
            <div class="evening" hidden><h2 tabindex="-1"></h2><ol class="named" aria-hidden="true"></ol><p class="running" aria-live="polite"></p><p class="truth" aria-live="polite"></p></div>
            <div class="result" hidden></div>`;
        find('#cups').min = Rules.CUPS.min;
        find('#cups').max = Rules.CUPS.max;
        find('#bar').min = 1;
        for (const input of [find('#cups'), find('#bar')]) {
            input.addEventListener('input', () => {
                if (phase !== 'plan') return;
                n = Number(find('#cups').value);
                k = Math.min(Number(input.id === 'bar' ? input.value : k), n / 2);
                Sound.play([[0, input.id === 'bar' ? 'clink' : 'tap', input.id === 'bar' ? k - 10 : n / 2 - 4, 0.07]]);
                update();
            });
        }
        find('#begin').addEventListener('click', () => begin(false));
        find('#step').addEventListener('click', onward);
        find('#ask').addEventListener('click', () => {
            hasSecond = true;
            Game.unlock();
            Walls.chime(Rules.planBar(n, k).giftOk);
            update();
            Game.focus(find('#bar'));
        });
    }
    function view(name) {
        for (const part of ['plan', 'evening', 'result']) find(`.${part}`).hidden = part !== name;
    }
    function update() {
        const m = n / 2;
        const plan = Rules.planBar(n, k);
        const [cups, bar] = [find('#cups'), find('#bar')];
        cups.value = n;
        bar.max = m;
        bar.value = k;
        const cupsValue = fill(T.cupsValue, { n, m });
        const barValue = fill(k === m ? T.barValue : T.barMore, { k, m });
        for (const [input, text] of [[cups, cupsValue], [bar, barValue]]) {
            input.setAttribute('aria-valuetext', text);
            input.parentElement.querySelector('output').textContent = text;
            input.disabled = phase !== 'plan';
        }
        for (const [name, p, ok] of [['bluff', plan.bluff, plan.bluffOk], ['gift', plan.gift, plan.giftOk]]) {
            Walls.set(find(`[data-gauge="${name}"]`), p, ok);
        }
        find('[data-gauge="gift"]').hidden = !hasSecond;
        const needsSecond = !hasSecond && offered;
        find('#ask').hidden = !needsSecond || phase !== 'plan';
        paint();
    }

    // --- The evening ---
    function cupMark(i, isRight) {
        const [x, y] = Room.rows(n)[i];
        return `<g transform="translate(${x} ${y - 24})"><g class="pop"><circle r="19" fill="${isRight ? '#fffaf2' : '#d9001b'}" stroke="#0b0a0c" stroke-width="3"/><path d="${UI.tick(isRight)}" transform="scale(1.4)" fill="none" stroke="${isRight ? '#0b0a0c' : '#fffaf2'}" stroke-width="3"/></g></g>`;
    }
    async function begin(isStatistician) {
        if (!['plan', 'stat'].includes(phase)) return;
        cancel();
        const mine = turn;
        phase = 'evening';
        run = UI.skipper();
        const evening = Rules.eveningBar(n, k, random);
        update();
        say();
        Walls.hide();
        view('evening');
        document.body.classList.add('running');
        const title = find('.evening h2');
        const [list, running, truth] = [find('.named'), find('.running'), find('.truth')];
        title.textContent = fill(T.cupsValue, { n, m: n / 2 });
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
        const spots = Room.rows(n);
        const each = 3.6 / (n / 2);
        for (let j = 0; j < evening.named.length; j += 1) {
            const i = evening.named[j];
            const isRight = evening.milk[i];
            UI.gaze(lady(), (spots[i][0] - 600) / 300, 0.9);
            cup.style.transform = Lady.cupAt(1);
            if (!run.skipped) Sound.play([[0, 'clink', (j % 3) - 1, 0.13]]);
            await run.wait(each * 0.55);
            if (mine !== turn) return;
            cup.style.transform = Lady.cupAt(0.25);
            room.fx.insertAdjacentHTML('beforeend', cupMark(i, isRight));
            list.insertAdjacentHTML('beforeend', `<li class="${isRight ? 'ok' : ''}"><svg viewBox="-12 -12 24 24"><circle r="11"/><path d="${UI.tick(isRight)}"/></svg></li>`);
            running.textContent = fill(T.named, { n: i + 1, verdict: isRight ? TEXT.right : TEXT.wrong });
            await run.wait(each * 0.45);
            if (mine !== turn) return;
        }
        UI.gaze(lady(), 0, 0);
        running.textContent = fill(evening.passes ? T.passes : T.fails, { r: evening.r, m: evening.m });
        truth.textContent = T.truth[evening.truth];
        UI.face(lady(), evening.passes ? 'grin' : 'oh');
        Sound.play(evening.right ? [[0, 'bell', 7, 0.16]] : [[0, 'piano', -11, 0.2], [0.12, 'piano', -12, 0.2]]);
        await run.wait(1.8);
        if (mine !== turn) return;
        title.textContent = T.thousand;
        list.innerHTML = '';
        running.textContent = '';
        truth.textContent = '';
        run.stop();
        run = UI.skipper();
        const plan = Rules.planBar(n, k);
        await Walls.thousand([{ name: 'bluff', title: T.wallBluff, text: T.wallBluffNumber, p: plan.bluff }, { name: 'gift', title: T.wallGift, text: T.wallGiftNumber, p: plan.gift }], run, () => mine === turn);
        if (mine !== turn) return;
        finish(evening, plan, isStatistician);
    }
    function finish(evening, plan, isStatistician) {
        run.stop();
        phase = 'result';
        document.body.classList.remove('running');
        delete lady().dataset.busy;
        Sound.hush(false);
        const isWon = plan.sound;
        const kind = isStatistician ? 'called' : isWon ? 'won' : 'lost';
        const fault = isWon ? null : plan.bluffOk ? 'deaf' : 'fooled';
        const passing = { bluff: Walls.ofThousand(plan.bluff, 'bluff'), gift: Walls.ofThousand(plan.gift, 'gift') };
        if (isWon) {
            Game.learn('fooled', 'deaf');
            Game.record(2, isStatistician ? 'called' : 'won');
        } else Game.learn(fault);
        if (fault === 'deaf') offered = true;
        const tonight = `<p class="tonight">${fill(evening.passes ? T.passes : T.fails, { r: evening.r, m: evening.m })} ${T.truth[evening.truth]}</p>`;
        const nextButton = `<button type="button" id="next" class="solid">${T.next}</button>`;
        const againButton = `<button type="button" id="again"${isWon ? '' : ' class="solid"'}>${TEXT.again}</button>`;
        const box = find('.result');
        let speech = T.wonSay;
        if (!isWon) speech = fault === 'deaf' ? T.deafSay : T.fooledSay;
        if (kind === 'called') {
            box.innerHTML = `<h2 tabindex="-1">${TEXT.statistician.won}</h2><p class="said echo">${T.wonSay}</p><p>${T.wonNumber}</p>
                ${Walls.statistician()}${tonight}<div class="actions">${nextButton}${againButton}</div>`;
        } else if (isWon) {
            box.innerHTML = `<h2 tabindex="-1">${T.won}</h2><p class="said echo">${T.wonSay}</p><p>${T.wonNumber}</p><p>${T.wonMore}</p>${tonight}${evening.right ? '' : `<p class="luck">${T.unluckyEvening}</p>`}<div class="actions">${nextButton}</div>`;
        } else {
            const numbers = fault === 'deaf' ? fill(T.deafNumber, { n: UI.number(passing.gift), rest: UI.number(1000 - passing.gift) }) : fill(T.fooledNumber, { n: UI.number(passing.bluff) });
            const goals = [!plan.bluffOk && T.goalBluff, !plan.giftOk && T.goalGift].filter(Boolean);
            box.innerHTML = `<h2 tabindex="-1">${fault === 'deaf' ? T.deaf : T.fooled}</h2><p class="said echo">${speech}</p><p>${numbers}</p>
                <h3>${TEXT.missed}</h3>${goals.map((goal) => `<p class="missed">${goal}</p>`).join('')}
                <h3>${TEXT.would}</h3><p>${fault === 'deaf' ? T.deafWould : T.fooledWould}</p>
                ${fault === 'deaf' ? Walls.twin(T.deafTwin) : ''}
                ${n === 20 ? `<p>${T.twenty}</p>` : ''}${tonight}${evening.right ? `<p class="luck">${T.luckyEvening}</p>` : ''}
                <div class="actions">${againButton}<button type="button" class="ask-help">${TEXT.title.call}</button></div>`;
        }
        view('result');
        Game.result(kind);
        say(speech, isWon ? 'oh' : 'grin');
        get('say').classList.add('echo');
        get('roombox').classList.add('judged');
        if (kind === 'won') Game.celebrate(room.svg);
        // The goal that failed is red in the brief too, when the player comes back to it
        for (const [name, ok] of [['bluff', plan.bluffOk], ['gift', plan.giftOk]]) find(`[data-goal="${name}"]`).classList.toggle('missed', !ok);
        UI.tune(isWon);
        box.querySelector('#again')?.addEventListener('click', () => {
            cancel();
            reset();
            Game.focus(find('.place'));
        });
        box.querySelector('#next')?.addEventListener('click', () => Game.go(3));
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
        UI.face(lady(), 'smile');
        UI.gaze(lady(), 0, 0);
        view('plan');
        find('.plan').classList.remove('helped');
        find('.steps').hidden = true;
        find('#begin').hidden = false;
        find('#step').hidden = true;
        find('.machine').classList.remove('glow-bluff', 'glow-gift');
        update();
        say(T.say);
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
        reset();
        for (const goal of panel().querySelectorAll('.goals p')) goal.classList.remove('missed');
        phase = 'stat';
        step = 0;
        find('.plan').classList.add('helped');
        update();
        UI.face(lady(), 'oh');
        Sound.play([[0, 'bell', 4, 0.2], [0.12, 'bell', 11, 0.16]]);
        find('#begin').hidden = true;
        find('#step').hidden = false;
        onward();
        Game.focus(find('#step'));
    }
    function onward() {
        if (phase !== 'stat') return;
        if (step >= 3) {
            begin(true);
            return;
        }
        const text = find('.steps');
        const machine = find('.machine');
        text.textContent = T.steps[step];
        text.hidden = false;
        if (step === 0) {
            // The bar rises until a bluffer passes seldom enough
            while (k < n / 2 && !Rules.planBar(n, k).bluffOk) k += 1;
            machine.classList.add('glow-bluff');
        } else if (step === 1) {
            hasSecond = true;
            Game.unlock();
            machine.classList.replace('glow-bluff', 'glow-gift');
        } else {
            [n, k] = [18, 7];
            machine.classList.remove('glow-gift');
        }
        step += 1;
        Sound.play([[0, 'clink', step * 2, 0.12]]);
        find('#step').textContent = step < 3 ? TEXT.statistician.next : TEXT.statistician.run;
        update();
        Game.announce(text.textContent);
        // On a small screen the gauge that the step is about comes into view above the button
        find(step === 1 ? '[data-gauge="bluff"]' : '[data-gauge="gift"]').scrollIntoView({ block: 'nearest' });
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
            hasSecond = Game.progress.second;
            offered = hasSecond || Game.progress.tricks.includes('deaf');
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
        state() {
            const plan = Rules.planBar(n, k);
            return { cups: n, bar: k, bluff: plan.bluff, gift: hasSecond ? plan.gift : null };
        },
    };
})();
