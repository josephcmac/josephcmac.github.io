// Night 5: a letter, eleven decisions, a brass calculator, and one seal. Also the commission of the day.
const Commission = (() => {
    const T = TEXT.commission;
    const W = TEXT.charm.wishes;
    const E = TEXT.end;
    const { get, fill, random, calm, wait } = UI;
    const HARMFUL = ['again', 'cold', 'swap', 'maid', 'tell', 'almost'];
    const LETTER_FACTS = { whole: 'whole', strong: 'unlike', palate: 'tired', ladies: 'ladies', fooled: 'limits', deaf: 'limits', kitchen: 'limits', strict: 'limits' };
    const ARRIVE_AT = { evenings: [1, 2, 3, 4], pots: Engine.POTS, server: ['pourer', 'witness', 'stranger'], making: ['apart', 'mixed'], spill: ['hers', 'kitchen', 'spares', 'wrong'] };
    let room = null;
    let mode = 'night'; // night, daily
    let daily = ''; // The date of the commission of the day
    let set = -1;
    let number = 0; // 0 … 2
    let helped = false; // The statistician has won one of the three
    let world = null;
    let reference = null;
    let plan = null; // { evenings, pots, cups, draw, bar, server, making, spill }
    let wishes = {}; // true: allowed, false: refused
    let barTouched = false;
    let part = 0;
    let phase = 'off'; // plan, stat, evening, result
    let step = 0;
    let turn = 0;
    let run = null;
    let waiting = 0;

    const panel = () => get('panel');
    const find = (selector) => panel().querySelector(selector) ?? get('desk').querySelector(selector);
    const lady = () => room.svg;
    const say = (text, mouth) => Walls.say(lady(), text, mouth);
    const today = () => new Date().toISOString().slice(0, 10);

    // --- The commission ---
    function read([share, potNoise, tired, holds, ladies, wholePots, asks, pot, evening, budget, ref]) {
        world = { share, potNoise, tired, holds, ladies, wholePots: Boolean(wholePots), asks: asks.split(' '), price: { cup: 1, pot, evening, stranger: 15 }, budget };
        reference = ref;
        plan = { evenings: 1, pots: 1, cups: Math.min(8, holds), draw: wholePots ? 'pots-all' : 'all', bar: 0, server: 'pourer', making: 'apart', spill: 'hers' };
        plan.bar = barRange(plan).max;
        barTouched = false;
        wishes = {};
        part = 0;
    }
    function nextSet() {
        let next;
        do next = Math.floor(random() * Commissions.SETS.length);
        while (next === set);
        set = next;
        number = 0;
        helped = false;
    }
    const deal = () => read(Commissions.POOL[Commissions.SETS[set][number]]);
    /** The same commission for everybody on a day */
    function dayIndex(date) {
        let h = 2166136261;
        for (const c of date) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
        return (h >>> 0) % Commissions.POOL.length;
    }

    // --- What a plan allows ---
    const cupChoices = () => (world.wholePots ? [1, 2, 3, 4, 6, 8] : [2, 4, 6, 8]).filter((k) => k <= world.holds);
    const drawChoices = () => (world.wholePots ? ['pots-coin', 'pots-all', 'pots-evening'] : ['coin', 'all', 'evening', 'pot']);
    function barRange({ evenings, pots, cups, draw }) {
        const n = evenings * pots * cups;
        const step = draw === 'coin' ? 1 : draw === 'pots-coin' ? cups : draw.startsWith('pots') ? 2 * cups : 2;
        const min = Math.min(n, step * Math.floor(n / 2 / step) + step);
        const max = Math.max(min, step * Math.floor(n / step));
        return { n, step, min, max };
    }
    /** One evening with one pot, or with one evening, is all cups together */
    function normal({ draw, evenings, pots }) {
        if (draw === 'pot' && evenings === 1 && pots === 1) return 'all';
        if (draw === 'evening' && evenings === 1) return 'all';
        if (draw === 'pots-evening' && evenings === 1) return 'pots-all';
        return draw;
    }
    const engine = () => ({ ...plan, draw: normal(plan), grants: new Set(world.asks.filter((id) => wishes[id])) });
    function shapeReason() {
        const { evenings: e, pots: p, cups: k } = plan;
        const draw = normal(plan);
        if (e * p * k > 48 || p * k > 24) return 'tooMany';
        if (e * p * k < 4) return 'tooFew';
        for (const s of Engine.shapes(world)) if (s.evenings === e && s.pots === p && s.cups === k && s.draw === draw) return null;
        return 'impossible';
    }
    const price = () => Engine.cost(world, engine());
    const answered = () => world.asks.every((id) => id in wishes);
    /** Why the plan cannot be sealed */
    const refusal = () => shapeReason() ?? (price() > world.budget ? 'tooDear' : !answered() ? 'unanswered' : null);

    // --- The letter ---
    function facts() {
        return {
            ladies: T.ladies[world.ladies - 1],
            share: fill(T.share, { n: Math.round(100 * world.share) }),
            whole: world.wholePots ? T.whole : T.single,
            holds: fill(T.holds, { n: world.holds }),
            unlike: world.potNoise > 0.5 ? T.unlike : T.alike,
            tired: fill(T.tired, { n: world.tired }),
            kitchen: T.kitchen,
            limits: T.limits,
            budget: fill(T.budget, { n: world.budget }),
        };
    }
    const sheet = (missed) => `<p class="open">${T.open}</p><p>${Object.entries(facts()).map(([key, text]) => `<span data-fact="${key}"${missed.includes(key) ? ' class="missed"' : ''}>${text}</span>`).join(' ')}</p>`;
    let missed = [];
    /** Where the whole letter cannot lie open, a button opens it */
    function measure() {
        const letter = find('.letter');
        const button = find('#letter');
        if (letter && button) button.classList.toggle('needed', !letter.clientHeight || letter.scrollHeight > letter.clientHeight + 1);
    }
    const fits = new ResizeObserver(measure);
    function openLetter() {
        Menus.show(get('letterbox'), get('letterbox').querySelector('h2'));
    }
    function letters() {
        const desk = find('.letter');
        if (desk) {
            desk.innerHTML = `<h2>${T.letter}</h2>${sheet(missed)}`;
            fits.disconnect();
            fits.observe(desk);
        }
        get('letterbox').innerHTML = `<div class="paper"><h2 tabindex="-1">${T.letter}</h2>${sheet(missed)}</div><button type="button" class="close">${TEXT.about.close}</button>`;
    }

    // --- The room shows what was decided ---
    function paint() {
        const n = plan.evenings * plan.pots * plan.cups;
        const shown = Math.min(24, Math.max(2, plan.pots * plan.cups));
        const cups = Room.rows(shown);
        if (plan.making === 'apart') cups.forEach((one, i) => { one[2].steam = i >= shown / 2 ? false : one[2].steam; });
        const props = world.asks.filter((id) => wishes[id]).map((id) => Props.WISHES[id]);
        const back = props.map((one) => one.back ?? '').join('');
        const front = props.map((one) => one.front ?? '').join('') + (plan.spill === 'spares' ? Props.spares() : '');
        room.show({ man: plan.server === 'stranger' ? 'waiter' : plan.server === 'witness' ? 'list' : 'plain', cups: n ? cups : [], back, front });
    }

    // --- The panel ---
    const token = (name, value, label, text = '') => `<label class="${text ? 'card' : 'token'}"><input type="radio" name="${name}" value="${value}"><b>${label}</b>${text ? `<span>${text}</span>` : ''}</label>`;
    const group = (name, legend, inner, kind = 'row') => `<fieldset class="${kind}" data-choice="${name}"><legend>${legend}</legend><div>${inner}</div></fieldset>`;
    function build() {
        const title = mode === 'daily' ? E.daily : TEXT.nights[4].name;
        const small = mode === 'daily' ? daily : `${fill(TEXT.nightOf, { n: 5 })} · ${fill(T.number, { n: number + 1 })}`;
        const parts = [
            `${group('evenings', T.evenings, ARRIVE_AT.evenings.map((v) => token('evenings', v, v)).join(''))}
                ${group('pots', T.pots, Engine.POTS.map((v) => token('pots', v, v)).join(''))}
                ${group('cups', T.cups, cupChoices().map((v) => token('cups', v, v)).join(''))}
                <p class="in-all"></p><p class="prices">${fill(T.prices, { evening: world.price.evening, pot: world.price.pot })}</p>`,
            `${group('draw', T.draw, drawChoices().map((v) => token('draw', v, T.draws[v][0], T.draws[v][1])).join(''), 'cards')}
                <div class="dial"><label for="bar">${T.bar}</label><output for="bar"></output><input type="range" id="bar"></div>`,
            `${group('server', T.server, ARRIVE_AT.server.map((v) => token('server', v, T.servers[v], ' ')).join(''), 'cards')}
                ${group('making', T.making, ARRIVE_AT.making.map((v) => token('making', v, T.makings[v], ' ')).join(''), 'cards')}
                ${group('spill', T.spill, ARRIVE_AT.spill.map((v) => token('spill', v, T.spills[v], ' ')).join(''), 'cards')}`,
            `<p class="wishes-head">${T.wishes}</p>${world.asks.map((id) => `<fieldset class="wish" data-choice="wish-${id}"><legend>${W[id].name}</legend><p>${W[id].says}</p><div>${token(`wish-${id}`, 'allow', TEXT.charm.allow)}${token(`wish-${id}`, 'refuse', TEXT.charm.refuse)}</div></fieldset>`).join('')}`,
        ];
        panel().innerHTML = `
            <div class="plan five">
                <h1 class="place" tabindex="-1"><small>${small}</small> ${title}</h1>
                ${mode === 'daily' ? `<p class="task">${E.dailyMore}</p>` : `<p class="task"><b>${TEXT.task}:</b> ${TEXT.tasks[4]}</p>`}
                <p class="steps" hidden></p>
                <div class="parts">${T.parts.map((name, i) => `<button type="button" data-part="${i}" aria-pressed="false">${name}</button>`).join('')}</div>
                ${parts.map((inner, i) => `<div class="part" data-part-body="${i}" hidden>${inner}</div>`).join('')}
                <div class="letter"></div>
                <p class="never">${T.machine}</p>
                <div class="dock"><div class="machine calculator">
                    ${Walls.gauge('bluff', T.askBluff, TEXT.bar.most, 5)}
                    ${Walls.gauge('gift', T.askGift, TEXT.bar.least, 80)}
                </div>
                <div class="go">
                    <p class="cost"><span>${T.cost}</span> <b></b></p><p class="why" role="status"></p>
                    <div class="row"><button type="button" id="letter">${T.letter}</button><button type="button" id="seal" class="solid">${T.seal}</button><button type="button" id="step" class="solid" hidden></button></div>
                </div></div>
            </div>
            <div class="evening" hidden><h2 tabindex="-1"></h2><ol class="named" aria-hidden="true"></ol><p class="running" aria-live="polite"></p><p class="truth" aria-live="polite"></p></div>
            <div class="result" hidden></div>`;
        for (const input of panel().querySelectorAll('input[type="radio"]')) {
            input.addEventListener('change', () => {
                if (phase !== 'plan') return;
                choose(input.name, input.value);
                Sound.play([[0, input.name.startsWith('wish') ? 'piano' : 'tap', input.name.startsWith('wish') ? 2 : 6, 0.1]]);
                update();
            });
        }
        find('#bar').addEventListener('input', () => {
            if (phase !== 'plan') return;
            plan.bar = Number(find('#bar').value);
            barTouched = true;
            Sound.play([[0, 'clink', plan.bar / 4 - 4, 0.07]]);
            update();
        });
        for (const button of panel().querySelectorAll('.parts button')) {
            button.addEventListener('click', () => {
                part = Number(button.dataset.part);
                Sound.play([[0, 'sweep', 6, 0.12]]);
                update();
                find('.parts').scrollIntoView({ block: 'nearest' });
            });
        }
        Walls.desk(find('.letter'));
        find('#seal').addEventListener('click', () => begin(false));
        find('#step').addEventListener('click', onward);
        find('#letter').addEventListener('click', openLetter);
    }
    /** The one way in for every decision */
    function choose(name, value) {
        if (name.startsWith('wish-')) wishes[name.slice(5)] = value === 'allow';
        else if (['evenings', 'pots', 'cups', 'bar'].includes(name)) {
            plan[name] = Number(value);
            if (name === 'bar') barTouched = true;
        } else plan[name] = value;
    }
    function view(name) {
        for (const one of ['plan', 'evening', 'result']) find(`.${one}`).hidden = one !== name;
    }
    function gauges() {
        const said = shapeReason() ? null : Engine.calculator(world, engine());
        Walls.set(find('[data-gauge="bluff"]'), said ? said.fooled : null, said && said.fooled <= 0.05 + 1e-9);
        Walls.set(find('[data-gauge="gift"]'), said ? said.found : null, said && said.found >= 0.8);
    }
    function update() {
        const { n, step: by, min, max } = barRange(plan);
        // The bar is all cups right until the player moves it
        if (!barTouched) plan.bar = max;
        plan.bar = Math.max(min, Math.min(max, Math.round((plan.bar - min) / by) * by + min));
        const bar = find('#bar');
        bar.min = min;
        bar.max = max;
        bar.step = by;
        bar.value = plan.bar;
        const barValue = fill(T.barValue, { k: plan.bar, n });
        bar.setAttribute('aria-valuetext', barValue);
        bar.parentElement.querySelector('output').textContent = barValue;
        bar.disabled = phase !== 'plan';
        for (const input of panel().querySelectorAll('input[type="radio"]')) {
            const name = input.name;
            const value = name.startsWith('wish-') ? (name.slice(5) in wishes ? (wishes[name.slice(5)] ? 'allow' : 'refuse') : null) : String(plan[name]);
            input.checked = input.value === value;
            input.disabled = phase !== 'plan';
        }
        for (const button of panel().querySelectorAll('.parts button')) {
            const i = Number(button.dataset.part);
            button.setAttribute('aria-pressed', i === part);
            button.classList.toggle('open', i === 3 && !answered());
        }
        for (const body of panel().querySelectorAll('[data-part-body]')) body.hidden = Number(body.dataset.partBody) !== part;
        find('.in-all').textContent = fill(T.inAll, { n });
        find('.cost b').textContent = fill(T.costOf, { n: price(), budget: world.budget });
        find('.cost').classList.toggle('dear', price() > world.budget);
        const why = refusal();
        find('.why').textContent = why ? T[why] : '';
        UI.setReady(find('#seal'), !why && phase === 'plan');
        clearTimeout(waiting);
        // The simulations may take a moment, so the controls move first
        waiting = setTimeout(() => { if (phase === 'plan' || phase === 'stat') gauges(); }, 120);
        paint();
    }

    // --- The envelope and the seal ---
    const FOX = '<path d="M-20-16L-8-6h16L20-16 18 4Q14 18 0 22Q-14 18-18 4z" fill="#f3e2c1"/><path d="M-10 2l6 4M10 2l-6 4" stroke="#7d000f" stroke-width="3" fill="none"/><circle cy="14" r="3" fill="#7d000f"/>';
    function envelope() {
        const stage = document.createElement('div');
        stage.className = 'sealing';
        stage.setAttribute('aria-hidden', 'true');
        stage.innerHTML = `<svg viewBox="-160 -130 320 260"><g class="sheet"><rect x="-90" y="-110" width="180" height="130" fill="#f6ecd3" stroke="#a58f60"/><path d="M-70-88h140M-70-70h140M-70-52h100M-70-34h120" stroke="#8a7a62" stroke-width="4"/></g>
            <g><rect x="-120" y="-40" width="240" height="140" fill="#e6d5a8" stroke="#8a7344" stroke-width="3"/><path d="M-120-40L0 46L120-40" fill="none" stroke="#8a7344" stroke-width="3"/><path class="flap" d="M-120-40L0 46L120-40z" fill="#f0e2bc" stroke="#8a7344" stroke-width="3"/></g>
            <g class="wax" transform="translate(0 44)"><g><path d="M0-42c12-4 20 8 30 10s8 18 10 30-10 16-14 28-18 6-28 14-18-6-30-6-4-20-10-30 10-14 8-28 22-14 34-18z" fill="#b0001a" stroke="#7d000f" stroke-width="3"/><circle r="30" fill="#c8102e"/>${FOX}</g></g></svg>`;
        get('roombox').append(stage);
        return stage;
    }
    function unseal() {
        get('roombox').querySelector('.sealing')?.remove();
    }

    // --- One evening, then a thousand clubs ---
    function draw(judged) {
        const n = plan.evenings * plan.pots * plan.cups;
        const gifted = random() < 0.5;
        const p = gifted ? judged.found ?? 0 : judged.one;
        const passes = random() < p;
        const spread = Math.floor(random() * 3);
        const r = passes ? Math.min(n, plan.bar + spread) : Math.max(0, Math.min(plan.bar - 1, Math.floor(n / 2) + Math.floor(random() * 3) - 1));
        const shown = Math.min(24, Math.max(2, plan.pots * plan.cups));
        const right = Rules.shuffle(Array.from({ length: shown }, (_, i) => i < Math.round((r * shown) / n)), random);
        return { r, m: n, passes, shown, right, truth: `${gifted ? 'gift' : 'bluff'}${passes ? 'Pass' : 'Fail'}` };
    }
    async function begin(isStatistician) {
        if (!['plan', 'stat'].includes(phase) || refusal()) return;
        cancel();
        const mine = turn;
        phase = 'evening';
        run = UI.skipper();
        const sealed = engine();
        const judged = Engine.audit(world, sealed);
        const evening = draw(judged);
        say();
        Walls.hide();
        view('evening');
        document.body.classList.add('running');
        const title = find('.evening h2');
        const [list, running, truth] = [find('.named'), find('.running'), find('.truth')];
        title.textContent = T.sealed;
        running.textContent = '';
        truth.textContent = '';
        list.innerHTML = '';
        Game.focus(title);
        if (UI.narrow.matches) scrollTo(0, 0);
        Sound.hush(true);
        room.fx.innerHTML = '';
        if (!run.skipped) {
            const stage = envelope();
            Sound.play([[0, 'sweep', 2, 0.2], [0.55, 'tap', -8, 0.3], [1.15, 'bass', -4, 0.5]]);
            await run.wait(1.9);
            if (mine !== turn) return;
            stage.remove();
        }
        lady().dataset.busy = 'yes';
        UI.face(lady(), 'smile');
        const cup = lady().querySelector('[data-part="cup"]');
        const spots = Room.rows(evening.shown);
        const each = 3 / evening.shown;
        for (let j = 0; j < evening.shown; j += 1) {
            UI.gaze(lady(), (spots[j][0] - 600) / 300, 0.9);
            cup.style.transform = Lady.cupAt(j % 2 ? 0.25 : 1);
            if (!run.skipped && !(j % 3)) Sound.play([[0, 'clink', (j % 3) - 1, 0.13]]);
            await run.wait(each);
            if (mine !== turn) return;
            room.fx.insertAdjacentHTML('beforeend', Walls.cupMark(spots[j][0], spots[j][1], evening.right[j], 0.85));
            list.insertAdjacentHTML('beforeend', Walls.mark(evening.right[j]));
        }
        cup.style.transform = Lady.cupAt(0.25);
        UI.gaze(lady(), 0, 0);
        running.textContent = fill(evening.passes ? TEXT.bar.passes : TEXT.bar.fails, { r: evening.r, m: evening.m });
        truth.textContent = TEXT.bar.truth[evening.truth];
        UI.face(lady(), evening.passes ? 'grin' : 'oh');
        await run.wait(1.2);
        if (mine !== turn) return;
        title.textContent = TEXT.bar.thousand;
        list.innerHTML = '';
        running.textContent = '';
        truth.textContent = '';
        run.stop();
        run = UI.skipper();
        await Walls.thousand([{ name: 'bluff', title: T.wallBluff, text: T.wallBluffNumber, p: judged.fooled }, { name: 'gift', title: T.wallGift, text: T.wallGiftNumber, p: judged.found ?? 0 }], run, () => mine === turn);
        if (mine !== turn) return;
        finish(judged, sealed, isStatistician);
    }

    function faultText(id) {
        // Night 4 has numbers in two of its reasons that are not those of this letter
        if (W[id]) return [W[id].name, T.reasons[id] ?? W[id].why];
        const [name, why] = T.faults[id];
        return [name, fill(why, { cups: plan.pots * plan.cups, tired: world.tired, ladies: world.ladies })];
    }
    function would() {
        const [evenings, pots, cups, draw, bar] = reference;
        const ref = { evenings, pots, cups, draw, bar, server: 'stranger', making: 'mixed', spill: reference[5], grants: Engine.right(world) };
        return fill(T.would, { evenings, pots, cups, draw: T.draws[draw][0], bar, n: evenings * pots * cups, cost: Engine.cost(world, ref) });
    }
    function lostParts(faults, judged, sealed) {
        const first = faults.slice(0, 3).map((id) => { const [name, why] = faultText(id); return `<div class="fault" data-fault="${id}"><h3>${name}</h3><p>${why}</p></div>`; }).join('');
        const rest = faults.length - 3;
        const said = Engine.calculator(world, sealed);
        const lamps = said.fooled <= 0.05 + 1e-9 && said.found >= 0.8 ? `<p class="lamps">${T.lamps}</p>` : '';
        const twin = faults.map((id) => (W[id] ? W[id].twin : T.twins[id])).find(Boolean);
        const seen = missed.length ? `<h3>${TEXT.missed}</h3>${missed.map((key) => `<p class="missed">${facts()[key]}</p>`).join('')}` : '';
        return `<p>${fill(T.found[faults.length === 1 ? 0 : 1], { n: faults.length })}</p>${first}${rest > 0 ? `<p>${fill(T.more[rest === 1 ? 0 : 1], { n: rest })}</p>` : ''}${seen}${lamps}${Walls.twin(twin)}
            <details><summary>${TEXT.would}</summary><p>${would()}</p></details>`;
    }
    function finish(judged, sealed, isStatistician) {
        run.stop();
        phase = 'result';
        document.body.classList.remove('running');
        delete lady().dataset.busy;
        Sound.hush(false);
        const faults = Engine.faults(world, sealed);
        const isWon = judged.wins;
        const kind = isStatistician ? 'called' : isWon ? 'won' : 'lost';
        const harmful = world.asks.filter((id) => HARMFUL.includes(id) && !wishes[id]);
        const traps = [world.ladies > 1 && 'ladies', world.wholePots && 'whole', world.potNoise > 0.5 && 'strong', 'palate'].filter(Boolean);
        Game.learn(...(isWon ? [...traps, ...harmful] : [...faults, ...harmful]));
        missed = isWon ? [] : [...new Set(faults.map((id) => LETTER_FACTS[id]).filter(Boolean))];
        letters();
        const last = number === 2;
        const numbers = fill(T.wonNumber, { bluff: UI.number(Walls.ofThousand(judged.fooled, 'bluff')), gift: UI.number(Walls.ofThousand(judged.found ?? 0, 'gift')) });
        const box = find('.result');
        let speech = isWon ? T.wonSay[mode === 'daily' ? 0 : number] : T.lostSay;
        let html;
        if (mode === 'daily') {
            const entry = { won: isWon, faults: faults.length };
            Game.dailyDone(daily, entry);
            html = dailyHtml(entry, isWon ? `<p>${numbers}</p>` : lostParts(faults, judged, sealed));
        } else if (kind === 'called') {
            helped = true;
            if (last) Game.record(5, 'called');
            html = `<h2 tabindex="-1">${TEXT.statistician.won}</h2><p class="said echo">${speech}</p><p>${numbers}</p>${last ? '' : `<p>${T.calledMore}</p>`}${Walls.statistician()}<div class="actions"><button type="button" id="next" class="solid">${last ? T.finish : T.next}</button></div>`;
        } else if (isWon) {
            if (last) Game.record(5, helped ? 'called' : 'won');
            html = `<h2 tabindex="-1">${T.won[number]}</h2><p class="said echo">${speech}</p><p>${numbers}</p>${last ? `<p>${T.wonMore}</p>` : ''}<div class="actions"><button type="button" id="next" class="solid">${last ? T.finish : T.next}</button></div>`;
        } else {
            html = `<h2 tabindex="-1">${T.lost}</h2><p class="said echo">${speech}</p>${lostParts(faults, judged, sealed)}
                <div class="actions"><button type="button" id="again" class="solid">${T.again}</button><button type="button" class="ask-help">${TEXT.title.call}</button></div>`;
        }
        box.innerHTML = html;
        view('result');
        Game.result(kind);
        say(speech, isWon ? 'oh' : 'grin');
        get('say').classList.add('echo');
        get('roombox').classList.add('judged');
        if (kind === 'won') Game.celebrate(room.svg, last && mode === 'night');
        UI.tune(isWon);
        box.querySelector('#again')?.addEventListener('click', () => {
            cancel();
            nextSet();
            fresh();
        });
        box.querySelector('#next')?.addEventListener('click', () => {
            cancel();
            if (last) {
                number = 0;
                set = -1;
                Game.toEnd();
                return;
            }
            number += 1;
            fresh();
        });
        box.querySelector('.ask-help')?.addEventListener('click', () => call());
        wireDaily(box);
        Walls.reveal(box);
    }
    /** The next commission on the same screen */
    function fresh(isDealt = false) {
        if (!isDealt) deal();
        missed = [];
        build();
        reset();
        Game.focus(find('.place'));
    }

    // --- The commission of the day: one attempt ---
    function address() {
        const url = new URL(location.href);
        // The language switch of the site keeps only the hash
        url.search = '';
        url.hash = `day=${daily}`;
        return url.href;
    }
    function dailyHtml(entry, more = '') {
        const text = entry.won ? fill(E.dailyWon, { date: daily }) : entry.faults === 1 ? fill(E.dailyLostOne, { date: daily }) : fill(E.dailyLost, { date: daily, n: entry.faults });
        return `<h2 tabindex="-1">${E.daily}</h2><p class="lead">${text}</p>${more}<div class="actions"><button type="button" id="share" class="solid">${E.share}</button><button type="button" id="home">${TEXT.home}</button></div><p class="copied" role="status"></p>`;
    }
    function copy(text) {
        const old = () => {
            const area = document.createElement('textarea');
            area.value = text;
            panel().append(area);
            area.select();
            document.execCommand('copy');
            area.remove();
        };
        return navigator.clipboard ? navigator.clipboard.writeText(text).catch(old) : Promise.resolve(old());
    }
    function wireDaily(box) {
        box.querySelector('#share')?.addEventListener('click', async () => {
            const entry = Game.progress.daily[daily];
            await copy(`${fill(entry.won ? E.shareWon : E.shareLost, { date: daily })} ${address()}`);
            box.querySelector('.copied').textContent = E.copied;
            box.querySelector('#share').focus({ preventScroll: true });
        });
        box.querySelector('#home')?.addEventListener('click', () => Game.home());
    }

    function reset() {
        phase = 'plan';
        document.body.classList.remove('running');
        Sound.hush(false);
        Game.result(null);
        Walls.hide();
        unseal();
        room.fx.innerHTML = '';
        UI.face(lady(), 'smile');
        UI.gaze(lady(), 0, 0);
        view('plan');
        find('.plan').classList.remove('helped');
        find('.steps').hidden = true;
        find('#seal').hidden = false;
        find('#step').hidden = true;
        panel().scrollTop = 0;
        letters();
        update();
        say(T.say);
        // One attempt a day: who has had it sees how it went
        const done = mode === 'daily' ? Game.progress.daily[daily] : null;
        if (done) {
            phase = 'result';
            const box = find('.result');
            box.innerHTML = dailyHtml(done);
            view('result');
            say();
            wireDaily(box);
        }
    }
    function cancel() {
        Game.clearShower();
        clearTimeout(waiting);
        turn += 1;
        run?.stop();
        run = null;
        unseal();
        if (get('letterbox').open) get('letterbox').close();
        if (room) {
            delete lady().dataset.busy;
            lady().querySelector('[data-part="cup"]').style.transform = Lady.cupAt(0.25);
        }
        document.body.classList.remove('running');
        Sound.hush(false);
    }

    // --- The statistician ---
    function call() {
        if (mode === 'daily') return;
        if (phase === 'stat') {
            find('#step').focus();
            return;
        }
        cancel();
        if (phase === 'result') {
            build();
        }
        reset();
        phase = 'stat';
        step = 0;
        find('.plan').classList.add('helped');
        find('#seal').hidden = true;
        find('#step').hidden = false;
        UI.face(lady(), 'oh');
        Sound.play([[0, 'bell', 4, 0.2], [0.12, 'bell', 11, 0.16]]);
        onward();
        Game.focus(find('#step'));
    }
    function onward() {
        if (phase !== 'stat') return;
        if (step >= 4) {
            begin(true);
            return;
        }
        const [evenings, pots, cups, draw, bar, spill] = reference;
        if (step === 0) {
            Object.assign(plan, { server: 'stranger', making: 'mixed', spill });
            part = 2;
        } else if (step === 1) {
            for (const id of world.asks) wishes[id] = Engine.REQUESTS[id].isHarmless;
            part = 3;
        } else if (step === 2) {
            Object.assign(plan, { evenings, pots, cups, draw });
            part = 0;
        } else {
            plan.bar = bar;
            barTouched = true;
            part = 1;
        }
        const text = find('.steps');
        text.textContent = T.steps[step];
        text.hidden = false;
        step += 1;
        Sound.play([[0, 'clink', step * 2, 0.12]]);
        find('#step').textContent = step < 4 ? TEXT.statistician.next : TEXT.statistician.run;
        update();
        Game.announce(text.textContent);
        text.scrollIntoView({ block: 'nearest' });
    }

    return {
        /** For the commission of the day: the date, or nothing for the night */
        day(date) {
            mode = date ? 'daily' : 'night';
            daily = date ?? '';
        },
        today,
        enter() {
            room ??= (() => {
                const holder = document.createElement('div');
                const made = Room.build(holder);
                made.holder = holder;
                return made;
            })();
            get('room').replaceChildren(room.holder);
            UI.ladies.add(room.svg);
            missed = [];
            if (mode === 'daily') read(Commissions.POOL[dayIndex(daily)]);
            else {
                nextSet();
                deal();
            }
            build();
            reset();
        },
        leave() {
            cancel();
            phase = 'off';
            say();
            Walls.hide();
            fits.disconnect();
            Walls.clearDesk();
            UI.ladies.delete(room.svg);
        },
        pause() {
            cancel();
        },
        call,
        heading: () => find('.place'),
        /** On entering: where the letter does not lie open, it is handed over */
        hand() {
            if (phase !== 'plan') return;
            measure();
            if (find('#letter').checkVisibility()) openLetter();
        },
        /** For the tests: any commission of the pool */
        load(index) {
            read(Commissions.POOL[index]);
            fresh(true);
        },
        /** All eleven decisions at once, through the same way as the controls. grants: names of allowed wishes. */
        decide({ evenings, pots, cups, draw, bar, server, making, spill, grants = [] }) {
            if (phase !== 'plan') return;
            for (const [name, value] of Object.entries({ evenings, pots, cups, draw, server, making, spill })) if (value !== undefined) choose(name, value);
            for (const id of world.asks) choose(`wish-${id}`, grants.includes(id) ? 'allow' : 'refuse');
            if (bar !== undefined) choose('bar', bar);
            update();
        },
        state() {
            const sealed = engine();
            const why = shapeReason();
            return { commission: number + 1, world, plan: { ...plan, grants: world.asks.filter((id) => wishes[id]) }, price: price(), possible: !why, faults: why ? null : Engine.faults(world, sealed), day: mode === 'daily' ? daily : null };
        },
    };
})();
