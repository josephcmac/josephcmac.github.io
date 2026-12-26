// The page of Sperner's Curse: it draws the board, takes the visitor's moves, and asks the computer for its own.
(function () {
    'use strict';

    const Triangulation = window.SpernerTriangulation;
    const Engine = window.SpernerEngine;
    const AI = window.SpernerAI;

    const SVG = 'http://www.w3.org/2000/svg';
    const COLOUR_HEX = ['#d55e00', '#009e73', '#0072b2'];
    const HOTKEYS = { r: 0, g: 1, b: 2 };
    /** The radius of a vertex, and of the area around it that shows the hand, for each size of the board */
    const RADIUS = {
        small: { dot: 18, hit: 42 },
        medium: { dot: 15, hit: 36 },
        large: { dot: 13, hit: 32 },
    };
    /** The time between a move and the computer's answer, in milliseconds: enough to see both */
    const PAUSE = 160;
    /** After this time, in milliseconds, a worker that has not answered counts as broken. */
    const PATIENCE = 6000;
    /** How far from a vertex a click or a tap still means that vertex, in units of the drawing */
    const REACH = 62;

    const page = {};
    for (const id of [
        'game-board', 'board-wrap', 'turn-indicator', 'turn-text', 'move-counter', 'remaining-counter',
        'thinking-indicator', 'colour-popover', 'colour-popover-title', 'colour-options', 'colour-cancel', 'result-banner',
        'result-title', 'result-text', 'game-announcer', 'mode-select', 'difficulty-select', 'size-select', 'order-select',
        'setup-note', 'new-game', 'new-board', 'reset-board', 'undo-button', 'show-letters', 'board-info',
        'sound-button', 'sound-state',
    ]) {
        page[id] = document.getElementById(id);
    }

    let board = null;
    let state = null;
    /** What was chosen when this game began: { isForTwo, level, visitor }. The visitor is a player's number. */
    let match = null;
    /** Counts the games, so that an answer to an earlier game can be told apart. */
    let gameNumber = 0;
    let isThinking = false;
    /** The vertex whose colour is being chosen */
    let selected = null;
    /** The parts of the drawing that change: { triangles, vertices: [{ group, label }] } */
    let drawing = null;

    // --- Words ---

    const language = document.documentElement.lang;

    function say(key, values) {
        return window.SpernerStrings.translate(language, key, values);
    }

    function colourName(colour) {
        return say('colour.' + Engine.COLOURS[colour].key);
    }

    /** The name of a colour in the middle of a sentence */
    function colourMid(colour) {
        return say('colour.' + Engine.COLOURS[colour].key + '.mid');
    }

    function playerName(player) {
        return say(player === 0 ? 'player.1' : 'player.2');
    }

    function vertexName(id) {
        const vertex = board.vertices[id];
        if (vertex.kind === 'corner') {
            return say('desc.corner', { colour: colourMid(vertex.fixedColor) });
        }
        if (vertex.kind === 'boundary') {
            const [first, second] = board.outer.edges[vertex.edgeIndex].map((corner) => colourMid(board.cornerColors[corner]));
            return say('desc.boundary', { n: id + 1, first, second });
        }
        return say('desc.interior', { n: id + 1 });
    }

    /** What a screen reader says for a vertex */
    function vertexText(id) {
        const colour = state.vertexColors[id];
        const legal = Engine.getLegalColours(state, id);
        return [
            vertexName(id),
            colour === null ? say('state.uncoloured') : say('state.coloured', { colour: colourMid(colour) }),
            legal.length > 0 && say('state.legal', { colours: legal.map(colourMid).join(', ') }),
            state.status === 'finished' && say('state.gameOver'),
        ].filter(Boolean).join('. ');
    }

    function turnText() {
        if (state.status === 'finished') {
            return say('turn.over');
        }
        if (match.isForTwo) {
            return say('turn.player', { player: playerName(state.currentPlayer) });
        }
        return say(state.currentPlayer === match.visitor ? 'turn.you' : 'turn.computer');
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
        cues: window.SpernerSound.cues,
        phrase: (random) => window.SpernerSound.phrase(board, state.vertexColors, random),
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

    /** An outer edge: a band whose halves have the two colours that are allowed there, and their names beside it */
    function drawOuterEdge([first, second], index) {
        const { vertices } = board.outer;
        const [a, b] = [vertices[first], vertices[second]];
        const ends = { x1: a.x, y1: a.y, x2: b.x, y2: b.y };
        const colours = [first, second].map((corner) => board.cornerColors[corner]);
        const stop = (offset, colour) => draw('stop', { offset, 'stop-color': COLOUR_HEX[colour] });
        const gradient = draw('linearGradient', { id: 'edge-gradient-' + index, gradientUnits: 'userSpaceOnUse', ...ends },
            stop(0, colours[0]), stop(0.5, colours[0]), stop(0.5, colours[1]), stop(1, colours[1]));

        // The names stand outside the triangle, along the edge, and never upside down.
        const middle = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
        const outward = {
            x: middle.x - (vertices[0].x + vertices[1].x + vertices[2].x) / 3,
            y: middle.y - (vertices[0].y + vertices[1].y + vertices[2].y) / 3,
        };
        const distance = 76 / Math.hypot(outward.x, outward.y);
        const x = middle.x + outward.x * distance;
        const y = middle.y + outward.y * distance;
        const angle = (Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI;
        const upright = angle > 90 ? angle - 180 : angle < -90 ? angle + 180 : angle;

        return [
            gradient,
            draw('line', { ...ends, class: 'edge-band', stroke: 'url(#edge-gradient-' + index + ')' }),
            draw('text', { x, y, transform: 'rotate(' + upright + ' ' + x + ' ' + y + ')', class: 'edge-label' },
                say('edge.label', { first: colourName(colours[0]), second: colourName(colours[1]) })),
        ];
    }

    function drawVertex({ id, x, y, kind }) {
        const { dot, hit } = RADIUS[board.size];
        const circle = (r, className) => draw('circle', { cx: x, cy: y, r, class: className });
        const label = draw('text', { x, y, class: 'vertex-label' });
        const group = draw('g', { 'data-vertex': id, role: 'button', tabindex: 0 },
            circle(hit, 'vertex-hit'),
            circle(dot + 12, 'vertex-focus-ring'),
            circle(dot + 7, 'vertex-selection-ring'),
            ...(kind === 'corner' ? [circle(dot + 8, 'vertex-fixed-ring')] : []),
            circle(dot, 'vertex-dot'),
            label);
        group.addEventListener('keydown', (event) => {
            if (event.key === 'Enter' || event.key === ' ') {
                event.preventDefault();
                activate(id);
            }
        });
        return { group, label };
    }

    function drawBoard() {
        const triangles = board.triangles.map(({ vertices }) =>
            draw('polygon', { class: 'triangle', points: vertices.map((id) => board.vertices[id].x + ',' + board.vertices[id].y).join(' ') }));
        const vertices = board.vertices.map(drawVertex);
        drawing = { triangles, vertices };
        page['game-board'].replaceChildren(
            draw('g', { 'aria-hidden': 'true' }, ...board.outer.edges.flatMap(drawOuterEdge)),
            draw('g', {}, ...triangles),
            draw('g', {}, ...vertices.map(({ group }) => group)),
        );
        page['game-board'].setAttribute('aria-label', say('board.aria'));

        const { vertexCount, triangleCount, minAngle } = board.metrics;
        // Western digits in every language, as in the rest of the site
        const angle = new Intl.NumberFormat(language + '-u-nu-latn', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
        page['board-info'].textContent = say('board.info', {
            size: say('size.' + board.size),
            vertices: vertexCount,
            triangles: triangleCount,
            angle: angle.format(minAngle),
        });
    }

    function renderVertex(id) {
        const { group, label } = drawing.vertices[id];
        const { kind } = board.vertices[id];
        const colour = state.vertexColors[id];
        const isFinished = state.status === 'finished';
        group.setAttribute('class', [
            'vertex',
            kind === 'interior' && 'is-interior',
            colour !== null && 'is-coloured is-' + Engine.COLOURS[colour].key,
            selected === id && 'is-selected',
            isFinished && colour === null && 'is-dimmed',
        ].filter(Boolean).join(' '));
        group.setAttribute('aria-label', vertexText(id));
        group.setAttribute('aria-disabled', colour !== null || !isVisitorsTurn());
        label.textContent = colour !== null && page['show-letters'].checked ? Engine.COLOURS[colour].letter : '';
    }

    function endingKind() {
        return match.isForTwo ? 'pvp' : state.loser === match.visitor ? 'lose' : 'win';
    }

    function renderResult() {
        const isFinished = state.status === 'finished';
        page['result-banner'].hidden = !isFinished;
        if (!isFinished) {
            return;
        }
        const count = state.winningTriangles.length;
        const values = {
            phrase: count === 1 ? say('phrase.one') : say('phrase.many', { count }),
            loser: playerName(state.loser),
            winner: playerName(state.winner),
        };
        const kind = endingKind();
        page['result-title'].textContent = say('result.' + kind + '.title', values);
        page['result-text'].textContent = say('result.' + kind + '.text', values);
    }

    function render() {
        board.vertices.forEach(({ id }) => renderVertex(id));
        drawing.triangles.forEach((triangle, id) => triangle.classList.toggle('is-winning', state.winningTriangles.includes(id)));
        page['turn-text'].textContent = turnText();
        page['turn-indicator'].classList.toggle('is-player-two', state.status === 'playing' && state.currentPlayer === 1);
        page['move-counter'].textContent = state.moveHistory.length;
        page['remaining-counter'].textContent = Engine.getUncolouredCount(state);
        page['thinking-indicator'].hidden = !isThinking;
        page['undo-button'].disabled = !canUndo();
        renderResult();
    }

    function renderSettings() {
        const isForTwo = page['mode-select'].value === 'human-human';
        const [first, second] = page['order-select'].options;
        first.textContent = say(isForTwo ? 'order.p1first' : 'order.first');
        second.textContent = say(isForTwo ? 'order.p2first' : 'order.second');
        page['difficulty-select'].disabled = isForTwo;
        page['setup-note'].textContent = isForTwo
            ? say('setup.hh')
            : say('hint.' + page['difficulty-select'].value) + ' ' + say('setup.tail');
    }

    // --- The course of a game ---

    function randomBoard() {
        return Triangulation.generateTriangulation({ size: page['size-select'].value });
    }

    function startGame(nextBoard) {
        const isForTwo = page['mode-select'].value === 'human-human';
        const order = page['order-select'].value;
        const place = order === 'random' ? Math.floor(2 * Math.random()) : order === 'second' ? 1 : 0;
        gameNumber += 1;
        forgetQuestion();
        isThinking = false;
        selected = null;
        page['colour-popover'].hidden = true;
        // Two players choose who starts. Against the computer, player 1 starts, and the visitor chooses to be player 1 or 2.
        match = { isForTwo, level: page['difficulty-select'].value, visitor: place };
        board = nextBoard;
        state = Engine.createGame(board, { startingPlayer: isForTwo ? place : 0 });
        page['size-select'].value = board.size;
        drawBoard();
        render();
        renderSettings();
        const starter = isForTwo
            ? say('start.player', { player: playerName(place) })
            : say(place === 0 ? 'start.you' : 'start.computer');
        announce(say('announce.newBoard', { size: say('size.' + board.size + '.mid'), starter }));
        letComputerPlay();
    }

    function newGame() {
        startGame(board?.size === page['size-select'].value ? board : randomBoard());
    }

    function isVisitorsTurn() {
        return state.status === 'playing' && (match.isForTwo || state.currentPlayer === match.visitor);
    }

    function play(vertex, colour) {
        const player = state.currentPlayer;
        const isVisitor = isVisitorsTurn();
        Engine.applyMove(state, vertex, colour);
        render();
        if (state.status === 'finished') {
            sound.cue('end', match.isForTwo ? 'two' : endingKind());
        } else {
            sound.cue('place', board.vertices[vertex], colour, player === 1);
        }

        const kind = match.isForTwo ? 'player' : isVisitor ? 'you' : 'computer';
        announce(say('move.' + kind, { actor: playerName(player), vertex: vertexName(vertex), colour: colourMid(colour) }));
        if (isVisitor) {
            const next = state.status === 'finished' ? page['result-banner'] : drawing.vertices[vertex].group;
            next.focus({ preventScroll: true });
        }
        letComputerPlay();
    }

    async function letComputerPlay() {
        if (state.status === 'finished' || isVisitorsTurn()) {
            return;
        }
        isThinking = true;
        render();
        const number = gameNumber;
        await new Promise((resolve) => window.setTimeout(resolve, PAUSE));
        const move = number === gameNumber ? await computerMove() : null;
        if (number === gameNumber) {
            isThinking = false;
            play(move.vertex, move.colour);
        }
    }

    function canUndo() {
        return !isThinking && state.moveHistory.some(({ player }) => match.isForTwo || player === match.visitor);
    }

    /** Takes back the last move, and against the computer all moves since the visitor's last one */
    function undo() {
        if (!canUndo()) {
            return;
        }
        closePicker();
        let move = Engine.undoMove(state);
        while (!match.isForTwo && move.player !== match.visitor) {
            move = Engine.undoMove(state);
        }
        render();
        sound.cue('undo');
        announce(say('announce.undone'));
        const last = state.moveHistory.at(-1);
        if (last) {
            drawing.vertices[last.vertex].group.focus({ preventScroll: true });
        }
    }

    // --- The strategic opponent calculates in a worker, so that the page stays responsive ---

    let worker = null;
    let isWorkerBroken = false;
    /** Stops a calculation whose answer is not needed any more, if there is one. */
    let forgetQuestion = () => {};

    /** Asks the worker for a move. The answer is null if the worker fails or takes far too long. */
    function askWorker(question, level) {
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
            const timer = window.setTimeout(fail, PATIENCE);
            forgetQuestion = dropWorker;
            try {
                worker ??= new Worker('ai-worker.js');
                worker.onmessage = ({ data }) => finish(data);
                worker.onerror = fail;
                worker.postMessage({ state: question, level });
            } catch {
                fail();
            }
        });
    }

    async function computerMove() {
        const { level } = match;
        const question = Engine.cloneState(state);
        const move = level === 'strategic' && !isWorkerBroken ? await askWorker(question, level) : null;
        return move ?? AI.chooseMove(question, { level });
    }

    // --- The choice of a colour ---

    /** What a click or a key on a vertex does */
    function activate(id) {
        if (isThinking) {
            announce(say('announce.thinking'));
        }
        if (!isVisitorsTurn()) {
            return;
        }
        if (state.vertexColors[id] !== null) {
            const name = vertexName(id);
            // Only the first letter: names of colours keep the capitals of their language.
            announce(say('announce.alreadyColoured', { vertex: name.charAt(0).toUpperCase() + name.slice(1) }));
        } else if (selected === id) {
            closePicker({ returnsFocus: true });
        } else {
            closePicker();
            openPicker(id);
        }
    }

    function openPicker(id) {
        selected = id;
        renderVertex(id);
        sound.cue('pick');
        page['colour-options'].replaceChildren(...Engine.getLegalColours(state, id).map((colour) => {
            const button = document.createElement('button');
            button.type = 'button';
            button.className = 'colour-option';
            button.dataset.colour = Engine.COLOURS[colour].key;
            button.setAttribute('aria-label', say('aria.choose', { colour: colourMid(colour), n: id + 1 }));
            const swatch = document.createElement('span');
            swatch.className = 'colour-swatch';
            const name = document.createElement('span');
            name.textContent = colourName(colour);
            button.append(swatch, name);
            button.addEventListener('click', () => choose(colour));
            return button;
        }));
        page['colour-popover-title'].textContent = say('picker.title', { n: id + 1 });
        page['colour-popover'].hidden = false;
        placePicker();
        page['colour-options'].firstElementChild.focus({ preventScroll: true });
    }

    /** Puts the choice above its vertex, or below it where there is no room, and never over the sides of the board. */
    function placePicker() {
        if (selected === null) {
            return;
        }
        const picker = page['colour-popover'];
        const { width, height } = page['board-wrap'].getBoundingClientRect();
        const x = (board.vertices[selected].x / 1000) * width;
        const y = (board.vertices[selected].y / 920) * height;
        const margin = picker.offsetWidth / 2 + 8;
        const left = width < 2 * margin ? width / 2 : Math.min(Math.max(x, margin), width - margin);
        picker.style.left = left + 'px';
        picker.style.top = y + 'px';
        picker.style.transform = y < picker.offsetHeight + 34 ? 'translate(-50%, 24px)' : 'translate(-50%, calc(-100% - 22px))';
    }

    function closePicker({ returnsFocus = false } = {}) {
        if (selected === null) {
            return;
        }
        const id = selected;
        selected = null;
        page['colour-popover'].hidden = true;
        renderVertex(id);
        if (returnsFocus) {
            drawing.vertices[id].group.focus({ preventScroll: true });
        }
    }

    function choose(colour) {
        const vertex = selected;
        closePicker();
        play(vertex, colour);
    }

    // --- Events ---

    /** The nearest vertex to a click counts, so that small vertices are easy to hit. */
    function clickBoard(event) {
        if (!isVisitorsTurn()) {
            return;
        }
        const point = new DOMPoint(event.clientX, event.clientY).matrixTransform(page['game-board'].getScreenCTM().inverse());
        const distance = ({ x, y }) => Math.hypot(point.x - x, point.y - y);
        const nearest = board.vertices.reduce((best, vertex) => (distance(vertex) < distance(best) ? vertex : best));
        if (distance(nearest) <= REACH) {
            activate(nearest.id);
        } else {
            closePicker();
        }
    }

    function pressKey(event) {
        if (selected === null || event.ctrlKey || event.metaKey || event.altKey) {
            return;
        }
        if (event.key === 'Escape') {
            event.preventDefault();
            closePicker({ returnsFocus: true });
            return;
        }
        const colour = HOTKEYS[event.key.toLowerCase()];
        if (colour === undefined) {
            return;
        }
        event.preventDefault();
        if (Engine.isLegalMove(state, selected, colour)) {
            choose(colour);
        } else {
            announce(say('announce.notAllowed', { colour: colourName(colour) }));
        }
    }

    /** The choice closes when the visitor turns to something else. Then R, G and B do nothing there. */
    function leaveBoard(event) {
        if (!page['board-wrap'].contains(event.target)) {
            closePicker();
        }
    }

    page['mode-select'].addEventListener('change', newGame);
    page['difficulty-select'].addEventListener('change', renderSettings);
    page['new-game'].addEventListener('click', newGame);
    page['new-board'].addEventListener('click', () => startGame(randomBoard()));
    page['reset-board'].addEventListener('click', () => startGame(board));
    for (const id of ['new-game', 'new-board', 'reset-board']) {
        page[id].addEventListener('click', () => sound.cue('begin'));
    }
    page['undo-button'].addEventListener('click', undo);
    page['show-letters'].addEventListener('change', render);
    page['colour-cancel'].addEventListener('click', () => closePicker({ returnsFocus: true }));
    page['game-board'].addEventListener('click', clickBoard);
    document.addEventListener('click', leaveBoard);
    document.addEventListener('focusin', leaveBoard);
    document.addEventListener('keydown', pressKey);
    window.addEventListener('resize', placePicker);

    newGame();
})();
