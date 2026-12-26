// The page of Tucker's Curse: it draws the board, takes the visitor's moves, and asks the computer for its own.
(function () {
    'use strict';

    const Triangulation = window.TuckerTriangulation;
    const Engine = window.TuckerEngine;
    const Fog = window.TuckerFog;
    const AI = window.TuckerAI;

    const SVG = 'http://www.w3.org/2000/svg';
    /** In a game against the computer, the visitor is player 0, whoever starts. */
    const VISITOR = 0;
    /** The least time between a move and the computer's answer, in milliseconds: enough to see both */
    const PAUSE = 450;
    /** How far from a vertex a click or a tap still means that vertex, in units of the drawing */
    const REACH = 75;
    /** The shape of a label, in a drawing where a circle has the radius 40. Circles and squares have the same area. */
    const HALF_SIDE = 35.5;
    /** The cloud over a hidden label, about as large as the other shapes */
    const CLOUD = 'M-28 30A20 20 0 0 1-33-9A20 20 0 0 1-12-27A24 24 0 0 1 28-15A23 23 0 0 1 27 30Z';
    /** The ready-made fogs: the chances of a cloud beside an own vertex and farther away, in percent */
    const FOGS = { light: [0, 50], classic: [0, 100], dense: [50, 100] };
    const ARROWS = { ArrowRight: [1, 0], ArrowLeft: [-1, 0], ArrowDown: [0, 1], ArrowUp: [0, -1] };

    const page = {};
    for (const id of [
        'game-board', 'board-wrap', 'turn-text', 'move-counter', 'remaining-counter', 'label-picker', 'picker-title',
        'picker-options', 'picker-note', 'picker-cancel', 'result-banner', 'result-title', 'result-text',
        'result-again', 'game-announcer', 'mode-select', 'difficulty-select', 'size-select', 'order-select',
        'setup-note', 'new-game', 'same-board', 'undo-button', 'show-losing', 'board-info',
        'sound-button', 'sound-state', 'fog-select', 'fog-legend', 'secret-legend', 'handover', 'handover-title', 'handover-button',
        'fog-sliders', 'fog-note', 'fog-near', 'fog-far', 'fog-near-value', 'fog-far-value',
    ]) {
        page[id] = document.getElementById(id);
    }

    let board = null;
    let state = null;
    /**
     * What the visitor may see of `state`. Without fog, and after the end of a game, it is `state` itself. Everything that
     * the page shows, says or plays comes from here.
     */
    let view = null;
    /** Two people pass the device between their turns in the fog. Until the next one is ready, the page hides what only one may see. */
    let isHandedOver = false;
    /** What was chosen when this game began: { mode, level, isFoggy } */
    let match = null;
    /** Counts the games, so that an answer to an earlier game can be told apart. */
    let gameNumber = 0;
    let isThinking = false;
    /** The vertex whose label is being chosen, and the label that is shown there on trial */
    let selected = null;
    let trial = 0;
    /** The vertex under the mouse */
    let pointed = null;
    /** The sign that was typed before the number of a label */
    let typedSign = 1;
    let drawing = null;

    // --- Words ---

    function say(key, values) {
        return window.TuckerStrings.translate(document.documentElement.lang, key, values);
    }

    /** A label with its sign, for the drawings. */
    function signed(label) {
        return (label > 0 ? '+' : '\u2212') + Math.abs(label);
    }

    /** A label in a sentence. On Hebrew and Arabic pages, the sign must not move to the other side of the number. */
    function written(label) {
        return document.documentElement.dir === 'rtl' ? '\u2066' + signed(label) + '\u2069' : signed(label);
    }

    function playerName(player) {
        return say(player === 0 ? 'player.1' : 'player.2');
    }

    function turnText() {
        if (state.status === 'finished') {
            return resultText().title;
        }
        if (match.mode === 'two') {
            return say('turn.player', { player: playerName(state.currentPlayer) });
        }
        return say(state.currentPlayer === VISITOR ? 'turn.you' : 'turn.computer');
    }

    function endingKind() {
        return match.mode === 'two' ? 'player' : state.loser === VISITOR ? 'lose' : 'win';
    }

    function resultText() {
        const { label } = state.history[state.history.length - 1];
        const values = {
            label: written(label),
            other: written(-label),
            winner: playerName(state.winner),
            loser: playerName(state.loser),
        };
        const kind = endingKind();
        return { title: say(kind + '.title', values), text: say(kind + '.text', values) };
    }

    /** The vertices of the one before the screen that the other player sees as clouds */
    const secrets = new Set();

    /** Brings `view` up to date. It is needed after every change of the position, and when the device changes hands. */
    function look() {
        const viewer = match.mode !== 'two' ? VISITOR : isHandedOver ? null : state.currentPlayer;
        view = match.isFoggy && state.status === 'playing' ? Fog.view(state, viewer) : state;
        risks.clear();
        secrets.clear();
        if (match.isFoggy && state.status === 'playing' && viewer !== null) {
            Fog.secrets(state, viewer).forEach((id) => secrets.add(id));
        }
    }

    const risks = new Map();

    /** The chance that a label loses at once, as far as the visitor can know: 0 or 1 without fog */
    function riskOf(vertex, label) {
        const key = vertex + ' ' + label;
        if (!risks.has(key)) {
            risks.set(key, Fog.risk(view, vertex, label));
        }
        return risks.get(key);
    }

    /** What a screen reader says for a vertex: enough to play without seeing the board */
    function vertexText(id) {
        const { opposite, neighbours } = board.vertices[id];
        const label = view.labels[id];
        const reserved = Engine.reservedLabel(view, id);
        return say(opposite === null ? 'vertex.inside' : 'vertex.boundary', {
            n: id + 1,
            opposite: opposite + 1,
            label:
                label === Engine.HIDDEN
                    ? say('vertex.hidden')
                    : label
                      ? secrets.has(id)
                          ? say('vertex.secret', { label: written(label) })
                          : written(label)
                      : reserved
                        ? say('vertex.reserved', { label: written(reserved) })
                        : say('vertex.free'),
            neighbours: neighbours
                .map((other) =>
                    view.labels[other] === Engine.HIDDEN
                        ? say('vertex.fogged', { n: other + 1 })
                        : view.labels[other]
                          ? say('vertex.neighbour', { n: other + 1, label: written(view.labels[other]) })
                          : other + 1,
                )
                .join(say('vertex.comma')),
        });
    }

    function announce(message) {
        // The same text twice would not be read again.
        const announcer = page['game-announcer'];
        announcer.textContent = announcer.textContent === message ? message + '\u00a0' : message;
    }

    // --- Sound ---

    const sound = window.GameSound.create({
        button: page['sound-button'],
        state: page['sound-state'],
        words: { on: say('sound.on'), off: say('sound.off') },
        cues: window.TuckerSound.cues,
        // Two people hear the same music, so in the fog it plays only what both of them see.
        phrase: (random) =>
            window.TuckerSound.phrase(
                match.isFoggy && match.mode === 'two' && state.status === 'playing' ? Fog.view(state, null) : view,
                random,
            ),
    });

    // --- Drawing ---

    function draw(name, attributes, ...children) {
        const element = document.createElementNS(SVG, name);
        for (const [key, value] of Object.entries(attributes)) {
            element.setAttribute(key, value);
        }
        element.append(...children);
        return element;
    }

    /** A circle for 1, a square for 2 and a cloud for a hidden label, larger by a margin */
    function shapeOf(label, className, margin = 0) {
        const side = HALF_SIDE + margin;
        if (label === Engine.HIDDEN) {
            return draw('path', { class: className, d: CLOUD, transform: 'scale(' + (1 + margin / 40) + ')' });
        }
        return Math.abs(label) === 1
            ? draw('circle', { class: className, r: 40 + margin })
            : draw('rect', { class: className, x: -side, y: -side, width: 2 * side, height: 2 * side });
    }

    /** The mark of a label: filled for plus and empty for minus, so that two opposite labels look like opposites */
    function markOf(label) {
        const text = draw('text', { class: 'mark-text' });
        // game.css keeps the sign on its side here. With the marks of `written`, Firefox would not draw the text at all.
        text.textContent = label === Engine.HIDDEN ? '?' : signed(label);
        const kind = label === Engine.HIDDEN ? 'is-hidden' : label > 0 ? 'is-plus' : 'is-minus';
        return draw('g', { class: 'mark ' + kind }, shapeOf(label, 'mark-shape'), text);
    }

    /** A small cloud at the corner of a label: the other player does not see it. */
    function badge() {
        return draw('path', { class: 'badge', d: CLOUD, transform: 'translate(38 -34) scale(0.5)' });
    }

    function iconOf(label) {
        return draw(
            'svg',
            { class: 'mark-icon', viewBox: '-46 -46 92 92', 'aria-hidden': 'true', focusable: 'false' },
            markOf(label),
        );
    }

    /** A complementary edge, for the legend */
    function edgeIconOf(label) {
        const other = markOf(-label);
        other.setAttribute('transform', 'translate(150)');
        return draw(
            'svg',
            { class: 'edge-icon', viewBox: '-46 -46 242 92', 'aria-hidden': 'true', focusable: 'false' },
            draw('line', { class: 'edge is-cursed', x2: 150 }),
            markOf(label),
            other,
        );
    }

    function drawBoard() {
        const { vertices, edges, boundaryCount, size } = board;
        const isBoundaryEdge = ({ a, b }) => b < boundaryCount && [1, boundaryCount - 1].includes(b - a);
        const outline = vertices.slice(0, boundaryCount).map(({ x, y }) => x + ',' + y);
        const lines = edges.map((edge) => {
            const [a, b] = [vertices[edge.a], vertices[edge.b]];
            const className = isBoundaryEdge(edge) ? 'edge is-boundary' : 'edge';
            return draw('line', { class: className, x1: a.x, y1: a.y, x2: b.x, y2: b.y });
        });
        const axis = draw('line', { class: 'axis', visibility: 'hidden' });
        const places = vertices.map(({ id, x, y }) => {
            const group = draw(
                'g',
                { transform: 'translate(' + x + ' ' + y + ')', role: 'button' },
                draw('circle', { class: 'vertex-area', r: 44 }),
                draw('circle', { class: 'vertex-ring', r: 60 }),
                draw('g', { class: 'vertex-content' }),
            );
            group.addEventListener('keydown', (event) => handleVertexKey(event, id));
            return { group, look: '' };
        });

        page['game-board'].dataset.size = size;
        page['game-board'].replaceChildren(
            draw(
                'g',
                { 'aria-hidden': 'true' },
                draw('polygon', { class: 'disc', points: outline.join(' ') }),
                draw('g', {}, ...lines),
                axis,
            ),
            draw('g', {}, ...places.map(({ group }) => group)),
        );
        drawing = { lines, axis, places };
        page['board-info'].textContent = say('board.info', {
            vertices: vertices.length,
            boundary: boundaryCount,
            edges: edges.length,
            triangles: board.triangles.length,
        });
    }

    /** The label that a vertex shows on trial while the visitor chooses, or 0 */
    function trialLabel(id) {
        if (selected === null || trial === 0 || view.labels[id] !== 0) {
            return 0;
        }
        return id === selected ? trial : board.vertices[selected].opposite === id ? -trial : 0;
    }

    function renderVertex(id) {
        const place = drawing.places[id];
        const label = view.labels[id];
        const onTrial = trialLabel(id);
        const reserved = label ? 0 : onTrial || Engine.reservedLabel(view, id);
        const last = view.history[view.history.length - 1];
        const isLast = last !== undefined && last.vertex === id;
        const isCursed = view.cursedEdges.some((edge) => board.edges[edge].a === id || board.edges[edge].b === id);
        const legal = Engine.getLegalLabels(view, id);
        const isDead =
            page['show-losing'].checked &&
            !isHandedOver &&
            legal.length > 0 &&
            legal.every((option) => riskOf(id, option) === 1);

        const isSecret = secrets.has(id);
        const look = [label, reserved, isLast, isCursed, isDead, isSecret].join();
        if (place.look !== look) {
            place.look = look;
            const mark = label || reserved ? markOf(label || reserved) : draw('circle', { class: 'point', r: 13 });
            const parts = [mark];
            if (label && (isLast || isCursed)) {
                parts.unshift(shapeOf(label, 'mark-outline', 11));
            }
            if (isDead) {
                const cross = draw('path', { class: 'cross', d: 'M-34-34L34 34M34-34L-34 34' });
                if (reserved) {
                    // Between the shape and its label, so that the label can still be read
                    mark.lastElementChild.before(cross);
                } else {
                    parts.push(cross);
                }
            }
            if (isSecret) {
                parts.push(badge());
            }
            place.group.lastElementChild.replaceChildren(...parts);
        }

        const classes = {
            'is-labelled': label !== 0,
            'is-reserved': reserved !== 0,
            'is-last': isLast,
            'is-cursed': isCursed,
            'is-selected': id === selected,
            'is-pointed': id === pointed && canBeLabelled(id),
        };
        place.group.setAttribute(
            'class',
            ['vertex', ...Object.keys(classes).filter((name) => classes[name])].join(' '),
        );
        place.group.setAttribute('aria-label', vertexText(id));
        place.group.setAttribute('aria-disabled', String(!canBeLabelled(id)));
        // The Tab key stops where a label is missing. The arrow keys reach the other vertices.
        place.group.setAttribute('tabindex', label === 0 && state.status === 'playing' ? '0' : '-1');
    }

    /** The line through the centre from a boundary vertex to its opposite */
    function renderAxis() {
        const focused = drawing.places.findIndex(({ group }) => group.matches(':focus-visible'));
        const id = [selected, pointed, focused].find((vertex) => vertex !== null && vertex !== -1);
        const vertex = board.vertices[id];
        const isShown = vertex !== undefined && vertex.opposite !== null && state.status === 'playing';
        drawing.axis.setAttribute('visibility', isShown ? 'visible' : 'hidden');
        if (isShown) {
            const opposite = board.vertices[vertex.opposite];
            for (const [key, value] of [['x1', vertex.x], ['y1', vertex.y], ['x2', opposite.x], ['y2', opposite.y]]) {
                drawing.axis.setAttribute(key, value);
            }
        }
    }

    function render() {
        board.vertices.forEach(({ id }) => renderVertex(id));
        drawing.lines.forEach((line, id) => {
            const isCursed = view.cursedEdges.includes(id);
            line.classList.toggle('is-cursed', isCursed);
            if (isCursed) {
                line.parentNode.append(line);
            }
        });
        renderAxis();
        page['game-board'].classList.toggle('is-active', pointed !== null && canBeLabelled(pointed));

        page['turn-text'].textContent = turnText();
        page['move-counter'].textContent = state.history.length;
        page['remaining-counter'].textContent = Engine.getUnlabelledCount(state);
        page['undo-button'].disabled = !canUndo();
        page['fog-legend'].hidden = !match.isFoggy;
        page['secret-legend'].hidden = !match.isFoggy;
        page.handover.hidden = !isHandedOver;

        const isFinished = state.status === 'finished';
        page['result-banner'].hidden = !isFinished;
        if (isFinished) {
            const { title, text } = resultText();
            page['result-title'].textContent = title;
            page['result-text'].textContent = text;
        }
    }

    // --- Settings ---

    /** The settings of the fog: which one is chosen, and the two sliders if there is any fog */
    function renderFog() {
        const percent = new Intl.NumberFormat(document.documentElement.lang + '-u-nu-latn', { style: 'percent' });
        page['fog-sliders'].hidden = page['fog-select'].value === 'off';
        for (const id of ['fog-near', 'fog-far']) {
            const text = percent.format(page[id].value / 100);
            page[id + '-value'].textContent = text;
            page[id].setAttribute('aria-valuetext', text);
        }
    }

    function chooseFog() {
        const chances = FOGS[page['fog-select'].value];
        if (chances) {
            [page['fog-near'].value, page['fog-far'].value] = chances;
        }
        renderFog();
    }

    /** Clouds beside the own vertices are never likelier than farther away, so one slider takes the other with it. */
    function slideFog({ target }) {
        const [near, far] = [page['fog-near'], page['fog-far']];
        const other = target === near ? far : near;
        if (Number(near.value) > Number(far.value)) {
            other.value = target.value;
        }
        const known = Object.keys(FOGS).find((name) => FOGS[name].join() === [near.value, far.value].join());
        page['fog-select'].value = known ?? 'own';
        renderFog();
    }

    function renderSettings() {
        const isForTwo = page['mode-select'].value === 'two';
        page['difficulty-select'].disabled = isForTwo;
        const [first, second] = page['order-select'].options;
        first.textContent = say(isForTwo ? 'order.player1' : 'order.you');
        second.textContent = say(isForTwo ? 'order.player2' : 'order.computer');
        const level = page['difficulty-select'].value;
        const notes = isForTwo ? [say('hint.two')] : [say('hint.' + level)];
        if (page['fog-select'].value !== 'off') {
            // Only the novice plays in the fog as without it.
            if (!isForTwo && level !== 'random') {
                notes[0] = say('fog.' + level);
            }
            notes.push(say(isForTwo ? 'fog.two' : 'fog.fair'));
        }
        page['setup-note'].textContent = [...notes, say('hint.settings')].join(' ');
        page['fog-note'].textContent = say('fog.rule');
    }

    /** Has the visitor begun this game, and is it still open? */
    function isUnderWay() {
        return state.status === 'playing' && state.history.some(({ player }) => match.mode === 'two' || player === VISITOR);
    }

    function changeSettings() {
        renderSettings();
        if (!isUnderWay()) {
            startGame(Triangulation.generateBoard(page['size-select'].value));
        }
    }

    // --- The course of a game ---

    function startGame(nextBoard) {
        const order = page['order-select'].value;
        const starter = order === 'random' ? Math.floor(2 * Math.random()) : order === 'second' ? 1 : 0;
        gameNumber += 1;
        forgetQuestion();
        isThinking = false;
        selected = null;
        pointed = null;
        page['label-picker'].hidden = true;
        isHandedOver = false;
        match = {
            mode: page['mode-select'].value,
            level: page['difficulty-select'].value,
            isFoggy: page['fog-select'].value !== 'off',
        };
        board = nextBoard;
        state = Engine.createGame(board, starter);
        if (match.isFoggy) {
            state.fog = Fog.createFog(board, { near: page['fog-near'].value / 100, far: page['fog-far'].value / 100 });
        }
        look();
        page['size-select'].value = board.size;
        drawBoard();
        render();
        announce(say('said.new') + ' ' + turnText());
        letComputerPlay();
    }

    function isVisitorsTurn() {
        return state.status === 'playing' && !isHandedOver && (match.mode === 'two' || state.currentPlayer === VISITOR);
    }

    function canBeLabelled(id) {
        return isVisitorsTurn() && view.labels[id] === 0;
    }

    function play(vertex, label) {
        const player = state.currentPlayer;
        const before = view;
        Engine.applyMove(state, vertex, label);
        isHandedOver = match.isFoggy && match.mode === 'two' && state.status === 'playing';
        look();
        render();
        const isHidden = view.labels[vertex] === Engine.HIDDEN;
        if (state.status === 'finished') {
            sound.cue('end', label, match.mode === 'two' ? 'two' : endingKind());
        } else if (isHidden) {
            sound.cue('hide');
        } else {
            sound.cue('place', label, board.vertices[vertex].opposite !== null);
        }

        const who = match.mode === 'two' ? 'player' : player === VISITOR ? 'you' : 'computer';
        const values = { player: playerName(player), label: written(label), n: vertex + 1 };
        const said = isHidden
            ? say(match.mode === 'two' ? 'fog.player' : 'fog.computer', values)
            : say('said.' + who, values);
        if (state.status === 'finished') {
            const { title, text } = resultText();
            announce([said, text, title].join(' '));
        } else if (isHandedOver) {
            announce(said);
            askForHandover();
        } else {
            announce([said, uncovered(before), isVisitorsTurn() ? turnText() : ''].filter(Boolean).join(' '));
            letComputerPlay();
        }
    }

    /** Which labels came out of the fog since an earlier view, for screen readers. Without fog there are none. */
    function uncovered(before) {
        const list = board.vertices
            .filter(({ id }) => before.labels[id] === Engine.HIDDEN && view.labels[id] !== Engine.HIDDEN)
            .map(({ id }) => say('vertex.neighbour', { n: id + 1, label: written(view.labels[id]) }));
        return list.length ? say('fog.seen', { list: list.join(say('vertex.comma')) }) : '';
    }

    function askForHandover() {
        const player = playerName(state.currentPlayer);
        page['handover-title'].textContent = say('pass.title', { player });
        page['handover-button'].textContent = say('pass.button', { player });
        page['handover-button'].focus({ preventScroll: true });
    }

    function endHandover() {
        if (!isHandedOver) {
            return;
        }
        const before = view;
        isHandedOver = false;
        look();
        render();
        announce([turnText(), uncovered(before)].filter(Boolean).join(' '));
        drawing.places[state.history[state.history.length - 1].vertex].group.focus({ preventScroll: true });
    }

    function letComputerPlay() {
        if (state.status !== 'playing' || isVisitorsTurn()) {
            return;
        }
        isThinking = true;
        page['undo-button'].disabled = true;
        const number = gameNumber;
        const pause = new Promise((resolve) => window.setTimeout(resolve, PAUSE));
        Promise.all([computerMove(), pause]).then(([{ vertex, label }]) => {
            if (number === gameNumber) {
                isThinking = false;
                play(vertex, label);
            }
        });
    }

    function canUndo() {
        // In the fog, a move that is taken back would still have uncovered something.
        return !match.isFoggy && !isThinking && state.history.some(({ player }) => match.mode === 'two' || player === VISITOR);
    }

    /** Takes back the last move, and against the computer all moves since the visitor's last one */
    function undo() {
        if (!canUndo()) {
            return;
        }
        closePicker();
        let move = Engine.undoMove(state);
        while (match.mode !== 'two' && move.player !== VISITOR) {
            move = Engine.undoMove(state);
        }
        look();
        render();
        sound.cue('undo');
        announce(say('said.undone') + ' ' + turnText());
    }

    // --- The strategic opponent calculates in a worker, so that the page stays responsive ---

    let worker = null;
    let isWorkerBroken = false;
    /** Stops a calculation whose answer is not needed any more, if there is one. */
    let forgetQuestion = () => {};

    /** Asks the worker for a move. The answer is null if the worker fails or takes far too long. */
    function askWorker(question, options) {
        return new Promise((resolve) => {
            const finish = (move) => {
                window.clearTimeout(timer);
                forgetQuestion = () => {};
                resolve(move);
            };
            const dropWorker = () => {
                window.clearTimeout(timer);
                worker?.terminate();
                worker = null;
            };
            const fail = () => {
                dropWorker();
                isWorkerBroken = true;
                finish(null);
            };
            const timer = window.setTimeout(fail, 5 * AI.TIME_LIMIT);
            forgetQuestion = dropWorker;
            try {
                worker ??= new Worker('ai-worker.js');
                worker.onmessage = ({ data }) => finish(data);
                worker.onerror = fail;
                worker.postMessage({ state: question, ...options });
            } catch {
                fail();
            }
        });
    }

    async function computerMove() {
        const { level, isFoggy } = match;
        // The computer is player 1. In the fog it gets what this player sees, and nothing more.
        const question = isFoggy ? Fog.view(state, 1) : Engine.cloneState(state);
        if (level === 'strategic' && !isWorkerBroken) {
            const move = await askWorker(question, { level, isFoggy });
            if (move && Engine.isLegalMove(question, move.vertex, move.label)) {
                return move;
            }
        }
        // Without a worker the page waits for the answer, so the time must be short.
        return AI.chooseMove(question, { level, isFoggy, timeLimit: 250 });
    }

    // --- The choice of a label ---

    /** A whole number of percent, but never 0 or 100 for what is not certain */
    function percentOf(risk) {
        return Math.min(99, Math.max(1, Math.round(100 * risk)));
    }

    function openPicker(id) {
        selected = id;
        trial = 0;
        typedSign = 1;
        const { opposite } = board.vertices[id];
        const reserved = Engine.reservedLabel(view, id);
        const options = Engine.getLegalLabels(view, id).map((label) => {
            const button = document.createElement('button');
            const risk = page['show-losing'].checked ? riskOf(id, label) : 0;
            button.type = 'button';
            button.className = 'label-option';
            button.dataset.label = label;
            button.append(iconOf(label));
            button.setAttribute('aria-label', written(label));
            if (risk > 0) {
                const words = risk === 1 ? say('picker.loses') : say('picker.risk', { percent: percentOf(risk) });
                const warning = document.createElement('span');
                warning.className = 'label-warning';
                warning.textContent = words;
                button.append(warning);
                button.setAttribute('aria-label', written(label) + say('vertex.comma') + words);
            }
            button.addEventListener('click', () => choose(label));
            button.addEventListener('pointerenter', () => tryLabel(label));
            button.addEventListener('pointerleave', () => tryLabel(0));
            button.addEventListener('focus', () => button.matches(':focus-visible') && tryLabel(label));
            button.addEventListener('blur', () => tryLabel(0));
            return button;
        });

        page['picker-options'].replaceChildren(...options);
        page['picker-title'].textContent = say('picker.title');
        page['picker-note'].textContent = reserved
            ? say('picker.reserved', { label: written(reserved), other: written(-reserved) })
            : opposite === null
              ? ''
              : say('picker.boundary');
        page['label-picker'].setAttribute('aria-label', say('picker.name', { n: id + 1 }));
        page['label-picker'].hidden = false;
        render();
        sound.cue('pick');
        placePicker();
        options[0].focus({ preventScroll: true });
    }

    /**
     * Puts the choice as near to its vertex as it can be without hiding that vertex, a neighbour or the opposite one:
     * the visitor needs to see their labels. It tries places on a fine grid, in the visible part of the window first.
     */
    function placePicker() {
        const picker = page['label-picker'];
        const frame = page['board-wrap'].parentElement.getBoundingClientRect();
        const wrap = page['board-wrap'].getBoundingClientRect();
        const scale = wrap.width / 1000;
        const width = picker.offsetWidth;
        const height = picker.offsetHeight;
        const vertex = board.vertices[selected];
        const x = vertex.x * scale;
        const y = vertex.y * scale;
        const radius = 50 * scale;
        const obstacles = [vertex, ...vertex.neighbours.map((id) => board.vertices[id])];
        if (vertex.opposite !== null) {
            obstacles.push(board.vertices[vertex.opposite]);
        }

        const header = document.querySelector('.site-header');
        const covered = header && getComputedStyle(header).position === 'sticky' ? header.offsetHeight : 0;
        const windowTop = covered + 4 - wrap.top;
        const windowBottom = document.documentElement.clientHeight - 4 - wrap.top;
        const firstLeft = frame.left - wrap.left + 4;
        const lastLeft = Math.max(firstLeft, frame.right - wrap.left - width - 4);

        let best = { cost: Infinity, left: 0, top: 0 };
        for (let left = firstLeft; left <= lastLeft; left += 6) {
            for (let top = -height; top <= wrap.height; top += 6) {
                const hidden = obstacles.filter((other) => {
                    const dx = Math.max(left - other.x * scale, 0, other.x * scale - left - width);
                    const dy = Math.max(top - other.y * scale, 0, other.y * scale - top - height);
                    return Math.hypot(dx, dy) < radius;
                }).length;
                const outside = Math.max(windowTop - top, 0) + Math.max(top + height - windowBottom, 0);
                const distance = Math.hypot(left + width / 2 - x, top + height / 2 - y);
                const cost = distance + 1e3 * hidden + 1e2 * outside;
                if (cost < best.cost) {
                    best = { cost, left, top };
                }
            }
        }
        picker.style.left = best.left + 'px';
        picker.style.top = best.top + 'px';
    }

    function tryLabel(label) {
        if (selected !== null && trial !== label) {
            trial = label;
            render();
        }
    }

    /** Closes the choice, and gives the focus back to its vertex if it was in the choice */
    function closePicker() {
        if (selected === null) {
            return;
        }
        const { group } = drawing.places[selected];
        const hadFocus = page['label-picker'].contains(document.activeElement);
        selected = null;
        trial = 0;
        page['label-picker'].hidden = true;
        render();
        if (hadFocus) {
            group.focus({ preventScroll: true });
        }
    }

    function choose(label) {
        const vertex = selected;
        closePicker();
        play(vertex, label);
    }

    function activate(id) {
        if (id === selected) {
            closePicker();
        } else if (canBeLabelled(id)) {
            openPicker(id);
        } else if (state.status === 'playing') {
            announce(view.labels[id] ? say('said.taken', { n: id + 1 }) : turnText());
        }
    }

    // --- Mouse, touch and keyboard ---

    /** The vertex that is nearest to a click or to the mouse, if it is near enough */
    function vertexAt(event) {
        const matrix = page['game-board'].getScreenCTM();
        if (!matrix) {
            return null;
        }
        const point = new DOMPoint(event.clientX, event.clientY).matrixTransform(matrix.inverse());
        const distance = ({ x, y }) => Math.hypot(point.x - x, point.y - y);
        const nearest = board.vertices.reduce((best, vertex) => (distance(vertex) < distance(best) ? vertex : best));
        return distance(nearest) <= REACH ? nearest.id : null;
    }

    function point(id) {
        if (pointed !== id) {
            pointed = id;
            render();
        }
    }

    function handleVertexKey(event, id) {
        if (event.ctrlKey || event.metaKey || event.altKey) {
            return;
        }
        if (event.key === 'Enter' || event.key === ' ') {
            event.preventDefault();
            activate(id);
        } else if (event.key in ARROWS) {
            event.preventDefault();
            const next = Triangulation.neighbourTowards(board, id, ...ARROWS[event.key]);
            if (next !== null) {
                drawing.places[next].group.focus();
            }
        }
    }

    function handlePickerKey(event) {
        if (event.ctrlKey || event.metaKey || event.altKey) {
            return;
        }
        const options = [...page['picker-options'].children];
        const isRightToLeft = document.documentElement.dir === 'rtl';
        if (event.key === 'Escape') {
            event.preventDefault();
            closePicker();
        } else if (event.key === 'ArrowRight' || event.key === 'ArrowLeft') {
            event.preventDefault();
            const step = (event.key === 'ArrowRight') === isRightToLeft ? -1 : 1;
            const from = options.indexOf(document.activeElement);
            options[(from + step + options.length) % options.length].focus({ preventScroll: true });
        } else if (['+', '-', '\u2212', '\u2013'].includes(event.key)) {
            // The sign first: the focus shows that it was understood.
            event.preventDefault();
            typedSign = event.key === '+' ? 1 : -1;
            options.find((option) => Number(option.dataset.label) === typedSign)?.focus({ preventScroll: true });
        } else if (event.key === '1' || event.key === '2') {
            event.preventDefault();
            const label = typedSign * Number(event.key);
            typedSign = 1;
            if (Engine.isLegalMove(view, selected, label)) {
                choose(label);
            } else {
                announce(say('said.only', { label: written(Engine.reservedLabel(view, selected)) }));
            }
        }
    }

    function listen() {
        const svg = page['game-board'];
        svg.addEventListener('click', (event) => {
            const id = vertexAt(event);
            if (id === null) {
                closePicker();
            } else {
                activate(id);
            }
        });
        svg.addEventListener('pointermove', (event) => {
            if (event.pointerType !== 'touch') {
                point(vertexAt(event));
            }
        });
        svg.addEventListener('pointerleave', () => point(null));
        svg.addEventListener('focusin', renderAxis);
        svg.addEventListener('focusout', renderAxis);

        page['label-picker'].addEventListener('keydown', handlePickerKey);
        page['picker-cancel'].addEventListener('click', closePicker);
        // The choice closes when the visitor goes on to something else. The path of the click is asked, not its target,
        // because the click may have redrawn its target already.
        document.addEventListener('click', (event) => {
            if (!event.composedPath().includes(page['board-wrap'])) {
                closePicker();
            }
        });
        page['label-picker'].addEventListener('focusout', (event) => {
            if (event.relatedTarget && !page['label-picker'].contains(event.relatedTarget)) {
                closePicker();
            }
        });
        window.addEventListener('resize', () => {
            if (selected !== null) {
                placePicker();
            }
        });

        const startWithNewBoard = () => startGame(Triangulation.generateBoard(page['size-select'].value));
        page['new-game'].addEventListener('click', startWithNewBoard);
        page['result-again'].addEventListener('click', () => {
            startWithNewBoard();
            // The button is gone now, so the focus goes to the board.
            drawing.places[0].group.focus({ preventScroll: true });
        });
        page['same-board'].addEventListener('click', () => startGame(board));
        for (const id of ['new-game', 'result-again', 'same-board']) {
            page[id].addEventListener('click', () => sound.cue('begin'));
        }
        page['undo-button'].addEventListener('click', undo);
        page['handover-button'].addEventListener('click', endHandover);
        page['show-losing'].addEventListener('change', render);
        page['fog-select'].addEventListener('change', chooseFog);
        page['fog-near'].addEventListener('input', slideFog);
        page['fog-far'].addEventListener('input', slideFog);
        for (const id of [
            'mode-select', 'difficulty-select', 'size-select', 'order-select', 'fog-select', 'fog-near', 'fog-far',
        ]) {
            page[id].addEventListener('change', changeSettings);
        }
    }

    for (const place of document.querySelectorAll('[data-edge]')) {
        place.replaceChildren(edgeIconOf(Number(place.dataset.edge)));
    }
    document.querySelector('[data-fog]').replaceChildren(iconOf(Engine.HIDDEN));
    const secretIcon = iconOf(1);
    secretIcon.setAttribute('viewBox', '-46 -58 112 104');
    secretIcon.append(badge());
    document.querySelector('[data-secret]').replaceChildren(secretIcon);
    chooseFog();
    listen();
    renderSettings();
    startGame(Triangulation.generateBoard(page['size-select'].value));
})();
