// The page of the Bus Stop Game: it shows a crowd, takes the visitor's guess, opens the fence and keeps count.
//
// The rules and the exact chances are in engine.js, the drawing is in scene.js, and the words are in strings.js.
(function () {
    'use strict';

    const Engine = window.BusStopEngine;
    const { draw, drawScene, standingPerson } = window.BusStopScene;

    /** The last level is the visitor's own crowd. It has no end. */
    const OWN = Engine.LEVELS.length;
    /** For this time after a click, in milliseconds, the buttons that took its place do not react to a second one. */
    const DOUBLE_CLICK = 350;
    /** In a replay, people often move at the same time. One sound in so many milliseconds is enough. */
    const HUSH = 70;
    /** How long a replay takes, in milliseconds, whatever the number of steps */
    const REPLAY_TIME = 7000;
    /** From this width of the drawing on, in pixels, there is room for the wide one. */
    const WIDE = 560;
    const SLIDERS = ['people', 'watchers', 'enough', 'high', 'low', 'prior', 'looks'];

    const page = {};
    for (const id of [
        'board', 'level-name', 'round-text', 'round-marks', 'watchers-text', 'followers-text', 'scene', 'scene-frame', 'replay',
        'replay-chart', 'replay-play', 'replay-slider', 'replay-text', 'question', 'remark', 'facts', 'lesson',
        'guess-buttons', 'guess-bus', 'guess-none', 'next-buttons', 'next-round', 'play-again', 'show-replay',
        'announcer', 'tally-name', 'count-busBus', 'count-busNone', 'count-noneBus', 'count-noneNone', 'rate-right',
        'rate-withBus', 'rate-without', 'best-right', 'best-withBus', 'best-without', 'reset-tally', 'level-options',
        'sound-button', 'sound-state', 'marked', 'chances-heading', 'chances-chart', 'chances-ticks', 'chances-text',
        ...SLIDERS, ...SLIDERS.map((name) => name + '-value'),
    ]) {
        page[id] = document.getElementById(id);
    }

    /** With ?seed= and a number in the address, the rounds are the same every time. The tests use this. */
    const seed = new URLSearchParams(window.location.search).get('seed');
    const random = Engine.createRandom(seed === null ? window.crypto.getRandomValues(new Uint32Array(1))[0] : Number(seed));

    const calmMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

    const state = {
        level: 0,
        settings: Engine.LEVELS[0].settings,
        /** Whether each guess since the level began was right */
        results: [],
        /** How many of them were the best guess that was possible */
        bestChosen: 0,
        round: null,
        /** 'guess', then 'answer', and after the last round of a level 'summary' */
        phase: 'guess',
    };
    /** One confusion matrix for each kind of crowd, so that different crowds are never mixed */
    const tallies = new Map();
    const finished = new Set();
    let scene = null;
    /** Who stands in the drawing now. The music plays this crowd. */
    let crowd = [];
    let readyAt = 0;

    // --- Words ---

    const language = document.documentElement.lang;
    // Western digits in every language, as in the rest of the site
    const numbers = new Intl.NumberFormat(language + '-u-nu-latn', { maximumFractionDigits: 1 });
    const percents = new Intl.NumberFormat(language + '-u-nu-latn', { style: 'percent' });

    function say(key, values) {
        return window.BusStopStrings.translate(language, key, values);
    }

    /** A chance in whole per cent. It never says 0% or 100%, because rounding would then claim too much. */
    function chanceText(chance) {
        if (chance > 0.995) {
            return say('chance.over', { chance: percents.format(0.99) });
        }
        return chance < 0.005 ? say('chance.under', { chance: percents.format(0.01) }) : percents.format(chance);
    }

    function countOf(count, total) {
        return say('count.of', { count: numbers.format(count), total: numbers.format(total) });
    }

    /** How many of these rounds the best guess wins on average. This never claims all of them either. */
    function averageOf(chance, total) {
        const average = chance * total;
        return average > total - 0.05 ? say('count.over', { count: countOf(total - 0.1, total) }) : countOf(average, total);
    }

    /** What these parts of the page say, in sentences for a screen reader */
    function wordsOf(...parts) {
        const pairs = (list) => [...list.children].map((pair) => [...pair.children].map((part) => part.textContent).join(': '));
        return parts
            .flatMap((part) => (part === page.facts ? pairs(part) : part.textContent))
            .filter(Boolean)
            .map((words) => (/[.!?؟。！？]$/.test(words) ? words : words + '.'))
            .join(' ');
    }

    function announce(message) {
        // The same text twice would not be read again.
        page.announcer.textContent = page.announcer.textContent === message ? message + '\u00a0' : message;
    }

    // --- Sound ---

    const sound = window.GameSound.create({
        button: page['sound-button'],
        state: page['sound-state'],
        words: { on: say('sound.on'), off: say('sound.off') },
        cues: window.BusStopSound.cues,
        phrase: (random) => window.BusStopSound.phrase(crowd, random),
    });

    // --- Exact chances and counts for the crowd of the moment ---

    let analysed = { key: '', analysis: null };

    function keyOf(settings) {
        return [...SLIDERS, 'marked'].map((name) => settings[name]).join();
    }

    function analysis() {
        const key = keyOf(state.settings);
        if (analysed.key !== key) {
            analysed = { key, analysis: Engine.analyse(state.settings) };
        }
        return analysed.analysis;
    }

    function tally() {
        const key = keyOf(state.settings);
        if (!tallies.has(key)) {
            tallies.set(key, Engine.emptyTally());
        }
        return tallies.get(key);
    }

    // --- The bus stop ---

    let drawnAs = '';

    /** Draws the stop again if the crowd, the level or the width of the page asks for another drawing. */
    function drawStop() {
        const isWide = page['scene-frame'].clientWidth >= WIDE;
        const { people } = state.settings;
        const wanted = [people, isWide, state.level].join();
        if (wanted === drawnAs) {
            return;
        }
        drawnAs = wanted;
        scene = drawScene(page.scene, {
            people,
            isWide,
            number: state.level + 1,
            question: say('scene.question'),
        });
    }

    /** Shows the crowd as it was after that step, or as it is now. */
    function showCrowd(step = Infinity) {
        const { round, settings, phase } = state;
        let stands = round.stands;
        if (step < round.steps) {
            stands = new Uint8Array(settings.people);
            for (const change of round.changes) {
                if (change.step > step) {
                    break;
                }
                stands[change.person] = change.stands ? 1 : 0;
            }
        }
        crowd = stands;
        scene.showPeople(stands, phase !== 'guess' || settings.marked ? round.watches : null);
        return stands;
    }

    function showRoad() {
        if (state.phase === 'guess') {
            scene.hideRoad();
        } else {
            scene.showRoad(state.round.bus);
        }
    }

    // --- The course of the game ---

    function startLevel(level) {
        state.level = level;
        state.settings = level === OWN ? state.settings : Engine.LEVELS[level].settings;
        state.results = [];
        state.bestChosen = 0;
        renderSettings();
        renderTally();
        renderChances();
        startRound();
    }

    function startRound() {
        closeReplay();
        state.phase = 'guess';
        state.round = Engine.playRound(state.settings, random);
        drawStop();
        showCrowd();
        showRoad();
        markCount();
        renderStatus();
        renderAnswer();
    }

    /** Takes a guess: true for "bus" and false for "no bus" */
    function guess(bus) {
        if (state.phase !== 'guess' || performance.now() < readyAt) {
            return;
        }
        const { round } = state;
        const best = Engine.bestGuess(analysis().chanceOfBus(Engine.countStanding(round)));
        Engine.addGuess(tally(), round.bus, bus);
        state.results.push(bus === round.bus);
        state.bestChosen += best === null || best === bus ? 1 : 0;
        state.phase = 'answer';
        round.guess = bus;
        round.best = best;
        showCrowd();
        showRoad();
        sound.cue('open', round.bus, bus === round.bus);
        renderStatus();
        renderAnswer();
        renderTally();
        goOn(page['next-round']);
        announce(wordsOf(page.question, page.remark, page.facts));
    }

    function next() {
        if (performance.now() < readyAt) {
            return;
        }
        const isLastRound = state.level !== OWN && state.results.length === Engine.LEVELS[state.level].rounds;
        if (state.phase === 'summary') {
            startLevel(state.level + 1);
            goToStop();
        } else if (isLastRound) {
            endLevel();
        } else {
            startRound();
            sound.cue('next');
            goOn(page.question);
            announce(wordsOf(page.facts));
        }
    }

    function endLevel() {
        closeReplay();
        state.phase = 'summary';
        finished.add(state.level);
        sound.cue('summary', state.results);
        showCrowd();
        renderAnswer();
        renderLevels();
        goOn(page['next-round']);
        page.lesson.scrollIntoView({ block: 'nearest', behavior: scrolling() });
        announce(wordsOf(page.question, page.facts, page.lesson));
    }

    /** After the visitor chose a level: to the first question, with the whole stop in the window. */
    function goToStop() {
        sound.cue('begin');
        const { top } = page['level-name'].getBoundingClientRect();
        if (top < headerHeight() || page['scene-frame'].getBoundingClientRect().bottom > window.innerHeight) {
            page.board.scrollIntoView({ block: 'start', behavior: scrolling() });
        }
        goOn(page.question);
        announce(wordsOf(page['level-name'], page['watchers-text'], page['followers-text'], page.facts));
    }

    /**
     * After a guess with an arrow key: brings the result into view, together with the whole stop if the window is high
     * enough. After a click, the visitor sees the place where the result stands.
     */
    function goToResult() {
        if (isInSight(page.question)) {
            return;
        }
        const height = page.question.getBoundingClientRect().bottom - page.board.getBoundingClientRect().top;
        if (height < window.innerHeight - headerHeight()) {
            page.board.scrollIntoView({ block: 'start', behavior: scrolling() });
        } else {
            page.question.scrollIntoView({ block: 'center', behavior: scrolling() });
        }
    }

    function scrolling() {
        return calmMotion.matches ? 'auto' : 'smooth';
    }

    /** How much of the window the header covers, where it stays in sight */
    function headerHeight() {
        return parseFloat(window.getComputedStyle(document.documentElement).scrollPaddingBlockStart) || 0;
    }

    /** Whether the visitor sees this part of the page now: its middle is in the window, and not behind the header. */
    function isInSight(part) {
        const { top, bottom } = part.getBoundingClientRect();
        const middle = (top + bottom) / 2;
        return middle > headerHeight() && middle < window.innerHeight;
    }

    /** Gives the focus to what comes next, and waits a moment, so that a double click does not count twice. */
    function goOn(target) {
        readyAt = performance.now() + DOUBLE_CLICK;
        target.focus({ preventScroll: true });
    }

    // --- What the page says about the round ---

    function renderStatus() {
        const { level, settings, results, phase } = state;
        const total = level === OWN ? 0 : Engine.LEVELS[level].rounds;
        const round = results.length + (phase === 'guess' ? 1 : 0);
        page['level-name'].textContent = level + 1 + '. ' + say('level.' + (level + 1));
        page['round-text'].textContent = total ? say('round.of', { round, total }) : say('round', { round });
        page['round-marks'].replaceChildren(
            ...Array.from({ length: total }, (_, i) => {
                const mark = document.createElement('span');
                mark.className = i >= results.length ? 'mark' : results[i] ? 'mark is-right' : 'mark is-wrong';
                mark.textContent = i >= results.length ? '' : results[i] ? '✓' : '✕';
                return mark;
            }),
        );
        const { people, watchers, enough } = settings;
        page['watchers-text'].textContent = watchers === 0 ? say('watchers.none') : say('watchers', { count: watchers });
        page['followers-text'].textContent =
            watchers === people
                ? say('followers.none')
                : say('followers', { count: people - watchers, enough });
    }

    function fact(name, value) {
        const group = document.createElement('div');
        const term = document.createElement('dt');
        const description = document.createElement('dd');
        term.textContent = name;
        description.textContent = value;
        group.append(term, description);
        return group;
    }

    function renderAnswer() {
        const { phase, round, settings } = state;
        const { people, watchers, marked } = settings;
        const standing = Engine.countStanding(round);
        const byKind = [
            ['fact.watchers', standing.watchers, watchers],
            ['fact.followers', standing.followers, people - watchers],
        ]
            .filter(([, , total]) => total > 0)
            .map(([name, count, total]) => fact(say(name), countOf(count, total)));

        page['guess-buttons'].hidden = phase !== 'guess';
        page['next-buttons'].hidden = phase === 'guess';
        page['show-replay'].hidden = phase !== 'answer';
        page['play-again'].hidden = phase !== 'summary';
        page.lesson.hidden = phase !== 'summary';
        page.remark.textContent = '';
        page.question.className = 'question';

        if (phase === 'guess') {
            page.question.textContent = say('question');
            page.facts.replaceChildren(
                ...(marked ? byKind : [fact(say('fact.standing'), standing.all), fact(say('fact.sitting'), people - standing.all)]),
            );
        } else if (phase === 'answer') {
            const isRight = round.guess === round.bus;
            const isBest = round.best === null || round.best === round.guess;
            page.question.classList.add(isRight ? 'is-right' : 'is-wrong');
            page.question.textContent = say('result.' + (round.bus ? 'bus' : 'none') + (round.guess ? 'Bus' : 'None'));
            page.remark.textContent = say(
                'remark.' + (round.best === null ? 'even' : isBest ? (isRight ? 'good' : 'unlucky') : isRight ? 'lucky' : 'wrong'),
            );
            page.facts.replaceChildren(
                ...byKind,
                fact(
                    marked ? say('fact.chanceHere') : say('fact.chance', { count: standing.all }),
                    chanceText(analysis().chanceOfBus(standing)),
                ),
            );
            page['next-round'].textContent = say(
                state.level !== OWN && state.results.length === Engine.LEVELS[state.level].rounds ? 'next.summary' : 'next.round',
            );
        } else {
            const total = state.results.length;
            const right = state.results.filter(Boolean).length;
            page.question.textContent = say('summary', { level: state.level + 1, right, total });
            page.facts.replaceChildren(
                fact(say('fact.bestChosen'), countOf(state.bestChosen, total)),
                fact(say('fact.bestOnAverage'), averageOf(analysis().best.right, total)),
            );
            page.lesson.textContent = say('lesson.' + (state.level + 1));
            page['next-round'].textContent = say(state.level + 1 === OWN ? 'next.own' : 'next.level');
        }
    }

    // --- The confusion matrix ---

    function renderTally() {
        const counts = tally();
        for (const [name, count] of Object.entries(counts)) {
            page['count-' + name].textContent = count;
            page['count-' + name].classList.toggle('is-zero', count === 0);
        }
        const yours = Engine.rates(counts);
        const { best } = analysis();
        for (const name of ['right', 'withBus', 'without']) {
            page['rate-' + name].textContent = yours[name] === null ? '–' : percents.format(yours[name]);
            page['best-' + name].textContent = chanceText(best[name]);
        }
        page['tally-name'].textContent = say('tally', { level: state.level + 1, name: say('level.' + (state.level + 1)) });
        page['reset-tally'].disabled = yours.total === 0;
    }

    // --- The exact chances of each number of people ---

    /** Two bar charts back to back: with the bus above the axis, and without it below */
    function renderChances() {
        // Where the visitor knows the watchers, their number is what counts.
        const isByWatchers = state.settings.marked && state.settings.watchers > 0;
        const [without, withBus] = isByWatchers ? analysis().watching : analysis().counts;
        const highest = Math.max(...without, ...withBus);
        const width = 10;
        const bars = without.flatMap((_, count) => [
            draw('rect', {
                class: 'bar with-bus',
                x: count * width + 1.5,
                width: width - 3,
                y: 48 - (46 * withBus[count]) / highest,
                height: (46 * withBus[count]) / highest,
            }),
            draw('rect', {
                class: 'bar without-bus',
                x: count * width + 1.5,
                width: width - 3,
                y: 52,
                height: (46 * without[count]) / highest,
            }),
        ]);
        page['chances-chart'].setAttribute('viewBox', `0 0 ${without.length * width} 100`);
        page['chances-chart'].replaceChildren(
            ...bars,
            draw('path', { class: 'chart-axis', d: `M0 50H${without.length * width}` }),
        );
        const every = without.length > 25 ? 10 : without.length > 11 ? 5 : 1;
        page['chances-ticks'].replaceChildren(
            ...without.map((_, count) => {
                const tick = document.createElement('span');
                tick.textContent = count % every === 0 ? count : '';
                return tick;
            }),
        );
        const mean = (chances) => numbers.format(chances.reduce((sum, chance, count) => sum + chance * count, 0));
        page['chances-heading'].textContent = say(isByWatchers ? 'chances.watchers' : 'chances.people');
        page['chances-text'].textContent = say('chances.mean', { withBus: mean(withBus), without: mean(without) });
    }

    /** Marks the number that the visitor sees now, under the bars. */
    function markCount() {
        const { round, settings } = state;
        const standing = Engine.countStanding(round);
        const count = settings.marked && settings.watchers > 0 ? standing.watchers : standing.all;
        [...page['chances-ticks'].children].forEach((tick, i) => {
            const mark = tick.querySelector('b');
            if (mark && i !== count) {
                tick.replaceChildren(mark.dataset.tick);
            } else if (!mark && i === count) {
                const now = document.createElement('b');
                now.dataset.tick = tick.textContent;
                now.textContent = count;
                tick.replaceChildren(now);
            }
        });
    }

    // --- How the crowd came about ---

    const replay = { step: 0, isPlaying: false, frame: 0, chart: null };

    function openReplay() {
        const { round, settings } = state;
        const { people, enough, watchers } = settings;
        const line = (counts) => {
            const y = (count) => (100 - (100 * count) / people).toFixed(2);
            let count = 0;
            let d = 'M0 100';
            for (const { step, person, stands } of round.changes) {
                if (counts(person)) {
                    count += stands ? 1 : -1;
                    d += `H${((1000 * step) / round.steps).toFixed(2)}V${y(count)}`;
                }
            }
            return d + 'H1000';
        };
        replay.marker = draw('path', { class: 'replay-marker', d: 'M0 0V100' });
        page['replay-chart'].replaceChildren(
            ...(watchers < people ? [draw('path', { class: 'replay-enough', d: `M0 ${100 - (100 * enough) / people}H1000` })] : []),
            draw('path', { class: 'replay-watchers', d: line((person) => round.watches[person]) }),
            draw('path', { class: 'replay-all', d: line(() => true) }),
            replay.marker,
        );
        page['replay-slider'].max = round.steps;
        page.replay.hidden = false;
        page['show-replay'].hidden = true;
        if (calmMotion.matches) {
            showStep(round.steps);
        } else {
            showStep(0);
            play();
        }
        page['replay-play'].focus({ preventScroll: true });
        page['scene-frame'].scrollIntoView({ block: 'nearest', behavior: scrolling() });
    }

    function closeReplay() {
        pause();
        page.replay.hidden = true;
    }

    function showStep(step) {
        const { round } = state;
        replay.step = step;
        const standing = showCrowd(step).reduce((sum, stands) => sum + stands, 0);
        const words = say('replay.step', { step, total: round.steps, count: standing });
        page['replay-slider'].value = step;
        page['replay-slider'].setAttribute('aria-valuetext', words);
        page['replay-text'].textContent = words;
        replay.marker.setAttribute('d', `M${(1000 * step) / round.steps} 0V100`);
        return standing;
    }

    function play() {
        const { round } = state;
        const from = replay.step >= round.steps ? 0 : replay.step;
        let start = null;
        let standing = null;
        let heardAt = 0;
        const show = (now) => {
            start ??= now;
            const step = Math.min(round.steps, from + Math.floor(((now - start) / REPLAY_TIME) * round.steps));
            const before = standing ?? 0;
            standing = showStep(step);
            if (standing !== before && now - heardAt > HUSH) {
                sound.cue('change', standing > before);
                heardAt = now;
            }
            if (step < round.steps) {
                replay.frame = window.requestAnimationFrame(show);
            } else {
                pause();
            }
        };
        replay.isPlaying = true;
        page['replay-play'].textContent = say('replay.pause');
        replay.frame = window.requestAnimationFrame(show);
    }

    function pause() {
        window.cancelAnimationFrame(replay.frame);
        replay.isPlaying = false;
        page['replay-play'].textContent = say('replay.play');
    }

    // --- Levels and settings ---

    function renderLevels() {
        page['level-options'].querySelectorAll('input').forEach((input, level) => {
            input.checked = level === state.level;
            input.parentElement.classList.toggle('is-finished', finished.has(level));
        });
    }

    function renderSettings() {
        const { settings } = state;
        renderLevels();
        page.watchers.max = settings.people;
        page.enough.max = settings.people - 1;
        page.enough.disabled = settings.watchers === settings.people;
        for (const name of SLIDERS) {
            const value = settings[name];
            const words = {
                watchers: () => countOf(value, settings.people),
                enough: () => countOf(value, settings.people - 1),
                high: () => percents.format(value),
                low: () => percents.format(value),
                prior: () => percents.format(value),
            };
            page[name].value = value;
            page[name + '-value'].textContent = words[name] ? words[name]() : value;
            page[name].setAttribute('aria-valuetext', page[name + '-value'].textContent);
        }
        page.marked.checked = settings.marked;
    }

    /** A setting was changed, so from now on this is the visitor's own crowd. */
    function changeSettings() {
        const wanted = { marked: page.marked.checked };
        for (const name of SLIDERS) {
            wanted[name] = Number(page[name].value);
        }
        state.settings = Engine.fit(wanted);
        startLevel(OWN);
    }

    // --- Mouse, touch and keyboard ---

    /** Whether the arrow keys already mean something there: in a field, or in a part of the page that moves sideways */
    function needsArrows(target) {
        for (let element = target; element instanceof Element; element = element.parentElement) {
            const isField = element.matches('input, select, textarea, [contenteditable]');
            const isWider = element.scrollWidth > element.clientWidth;
            if (isField || (isWider && /auto|scroll/.test(window.getComputedStyle(element).overflowX))) {
                return true;
            }
        }
        return false;
    }

    /** The left and the right arrow key are the left and the right button, except where they already mean something. */
    function handleKey(event) {
        const isArrow = event.key === 'ArrowLeft' || event.key === 'ArrowRight';
        const isShortcut = event.ctrlKey || event.metaKey || event.altKey || event.shiftKey;
        if (!isArrow || isShortcut || state.phase !== 'guess' || needsArrows(event.target)) {
            return;
        }
        // Without a look at the stop, for example from the theory, nobody means to guess.
        if (!isInSight(page['scene-frame']) && !isInSight(page['guess-buttons'])) {
            return;
        }
        event.preventDefault();
        const isRightToLeft = document.documentElement.dir === 'rtl';
        guess((event.key === 'ArrowLeft') !== isRightToLeft);
        if (state.phase === 'answer') {
            goToResult();
        }
    }

    function listen() {
        page['guess-bus'].addEventListener('click', () => guess(true));
        page['guess-none'].addEventListener('click', () => guess(false));
        page['next-round'].addEventListener('click', next);
        page['play-again'].addEventListener('click', () => {
            if (performance.now() >= readyAt) {
                startLevel(state.level);
                goToStop();
            }
        });
        document.addEventListener('keydown', handleKey);

        page['show-replay'].addEventListener('click', openReplay);
        page['replay-play'].addEventListener('click', () => (replay.isPlaying ? pause() : play()));
        page['replay-slider'].addEventListener('input', () => {
            pause();
            showStep(Number(page['replay-slider'].value));
        });

        // The arrow keys go through the levels one by one. Only a click or a tap says that this is the one to play.
        let isClick = false;
        page['level-options'].addEventListener('click', (event) => (isClick = event.detail > 0));
        page['level-options'].addEventListener('change', (event) => {
            startLevel(Number(event.target.value) - 1);
            if (isClick && state.level !== OWN) {
                goToStop();
            }
        });
        for (const name of [...SLIDERS, 'marked']) {
            page[name].addEventListener('input', changeSettings);
        }
        page['reset-tally'].addEventListener('click', () => {
            tallies.delete(keyOf(state.settings));
            renderTally();
            announce(say('said.reset'));
        });

        new ResizeObserver(() => {
            const before = drawnAs;
            drawStop();
            if (drawnAs !== before) {
                showCrowd(page.replay.hidden ? Infinity : replay.step);
                showRoad();
            }
        }).observe(page['scene-frame']);
    }

    for (const place of document.querySelectorAll('[data-person]')) {
        place.replaceChildren(
            draw(
                'svg',
                { class: 'person-icon', viewBox: '-17 -74 34 76', 'aria-hidden': 'true', focusable: 'false' },
                draw('g', { class: 'person ' + place.dataset.person }, ...standingPerson()),
            ),
        );
    }
    listen();
    startLevel(0);
})();
