// The page of Sperner's Curse: it draws the board, takes the visitor's moves, and asks the computer for its own.
(function () {
    'use strict';

    const Triangulation = window.SpernerTriangulation;
    const Engine = window.SpernerEngine;
    const Fog = window.SpernerFog;
    const AI = window.SpernerAI;

    const SVG = 'http://www.w3.org/2000/svg';
    const COLOUR_HEX = ['#d55e00', '#009e73', '#0072b2'];
    /** The ready-made fogs: the chances of a cloud beside an own vertex and farther away, in percent */
    const FOGS = { light: [0, 50], classic: [0, 100], dense: [50, 100] };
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
    /** The cloud over a hidden colour, in a drawing where it is about 64 wide */
    const CLOUD = 'M-28 30A20 20 0 0 1-33-9A20 20 0 0 1-12-27A24 24 0 0 1 28-15A23 23 0 0 1 27 30Z';

    const page = {};
    for (const id of [
        'game-board', 'board-wrap', 'turn-indicator', 'turn-text', 'move-counter', 'remaining-counter',
        'thinking-indicator', 'colour-popover', 'colour-popover-title', 'colour-options', 'colour-cancel', 'result-banner',
        'result-title', 'result-text', 'game-announcer', 'mode-select', 'difficulty-select', 'size-select', 'order-select',
        'setup-note', 'new-game', 'new-board', 'reset-board', 'undo-button', 'show-letters', 'board-info',
        'sound-button', 'sound-state', 'fog-select', 'fog-legend', 'secret-legend', 'show-risk', 'handover', 'handover-title', 'handover-button',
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
    /** What was chosen when this game began: { isForTwo, level, isFoggy, visitor }. The visitor is a player's number. */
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

    /** The vertices of the one before the screen that the other player sees as clouds */
    const secrets = new Set();

    /** Brings `view` up to date. It is needed after every change of the position, and when the device changes hands. */
    function look() {
        const viewer = !match.isForTwo ? match.visitor : isHandedOver ? null : state.currentPlayer;
        view = match.isFoggy && state.status === 'playing' ? Fog.view(state, viewer) : state;
        secrets.clear();
        if (match.isFoggy && state.status === 'playing' && viewer !== null) {
            Fog.secrets(state, viewer).forEach((id) => secrets.add(id));
        }
    }

    /** What a screen reader says for a vertex */
    function vertexText(id) {
        const colour = view.vertexColors[id];
        const legal = Engine.getLegalColours(view, id);
        return [
            vertexName(id),
            colour === null
                ? say('state.uncoloured')
                : colour === Engine.HIDDEN
                  ? say('state.hidden')
                  : say('state.coloured', { colour: colourMid(colour) }),
            secrets.has(id) && say('state.secret'),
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
        // Two people hear the same music, so in the fog it plays only what both of them see.
        phrase: (random) => {
            const { vertexColors } =
                match.isFoggy && match.isForTwo && state.status === 'playing' ? Fog.view(state, null) : view;
            return window.SpernerSound.phrase(board, vertexColors, random);
        },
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
            ...(kind === 'corner' ? [] : [draw('path', { d: CLOUD, transform: `translate(${x} ${y}) scale(${dot / 18})`, class: 'vertex-cloud' }),
                // A small one: the other player does not see this colour.
                draw('path', { d: CLOUD, transform: `translate(${x + 1.25 * dot} ${y - 1.2 * dot}) scale(${dot / 52})`, class: 'vertex-secret' })]),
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
        const colour = view.vertexColors[id];
        const isHidden = colour === Engine.HIDDEN;
        const isFinished = state.status === 'finished';
        group.setAttribute('class', [
            'vertex',
            kind === 'interior' && 'is-interior',
            colour !== null && 'is-coloured is-' + (isHidden ? 'hidden' : Engine.COLOURS[colour].key),
            secrets.has(id) && 'is-secret',
            selected === id && 'is-selected',
            isFinished && colour === null && 'is-dimmed',
        ].filter(Boolean).join(' '));
        group.setAttribute('aria-label', vertexText(id));
        group.setAttribute('aria-disabled', colour !== null || !isVisitorsTurn());
        label.textContent = isHidden ? '?' : colour !== null && page['show-letters'].checked ? Engine.COLOURS[colour].letter : '';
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
        page['fog-legend'].hidden = !match.isFoggy;
        page['secret-legend'].hidden = !match.isFoggy;
        page.handover.hidden = !isHandedOver;
        renderResult();
    }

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

    /** Another fog begins at once if the visitor has not played yet, and otherwise with the next game. */
    function changeFog() {
        renderSettings();
        if (!state.moveHistory.some(({ player }) => match.isForTwo || player === match.visitor)) {
            newGame();
        }
    }

    function renderSettings() {
        const isForTwo = page['mode-select'].value === 'human-human';
        const [first, second] = page['order-select'].options;
        first.textContent = say(isForTwo ? 'order.p1first' : 'order.first');
        second.textContent = say(isForTwo ? 'order.p2first' : 'order.second');
        page['difficulty-select'].disabled = isForTwo;
        const level = page['difficulty-select'].value;
        const isFoggy = page['fog-select'].value !== 'off';
        // Only the novice plays in the fog as without it.
        const hint = say((isFoggy && level !== 'random' ? 'fog.' : 'hint.') + level);
        page['setup-note'].textContent = [
            ...(isForTwo ? [] : [hint]),
            ...(isFoggy ? [say(isForTwo ? 'fog.two' : 'fog.fair')] : []),
            say(isForTwo ? 'setup.hh' : 'setup.tail'),
            say('setup.fog'),
        ].join(' ');
        page['fog-note'].textContent = say('fog.rule');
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
        isHandedOver = false;
        page['colour-popover'].hidden = true;
        // Two players choose who starts. Against the computer, player 1 starts, and the visitor chooses to be player 1 or 2.
        match = {
            isForTwo,
            level: page['difficulty-select'].value,
            isFoggy: page['fog-select'].value !== 'off',
            visitor: place,
        };
        board = nextBoard;
        state = Engine.createGame(board, { startingPlayer: isForTwo ? place : 0 });
        if (match.isFoggy) {
            state.fog = Fog.createFog(board, { near: page['fog-near'].value / 100, far: page['fog-far'].value / 100 });
        }
        look();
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
        return state.status === 'playing' && !isHandedOver && (match.isForTwo || state.currentPlayer === match.visitor);
    }

    function play(vertex, colour) {
        const player = state.currentPlayer;
        const isVisitor = isVisitorsTurn();
        const before = view;
        Engine.applyMove(state, vertex, colour);
        isHandedOver = match.isFoggy && match.isForTwo && state.status === 'playing';
        look();
        render();
        const isHidden = view.vertexColors[vertex] === Engine.HIDDEN;
        if (state.status === 'finished') {
            sound.cue('end', match.isForTwo ? 'two' : endingKind());
        } else if (isHidden) {
            sound.cue('hide');
        } else {
            sound.cue('place', board.vertices[vertex], colour, player === 1);
        }

        const kind = match.isForTwo ? 'player' : isVisitor ? 'you' : 'computer';
        const values = { actor: playerName(player), vertex: vertexName(vertex) };
        const said = isHidden
            ? say(match.isForTwo ? 'fog.player' : 'fog.computer', values)
            : say('move.' + kind, { ...values, colour: colourMid(colour) });
        announce([said, isHandedOver ? '' : uncovered(before)].filter(Boolean).join(' '));
        if (isHandedOver) {
            askForHandover();
        } else if (isVisitor) {
            const next = state.status === 'finished' ? page['result-banner'] : drawing.vertices[vertex].group;
            next.focus({ preventScroll: true });
        }
        letComputerPlay();
    }

    /** Which colours came out of the fog since an earlier view, for screen readers. Without fog there are none. */
    function uncovered(before) {
        const list = board.vertices
            .filter(({ id }) => before.vertexColors[id] === Engine.HIDDEN && view.vertexColors[id] !== Engine.HIDDEN)
            .map(({ id }) => say('fog.item', { vertex: vertexName(id), colour: colourMid(view.vertexColors[id]) }));
        return list.length ? say('fog.seen', { list: list.join(', ') }) : '';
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
        announce([turnText(), uncovered(before)].filter(Boolean).join('. '));
        drawing.vertices[state.moveHistory.at(-1).vertex].group.focus({ preventScroll: true });
    }

    async function letComputerPlay() {
        if (state.status === 'finished' || match.isForTwo || isVisitorsTurn()) {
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
        // In the fog, a move that is taken back would still have uncovered something.
        return !match.isFoggy && !isThinking && state.moveHistory.some(({ player }) => match.isForTwo || player === match.visitor);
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
        look();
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
            const timer = window.setTimeout(fail, PATIENCE);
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
        const { level, isFoggy, visitor } = match;
        // In the fog, the computer gets what its player sees, and nothing more.
        const question = isFoggy ? Fog.view(state, 1 - visitor) : Engine.cloneState(state);
        const move = level === 'strategic' && !isWorkerBroken ? await askWorker(question, { level, isFoggy }) : null;
        return move ?? AI.chooseMove(question, { level, isFoggy });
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
        if (view.vertexColors[id] !== null) {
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

    /** What the help says about a colour: nothing if it is safe. A risk that is not certain never becomes 0% or 100%. */
    function warningFor(risk) {
        return risk === 0
            ? ''
            : risk === 1
              ? say('picker.loses')
              : say('picker.risk', { percent: Math.min(99, Math.max(1, Math.round(100 * risk))) });
    }

    function openPicker(id) {
        selected = id;
        renderVertex(id);
        sound.cue('pick');
        page['colour-options'].replaceChildren(...Engine.getLegalColours(view, id).map((colour) => {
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
            const warning = page['show-risk'].checked ? warningFor(Fog.risk(view, id, colour)) : '';
            if (warning) {
                const note = document.createElement('span');
                note.className = 'colour-warning';
                note.textContent = warning;
                button.append(note);
                button.setAttribute('aria-label', button.getAttribute('aria-label') + ', ' + warning);
            }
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
        if (Engine.isLegalMove(view, selected, colour)) {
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
    page['fog-select'].addEventListener('change', chooseFog);
    page['fog-near'].addEventListener('input', slideFog);
    page['fog-far'].addEventListener('input', slideFog);
    for (const id of ['fog-select', 'fog-near', 'fog-far']) {
        page[id].addEventListener('change', changeFog);
    }
    page['new-game'].addEventListener('click', newGame);
    page['new-board'].addEventListener('click', () => startGame(randomBoard()));
    page['reset-board'].addEventListener('click', () => startGame(board));
    for (const id of ['new-game', 'new-board', 'reset-board']) {
        page[id].addEventListener('click', () => sound.cue('begin'));
    }
    page['undo-button'].addEventListener('click', undo);
    page['handover-button'].addEventListener('click', endHandover);
    page['show-letters'].addEventListener('change', render);
    page['colour-cancel'].addEventListener('click', () => closePicker({ returnsFocus: true }));
    page['game-board'].addEventListener('click', clickBoard);
    document.addEventListener('click', leaveBoard);
    document.addEventListener('focusin', leaveBoard);
    document.addEventListener('keydown', pressKey);
    window.addEventListener('resize', placePicker);

    document.querySelector('[data-fog]').replaceChildren(
        draw('svg', { class: 'cloud-icon', viewBox: '-56 -34 112 68', 'aria-hidden': 'true', focusable: 'false' },
            draw('path', { d: CLOUD, class: 'vertex-cloud' }),
            draw('text', { class: 'cloud-text' }, '?')),
    );
    document.querySelector('[data-secret]').replaceChildren(
        draw('svg', { class: 'secret-icon', viewBox: '2 -3 44 41', 'aria-hidden': 'true', focusable: 'false' },
            draw('circle', { cx: 16, cy: 24, r: 13, class: 'secret-dot' }),
            draw('path', { d: CLOUD, transform: 'translate(32 8.5) scale(0.25)', class: 'vertex-secret' })),
    );
    chooseFog();
    newGame();
})();
