'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Triangulation = require('./triangulation.js');
const Engine = require('./engine.js');
const Fog = require('./fog.js');
const AI = require('./ai.js');
const { LANGUAGES, ROWS } = require('./strings.js');

const results = [];

function test(name, fn) {
    try {
        fn();
        results.push({ name, ok: true });
    } catch (error) {
        results.push({ name, ok: false, error });
    }
}

function boardFor(size, seed) {
    return Triangulation.generateTriangulation({
        size,
        rng: Triangulation.mulberry32(seed),
    });
}

/** All triangles with three colours, found without the engine */
function rainbowsOf({ board, vertexColors }) {
    return board.triangles
        .filter(({ vertices }) => {
            const colours = vertices.map((id) => vertexColors[id]);
            return !colours.includes(null) && new Set(colours).size === 3;
        })
        .map(({ id }) => id);
}

function randomIndex(length, rng) {
    return Math.min(length - 1, Math.floor(rng() * length));
}

function randomState(board, rng) {
    return Engine.createGame(board, { startingPlayer: rng() < 0.5 ? 1 : 0 });
}

function playRandomToEnd(board, rng) {
    const state = randomState(board, rng);
    while (state.status === 'playing') {
        const moves = Engine.getLegalMoves(state);
        assert.ok(moves.length > 0, 'A playing position must have a legal move.');
        const move = moves[randomIndex(moves.length, rng)];
        Engine.applyMove(state, move.vertex, move.colour);
    }
    return state;
}

function playRandomMoves(board, rng, targetMoves) {
    const state = randomState(board, rng);
    let played = 0;
    while (state.status === 'playing' && played < targetMoves) {
        const moves = Engine.getLegalMoves(state);
        if (!moves.length) {
            break;
        }
        const move = moves[randomIndex(moves.length, rng)];
        Engine.applyMove(state, move.vertex, move.colour);
        played += 1;
    }
    return state;
}

function exactEndgameValue(state, memo, visits) {
    if (state.status === 'finished') {
        return state.winner === state.currentPlayer ? 1 : -1;
    }

    const key =
        state.vertexColors.map((colour) => (colour === null ? '-' : colour)).join('') +
        '|' +
        state.currentPlayer;
    visits.set(key, (visits.get(key) || 0) + 1);
    if (memo.has(key)) {
        return memo.get(key);
    }

    const legal = Engine.getLegalMoves(state);
    if (!legal.length) {
        return 0;
    }
    const safe = Engine.getSafeMoves(state);
    if (!safe.length) {
        memo.set(key, -1);
        return -1;
    }

    let best = -Infinity;
    for (const move of safe) {
        const next = Engine.cloneState(state);
        Engine.applyMove(next, move.vertex, move.colour);
        best = Math.max(best, -exactEndgameValue(next, memo, visits));
        if (best === 1) {
            break;
        }
    }
    memo.set(key, best);
    return best;
}

function exactMoveValue(state, move, memo, visits) {
    if (Engine.isLosingMove(state, move.vertex, move.colour)) {
        return -1;
    }
    const next = Engine.cloneState(state);
    Engine.applyMove(next, move.vertex, move.colour);
    return -exactEndgameValue(next, memo, visits);
}

const boards = [];
for (const seed of [1, 2, 3, 4, 5, 6]) {
    boards.push(boardFor('small', seed));
}
for (const seed of [1, 2, 3, 4]) {
    boards.push(boardFor('medium', seed));
}
for (const seed of [1, 2, 3]) {
    boards.push(boardFor('large', seed));
}

test('triangulations satisfy all structural invariants', () => {
    for (const board of boards) {
        const validation = Triangulation.validateTriangulation(board);
        assert.equal(validation.ok, true, validation.errors.join(' '));
        const preset = Triangulation.SIZE_PRESETS[board.size];
        assert.equal(board.vertices.length, preset.target);
        assert.equal(validation.stats.eulerCharacteristic, 1);
        assert.ok(validation.stats.minAngle >= preset.minAngle);
        assert.ok(validation.stats.minVertexDistance >= 22);
        assert.ok(Math.abs(validation.stats.area - validation.stats.outerArea) < 1e-3);
        assert.equal(board.metrics.eulerCharacteristic, 1);
        const boundaryVertexCount = board.vertices.filter((vertex) => vertex.kind !== 'interior').length;
        assert.equal(board.boundaryEdges.length, boundaryVertexCount);
        assert.equal(validation.stats.boundaryEdgeCount, boundaryVertexCount);
        assert.ok(board.triangles.length > 0);
    }
});

