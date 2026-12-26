// Night 3: six pots that taste different. What counts as one taste?
const Pots = (() => {
    const T = TEXT.pots;
    const B = TEXT.bar;
    const { get, fill, random, calm } = UI;
    const SPREADS = ['whole', 'all', 'pot'];
    const NOISE = Engine.NIGHT3.potNoise;
    let room = null;
    let plan = null; // { pots, cups, spread, bar }
    let phase = 'off'; // plan, stat, evening, result
    let step = 0;
    let turn = 0;
    let run = null;
    let waiting = 0;

    const panel = () => get('panel');
    const find = (selector) => panel().querySelector(selector) ?? get('desk').querySelector(selector);
    const lady = () => room.svg;
    const say = (text, mouth) => Walls.say(lady(), text, mouth);
    const count = () => plan.pots * plan.cups;
    const reason = () => (count() > 24 ? 'tooMany' : plan.spread === 'whole' && plan.pots % 2 ? 'odd' : null);
    const judged = () => (reason() ? null : Engine.judgePots(plan));
    const isTold = () => Game.progress.told || phase === 'stat';

    // --- The pots on the table, each with its cups ---
    function places() {
        const width = 600 / plan.pots;
        const per = plan.cups === 4 ? 2 : Math.min(3, plan.cups);
        const size = Math.min(0.7, (width - 8) / (per * 62));
        const out = [];
        for (let pot = 0; pot < plan.pots; pot += 1) {
            const x = 300 + width * (pot + 0.5);
            const rows = Math.ceil(plan.cups / per);
            for (let i = 0; i < plan.cups; i += 1) out.push({ pot, x: x + ((i % per) - (per - 1) / 2) * 60 * size, y: rows > 1 ? 551 + Math.floor(i / per) * 34 : 560, size, middle: x });
        }
        return out;
    }
    function paint() {
        const width = 600 / plan.pots;
        const size = Math.min(1, width / 115);
        const list = places();
        const cups = list.map((one, i) => `<g transform="translate(${one.x} ${one.y}) scale(${one.size}) translate(${-one.x} ${-one.y})">${Room.cup([one.x, one.y, { steam: one.y < 560 }], i)}</g>`).join('');
        let above = '';
        for (let pot = 0; pot < plan.pots; pot += 1) {
            const x = 300 + width * (pot + 0.5);
            above += Props.pot(x, 510, pot % 2 === 0, size);
            if (plan.spread === 'whole') above += room.drop(true, x, 510 - 72 * size, 1.1 * size);
            else if (plan.spread === 'pot') above += Props.slips(x, 510 - 76 * size, 0.8 * size);
        }
        if (plan.spread === 'all') above += Props.slips(600, 420, 1.3);
        room.show({ front: above + cups });
    }

    // --- The panel ---
    function build() {
        const dial = (id, label, min, max, step) => `<div class="dial"><label for="${id}">${label}</label><output for="${id}"></output><input type="range" id="${id}" min="${min}" max="${max}" step="${step}"></div>`;
        panel().innerHTML = `
            <div class="plan">
                <h1 class="place" tabindex="-1"><small>${fill(TEXT.nightOf, { n: 3 })}</small> ${TEXT.nights[2].name}</h1>
                <p class="task"><b>${TEXT.task}:</b> <span>${TEXT.tasks[2]}</span></p>
                <div class="goals"><p>${T.goal}</p><p data-goal="bluff">${T.goalBluff}</p><p data-goal="gift">${T.goalGift}</p></div>
                <p class="steps" hidden></p>
                <div class="machine">
                    ${dial('pots', T.pots, 2, 6, 1)}${dial('potcups', T.cups, 2, 6, 2)}
                    <fieldset class="cards"><legend>${T.spread}</legend>${SPREADS.map((id) => `<label data-spread="${id}"><input type="radio" name="spread" value="${id}"><b>${T.spreads[id][0]}</b><span>${T.spreads[id][1]}</span></label>`).join('')}</fieldset>
                    ${dial('bar', B.bar, 1, 12, 1)}
                </div>
                <div class="machine calculator">
                    <p class="never"></p>
                    ${Walls.gauge('bluff', T.askBluff, B.most, 100 * Rules.LIMITS.bluff)}
                    ${Walls.gauge('gift', T.askGift, B.least, 100 * Rules.LIMITS.gift)}
                    <button type="button" id="tell" hidden>${T.tell}</button>
                </div>
                <div class="go"><p class="why" role="status"></p><button type="button" id="begin" class="solid">${TEXT.begin}</button><button type="button" id="step" class="solid" hidden></button></div>
            </div>
            <div class="evening" hidden><h2 tabindex="-1"></h2><ol class="named" aria-hidden="true"></ol><p class="running" aria-live="polite"></p><p class="truth" aria-live="polite"></p></div>
            <div class="result" hidden></div>`;
        const sounds = { pots: 'tap', potcups: 'tap', bar: 'clink' };
        for (const [id, voice] of Object.entries(sounds)) {
            find(`#${id}`).addEventListener('input', (event) => {
                if (phase !== 'plan') return;
                plan[id === 'potcups' ? 'cups' : id] = Number(event.target.value);
                Sound.play([[0, voice, Number(event.target.value) - 4, 0.07]]);
                update();
            });
        }
        for (const input of panel().querySelectorAll('[name="spread"]')) {
            input.addEventListener('change', () => {
                if (phase !== 'plan') return;
                plan.spread = input.value;
                Sound.play([[0, 'sweep', 4, 0.15]]);
                update();
            });
        }
        find('#tell').addEventListener('click', () => {
            Game.tell();
            update();
            Game.focus(find('#bar'));
        });
        Walls.desk(find('.calculator'));
        find('#begin').addEventListener('click', () => begin(false));
        find('#step').addEventListener('click', onward);
    }
    function view(name) {
        for (const part of ['plan', 'evening', 'result']) find(`.${part}`).hidden = part !== name;
    }
    function gauges() {
        const result = judged();
        const shown = result && (isTold() ? result : result.naive);
        Walls.set(find('[data-gauge="bluff"]'), shown ? shown.fooled : null, shown && shown.fooled <= 0.05 + 1e-9);
        Walls.set(find('[data-gauge="gift"]'), shown ? shown.found : null, shown && shown.found >= 0.8);
    }
    function update() {
        const n = count();
        const [pots, potcups, bar] = [find('#pots'), find('#potcups'), find('#bar')];
        const most = Math.floor(n / 2);
        plan.bar = Math.max(1, Math.min(plan.bar, most));
        pots.value = plan.pots;
        potcups.value = plan.cups;
        bar.max = most;
        bar.value = plan.bar;
        const texts = [[pots, fill(T.potsValue, { n: plan.pots })], [potcups, fill(T.cupsValue, { k: plan.cups, n })], [bar, fill(plan.bar === most ? B.barValue : B.barMore, { k: plan.bar, m: most })]];
        for (const [input, text] of texts) {
            input.setAttribute('aria-valuetext', text);
            input.parentElement.querySelector('output').textContent = text;
            input.disabled = phase !== 'plan';
        }
        for (const input of panel().querySelectorAll('[name="spread"]')) {
            input.checked = input.value === plan.spread;
            input.disabled = phase !== 'plan';
        }
        const why = reason();
        find('.why').textContent = why ? T[why] : '';
        UI.setReady(find('#begin'), !why);
        find('.never').textContent = isTold() ? T.machineTold : T.machine;
        find('#tell').hidden = Game.progress.told || !Game.progress.tellOffered || phase !== 'plan';
        clearTimeout(waiting);
        // The simulations may take a moment, so the controls move first
        waiting = setTimeout(() => { if (phase === 'plan' || phase === 'stat') gauges(); }, 120);
        paint();
    }

    // --- One evening that fits the plan ---
    function draw() {
        const gifted = random() < 0.5;
        const d = gifted ? Engine.strength(Engine.NIGHT3.share) : 0;
        const normal = () => Math.sqrt(-2 * Math.log(1 - random())) * Math.cos(2 * Math.PI * random());
        const whole = plan.spread === 'whole';
        const unit = whole ? plan.pots : count();
        const potOf = (i) => (whole ? i : Math.floor(i / plan.cups));
        // Which units get the milk first
        const groups = plan.spread === 'pot' ? plan.pots : 1;
        const size = unit / groups;
        const milk = [];
        for (let g = 0; g < groups; g += 1) milk.push(...Rules.shuffle(Array.from({ length: size }, (_, i) => i < size / 2), random));
        const noise = Array.from({ length: plan.pots }, () => (gifted ? NOISE * normal() : 0));
        const taste = milk.map((isMilk, i) => (isMilk ? d : 0) + noise[potOf(i)] + (gifted && whole ? Math.sqrt(1 / plan.cups) : 1) * normal());
        const chosen = new Set();
        for (let g = 0; g < groups; g += 1) {
            const members = Array.from({ length: size }, (_, i) => g * size + i).sort((a, b) => taste[b] - taste[a]);
            for (const i of members.slice(0, size / 2)) chosen.add(i);
        }
        const each = (i) => (whole ? Math.floor(i / plan.cups) : i);
        const cups = Array.from({ length: count() }, (_, i) => i);
        const named = cups.filter((i) => chosen.has(each(i)));
        const right = named.map((i) => milk[each(i)]);
        const r = right.filter(Boolean).length;
        const m = count() / 2;
        const passes = r >= plan.bar;
        return { gifted, named, right, r, m, passes, truth: `${gifted ? 'gift' : 'bluff'}${passes ? 'Pass' : 'Fail'}`, fits: gifted === passes };
    }
    async function begin(isStatistician) {
        if (!['plan', 'stat'].includes(phase) || reason()) return;
        cancel();
        const mine = turn;
        phase = 'evening';
        run = UI.skipper();
        const evening = draw();
        update();
        say();
        Walls.hide();
        view('evening');
        document.body.classList.add('running');
        const title = find('.evening h2');
        const [list, running, truth] = [find('.named'), find('.running'), find('.truth')];
        title.textContent = fill(T.cupsValue, { k: plan.cups, n: count() });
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
        const spots = places();
        const each = 3.6 / evening.named.length;
        for (let j = 0; j < evening.named.length; j += 1) {
            const i = evening.named[j];
            const isRight = evening.right[j];
            UI.gaze(lady(), (spots[i].x - 600) / 300, 0.9);
            cup.style.transform = Lady.cupAt(1);
            if (!run.skipped && !(j % 2)) Sound.play([[0, 'clink', (j % 3) - 1, 0.12]]);
            await run.wait(each * 0.55);
            if (mine !== turn) return;
            cup.style.transform = Lady.cupAt(0.25);
            room.fx.insertAdjacentHTML('beforeend', Walls.cupMark(spots[i].x, spots[i].y + 6, isRight, spots[i].size + 0.1));
            list.insertAdjacentHTML('beforeend', Walls.mark(isRight));
            running.textContent = fill(T.named, { n: i + 1, verdict: isRight ? TEXT.right : TEXT.wrong });
            await run.wait(each * 0.45);
            if (mine !== turn) return;
        }
        UI.gaze(lady(), 0, 0);
        running.textContent = fill(evening.passes ? B.passes : B.fails, { r: evening.r, m: evening.m });
        truth.textContent = B.truth[evening.truth];
        UI.face(lady(), evening.passes ? 'grin' : 'oh');
        Sound.play(evening.fits ? [[0, 'bell', 7, 0.16]] : [[0, 'piano', -11, 0.2], [0.12, 'piano', -12, 0.2]]);
        await run.wait(1.8);
        if (mine !== turn) return;
        title.textContent = B.thousand;
        list.innerHTML = '';
        running.textContent = '';
        truth.textContent = '';
        run.stop();
        run = UI.skipper();
        const result = judged();
        await Walls.thousand([{ name: 'bluff', title: B.wallBluff, text: B.wallBluffNumber, p: result.fooled }, { name: 'gift', title: B.wallGift, text: B.wallGiftNumber, p: result.found }], run, () => mine === turn);
        if (mine !== turn) return;
        finish(evening, result, isStatistician);
    }
    function lesson(fault, result) {
        const bluff = UI.number(Walls.ofThousand(result.fooled, 'bluff'));
        const passing = Walls.ofThousand(result.found, 'gift');
        const gift = UI.number(passing);
        return {
            fooled: { head: B.fooled, say: B.fooledSay, number: fill(B.fooledNumber, { n: bluff }), missed: T.goalBluff, would: B.fooledWould },
            deaf: { head: B.deaf, say: B.deafSay, number: fill(B.deafNumber, { n: gift, rest: UI.number(1000 - passing) }), missed: T.goalGift, would: B.deafWould, twin: B.deafTwin },
            whole: { head: T.whole, say: T.wholeSay, number: fill(T.wholeNumber, { n: bluff, pots: plan.pots }), missed: T.wholeMissed, would: T.wholeWould, twin: T.wholeTwin },
            strong: { head: T.strong, say: T.strongSay, number: fill(T.strongNumber, { n: gift }), missed: T.strongMissed, would: T.strongWould, twin: T.strongTwin },
        }[fault];
    }
    function finish(evening, result, isStatistician) {
        run.stop();
        phase = 'result';
        document.body.classList.remove('running');
        delete lady().dataset.busy;
        Sound.hush(false);
        const isWon = result.wins;
        const kind = isStatistician ? 'called' : isWon ? 'won' : 'lost';
        const fault = isWon ? null : result.faults[0];
        if (isWon) {
            Game.learn('whole', 'strong');
            Game.record(3, kind);
        } else {
            Game.learn(...result.faults);
            if (result.faults.some((one) => one === 'whole' || one === 'strong')) Game.offerTell();
        }
        const tonight = `<p class="tonight">${fill(evening.passes ? B.passes : B.fails, { r: evening.r, m: evening.m })} ${B.truth[evening.truth]}</p>`;
        const nextButton = `<button type="button" id="next" class="solid">${T.next}</button>`;
        const againButton = `<button type="button" id="again"${isWon ? '' : ' class="solid"'}>${TEXT.again}</button>`;
        const numbers = fill(T.wonNumber, { bluff: UI.number(Walls.ofThousand(result.fooled, 'bluff')), gift: UI.number(Walls.ofThousand(result.found, 'gift')) });
        const box = find('.result');
        let speech = T.wonSay;
        if (kind === 'called') {
            box.innerHTML = `<h2 tabindex="-1">${TEXT.statistician.won}</h2><p class="said echo">${speech}</p><p>${numbers}</p>${Walls.statistician()}${tonight}<div class="actions">${nextButton}${againButton}</div>`;
        } else if (isWon) {
            box.innerHTML = `<h2 tabindex="-1">${T.won}</h2><p class="said echo">${speech}</p><p>${numbers}</p><p>${T.wonMore}</p>${tonight}${evening.fits ? '' : `<p class="luck">${B.unluckyEvening}</p>`}<div class="actions">${nextButton}</div>`;
        } else {
            const text = lesson(fault, result);
            speech = text.say;
            box.innerHTML = `<h2 tabindex="-1">${text.head}</h2><p class="said echo">${text.say}</p><p>${text.number}</p>
                <h3>${TEXT.missed}</h3><p class="missed">${text.missed}</p>
                <h3>${TEXT.would}</h3><p>${text.would}</p>${Walls.twin(text.twin)}${tonight}${evening.fits ? `<p class="luck">${B.luckyEvening}</p>` : ''}
                <div class="actions">${againButton}<button type="button" class="ask-help">${TEXT.title.call}</button></div>`;
        }
        view('result');
        Game.result(kind);
        say(speech, isWon ? 'oh' : 'grin');
        get('say').classList.add('echo');
        get('roombox').classList.add('judged');
        if (kind === 'won') Game.celebrate(room.svg);
        if (!isWon) markMissed(fault, lesson(fault, result).missed);
        UI.tune(isWon);
        box.querySelector('#again')?.addEventListener('click', () => {
            cancel();
            reset();
            Game.focus(find('.place'));
        });
        box.querySelector('#next')?.addEventListener('click', () => Game.go(4));
        box.querySelector('.ask-help')?.addEventListener('click', () => call());
        Walls.reveal(box);
    }
    /** What was missed is red above the calculator too, when the player comes back to it */
    function markMissed(fault, missed) {
        const task = find('.task span');
        task.innerHTML = TEXT.tasks[2];
        find('.task.added')?.remove();
        if (fault === 'fooled' || fault === 'deaf') find(`[data-goal="${fault === 'fooled' ? 'bluff' : 'gift'}"]`).classList.add('missed');
        else if (TEXT.tasks[2].includes(missed)) task.innerHTML = TEXT.tasks[2].replace(missed, `<span class="missed">${missed}</span>`);
        else find('.goals').insertAdjacentHTML('afterend', `<p class="task added"><span class="missed">${missed}</span></p>`);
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
        update();
        say(T.say);
    }
    function cancel() {
        Game.clearShower();
        clearTimeout(waiting);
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
        phase = 'stat';
        step = 0;
        find('.plan').classList.add('helped');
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
        text.textContent = T.steps[step];
        text.hidden = false;
        if (step === 0) plan = { pots: 4, cups: 6, spread: 'whole', bar: 9 };
        else if (step === 1) plan.spread = 'pot';
        else plan = { pots: 4, cups: 6, spread: 'pot', bar: 9 };
        step += 1;
        Sound.play([[0, 'clink', step * 2, 0.12]]);
        find('#step').textContent = step < 3 ? TEXT.statistician.next : TEXT.statistician.run;
        update();
        Game.announce(text.textContent);
        find('[data-gauge="gift"]').scrollIntoView({ block: 'nearest' });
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
            plan = { pots: 4, cups: 6, spread: 'whole', bar: 9 };
            build();
            reset();
        },
        leave() {
            cancel();
            phase = 'off';
            say();
            Walls.hide();
            Walls.clearDesk();
            UI.ladies.delete(room.svg);
        },
        pause() {
            cancel();
        },
        call,
        heading: () => find('.place'),
        state() {
            const result = judged();
            return { pots: plan.pots, potcups: plan.cups, spread: plan.spread, bar: plan.bar, told: Game.progress.told, naive: result?.naive ?? null, fooled: result?.fooled ?? null, found: result?.found ?? null };
        },
    };
})();
