(function () {
    'use strict';

    const SVG_NS = 'http://www.w3.org/2000/svg';
    const COLOUR_HEX = ['#d55e00', '#009e73', '#0072b2'];
    const HOTKEYS = { r: 0, g: 1, b: 2 };
    const VERTEX_RADIUS = {
        small: { dot: 18, hit: 42 },
        medium: { dot: 15, hit: 36 },
        large: { dot: 13, hit: 32 },
    };

    let elements = {};
    let render = null;
    let board = null;
    let state = null;
    let selectedVertex = null;
    let mode = 'human-computer';
    let difficulty = 'tactical';
    let size = 'medium';
    let turnOrder = 'first';
    let humanPlayer = 0;
    let aiPlayer = 1;
    let startingPlayer = 0;
    let aiThinking = false;
    let gameToken = 0;
    let showLetters = true;
    let announceTimer = null;
    let worker = null;
    let workerBroken = false;
    let workerRequestId = 0;
    const workerPending = new Map();

    function svgElement(tag, attributes) {
        const element = document.createElementNS(SVG_NS, tag);
        if (attributes) {
            for (const [name, value] of Object.entries(attributes)) {
                element.setAttribute(name, String(value));
            }
        }
        return element;
    }

    function clamp(value, min, max) {
        return Math.min(max, Math.max(min, value));
    }

    // Text comes from strings.js (gameText). These helpers map engine and
    // triangulation identifiers to their localised names.
    function pageLanguageIs(pattern) {
        let lang = '';
        try {
            lang = (document.documentElement && document.documentElement.lang) || '';
        } catch (error) {
            lang = '';
        }
        return pattern.test(lang);
    }

    function localNumber(value, digits) {
        const text = value.toFixed(digits);
        return pageLanguageIs(/^(pt|fr|es|it|de)/i) ? text.replace('.', ',') : text;
    }

    function leadCase(text) {
        if (!pageLanguageIs(/^(pt|fr|es|it|de)/i) || !text) {
            return text;
        }
        return text.charAt(0).toUpperCase() + text.slice(1);
    }

    function colourName(colourId) {
        const colour = window.SpernerEngine.getColour(colourId);
        return colour ? gameText('colour.' + colour.key) : '';
    }

    function colourMid(colourId) {
        const colour = window.SpernerEngine.getColour(colourId);
        return colour ? gameText('colour.' + colour.key + '.mid') : '';
    }

    function playerName(player) {
        return gameText(player === 0 ? 'player.1' : player === 1 ? 'player.2' : 'player.generic');
    }

    function sizeMid(sizeKey) {
        return gameText('size.' + sizeKey + '.mid');
    }

    function readSetup() {
        mode = elements.modeSelect.value === 'human-human' ? 'human-human' : 'human-computer';
        difficulty = ['random', 'tactical', 'strategic'].includes(elements.difficultySelect.value)
            ? elements.difficultySelect.value
            : 'tactical';
        size = ['small', 'medium', 'large'].includes(elements.sizeSelect.value)
            ? elements.sizeSelect.value
            : 'medium';
        turnOrder = ['first', 'second', 'random'].includes(elements.orderSelect.value)
            ? elements.orderSelect.value
            : 'first';
    }

    function assignPlayers() {
        if (mode === 'human-human') {
            humanPlayer = 0;
            aiPlayer = -1;
            if (turnOrder === 'first') {
                startingPlayer = 0;
            } else if (turnOrder === 'second') {
                startingPlayer = 1;
            } else {
                startingPlayer = Math.random() < 0.5 ? 0 : 1;
            }
            return;
        }

        if (turnOrder === 'first') {
            humanPlayer = 0;
            aiPlayer = 1;
        } else if (turnOrder === 'second') {
            humanPlayer = 1;
            aiPlayer = 0;
        } else {
            humanPlayer = Math.random() < 0.5 ? 0 : 1;
            aiPlayer = 1 - humanPlayer;
        }
        startingPlayer = 0;
    }

    function generateBoard(sizeKey) {
        try {
            return window.SpernerTriangulation.generateTriangulation({ size: sizeKey });
        } catch (error) {
            if (sizeKey !== 'small') {
                return window.SpernerTriangulation.generateTriangulation({ size: 'small' });
            }
            throw error;
        }
    }

    function beginGame(nextBoard) {
        board = nextBoard;
        // The generator may fall back to a smaller board, and "Reset same
        // board" deliberately keeps the current board after a size change.
        // Keep the setup control aligned with the board that actually started.
        size = board.size;
        elements.sizeSelect.value = size;
        assignPlayers();
        state = window.SpernerEngine.createGame(board, { startingPlayer });
        gameToken += 1;
        aiThinking = false;
        selectedVertex = null;
        elements.colourPopover.hidden = true;
        elements.colourOptions.replaceChildren();
        buildBoard();
        updateAll();
        announceStart();
        maybeScheduleAI();
    }

    function announceStart() {
        if (!state) {
            return;
        }
        let starter;
        if (mode === 'human-human') {
            starter = gameText('start.player', { player: playerName(state.currentPlayer) });
        } else if (state.currentPlayer === humanPlayer) {
            starter = gameText('start.you');
        } else {
            starter = gameText('start.computer');
        }
        announce(gameText('announce.newBoard', { size: sizeMid(board.size), starter: starter }));
    }

    function startNewGame() {
        readSetup();
        updateSetupUI();
        try {
            if (!board || size !== board.size) {
                beginGame(generateBoard(size));
            } else {
                beginGame(board);
            }
        } catch (error) {
            showFatalError();
        }
    }

    function newRandomBoard() {
        readSetup();
        updateSetupUI();
        try {
            beginGame(generateBoard(size));
        } catch (error) {
            showFatalError();
        }
    }

    function resetSameBoard() {
        readSetup();
        updateSetupUI();
        if (!board) {
            startNewGame();
            return;
        }
        beginGame(board);
    }

    function showFatalError() {
        elements.resultBanner.hidden = false;
        elements.resultTitle.textContent = gameText('fatal.title');
        elements.resultText.textContent = gameText('fatal.text');
        announce(gameText('fatal.announce'));
    }

    function buildBoard() {
        elements.svg.replaceChildren();
        const vertices = board.vertices;
        const config = VERTEX_RADIUS[board.size] || VERTEX_RADIUS.medium;
        const defs = svgElement('defs');
        const edgeGroup = svgElement('g', { 'aria-hidden': 'true' });
        const triangleGroup = svgElement('g');
        const vertexGroup = svgElement('g');

        const outer = board.outer.vertices;
        const centroid = {
            x: (outer[0].x + outer[1].x + outer[2].x) / 3,
            y: (outer[0].y + outer[1].y + outer[2].y) / 3,
        };

        for (let edgeIndex = 0; edgeIndex < board.outer.edges.length; edgeIndex += 1) {
            const edge = board.outer.edges[edgeIndex];
            const a = outer[edge[0]];
            const b = outer[edge[1]];
            const firstColour = COLOUR_HEX[board.cornerColors[edge[0]]];
            const secondColour = COLOUR_HEX[board.cornerColors[edge[1]]];
            const gradientId = 'edge-gradient-' + edgeIndex;
            const gradient = svgElement('linearGradient', {
                id: gradientId,
                gradientUnits: 'userSpaceOnUse',
                x1: a.x,
                y1: a.y,
                x2: b.x,
                y2: b.y,
            });
            for (const [offset, colour] of [
                [0, firstColour],
                [0.44, firstColour],
                [0.56, secondColour],
                [1, secondColour],
            ]) {
                gradient.appendChild(
                    svgElement('stop', {
                        offset,
                        'stop-color': colour,
                        'stop-opacity': 0.92,
                    }),
                );
            }
            defs.appendChild(gradient);

            edgeGroup.appendChild(
                svgElement('line', {
                    x1: a.x,
                    y1: a.y,
                    x2: b.x,
                    y2: b.y,
                    class: 'edge-band',
                    stroke: 'url(#' + gradientId + ')',
                }),
            );

            const midpoint = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
            const outward = { x: midpoint.x - centroid.x, y: midpoint.y - centroid.y };
            const length = Math.hypot(outward.x, outward.y) || 1;
            const edgeAngle = (Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI;
            const uprightAngle =
                edgeAngle > 90 ? edgeAngle - 180 : edgeAngle < -90 ? edgeAngle + 180 : edgeAngle;
            const labelPosition = {
                x: midpoint.x + (outward.x / length) * 76,
                y: midpoint.y + (outward.y / length) * 76,
            };
            const label = svgElement('text', {
                x: labelPosition.x,
                y: labelPosition.y,
                transform:
                    'rotate(' + uprightAngle + ' ' + labelPosition.x + ' ' + labelPosition.y + ')',
                class: 'edge-label',
            });
            label.textContent = gameText('edge.label', {
                first: colourName(board.cornerColors[edge[0]]),
                second: colourName(board.cornerColors[edge[1]]),
            });
            edgeGroup.appendChild(label);
        }

        elements.svg.appendChild(defs);
        elements.svg.appendChild(edgeGroup);
        elements.svg.appendChild(triangleGroup);
        elements.svg.appendChild(vertexGroup);

        const triangles = [];
        for (const triangle of board.triangles) {
            const points = triangle.vertices
                .map((id) => vertices[id].x + ',' + vertices[id].y)
                .join(' ');
            const polygon = svgElement('polygon', {
                points,
                class: 'triangle',
                'data-triangle': triangle.id,
            });
            triangles.push(polygon);
            triangleGroup.appendChild(polygon);
        }

        const vertexElements = [];
        for (const vertex of vertices) {
            const group = svgElement('g', {
                class: 'vertex',
                'data-vertex': vertex.id,
                role: 'button',
                tabindex: '0',
            });
            const focusRing = svgElement('circle', {
                cx: vertex.x,
                cy: vertex.y,
                r: config.dot + 12,
                class: 'vertex-focus-ring',
            });
            const selectionRing = svgElement('circle', {
                cx: vertex.x,
                cy: vertex.y,
                r: config.dot + 7,
                class: 'vertex-selection-ring',
            });
            const hit = svgElement('circle', {
                cx: vertex.x,
                cy: vertex.y,
                r: config.hit,
                class: 'vertex-hit',
            });
            let fixedRing = null;
            if (vertex.kind === 'corner') {
                fixedRing = svgElement('circle', {
                    cx: vertex.x,
                    cy: vertex.y,
                    r: config.dot + 8,
                    class: 'vertex-fixed-ring',
                });
            }
            const dot = svgElement('circle', {
                cx: vertex.x,
                cy: vertex.y,
                r: config.dot,
                class: 'vertex-dot',
            });
            const label = svgElement('text', {
                x: vertex.x,
                y: vertex.y,
                class: 'vertex-label',
            });

            group.appendChild(hit);
            group.appendChild(focusRing);
            group.appendChild(selectionRing);
            if (fixedRing) {
                group.appendChild(fixedRing);
            }
            group.appendChild(dot);
            group.appendChild(label);

            group.addEventListener('keydown', (event) => handleVertexKeydown(event, vertex.id));

            vertexElements.push({ group, label, dot });
            vertexGroup.appendChild(group);
        }

        render = { svg: elements.svg, triangles, vertices: vertexElements };
        elements.svg.setAttribute('aria-label', gameText('board.aria'));
    }

    function vertexDescriptions(vertexId) {
        const vertex = board.vertices[vertexId];
        if (vertex.kind === 'corner') {
            return gameText('desc.corner', { colour: colourMid(vertex.fixedColor) });
        }
        if (vertex.kind === 'boundary') {
            const edge = board.outer.edges[vertex.edgeIndex];
            return gameText('desc.boundary', {
                n: vertexId + 1,
                first: colourMid(board.cornerColors[edge[0]]),
                second: colourMid(board.cornerColors[edge[1]]),
            });
        }
        return gameText('desc.interior', { n: vertexId + 1 });
    }

    function vertexAriaLabel(vertexId) {
        const colour = state.vertexColors[vertexId];
        const parts = [vertexDescriptions(vertexId)];
        parts.push(
            colour === null
                ? gameText('state.uncoloured')
                : gameText('state.coloured', { colour: colourMid(colour) }),
        );
        const legal = window.SpernerEngine.getLegalColours(state, vertexId);
        if (legal.length) {
            parts.push(gameText('state.legal', { colours: legal.map((id) => colourMid(id)).join(', ') }));
        }
        if (state.status !== 'playing') {
            parts.push(gameText('state.gameOver'));
        }
        return parts.join('. ');
    }

    function updateVertex(vertexId) {
        if (!render) {
            return;
        }
        const entry = render.vertices[vertexId];
        const vertex = board.vertices[vertexId];
        const colour = state.vertexColors[vertexId];
        const classes = ['vertex'];
        if (vertex.kind === 'boundary') {
            classes.push('is-boundary');
        } else if (vertex.kind === 'interior') {
            classes.push('is-interior');
        }
        if (colour !== null) {
            classes.push('is-coloured', 'is-' + window.SpernerEngine.getColour(colour).key);
        }
        if (vertex.kind === 'corner') {
            classes.push('is-fixed');
        }
        if (selectedVertex === vertexId) {
            classes.push('is-selected');
        }
        if (state.status !== 'playing' && colour === null) {
            classes.push('is-dimmed');
        }
        const waitingForComputer =
            mode === 'human-computer' && (aiThinking || state.currentPlayer !== humanPlayer);
        entry.group.setAttribute('class', classes.join(' '));
        entry.group.setAttribute('aria-label', vertexAriaLabel(vertexId));
        entry.group.setAttribute(
            'aria-disabled',
            state.status !== 'playing' || colour !== null || waitingForComputer ? 'true' : 'false',
        );
        entry.label.textContent = colour !== null && showLetters ? window.SpernerEngine.getColour(colour).letter : '';
    }

    function renderState() {
        if (!state || !render) {
            return;
        }
        const winning = new Set(state.winningTriangles);
        for (let id = 0; id < board.vertices.length; id += 1) {
            updateVertex(id);
        }
        for (let id = 0; id < render.triangles.length; id += 1) {
            render.triangles[id].classList.toggle('is-winning', winning.has(id));
        }
        updateStatus();
        updateControls();
    }

    function updateAll() {
        if (!state) {
            return;
        }
        renderState();
        updateSetupUI();
        updateBoardInfo();
    }

    function turnText() {
        if (!state) {
            return '';
        }
        if (state.status !== 'playing') {
            return gameText('turn.over');
        }
        if (mode === 'human-computer') {
            return state.currentPlayer === humanPlayer ? gameText('turn.you') : gameText('turn.computer');
        }
        return gameText('turn.player', { player: playerName(state.currentPlayer) });
    }

    function resultData() {
        if (!state || state.status !== 'finished') {
            return null;
        }
        if (state.draw) {
            return {
                title: gameText('result.draw.title'),
                text: gameText('result.draw.text'),
            };
        }

        const count = state.winningTriangles.length;
        const phrase = count === 1 ? gameText('phrase.one') : gameText('phrase.many', { count: count });

        if (mode === 'human-computer') {
            if (state.loser === humanPlayer) {
                return {
                    title: gameText('result.lose.title'),
                    text: gameText('result.lose.text', { phrase: phrase }),
                };
            }
            return {
                title: gameText('result.win.title'),
                text: gameText('result.win.text', { phrase: phrase }),
            };
        }

        const loser = playerName(state.loser);
        const winner = playerName(state.winner);
        return {
            title: gameText('result.pvp.title', { loser: loser }),
            text: gameText('result.pvp.text', { loser: loser, phrase: phrase, winner: winner }),
        };
    }

    function updateStatus() {
        if (!state) {
            return;
        }
        const finished = state.status !== 'playing';
        elements.turnText.textContent = turnText();
        elements.turnIndicator.classList.toggle('is-player-two', !finished && state.currentPlayer === 1);
        elements.turnIndicator.classList.toggle('is-thinking', aiThinking && !finished);
        elements.moveCounter.textContent = String(state.moveCount);
        elements.remainingCounter.textContent = String(window.SpernerEngine.getUncolouredCount(state));
        elements.thinkingIndicator.hidden = !(aiThinking && !finished);

        const result = resultData();
        if (result) {
            elements.resultBanner.hidden = false;
            if (elements.resultTitle.textContent !== result.title) {
                elements.resultTitle.textContent = result.title;
            }
            if (elements.resultText.textContent !== result.text) {
                elements.resultText.textContent = result.text;
            }
        } else {
            elements.resultBanner.hidden = true;
        }
    }

    function updateControls() {
        if (!state) {
            elements.undoButton.disabled = true;
            return;
        }
        elements.undoButton.disabled = !canUndo();
    }

    function canUndo() {
        if (!state || aiThinking) {
            return false;
        }
        if (mode === 'human-human') {
            return state.moveHistory.length > 0;
        }
        return state.moveHistory.some((move) => move.player === humanPlayer);
    }

    function updateBoardInfo() {
        if (!board) {
            return;
        }
        const metrics = board.metrics;
        elements.boardInfo.textContent = gameText('board.info', {
            size: gameText('size.' + board.size),
            vertices: metrics.vertexCount,
            triangles: metrics.triangleCount,
            angle: localNumber(metrics.minAngle, 1),
        });
    }

    function updateSetupUI() {
        const selectedMode = elements.modeSelect.value === 'human-human' ? 'human-human' : 'human-computer';
        const isHumanHuman = selectedMode === 'human-human';
        elements.difficultySelect.disabled = isHumanHuman;
        elements.orderSelect.options[0].textContent = gameText(isHumanHuman ? 'order.p1first' : 'order.first');
        elements.orderSelect.options[1].textContent = gameText(isHumanHuman ? 'order.p2first' : 'order.second');

        if (isHumanHuman) {
            elements.setupNote.textContent = gameText('setup.hh');
            return;
        }

        const hints = {
            random: 'hint.random',
            tactical: 'hint.tactical',
            strategic: 'hint.strategic',
        };
        elements.setupNote.textContent =
            gameText(hints[elements.difficultySelect.value] || hints.tactical) +
            ' ' +
            gameText('setup.tail');
    }

    function isHumanTurn() {
        return (
            state &&
            state.status === 'playing' &&
            !aiThinking &&
            (mode === 'human-human' || state.currentPlayer === humanPlayer)
        );
    }

    function activateVertex(vertexId) {
        if (!isHumanTurn()) {
            if (aiThinking) {
                announce(gameText('announce.thinking'));
            }
            return;
        }
        const legal = window.SpernerEngine.getLegalColours(state, vertexId);
        if (!legal.length) {
            announce(gameText('announce.alreadyColoured', { vertex: leadCase(vertexDescriptions(vertexId)) }));
            return;
        }
        if (selectedVertex === vertexId) {
            closePicker(true);
            return;
        }
        if (selectedVertex !== null) {
            updateVertex(selectedVertex);
        }
        selectedVertex = vertexId;
        updateVertex(vertexId);
        openPicker(vertexId);
    }

    function openPicker(vertexId) {
        const legal = window.SpernerEngine.getLegalColours(state, vertexId);
        if (!legal.length) {
            closePicker(false);
            return;
        }

        elements.colourOptions.replaceChildren();
        for (const colourId of legal) {
            const colour = window.SpernerEngine.getColour(colourId);
            const button = document.createElement('button');
            button.type = 'button';
            button.className = 'colour-option';
            button.dataset.colour = colour.key;
            button.setAttribute(
                'aria-label',
                gameText('aria.choose', { colour: colourMid(colourId), n: vertexId + 1 }),
            );

            const swatch = document.createElement('span');
            swatch.className = 'colour-swatch';
            swatch.setAttribute('aria-hidden', 'true');
            const label = document.createElement('span');
            label.textContent = colourName(colourId);

            button.append(swatch, label);
            button.addEventListener('click', () => chooseColour(colourId));
            elements.colourOptions.appendChild(button);
        }

        elements.colourPopoverTitle.textContent = gameText('picker.title', { n: vertexId + 1 });
        elements.colourPopover.hidden = false;
        positionPicker(vertexId);
        const first = elements.colourOptions.querySelector('button');
        if (first) {
            window.requestAnimationFrame(() => first.focus({ preventScroll: true }));
        }
    }

    function positionPicker(vertexId) {
        if (elements.colourPopover.hidden) {
            return;
        }
        const vertex = board.vertices[vertexId];
        const wrapRect = elements.boardWrap.getBoundingClientRect();
        const popoverWidth = elements.colourPopover.offsetWidth;
        const popoverHeight = elements.colourPopover.offsetHeight;
        if (!wrapRect.width || !wrapRect.height) {
            return;
        }

        let x = (vertex.x / 1000) * wrapRect.width;
        const y = (vertex.y / 920) * wrapRect.height;
        if (wrapRect.width <= popoverWidth + 16) {
            x = wrapRect.width / 2;
        } else {
            x = clamp(x, popoverWidth / 2 + 8, wrapRect.width - popoverWidth / 2 - 8);
        }
        const below = y < popoverHeight + 34;
        elements.colourPopover.style.left = x + 'px';
        elements.colourPopover.style.top = y + 'px';
        elements.colourPopover.style.transform = below
            ? 'translate(-50%, 24px)'
            : 'translate(-50%, calc(-100% - 22px))';
    }

    function closePicker(restoreFocus) {
        const previous = selectedVertex;
        selectedVertex = null;
        elements.colourPopover.hidden = true;
        elements.colourOptions.replaceChildren();
        if (previous !== null) {
            updateVertex(previous);
            if (restoreFocus && render && render.vertices[previous]) {
                render.vertices[previous].group.focus({ preventScroll: true });
            }
        }
    }

    function chooseColour(colourId) {
        if (selectedVertex === null || !state) {
            return;
        }
        const vertexId = selectedVertex;
        if (!window.SpernerEngine.isLegalMove(state, vertexId, colourId)) {
            announce(gameText('announce.illegal', { colour: colourName(colourId) }));
            return;
        }
        closePicker(false);
        performMove(vertexId, colourId, 'human');
    }

    function performMove(vertexId, colourId, source) {
        if (!state || state.status !== 'playing') {
            return false;
        }
        if (source === 'human' && !isHumanTurn()) {
            return false;
        }
        if (source === 'ai' && state.currentPlayer !== aiPlayer) {
            return false;
        }
        if (!window.SpernerEngine.isLegalMove(state, vertexId, colourId)) {
            return false;
        }

        const previousPlayer = state.currentPlayer;
        const result = window.SpernerEngine.applyMove(state, vertexId, colourId);
        updateAll();

        const moveParts = { vertex: vertexDescriptions(vertexId), colour: colourMid(colourId) };
        if (mode === 'human-human') {
            announce(gameText('move.player', { actor: playerName(previousPlayer), ...moveParts }));
        } else if (previousPlayer === humanPlayer) {
            announce(gameText('move.you', moveParts));
        } else {
            announce(gameText('move.computer', moveParts));
        }

        if (result.losing) {
            if (source === 'human') {
                window.requestAnimationFrame(() => elements.resultBanner.focus({ preventScroll: true }));
            }
        } else {
            if (source === 'human' && render && render.vertices[vertexId]) {
                render.vertices[vertexId].group.focus({ preventScroll: true });
            }
            maybeScheduleAI();
        }
        return true;
    }

    function undoLastMove() {
        if (!canUndo()) {
            return;
        }

        closePicker(false);
        if (mode === 'human-computer') {
            let steps = 0;
            while (state.moveHistory.length && steps < 2) {
                window.SpernerEngine.undoMove(state);
                steps += 1;
                if (state.status === 'playing' && state.currentPlayer === humanPlayer) {
                    break;
                }
            }
        } else {
            window.SpernerEngine.undoMove(state);
        }

        selectedVertex = null;
        updateAll();
        announce(gameText('announce.undone'));
        const last = state.moveHistory[state.moveHistory.length - 1];
        if (last && render && render.vertices[last.vertex]) {
            render.vertices[last.vertex].group.focus({ preventScroll: true });
        }
        maybeScheduleAI();
    }

    function maybeScheduleAI() {
        if (
            !state ||
            state.status !== 'playing' ||
            mode !== 'human-computer' ||
            state.currentPlayer !== aiPlayer ||
            aiThinking
        ) {
            return;
        }

        aiThinking = true;
        selectedVertex = null;
        if (elements.colourPopover && !elements.colourPopover.hidden) {
            closePicker(false);
        }
        renderState();

        const token = gameToken;
        const snapshot = window.SpernerEngine.cloneState(state);
        const level = difficulty;

        window.setTimeout(() => {
            if (token !== gameToken) {
                return;
            }
            if (
                !state ||
                state.status !== 'playing' ||
                mode !== 'human-computer' ||
                state.currentPlayer !== aiPlayer
            ) {
                aiThinking = false;
                updateAll();
                return;
            }

            chooseAiMove(snapshot, level, token)
                .then((move) => {
                    if (token !== gameToken) {
                        return;
                    }
                    if (
                        !state ||
                        state.status !== 'playing' ||
                        mode !== 'human-computer' ||
                        state.currentPlayer !== aiPlayer
                    ) {
                        aiThinking = false;
                        updateAll();
                        return;
                    }

                    aiThinking = false;
                    let chosen = move;
                    if (
                        !chosen ||
                        !window.SpernerEngine.isLegalMove(state, chosen.vertex, chosen.colour)
                    ) {
                        const legal = window.SpernerEngine.getLegalMoves(state);
                        chosen = legal.length ? legal[0] : null;
                    }
                    if (chosen) {
                        performMove(chosen.vertex, chosen.colour, 'ai');
                    } else {
                        updateAll();
                    }
                })
                .catch(() => {
                    if (token !== gameToken) {
                        return;
                    }
                    aiThinking = false;
                    const legal =
                        state &&
                        state.status === 'playing' &&
                        mode === 'human-computer' &&
                        state.currentPlayer === aiPlayer
                            ? window.SpernerEngine.getLegalMoves(state)
                            : [];
                    if (legal.length) {
                        performMove(legal[0].vertex, legal[0].colour, 'ai');
                    } else {
                        updateAll();
                    }
                });
        }, 160);
    }

    async function chooseAiMove(snapshot, level, token) {
        if (token !== gameToken) {
            return null;
        }
        if (level === 'strategic') {
            const activeWorker = getWorker();
            if (activeWorker) {
                const fromWorker = await requestWorkerMove(activeWorker, snapshot, level);
                if (token !== gameToken) {
                    return null;
                }
                if (fromWorker) {
                    return fromWorker;
                }
            }
        }

        await new Promise((resolve) => window.setTimeout(resolve, 24));
        if (token !== gameToken) {
            return null;
        }
        return window.SpernerAI.chooseMove(snapshot, { level });
    }

    function getWorker() {
        if (worker || workerBroken) {
            return worker;
        }
        try {
            worker = new Worker('ai-worker.js');
            worker.addEventListener('message', handleWorkerMessage);
            worker.addEventListener('error', handleWorkerError);
        } catch (error) {
            worker = null;
            workerBroken = true;
        }
        return worker;
    }

    function requestWorkerMove(activeWorker, snapshot, level) {
        return new Promise((resolve) => {
            const id = (workerRequestId += 1);
            const timer = window.setTimeout(() => {
                if (worker === activeWorker) {
                    discardWorker(activeWorker);
                } else {
                    workerPending.delete(id);
                    resolve(null);
                }
            }, 6000);
            workerPending.set(id, { resolve, timer });
            try {
                activeWorker.postMessage({
                    type: 'move',
                    id,
                    state: snapshot,
                    level,
                    timeLimit: window.SpernerAI.DEFAULT_TIME_LIMITS[snapshot.board.size] || 380,
                });
            } catch (error) {
                window.clearTimeout(timer);
                workerPending.delete(id);
                discardWorker(activeWorker);
                resolve(null);
            }
        });
    }

    function handleWorkerMessage(event) {
        const message = event.data || {};
        const pending = workerPending.get(message.id);
        if (!pending) {
            return;
        }
        window.clearTimeout(pending.timer);
        workerPending.delete(message.id);
        pending.resolve(message.move || null);
    }

    function handleWorkerError() {
        discardWorker(worker);
    }

    function discardWorker(activeWorker) {
        workerBroken = true;
        for (const pending of workerPending.values()) {
            window.clearTimeout(pending.timer);
            pending.resolve(null);
        }
        workerPending.clear();
        if (activeWorker) {
            activeWorker.terminate();
        }
        if (worker === activeWorker) {
            worker = null;
        }
    }

    function handleBoardClick(event) {
        if (!isHumanTurn()) {
            return;
        }

        const ctm = elements.svg.getScreenCTM();
        let point;
        if (ctm) {
            const svgPoint = elements.svg.createSVGPoint();
            svgPoint.x = event.clientX;
            svgPoint.y = event.clientY;
            point = svgPoint.matrixTransform(ctm.inverse());
        } else {
            const rect = elements.svg.getBoundingClientRect();
            point = {
                x: ((event.clientX - rect.left) / rect.width) * 1000,
                y: ((event.clientY - rect.top) / rect.height) * 920,
            };
        }

        let nearest = null;
        let nearestDistance = Infinity;
        for (const vertex of board.vertices) {
            const distance = Math.hypot(point.x - vertex.x, point.y - vertex.y);
            if (distance < nearestDistance) {
                nearestDistance = distance;
                nearest = vertex.id;
            }
        }

        if (nearest !== null && nearestDistance <= 62) {
            activateVertex(nearest);
        } else {
            closePicker(false);
        }
    }

    function handleVertexKeydown(event, vertexId) {
        if (event.key === 'Enter' || event.key === ' ' || event.key === 'Spacebar') {
            event.preventDefault();
            activateVertex(vertexId);
        }
    }

    function handleDocumentClick(event) {
        if (elements.colourPopover.hidden) {
            return;
        }
        if (!(event.target instanceof Element)) {
            return;
        }
        if (
            event.target.closest('#colour-popover') ||
            event.target.closest('.vertex') ||
            event.target.closest('#game-board')
        ) {
            return;
        }
        closePicker(false);
    }

    function handleDocumentKeydown(event) {
        const target = event.target;
        const isTextField =
            target instanceof Element && target.closest('input, select, textarea');

        if (event.key === 'Escape' && !elements.colourPopover.hidden) {
            event.preventDefault();
            closePicker(true);
            return;
        }
        if (isTextField || selectedVertex === null) {
            return;
        }
        if (event.ctrlKey || event.metaKey || event.altKey) {
            return;
        }

        const colourId = HOTKEYS[event.key.toLowerCase()];
        if (colourId === undefined) {
            return;
        }
        event.preventDefault();
        if (window.SpernerEngine.getLegalColours(state, selectedVertex).includes(colourId)) {
            chooseColour(colourId);
        } else {
            announce(gameText('announce.notAllowed', { colour: colourName(colourId) }));
        }
    }

    function handleResize() {
        if (!elements.colourPopover.hidden && selectedVertex !== null) {
            positionPicker(selectedVertex);
        }
    }

    function announce(message) {
        if (!elements.announcer) {
            return;
        }
        elements.announcer.textContent = '';
        if (announceTimer) {
            window.clearTimeout(announceTimer);
        }
        announceTimer = window.setTimeout(() => {
            elements.announcer.textContent = message;
        }, 30);
    }

    function bindEvents() {
        elements.modeSelect.addEventListener('change', () => {
            startNewGame();
        });
        elements.difficultySelect.addEventListener('change', updateSetupUI);
        elements.newGame.addEventListener('click', startNewGame);
        elements.newBoard.addEventListener('click', newRandomBoard);
        elements.resetBoard.addEventListener('click', resetSameBoard);
        elements.undoButton.addEventListener('click', undoLastMove);
        elements.showLetters.addEventListener('change', () => {
            showLetters = elements.showLetters.checked;
            renderState();
        });
        elements.colourCancel.addEventListener('click', () => closePicker(true));
        elements.svg.addEventListener('click', handleBoardClick);
        document.addEventListener('click', handleDocumentClick);
        document.addEventListener('keydown', handleDocumentKeydown);
        // Close the colour picker when keyboard focus leaves the board and the picker,
        // so the R/G/B shortcuts cannot recolour a vertex the player has moved away from.
        document.addEventListener('focusin', (event) => {
            if (selectedVertex === null || elements.colourPopover.hidden) {
                return;
            }
            const target = event.target;
            if (elements.boardWrap.contains(target) || elements.colourPopover.contains(target)) {
                return;
            }
            closePicker(false);
        });
        window.addEventListener('resize', handleResize);
        window.addEventListener('beforeunload', () => {
            if (worker) {
                worker.terminate();
            }
        });
    }

    function init() {
        elements = {
            svg: document.getElementById('game-board'),
            boardWrap: document.getElementById('board-wrap'),
            turnIndicator: document.getElementById('turn-indicator'),
            turnText: document.getElementById('turn-text'),
            moveCounter: document.getElementById('move-counter'),
            remainingCounter: document.getElementById('remaining-counter'),
            thinkingIndicator: document.getElementById('thinking-indicator'),
            colourPopover: document.getElementById('colour-popover'),
            colourPopoverTitle: document.getElementById('colour-popover-title'),
            colourOptions: document.getElementById('colour-options'),
            colourCancel: document.getElementById('colour-cancel'),
            resultBanner: document.getElementById('result-banner'),
            resultTitle: document.getElementById('result-title'),
            resultText: document.getElementById('result-text'),
            announcer: document.getElementById('game-announcer'),
            modeSelect: document.getElementById('mode-select'),
            difficultySelect: document.getElementById('difficulty-select'),
            sizeSelect: document.getElementById('size-select'),
            orderSelect: document.getElementById('order-select'),
            setupNote: document.getElementById('setup-note'),
            newGame: document.getElementById('new-game'),
            newBoard: document.getElementById('new-board'),
            resetBoard: document.getElementById('reset-board'),
            undoButton: document.getElementById('undo-button'),
            showLetters: document.getElementById('show-letters'),
            boardInfo: document.getElementById('board-info'),
        };

        if (!elements.svg || !elements.modeSelect) {
            return;
        }

        showLetters = elements.showLetters.checked;
        elements.resultBanner.tabIndex = -1;
        bindEvents();
        updateSetupUI();
        startNewGame();
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', init, { once: true });
    } else {
        init();
    }
})();