test('triangulation colours obey the fixed Sperner boundary conditions', () => {
    for (const board of boards) {
        assert.equal(new Set(board.cornerColors).size, 3);
        for (const vertex of board.vertices) {
            if (vertex.kind === 'corner') {
                assert.deepEqual(vertex.allowedColors, [vertex.fixedColor]);
            } else if (vertex.kind === 'boundary') {
                const edge = Triangulation.OUTER_TRIANGLE.edges[vertex.edgeIndex];
                assert.deepEqual(
                    vertex.allowedColors,
                    [board.cornerColors[edge[0]], board.cornerColors[edge[1]]].sort((a, b) => a - b),
                );
            } else {
                assert.deepEqual(vertex.allowedColors, [0, 1, 2]);
                assert.equal(vertex.fixedColor, null);
            }
        }
    }
});

test('seeded triangulations are deterministic', () => {
    for (const size of ['small', 'medium', 'large']) {
        const first = boardFor(size, 19);
        const second = boardFor(size, 19);
        assert.deepEqual(
            first.vertices.map((vertex) => [vertex.x, vertex.y, vertex.kind, vertex.allowedColors]),
            second.vertices.map((vertex) => [vertex.x, vertex.y, vertex.kind, vertex.allowedColors]),
        );
        assert.deepEqual(
            first.triangles.map((triangle) => triangle.vertices),
            second.triangles.map((triangle) => triangle.vertices),
        );
        assert.deepEqual(first.cornerColors, second.cornerColors);
    }
});

test('legal move enumeration matches allowable colours on empty vertices', () => {
    for (const board of boards.slice(0, 6)) {
        const state = Engine.createGame(board);
        const expected = board.vertices.reduce(
            (total, vertex) =>
                total + (state.vertexColors[vertex.id] === null ? vertex.allowedColors.length : 0),
            0,
        );
        const moves = Engine.getLegalMoves(state);
        assert.equal(moves.length, expected);
        for (const move of moves) {
            assert.equal(Engine.isLegalMove(state, move.vertex, move.colour), true);
            assert.ok(board.vertices[move.vertex].allowedColors.includes(move.colour));
        }
    }
});

test('rainbow detection is exact', () => {
    const board = boards[7];
    const triangle = board.triangles.find(({ vertices }) => vertices.every((id) => board.vertices[id].kind === 'interior'));
    const [first, second, third] = triangle.vertices;
    for (const [a, b, c] of [[0, 1, 2], [2, 1, 0], [0, 0, 1], [0, 1, 1], [0, 1, 0], [2, 2, 2], [0, null, 1], [null, null, 2]]) {
        const state = Engine.createGame(board);
        state.vertexColors[first] = a;
        state.vertexColors[second] = b;
        const isRainbow = a !== null && b !== null && new Set([a, b, c]).size === 3;
        assert.equal(Engine.completedRainbowTriangles(state, third, c).includes(triangle.id), isRainbow);
    }
});

test('completing a rainbow triangle ends the game and undo restores it', () => {
    const board = boardFor('medium', 7);
    const triangle = board.triangles.find((candidate) =>
        candidate.vertices.every((vertexId) => board.vertices[vertexId].kind === 'interior'),
    );
    assert.ok(triangle, 'Expected an all-interior triangle.');
    const state = Engine.createGame(board);
    const [first, second, third] = triangle.vertices;
    state.vertexColors[first] = 0;
    state.vertexColors[second] = 1;
    const player = state.currentPlayer;

    assert.equal(Engine.isLosingMove(state, third, 2), true);
    assert.deepEqual(Engine.completedRainbowTriangles(state, third, 2), [triangle.id]);
    Engine.applyMove(state, third, 2);

    assert.equal(state.status, 'finished');
    assert.equal(state.loser, player);
    assert.equal(state.winner, 1 - player);
    assert.deepEqual(state.winningTriangles, [triangle.id]);
    assert.equal(Engine.getLegalMoves(state).length, 0);
    assert.equal(AI.chooseMove(state, { level: 'random' }), null);
    assert.equal(AI.chooseMove(state, { level: 'tactical' }), null);
    assert.equal(AI.chooseMove(state, { level: 'strategic', timeLimit: 30 }), null);

    const undone = Engine.undoMove(state);
    assert.equal(undone.vertex, third);
    assert.equal(state.vertexColors[third], null);
    assert.equal(state.status, 'playing');
    assert.equal(state.currentPlayer, player);
    assert.equal(state.winningTriangles.length, 0);
});

