'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const Triangulation = require('./triangulation.js');
const Engine = require('./engine.js');
const AI = require('./ai.js');
const uiSource = fs.readFileSync(require.resolve('./ui.js'), 'utf8');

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
        return state.draw ? 0 : state.winner === state.currentPlayer ? 1 : -1;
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
            assert.equal(Engine.isColourAllowed(board, move.vertex, move.colour), true);
        }
    }
});

test('rainbow detection is exact', () => {
    assert.equal(Engine.isRainbowTriangle([0, 1, 2]), true);
    assert.equal(Engine.isRainbowTriangle([2, 1, 0]), true);
    assert.equal(Engine.isRainbowTriangle([0, 0, 1]), false);
    assert.equal(Engine.isRainbowTriangle([0, 1, null]), false);
    assert.equal(Engine.isRainbowTriangle([0, 1]), false);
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
    const outcome = Engine.applyMove(state, third, 2);

    assert.equal(outcome.losing, true);
    assert.equal(state.status, 'finished');
    assert.equal(state.loser, player);
    assert.equal(state.winner, 1 - player);
    assert.deepEqual(state.winningTriangles, [triangle.id]);
    assert.equal(state.draw, false);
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

    assert.match(
        uiSource,
        /function canUndo\(\) \{[\s\S]*?if \(mode === 'human-human'\) \{\s*return state\.moveHistory\.length > 0;\s*\}\s*return state\.moveHistory\.some\(\(move\) => move\.player === humanPlayer\);\s*\}/,
    );
    assert.match(uiSource, /elements\.undoButton\.disabled = !canUndo\(\);/);
    assert.match(uiSource, /function undoLastMove\(\) \{\s*if \(!canUndo\(\)\) \{/);
});

test('random playouts finish in a loss, never a draw', () => {
    for (let boardIndex = 0; boardIndex < boards.length; boardIndex += 1) {
        const board = boards[boardIndex];
        for (let gameIndex = 0; gameIndex < 18; gameIndex += 1) {
            const rng = Triangulation.mulberry32(boardIndex * 1000 + gameIndex + 1);
            const state = playRandomToEnd(board, rng);
            assert.equal(state.status, 'finished');
            assert.equal(state.draw, false);
            assert.ok(state.winningTriangles.length > 0);
            assert.ok(state.winner === 0 || state.winner === 1);
            assert.equal(state.winner, 1 - state.loser);
            assert.ok(state.moveCount > 0);
            const rainbows = Engine.getRainbowTriangles(state);
            assert.ok(rainbows.length > 0);
            for (const triangleId of state.winningTriangles) {
                assert.ok(rainbows.includes(triangleId));
            }
        }
    }
});

test('reset clears all moves and restores fixed corner colours', () => {
    const board = boards[0];
    const state = Engine.createGame(board, { startingPlayer: 1 });
    for (let index = 0; index < 4 && state.status === 'playing'; index += 1) {
        const moves = Engine.getLegalMoves(state);
        const move = moves[randomIndex(moves.length, Triangulation.mulberry32(index + 40))];
        Engine.applyMove(state, move.vertex, move.colour);
    }
    Engine.resetGame(state, 0);
    assert.equal(state.status, 'playing');
    assert.equal(state.currentPlayer, 0);
    assert.equal(state.moveCount, 0);
    assert.equal(state.moveHistory.length, 0);
    assert.equal(state.winner, null);
    assert.equal(state.draw, false);
    for (const vertex of board.vertices) {
        assert.equal(state.vertexColors[vertex.id], vertex.fixedColor);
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
            const losing = Engine.getLosingMoves(state);
            assert.deepEqual(state.vertexColors, before);
            assert.equal(safe.length + losing.length, legal.length);
            for (const move of safe) {
                assert.equal(Engine.isLosingMove(state, move.vertex, move.colour), false);
            }
            for (const move of losing) {
                assert.equal(Engine.isLosingMove(state, move.vertex, move.colour), true);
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