test('undo restores a human first move that loses immediately', () => {
    const board = boards[7];
    const triangle = board.triangles.find((candidate) =>
        candidate.vertices.every((vertexId) => board.vertices[vertexId].kind === 'interior'),
    );
    assert.ok(triangle, 'Expected an all-interior triangle.');

    const state = Engine.createGame(board, { startingPlayer: 0 });
    const [first, second, losingVertex] = triangle.vertices;
    state.vertexColors[first] = 0;
    state.vertexColors[second] = 1;
    Engine.applyMove(state, losingVertex, 2);

    assert.equal(state.status, 'finished');
    assert.equal(state.loser, 0);
    assert.equal(state.moveHistory.length, 1);
    assert.equal(state.moveHistory.some((move) => move.player === 0), true);

    const undone = Engine.undoMove(state);
    assert.equal(undone.vertex, losingVertex);
    assert.equal(state.status, 'playing');
    assert.equal(state.currentPlayer, 0);
    assert.equal(state.vertexColors[losingVertex], null);
    assert.equal(state.moveHistory.length, 0);
    assert.equal(state.winner, null);
    assert.equal(state.loser, null);
});

test('random playouts finish in a loss, never with a full board and no loser', () => {
    for (let boardIndex = 0; boardIndex < boards.length; boardIndex += 1) {
        const board = boards[boardIndex];
        for (let gameIndex = 0; gameIndex < 18; gameIndex += 1) {
            const rng = Triangulation.mulberry32(boardIndex * 1000 + gameIndex + 1);
            const state = playRandomToEnd(board, rng);
            assert.equal(state.status, 'finished');
            assert.equal(state.winner, 1 - state.loser);
            assert.ok(state.winningTriangles.length > 0);
            assert.ok(state.winner === 0 || state.winner === 1);
            assert.equal(state.winner, 1 - state.loser);
            assert.ok(state.moveHistory.length > 0);
            const rainbows = rainbowsOf(state);
            assert.ok(rainbows.length > 0);
            for (const triangleId of state.winningTriangles) {
                assert.ok(rainbows.includes(triangleId));
            }
        }
    }
});

test('safe and losing move helpers are consistent and do not mutate state', () => {
    for (let boardIndex = 0; boardIndex < 6; boardIndex += 1) {
        const board = boards[boardIndex];
        for (let sample = 0; sample < 12; sample += 1) {
            const state = playRandomMoves(
                board,
                Triangulation.mulberry32(boardIndex * 100 + sample + 1),
                2 + sample,
            );
            if (state.status !== 'playing') {
                continue;
            }
            const before = state.vertexColors.slice();
            const legal = Engine.getLegalMoves(state);
            const safe = Engine.getSafeMoves(state);
            const losing = legal.filter((move) => Engine.isLosingMove(state, move.vertex, move.colour));
            assert.deepEqual(state.vertexColors, before);
            assert.equal(safe.length + losing.length, legal.length);
            for (const move of safe) {
                assert.equal(Engine.isLosingMove(state, move.vertex, move.colour), false);
            }
        }
    }
});

test('tactical and strategic AI never lose when a safe move exists', () => {
    for (let boardIndex = 0; boardIndex < 9; boardIndex += 1) {
        const board = boards[boardIndex];
        for (let sample = 0; sample < 14; sample += 1) {
            const seed = boardIndex * 300 + sample + 1;
            const state = playRandomMoves(board, Triangulation.mulberry32(seed), 2 + sample * 2);
            if (state.status !== 'playing') {
                continue;
            }
            const safe = Engine.getSafeMoves(state);
            const legal = Engine.getLegalMoves(state);
            assert.ok(legal.length > 0);

            const tactical = AI.chooseTacticalMove(state, {
                rng: Triangulation.mulberry32(seed + 11),
            });
            assert.ok(tactical);
            assert.equal(Engine.isLegalMove(state, tactical.vertex, tactical.colour), true);
            if (safe.length) {
                assert.equal(Engine.isLosingMove(state, tactical.vertex, tactical.colour), false);
            }

            const strategic = AI.chooseStrategicMove(state, {
                rng: Triangulation.mulberry32(seed + 23),
                timeLimit: 35,
            });
            assert.ok(strategic);
            assert.equal(Engine.isLegalMove(state, strategic.vertex, strategic.colour), true);
            if (safe.length) {
                assert.equal(Engine.isLosingMove(state, strategic.vertex, strategic.colour), false);
            }

            for (const level of ['tactical', 'strategic']) {
                const move = AI.chooseMove(state, {
                    level,
                    rng: Triangulation.mulberry32(seed + 37),
                    timeLimit: 35,
                });
                assert.ok(move);
                assert.equal(Engine.isLegalMove(state, move.vertex, move.colour), true);
                if (safe.length) {
                    assert.equal(Engine.isLosingMove(state, move.vertex, move.colour), false);
                }
            }
        }
    }
});

test('strategic AI respects a small time budget', () => {
    const state = playRandomMoves(boards[7], Triangulation.mulberry32(321), 6);
    assert.equal(state.status, 'playing');
    const started = Date.now();
    const move = AI.chooseStrategicMove(state, { timeLimit: 40, rng: Triangulation.mulberry32(1) });
    const elapsed = Date.now() - started;
    assert.ok(move);
    assert.ok(elapsed < 1500, 'Strategic search took ' + elapsed + ' ms.');
});

test('strategic AI finds a forced win across transpositions and avoids losing replies', () => {
    const board = boardFor('small', 9);
    const state = Engine.createGame(board);
    const rng = Triangulation.mulberry32(909);
    while (state.status === 'playing' && Engine.getUncolouredCount(state) > 5) {
        const safe = Engine.getSafeMoves(state);
        assert.ok(safe.length > 0);
        const move = safe[randomIndex(safe.length, rng)];
        Engine.applyMove(state, move.vertex, move.colour);
    }

    assert.equal(state.status, 'playing');
    assert.equal(Engine.getUncolouredCount(state), 5);
    const memo = new Map();
    const visits = new Map();
    const scores = Engine.getLegalMoves(state).map((move) => ({
        move,
        score: exactMoveValue(state, move, memo, visits),
    }));
    assert.ok(scores.some((entry) => entry.score === 1), 'Expected a forced winning move.');
    assert.ok(scores.some((entry) => entry.score === -1), 'Expected forced-loss traps.');
    assert.ok(
        [...visits.values()].some((count) => count > 1),
        'Expected move-order transpositions in the endgame search.',
    );

    const move = AI.chooseStrategicMove(state, {
        rng: Triangulation.mulberry32(13),
        maxDepth: 8,
        timeLimit: 1000,
    });
    const selected = scores.find((entry) => entry.move.vertex === move.vertex && entry.move.colour === move.colour);
    assert.ok(selected, 'Strategic AI must return a legal move.');
    assert.equal(selected.score, 1, 'Strategic AI should choose a forced win over forced-loss moves.');
});

test('AI returns a legal fallback when every legal move is losing', () => {
    let found = false;
    for (let seed = 1; seed <= 300 && !found; seed += 1) {
        const board = boardFor('small', seed);
        const rng = Triangulation.mulberry32(seed * 17);
        const state = Engine.createGame(board);
        while (state.status === 'playing') {
            const legal = Engine.getLegalMoves(state);
            const safe = Engine.getSafeMoves(state);
            if (legal.length > 0 && safe.length === 0) {
                found = true;
                const deterministicMove = AI.chooseStrategicMove(state, {
                    rng: () => 0.4,
                    timeLimit: 30,
                });
                const expectedMove = legal[Math.min(legal.length - 1, Math.floor(0.4 * legal.length))];
                assert.deepEqual(deterministicMove, expectedMove);
                for (const level of ['random', 'tactical', 'strategic']) {
                    const move = AI.chooseMove(state, {
                        level,
                        rng: Triangulation.mulberry32(4),
                        timeLimit: 30,
                    });
                    assert.ok(move);
                    assert.equal(Engine.isLegalMove(state, move.vertex, move.colour), true);
                }
                break;
            }
            const move = legal[randomIndex(legal.length, rng)];
            Engine.applyMove(state, move.vertex, move.colour);
        }
    }
    assert.equal(found, true, 'Expected to find a position with only losing moves.');
});

// --- Fog ---

const read = (name) => fs.readFileSync(path.join(__dirname, name), 'utf8');
const { HIDDEN } = Engine;

/** Every way to fill in the hidden colours of a view, found without any cleverness */
function everyGuess(view) {
    let all = [view.vertexColors];
    view.vertexColors.forEach((colour, id) => {
        if (colour === HIDDEN) {
            all = all.flatMap((colours) => view.board.vertices[id].allowedColors.map((option) => colours.with(id, option)));
        }
    });
    return all.filter((vertexColors) => rainbowsOf({ ...view, vertexColors }).length === 0);
}

/** Fogs of all kinds: the ready-made ones, the thickest one and one in between */
const FOGS = [
    { near: 0, far: 0.5 }, { near: 0, far: 1 }, { near: 0.5, far: 1 }, { near: 1, far: 1 }, { near: 0.2, far: 0.7 },
];

/** Positions in the middle of games without a mistake, each with what both players see */
function foggyPositions(count, seed, fogs = null) {
    const rng = Triangulation.mulberry32(seed);
    return Array.from({ length: count }, (_, index) => {
        const board = boards[index % boards.length];
        const state = randomState(board, rng);
        const moves = Math.floor(rng() * board.vertices.length);
        for (let safe = Engine.getSafeMoves(state); safe.length && state.moveHistory.length < moves; safe = Engine.getSafeMoves(state)) {
            const { vertex, colour } = safe[randomIndex(safe.length, rng)];
            Engine.applyMove(state, vertex, colour);
        }
        if (fogs) {
            state.fog = Fog.createFog(board, fogs[index % fogs.length], rng);
        }
        return { state, views: [0, 1].map((player) => Fog.view(state, player)), rng };
    });
}

test('in the fog, a player sees the corners, the own colours and those beside them, and no others', () => {
    let hidden = 0;
    for (const { state, views } of foggyPositions(200, 21)) {
        const { board } = state;
        const owner = new Map(state.moveHistory.map(({ vertex, player }) => [vertex, player]));
        const isJoined = (first, second) => board.edges.some(({ a, b }) => (a === first && b === second) || (a === second && b === first));
        for (const [player, view] of [...views, Fog.view(state, null)].entries()) {
            for (const { id, kind } of board.vertices) {
                const isSeen = kind === 'corner' || [...owner].some(([other, by]) => by === player && (other === id || isJoined(other, id)));
                const colour = state.vertexColors[id];
                assert.equal(view.vertexColors[id], colour === null || isSeen ? colour : HIDDEN);
                hidden += view.vertexColors[id] === HIDDEN ? 1 : 0;
            }
            for (const move of view.moveHistory) {
                assert.equal(move.colour, view.vertexColors[move.vertex]);
            }
            // A triangle with an own vertex hides nothing, as the pages say.
            for (const { vertices } of board.triangles) {
                assert.ok(!vertices.some((id) => owner.get(id) === player) || !vertices.some((id) => view.vertexColors[id] === HIDDEN));
            }
            // The fog hides no rule: the same moves are allowed as without it.
            assert.deepEqual(Engine.getLegalMoves(view), Engine.getLegalMoves(state));
            assert.equal(Engine.getUncolouredCount(view), Engine.getUncolouredCount(state));
        }
    }
    assert.ok(hidden > 500, hidden + ' hidden colours');
});

test('the fog of dark chess is the one without clouds beside the own vertices and with all clouds farther away', () => {
    for (const { state, views, rng } of foggyPositions(100, 31)) {
        const fog = Fog.createFog(state.board, Fog.CLASSIC, rng);
        assert.deepEqual([0, 1].map((player) => Fog.view({ ...state, fog }, player)), views);
    }
});

test('clouds are as likely as the two sliders say, for both players alike and whatever is under them', () => {
    const rng = Triangulation.mulberry32(32);
    for (const fog of FOGS) {
        // [clouds, vertices] for each kind of place, player and hidden value
        const found = new Map();
        for (let game = 0; game < 400; game += 1) {
            const board = boards[game % boards.length];
            const state = { ...randomState(board, rng), fog: Fog.createFog(board, fog, rng) };
            const moves = Math.floor(rng() * board.vertices.length);
            for (let safe = Engine.getSafeMoves(state); safe.length && state.moveHistory.length < moves; safe = Engine.getSafeMoves(state)) {
                const { vertex, colour } = safe[randomIndex(safe.length, rng)];
                Engine.applyMove(state, vertex, colour);
            }
            for (const player of [0, 1]) {
                const own = new Set(state.moveHistory.filter((move) => move.player === player).map(({ vertex }) => vertex));
                const seen = Fog.view(state, player).vertexColors;
                for (const { id, kind } of board.vertices) {
                    const value = state.vertexColors[id];
                    if (value === null || kind === 'corner' || own.has(id)) {
                        assert.equal(seen[id], value);
                        continue;
                    }
                    const isNear = state.board.edges.some(({ a, b }) => (a === id && own.has(b)) || (b === id && own.has(a)));
                    for (const key of [[isNear], [isNear, 'player', player], [isNear, 'value', value]].map(String)) {
                        const count = found.get(key) ?? [0, 0];
                        found.set(key, [count[0] + (seen[id] === HIDDEN ? 1 : 0), count[1] + 1]);
                    }
                }
            }
        }
        assert.equal(found.size, 12);
        for (const [key, [clouds, all]] of found) {
            const chance = key.startsWith('true') ? fog.near : fog.far;
            assert.ok(all > 100, key + ': ' + all);
            // Five standard deviations; without any chance, exactly none or all.
            assert.ok(Math.abs(clouds / all - chance) <= 5 * Math.sqrt((chance * (1 - chance)) / all), [key, chance, clouds, all].join(' '));
        }
    }
});

test('a cloud is never likelier beside an own vertex than farther away', () => {
    const { near, far, draws } = Fog.createFog(boards[0], { near: 0.9, far: 0.3 }, Triangulation.mulberry32(33));
    assert.deepEqual([near, far], [0.3, 0.3]);
    assert.deepEqual(draws.map((row) => row.length), [boards[0].vertices.length, boards[0].vertices.length]);
});

test('the marks are the own vertices that the other player sees as clouds, and nobody else learns of them', () => {
    let marks = 0;
    for (const { state, views, rng } of foggyPositions(200, 34, FOGS)) {
        for (const player of [0, 1]) {
            const own = state.moveHistory.filter((move) => move.player === player).map(({ vertex }) => vertex);
            const secrets = Fog.secrets(state, player);
            assert.deepEqual(secrets, own.filter((id) => views[1 - player].vertexColors[id] === HIDDEN));
            marks += secrets.length;
            // With other clouds for the other player, the marks change, but not what this player gets as a view.
            const draws = state.fog.draws.map((row, index) => (index === player ? row : row.map(() => rng())));
            const view = Fog.view({ ...state, fog: { ...state.fog, draws } }, player);
            assert.deepEqual(view, views[player]);
            assert.ok(!('fog' in view));
        }
    }
    assert.ok(marks > 300, marks + ' marks');
});

test('what a player has seen never goes back into the fog', () => {
    for (const [index, board] of boards.entries()) {
        const rng = Triangulation.mulberry32(index + 40);
        const state = Engine.createGame(board);
        state.fog = Fog.createFog(board, FOGS[index % FOGS.length], rng);
        let before = [0, 1].map((player) => Fog.sight(state, player));
        for (let safe = Engine.getSafeMoves(state); safe.length; safe = Engine.getSafeMoves(state)) {
            const { vertex, colour } = safe[randomIndex(safe.length, rng)];
            Engine.applyMove(state, vertex, colour);
            const after = [0, 1].map((player) => Fog.sight(state, player));
            after.forEach((sight, player) => assert.ok(before[player].every((seen, id) => !seen || sight[id])));
            before = after;
        }
    }
});

test('the risk of a colour is the share of all ways to fill in the hidden colours in which it loses', () => {
    let between = 0;
    for (const { state, views } of foggyPositions(300, 22, FOGS)) {
        // What both players see hides the most, so it is the hardest to fill in.
        for (const view of [...views, Fog.view(state, null)]) {
            if (view.vertexColors.filter((colour) => colour === HIDDEN).length > 5) {
                continue;
            }
            const all = everyGuess(view);
            assert.equal(Fog.count(view), all.length);
            assert.ok(all.some((colours) => colours.every((colour, id) => colour === state.vertexColors[id])));
            for (const { vertex, colour } of Engine.getLegalMoves(view)) {
                const loses = all.filter((colours) => rainbowsOf({ ...view, vertexColors: colours.with(vertex, colour) }).length > 0).length;
                const risk = Fog.risk(view, vertex, colour);
                assert.ok(Math.abs(risk - loses / all.length) < 1e-12);
                assert.deepEqual([risk === 0, risk === 1], [loses === 0, loses === all.length]);
                between += loses > 0 && loses < all.length ? 1 : 0;
            }
        }
    }
    assert.ok(between > 500, between + ' risks between 0 and 1');
});

test('the boards that a player imagines agree with the view, are all different, and are drawn evenly', () => {
    const rng = Triangulation.mulberry32(5);
    // What both players see is a harder case than any view in a game, and with too many hidden colours it takes too long.
    const views = foggyPositions(150, 23, FOGS)
        .flatMap((position) => [...position.views, Fog.view(position.state, null)])
        .filter(({ vertexColors }) => vertexColors.filter((colour) => colour === HIDDEN).length <= 8);
    assert.ok(views.length > 300, views.length + ' views');
    for (const view of views) {
        const guesses = Fog.guesses(view, 10, rng);
        assert.equal(new Set(guesses.map(({ vertexColors }) => vertexColors.join())).size, Math.min(10, Fog.count(view)));
        for (const { vertexColors } of guesses) {
            assert.ok(vertexColors.every((colour, id) => colour !== HIDDEN && (view.vertexColors[id] === HIDDEN || colour === view.vertexColors[id])));
            assert.deepEqual(rainbowsOf({ ...view, vertexColors }), []);
        }
    }
    const view = views.find((option) => Fog.count(option) >= 10 && Fog.count(option) <= 30);
    const found = new Map(everyGuess(view).map((colours) => [String(colours), 0]));
    for (let i = 0; i < 200 * found.size; i += 1) {
        const colours = String(Fog.guesses(view, 1, rng)[0].vertexColors);
        assert.ok(found.has(colours));
        found.set(colours, found.get(colours) + 1);
    }
    const freedom = found.size - 1;
    const chiSquare = [...found.values()].reduce((sum, n) => sum + (n - 200) ** 2 / 200, 0);
    assert.ok(chiSquare < freedom + 5 * Math.sqrt(2 * freedom), 'chi-square ' + chiSquare);
});

test('in the fog, the computer decides the same whatever the hidden colours are', () => {
    let changed = 0;
    for (const { state, views, rng } of foggyPositions(200, 24, FOGS)) {
        for (const { vertexColors } of Fog.guesses(views[1], 3, rng)) {
            const moveHistory = state.moveHistory.map((move) => ({ ...move, colour: vertexColors[move.vertex] }));
            const view = Fog.view({ ...state, vertexColors, moveHistory }, 1);
            assert.deepEqual(view, views[1]);
            changed += String(vertexColors) !== String(state.vertexColors) ? 1 : 0;
            for (const level of ['random', 'tactical']) {
                const move = (position) => AI.chooseMove(position, { level, isFoggy: true, rng: Triangulation.mulberry32(1) });
                assert.deepEqual(move(view), move(views[1]));
            }
        }
    }
    assert.ok(changed > 50, changed + ' positions with other hidden colours');
    // The page gives the computer the view of its player.
    assert.match(read('ui.js'), /const question = isFoggy \? Fog\.view\(state, 1 - visitor\) : Engine\.cloneState\(state\);/);
});

test('in the fog, the tactical opponent takes the least risk, and the strategic one never a sure loss if there is another move', () => {
    for (const { views, rng } of foggyPositions(100, 25, FOGS)) {
        for (const view of views) {
            const least = Math.min(...Engine.getLegalMoves(view).map(({ vertex, colour }) => Fog.risk(view, vertex, colour)));
            const tactical = AI.chooseMove(view, { level: 'tactical', isFoggy: true, rng });
            assert.equal(Fog.risk(view, tactical.vertex, tactical.colour), least);
            const strategic = AI.chooseMove(view, { level: 'strategic', isFoggy: true, rng, timeLimit: 10 });
            assert.ok(Engine.isLegalMove(view, strategic.vertex, strategic.colour));
            assert.ok(least === 1 || Fog.risk(view, strategic.vertex, strategic.colour) < 1);
        }
    }
});

test('in the fog, the tactical and the strategic opponent are far stronger than the novice', () => {
    const rng = Triangulation.mulberry32(26);
    for (const level of ['tactical', 'strategic']) {
        let won = 0;
        for (let game = 0; game < 50; game += 1) {
            const state = Engine.createGame(boardFor('small', 500 + game), { startingPlayer: game % 2 });
            while (state.status === 'playing') {
                const player = state.currentPlayer;
                const move = AI.chooseMove(Fog.view(state, player), { level: player === 0 ? level : 'random', isFoggy: true, rng, timeLimit: 20 });
                Engine.applyMove(state, move.vertex, move.colour);
            }
            won += state.winner === 0 ? 1 : 0;
        }
        // They win about 95 in 100, so fewer than 40 in 50 is no bad luck.
        assert.ok(won >= 40, level + ' won ' + won + ' of 50 games');
    }
});

// --- Words and pages ---

test('every text of the program exists in every language, with the same places for values', () => {
    const places = (text) => (text.match(/\{\w+\}/g) || []).sort();
    for (const [key, row] of Object.entries(ROWS)) {
        assert.equal(row.length, LANGUAGES.length, key);
        for (const text of row) {
            assert.ok(text.length > 0, key);
            assert.deepEqual(places(text), places(row[0]), key);
        }
    }
    for (const [, key] of read('ui.js').matchAll(/say\('([a-z0-9]+(?:\.\w+)+)'/gi)) {
        assert.ok(key in ROWS, key);
    }
});

test('the ready-made fogs of the program are those that the pages explain, and the sliders can show them', () => {
    const chances = [...read('ui.js').match(/const FOGS = \{(.+)\};/)[1].matchAll(/(\w+): \[(\d+), (\d+)\]/g)];
    assert.deepEqual(chances.map(([, name]) => name), ['light', 'classic', 'dense']);
    const said = chances.flatMap(([, , near, far]) => [near, far]);
    for (const language of LANGUAGES) {
        const file = language === 'en-GB' ? 'index.html' : 'index.' + language.slice(0, 2) + '.html';
        const html = read(file);
        const paragraphs = html.split('<p>').map((text) => [...text.split('</p>')[0].matchAll(/(\d+)(?:&nbsp;)?%/g)].map((match) => match[1]));
        assert.equal(paragraphs.filter((percents) => percents.join() === said.join()).length, 1, file);
        const options = [...html.match(/<select id="fog-select">([^]*?)<\/select>/)[1].matchAll(/value="(\w+)"/g)].map((match) => match[1]);
        assert.deepEqual(options, ['off', 'light', 'classic', 'dense', 'own'], file);
        assert.equal(html.split('min="0" max="100" step="5"').length - 1, 2, file);
    }
    assert.ok(said.every((percent) => percent % 5 === 0));
});

test('every page has all that the program looks for', () => {
    const ids = read('ui.js').match(/for \(const id of \[([^\]]+)\]/)[1].match(/[\w-]+/g);
    assert.ok(ids.length > 30);
    for (const language of LANGUAGES) {
        const file = language === 'en-GB' ? 'index.html' : 'index.' + language.slice(0, 2) + '.html';
        const html = read(file);
        for (const id of ids) {
            assert.equal(html.split(' id="' + id + '"').length - 1, 1, file + ': ' + id);
        }
        const scripts = [...html.matchAll(/<script src="(\w+)\.js/g)].map((match) => match[1]);
        assert.deepEqual(scripts, ['strings', 'triangulation', 'engine', 'fog', 'ai', 'sound', 'ui'], file);
    }
});

const failures = results.filter((result) => !result.ok);
for (const result of results) {
    if (result.ok) {
        console.log('ok - ' + result.name);
    } else {
        console.error('not ok - ' + result.name);
        console.error('  ' + result.error.message);
    }
}

console.log(
    '\n' + (results.length - failures.length) + '/' + results.length + ' verification checks passed.',
);

if (failures.length) {
    process.exitCode = 1;
}
