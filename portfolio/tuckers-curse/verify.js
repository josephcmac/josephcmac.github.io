// Checks Tucker's Curse: node portfolio/tuckers-curse/verify.js
//
// With --balance [boards] it finds out instead, for that many random small boards, who wins with perfect play.
'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Triangulation = require('./triangulation.js');
const Engine = require('./engine.js');
const Fog = require('./fog.js');
const { Solver, safeLabels, bitOf, labelOf, now } = require('./solver.js');
const AI = require('./ai.js');
const { LANGUAGES, ROWS, translate } = require('./strings.js');

const { mulberry32 } = Triangulation;
const SIZES = Object.keys(Triangulation.SIZE_PRESETS);

function boardFor(size, seed) {
    return Triangulation.generateBoard(size, mulberry32(seed));
}

function pick(values, rng) {
    return values[Math.floor(rng() * values.length)];
}

/** A board that is small enough for a search without any cleverness */
function tinyBoard(pairs, interior, seed) {
    const boundary = Triangulation.boundaryPoints(pairs);
    const rng = mulberry32(seed);
    for (;;) {
        const inside = Array.from({ length: interior }, () => ({
            x: 200 + Math.floor(600 * rng()),
            y: 200 + Math.floor(600 * rng()),
        }));
        const points = boundary.concat(inside);
        const triangles = Triangulation.delaunayTriangles(points);
        if (
            Triangulation.isTriangulatedDisc(points, boundary.length, triangles) &&
            Triangulation.hasSymmetricBoundary(points, boundary.length, triangles)
        ) {
            return Triangulation.makeBoard('tiny', points, boundary.length, triangles);
        }
    }
}

/** Plays legal moves with equal chances, at most as many as asked for. */
function playRandomly(board, rng, moves = Infinity) {
    const state = Engine.createGame(board, rng() < 0.5 ? 1 : 0);
    while (state.status === 'playing' && state.history.length < moves) {
        const { vertex, label } = pick(Engine.getLegalMoves(state), rng);
        Engine.applyMove(state, vertex, label);
    }
    return state;
}

/** Plays safe moves with equal chances until that many vertices are left without a label, or no move is safe. */
function playSafely(board, rng, left) {
    const state = Engine.createGame(board, 0);
    for (;;) {
        const safe = Engine.getSafeMoves(state);
        if (!safe.length || Engine.getUnlabelledCount(state) <= left) {
            return state;
        }
        const { vertex, label } = pick(safe, rng);
        Engine.applyMove(state, vertex, label);
    }
}

/** A label for every vertex, with opposite labels on opposite boundary vertices */
function randomLabelling(board, rng) {
    const labels = board.vertices.map(() => pick(Engine.LABELS, rng));
    for (const { id, opposite } of board.vertices) {
        if (opposite !== null && opposite < id) {
            labels[id] = -labels[opposite];
        }
    }
    return labels;
}

/**
 * Looks through all labellings of a board for one without a complementary edge, and returns it or null. It leaves a
 * branch as soon as two neighbours are opposite. `obeysBoundaryRule` says whether opposite vertices must have opposite
 * labels. This search does not use the engine, the solver or the lemma.
 */
function findLabellingWithoutComplementaryEdge(board, obeysBoundaryRule) {
    const labels = board.vertices.map(() => 0);
    const allowed = (id) =>
        [1, -1, 2, -2].filter((label) => {
            const { neighbours, opposite } = board.vertices[id];
            return (
                neighbours.every((other) => labels[other] !== -label) &&
                !(obeysBoundaryRule && opposite !== null && labels[opposite] !== 0 && labels[opposite] !== -label)
            );
        });
    const search = () => {
        let vertex = -1;
        let choices = null;
        for (const { id } of board.vertices) {
            if (labels[id] === 0) {
                const options = allowed(id);
                if (choices === null || options.length < choices.length) {
                    vertex = id;
                    choices = options;
                }
            }
        }
        if (choices === null) {
            return true;
        }
        for (const label of choices) {
            labels[vertex] = label;
            if (search()) {
                return true;
            }
        }
        labels[vertex] = 0;
        return false;
    };
    return search() ? labels : null;
}

/** Does the player to move win? Tries every legal move, and knows nothing but the rules. */
function winsByBruteForce(state, memory) {
    const key = state.labels.join();
    if (!memory.has(key)) {
        const player = state.currentPlayer;
        const wins = Engine.getLegalMoves(state).some(({ vertex, label }) => {
            const next = Engine.applyMove(Engine.cloneState(state), vertex, label);
            return next.status === 'finished' ? next.winner === player : !winsByBruteForce(next, memory);
        });
        memory.set(key, wins);
    }
    return memory.get(key);
}

function hasLabels(labels, first, second) {
    return ({ a, b }) =>
        (labels[a] === first && labels[b] === second) || (labels[a] === second && labels[b] === first);
}

const tests = [];
function test(name, run) {
    tests.push({ name, run });
}

// --- Boards ---

const boards = SIZES.flatMap((size) => Array.from({ length: 25 }, (_, index) => boardFor(size, index + 1)));

test('boards are triangulated discs with a symmetric boundary', () => {
    for (const board of boards) {
        const { size, boundaryCount, vertices, edges, triangles } = board;
        const preset = Triangulation.SIZE_PRESETS[size];
        assert.equal(boundaryCount, 2 * preset.pairs);
        assert.equal(vertices.length, 2 * preset.pairs + preset.interior);
        assert.ok(vertices.every(({ x, y }) => Number.isInteger(x) && Number.isInteger(y)));

        // Independent of the certificate in the generator: Euler's formula, and the area in whole numbers
        assert.equal(vertices.length - edges.length + triangles.length, 1);
        const outline = vertices.slice(0, boundaryCount);
        const area = outline.reduce((sum, a, index) => {
            const b = outline[(index + 1) % boundaryCount];
            return sum + a.x * b.y - a.y * b.x;
        }, 0);
        const pieces = triangles.map((ids) => Triangulation.orientation(...ids.map((id) => vertices[id])));
        assert.ok(pieces.every((piece) => piece > 0));
        assert.equal(pieces.reduce((sum, piece) => sum + piece, 0), area);

        for (const { id, x, y, opposite, neighbours } of vertices) {
            assert.equal(opposite === null, id >= boundaryCount);
            if (opposite !== null) {
                assert.equal(vertices[opposite].opposite, id);
                assert.equal(x + vertices[opposite].x, 2 * Triangulation.CENTRE);
                assert.equal(y + vertices[opposite].y, 2 * Triangulation.CENTRE);
                assert.ok(!neighbours.includes(opposite));
            }
            assert.ok(neighbours.every((other) => vertices[other].neighbours.includes(id)));
        }
        assert.ok(Triangulation.leastClearance(vertices, triangles) >= preset.clearance);
    }
});

test('the certificate refuses damaged boards', () => {
    const { vertices, boundaryCount, triangles } = boards[30];
    const accepts = (changed) => Triangulation.isTriangulatedDisc(vertices, boundaryCount, changed);
    const [first, ...others] = triangles;
    assert.equal(accepts(triangles), true);
    assert.equal(accepts(others), false, 'a hole');
    assert.equal(accepts([...triangles, first]), false, 'a triangle twice');
    assert.equal(accepts([[first[0], first[2], first[1]], ...others]), false, 'a triangle that is turned over');

    const moved = vertices.map(({ x, y }, id) => ({ x: id === 0 ? x - 1 : x, y }));
    assert.equal(Triangulation.hasSymmetricBoundary(vertices, boundaryCount, triangles), true);
    assert.equal(Triangulation.hasSymmetricBoundary(moved, boundaryCount, triangles), false);
});

test('the certificate refuses triangles that overlap', () => {
    // Two triangles with a common side make a quadrilateral. If it is not convex, its other diagonal lies outside, and
    // the two triangles on that diagonal overlap. All their sides still fit together, but one of them is turned over.
    let refused = 0;
    for (let seed = 1; seed <= 10; seed += 1) {
        const { vertices, boundaryCount, triangles } = tinyBoard(3, 4, seed);
        for (const one of triangles) {
            for (const two of triangles) {
                const [p, ...more] = one.filter((id) => !two.includes(id));
                const [q] = two.filter((id) => !one.includes(id));
                if (one === two || more.length) {
                    continue;
                }
                // The common side in the direction of the first triangle
                const from = one[(one.indexOf(p) + 1) % 3];
                const to = one[(one.indexOf(p) + 2) % 3];
                const exchanged = [[p, from, q], [q, to, p]];
                const isConvex = exchanged.every(
                    (ids) => Triangulation.orientation(...ids.map((id) => vertices[id])) > 0,
                );
                const others = triangles.filter((triangle) => triangle !== one && triangle !== two);
                const accepted = Triangulation.isTriangulatedDisc(vertices, boundaryCount, [...others, ...exchanged]);
                assert.equal(accepted, isConvex);
                refused += accepted ? 0 : 1;
            }
        }
    }
    assert.ok(refused > 10, refused + ' refused');
});

test('the same seed gives the same board, and other seeds give other boards', () => {
    for (const size of SIZES) {
        assert.deepEqual(boardFor(size, 7), boardFor(size, 7));
        const shapes = new Set(Array.from({ length: 25 }, (_, seed) => JSON.stringify(boardFor(size, seed).edges)));
        assert.ok(shapes.size >= 24, size + ': ' + shapes.size + ' shapes');
    }
});

test('the arrow keys lead from every vertex to every other one', () => {
    for (const board of boards) {
        const steps = board.vertices.map(({ id }) =>
            [[1, 0], [-1, 0], [0, 1], [0, -1]]
                .map(([dx, dy]) => Triangulation.neighbourTowards(board, id, dx, dy))
                .filter((other) => other !== null),
        );
        for (const { id } of board.vertices) {
            const reached = new Set([id]);
            for (const vertex of reached) {
                steps[vertex].forEach((other) => reached.add(other));
            }
            assert.equal(reached.size, board.vertices.length, board.size + ' board, from vertex ' + id);
        }
    }
});

// --- Tucker's Lemma ---

test("no labelling avoids a complementary edge: a full search on small and medium boards", () => {
    for (const board of boards.filter(({ size }) => size !== 'large')) {
        assert.equal(findLabellingWithoutComplementaryEdge(board, true), null);
    }
});

test('without the boundary rule there are such labellings, so the search can find them', () => {
    for (const board of boards) {
        const labels = findLabellingWithoutComplementaryEdge(board, false);
        assert.ok(labels.every((label) => label !== 0));
        assert.ok(board.edges.every(({ a, b }) => labels[a] + labels[b] !== 0));
    }
});

test('the number of complementary edges on a full board is never zero, but it can be even', () => {
    for (const [index, board] of boards.entries()) {
        const rng = mulberry32(index + 300);
        const parities = new Set();
        for (let sample = 0; sample < 200; sample += 1) {
            const labels = randomLabelling(board, rng);
            const count = board.edges.filter(({ a, b }) => labels[a] + labels[b] === 0).length;
            assert.ok(count > 0);
            parities.add(count % 2);
        }
        assert.equal(parities.size, 2);
    }
});

test('the proof on the page holds step by step', () => {
    let checked = 0;
    for (const [index, board] of boards.entries()) {
        const rng = mulberry32(index + 500);
        const { boundaryCount, edges, triangles } = board;
        const isBoundary = ({ a, b }) => {
            const distance = Math.abs(a - b);
            return a < boundaryCount && b < boundaryCount && (distance === 1 || distance === boundaryCount - 1);
        };
        for (let sample = 0; sample < 400; sample += 1) {
            const labels = randomLabelling(board, rng);
            // Labels on the boundary that never jump to the opposite label: a walk on the ring +1, +2, -1, -2
            const ring = [1, 2, -1, -2];
            let place = Math.floor(4 * rng());
            const half = boundaryCount / 2;
            for (let id = 0; id < half; id += 1) {
                labels[id] = ring[place];
                labels[id + half] = -ring[place];
                place = (place + Math.floor(3 * rng()) + 3) % 4;
            }
            if (labels[half - 1] === -labels[half]) {
                continue;
            }
            checked += 1;

            const joins = hasLabels(labels, 1, -2);
            assert.equal(edges.filter((edge) => isBoundary(edge) && joins(edge)).length % 2, 1);
            const sides = ([a, b, c]) => [{ a, b }, { a: b, b: c }, { a: c, b: a }];
            const odd = triangles.filter((triangle) => sides(triangle).filter(joins).length % 2 === 1);
            assert.equal(odd.length % 2, 1);
            for (const triangle of odd) {
                assert.equal(sides(triangle).filter(joins).length, 1);
                assert.equal(sides(triangle).filter(({ a, b }) => labels[a] + labels[b] === 0).length, 1);
            }
        }
    }
    assert.ok(checked > 10000, checked + ' labellings');
});

// --- Rules ---

test('opposite boundary vertices must have opposite labels', () => {
    const board = boards[25];
    const state = Engine.createGame(board, 0);
    const interior = board.boundaryCount;
    assert.deepEqual(Engine.getLegalLabels(state, 0), [1, -1, 2, -2]);
    assert.deepEqual(Engine.getLegalLabels(state, interior), [1, -1, 2, -2]);
    assert.equal(Engine.reservedLabel(state, 0), 0);

    Engine.applyMove(state, 0, -2);
    const { opposite } = board.vertices[0];
    assert.equal(Engine.reservedLabel(state, opposite), 2);
    assert.deepEqual(Engine.getLegalLabels(state, opposite), [2]);
    assert.deepEqual(Engine.getLegalLabels(state, 0), []);
    assert.deepEqual(Engine.getLegalLabels(state, 1), [1, -1, 2, -2]);
    for (const [vertex, label] of [[0, 1], [opposite, -2], [opposite, 1], [interior, 0], [interior, 3], [99, 1]]) {
        assert.equal(Engine.isLegalMove(state, vertex, label), false);
        assert.throws(() => Engine.applyMove(state, vertex, label), /Illegal move/);
    }
});

test('a complementary edge ends the game, and undo takes the move back', () => {
    const board = boards[26];
    const vertex = board.boundaryCount;
    const [first, second] = board.vertices[vertex].neighbours;
    for (const label of Engine.LABELS) {
        const state = Engine.createGame(board, 1);
        state.labels[first] = -label;
        state.labels[second] = -label;
        const before = Engine.cloneState(state);
        assert.equal(Engine.isLosingMove(state, vertex, label), true);
        assert.equal(Engine.isLosingMove(state, vertex, -label), false);

        Engine.applyMove(state, vertex, label);
        assert.deepEqual([state.status, state.loser, state.winner], ['finished', 1, 0]);
        assert.equal(state.cursedEdges.length, 2);
        for (const id of state.cursedEdges) {
            const { a, b } = board.edges[id];
            assert.ok([a, b].includes(vertex) && (state.labels[a] + state.labels[b] === 0));
        }
        assert.deepEqual(Engine.getLegalMoves(state), []);
        assert.throws(() => Engine.applyMove(state, vertex, label), /Illegal move/);

        assert.deepEqual(Engine.undoMove(state), { vertex, label, player: 1 });
        assert.deepEqual(state, before);
    }
    assert.equal(Engine.undoMove(Engine.createGame(board, 0)), null);
});

test('every game ends with a loser', () => {
    for (const [index, board] of boards.entries()) {
        for (let game = 0; game < 30; game += 1) {
            const state = playRandomly(board, mulberry32(1000 * index + game));
            const last = state.history[state.history.length - 1];
            assert.equal(state.status, 'finished');
            assert.equal(state.loser, last.player);
            assert.equal(state.winner, 1 - last.player);
            assert.ok(state.cursedEdges.length > 0 && state.history.length <= board.vertices.length);
            // The move that ended the game completed all complementary edges, and there was none before it.
            const complementary = board.edges.filter(({ a, b }) => {
                return state.labels[a] !== 0 && state.labels[a] + state.labels[b] === 0;
            });
            assert.deepEqual(complementary.map((edge) => edge.id), state.cursedEdges);
        }
    }
});

test('a board filled by safe moves alone does not exist', () => {
    for (const [index, board] of boards.entries()) {
        for (let game = 0; game < 10; game += 1) {
            const state = playSafely(board, mulberry32(77 * index + game), 0);
            assert.ok(Engine.getUnlabelledCount(state) > 0);
            assert.ok(Engine.getLegalMoves(state).length > 0);
        }
    }
});

// --- Solver and opponents ---

test('the solver agrees with a search that knows only the rules', () => {
    let positions = 0;
    for (const [pairs, interior, seed] of [[2, 1, 1], [2, 2, 2], [2, 2, 3], [2, 3, 4], [3, 1, 5], [3, 1, 6]]) {
        const board = tinyBoard(pairs, interior, seed);
        const memory = new Map();
        winsByBruteForce(Engine.createGame(board, 0), memory);
        const solver = new Solver(board);
        for (const [key, wins] of memory) {
            const state = Engine.createGame(board, 0);
            state.labels = key.split(',').map(Number);
            assert.equal(solver.playerToMoveLoses(safeLabels(state)), !wins);
            positions += 1;
        }
    }
    assert.ok(positions > 3000, positions + ' positions');
});

test('the solver stops when its time is over, and can go on later', () => {
    for (const board of boards.slice(0, 4)) {
        const position = safeLabels(Engine.createGame(board, 0));
        const solver = new Solver(board);
        assert.equal(solver.playerToMoveLoses(position, now()), undefined);
        assert.ok(solver.known.size <= 1, 'looked at ' + solver.known.size + ' positions after the end of its time');

        let answer;
        for (let time = 1; answer === undefined; time *= 2) {
            answer = solver.playerToMoveLoses(position, now() + time);
        }
        assert.equal(answer, new Solver(board).playerToMoveLoses(position));
    }
});

test('label sets translate forth and back', () => {
    assert.deepEqual(Engine.LABELS.map(bitOf).sort((a, b) => a - b), [1, 2, 4, 8]);
    assert.ok(Engine.LABELS.every((label) => labelOf(bitOf(label)) === label));
});

test('no opponent but the novice loses while there is a safe move', () => {
    for (const [index, board] of boards.entries()) {
        for (const left of [2, 5, 9]) {
            const rng = mulberry32(index * 10 + left);
            const state = playSafely(board, rng, left);
            const safe = Engine.getSafeMoves(state);
            for (const level of AI.LEVELS) {
                const before = JSON.stringify(state);
                const { vertex, label } = AI.chooseMove(state, { level, rng, timeLimit: 20 });
                assert.equal(JSON.stringify(state), before, 'the opponent changed the position');
                assert.ok(Engine.isLegalMove(state, vertex, label));
                if (safe.length && level !== 'random') {
                    assert.equal(Engine.isLosingMove(state, vertex, label), false);
                }
            }
        }
    }
});

test('the strategic opponent wins every position that can be won, once it sees the end', () => {
    let won = 0;
    let lost = 0;
    for (const [index, board] of boards.entries()) {
        const rng = mulberry32(index + 900);
        const state = playSafely(board, rng, 9);
        if (!Engine.getSafeMoves(state).length) {
            continue;
        }
        const canWin = !new Solver(board).playerToMoveLoses(safeLabels(state));
        const { vertex, label } = AI.chooseStrategicMove(state, rng, 5000);
        const next = Engine.applyMove(Engine.cloneState(state), vertex, label);
        assert.equal(new Solver(board).playerToMoveLoses(safeLabels(next)), canWin);
        won += canWin ? 1 : 0;
        lost += canWin ? 0 : 1;
    }
    assert.ok(won > 10 && lost > 10, won + ' won and ' + lost + ' lost positions');
});

test('the strategic opponent keeps to its time', () => {
    const state = Engine.createGame(boards[boards.length - 1], 0);
    const start = Date.now();
    assert.ok(AI.chooseStrategicMove(state, mulberry32(1), 100));
    assert.ok(Date.now() - start < 1000, Date.now() - start + ' ms');
});

test('a finished game has no more moves for any opponent', () => {
    const state = playRandomly(boards[0], mulberry32(3));
    for (const level of AI.LEVELS) {
        assert.equal(AI.chooseMove(state, { level }), null);
    }
});

// --- Fog ---

/** Every way to fill in the hidden labels of a view, found without any cleverness */
function everyGuess(view) {
    const hidden = view.board.vertices.map(({ id }) => id).filter((id) => view.labels[id] === Engine.HIDDEN);
    const all = hidden.reduce((lists, id) => lists.flatMap((labels) =>
        Engine.LABELS.map((label) => labels.map((old, vertex) => (vertex === id ? label : old)))), [view.labels]);
    return all.filter((labels) => view.board.edges.every(({ a, b }) => labels[a] === 0 || labels[a] + labels[b] !== 0));
}

/** Fogs of all kinds: the ready-made ones, the thickest one and one in between */
const FOGS = [
    { near: 0, far: 0.5 }, { near: 0, far: 1 }, { near: 0.5, far: 1 }, { near: 1, far: 1 }, { near: 0.2, far: 0.7 },
];

/** Positions in the middle of games, each with what both players see */
function foggyPositions(count, seed, fogs = null) {
    const rng = mulberry32(seed);
    return Array.from({ length: count }, (_, index) => {
        const board = boards[index % boards.length];
        const state = playSafely(board, rng, Math.floor(rng() * board.vertices.length));
        if (fogs) {
            state.fog = Fog.createFog(board, fogs[index % fogs.length], rng);
        }
        return { state, views: [0, 1].map((player) => Fog.view(state, player)), rng };
    });
}

test('in the fog, a player sees the own labels, those beside them and those on the boundary, and no others', () => {
    let hidden = 0;
    for (const { state, views } of foggyPositions(200, 11)) {
        const owner = new Map(state.history.map(({ vertex, player }) => [vertex, player]));
        for (const [player, view] of [...views, Fog.view(state, null)].entries()) {
            for (const { id, opposite, neighbours } of state.board.vertices) {
                const isSeen = opposite !== null || owner.get(id) === player || neighbours.some((other) => owner.get(other) === player);
                const label = state.labels[id];
                assert.equal(view.labels[id], label === 0 || isSeen ? label : Engine.HIDDEN);
                hidden += view.labels[id] === Engine.HIDDEN ? 1 : 0;
            }
            for (const move of view.history) {
                assert.equal(move.label, view.labels[move.vertex]);
            }
            // The fog hides no rule: the same moves are allowed as without it, and they are known to both.
            assert.deepEqual(Engine.getLegalMoves(view), Engine.getLegalMoves(state));
        }
    }
    assert.ok(hidden > 500, hidden + ' hidden labels');
});

test('the fog of dark chess is the one without clouds beside the own vertices and with all clouds farther away', () => {
    for (const { state, views, rng } of foggyPositions(100, 31)) {
        const fog = Fog.createFog(state.board, Fog.CLASSIC, rng);
        assert.deepEqual([0, 1].map((player) => Fog.view({ ...state, fog }, player)), views);
    }
});

test('clouds are as likely as the two sliders say, for both players alike and whatever is under them', () => {
    const rng = mulberry32(32);
    for (const fog of FOGS) {
        // [clouds, vertices] for each kind of place, player and hidden value
        const found = new Map();
        for (let game = 0; game < 900; game += 1) {
            const board = boards[game % boards.length];
            const state = { ...Engine.createGame(board, 0), fog: Fog.createFog(board, fog, rng) };
            const moves = Math.floor(rng() * board.vertices.length);
            for (let safe = Engine.getSafeMoves(state); safe.length && state.history.length < moves; safe = Engine.getSafeMoves(state)) {
                const { vertex, label } = pick(safe, rng);
                Engine.applyMove(state, vertex, label);
            }
            for (const player of [0, 1]) {
                const own = new Set(state.history.filter((move) => move.player === player).map(({ vertex }) => vertex));
                const seen = Fog.view(state, player).labels;
                for (const { id, opposite } of board.vertices) {
                    const value = state.labels[id];
                    if (value === 0 || opposite !== null || own.has(id)) {
                        assert.equal(seen[id], value);
                        continue;
                    }
                    const isNear = state.board.edges.some(({ a, b }) => (a === id && own.has(b)) || (b === id && own.has(a)));
                    for (const key of [[isNear], [isNear, 'player', player], [isNear, 'value', value]].map(String)) {
                        const count = found.get(key) ?? [0, 0];
                        found.set(key, [count[0] + (seen[id] === Engine.HIDDEN ? 1 : 0), count[1] + 1]);
                    }
                }
            }
        }
        assert.equal(found.size, 14);
        for (const [key, [clouds, all]] of found) {
            const chance = key.startsWith('true') ? fog.near : fog.far;
            assert.ok(all > 100, key + ': ' + all);
            // Five standard deviations; without any chance, exactly none or all.
            assert.ok(Math.abs(clouds / all - chance) <= 5 * Math.sqrt((chance * (1 - chance)) / all), [key, chance, clouds, all].join(' '));
        }
    }
});

test('a cloud is never likelier beside an own vertex than farther away', () => {
    const { near, far, draws } = Fog.createFog(boards[0], { near: 0.9, far: 0.3 }, mulberry32(33));
    assert.deepEqual([near, far], [0.3, 0.3]);
    assert.deepEqual(draws.map((row) => row.length), [boards[0].vertices.length, boards[0].vertices.length]);
});

test('the marks are the own vertices that the other player sees as clouds, and nobody else learns of them', () => {
    let marks = 0;
    for (const { state, views, rng } of foggyPositions(200, 34, FOGS)) {
        for (const player of [0, 1]) {
            const own = state.history.filter((move) => move.player === player).map(({ vertex }) => vertex);
            const secrets = Fog.secrets(state, player);
            assert.deepEqual(secrets, own.filter((id) => views[1 - player].labels[id] === Engine.HIDDEN));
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
        const state = Engine.createGame(board, 0);
        const rng = mulberry32(index + 40);
        state.fog = Fog.createFog(board, FOGS[index % FOGS.length], rng);
        let before = [0, 1].map((player) => Fog.sight(state, player));
        for (let safe = Engine.getSafeMoves(state); safe.length; safe = Engine.getSafeMoves(state)) {
            const { vertex, label } = pick(safe, rng);
            Engine.applyMove(state, vertex, label);
            const after = [0, 1].map((player) => Fog.sight(state, player));
            after.forEach((sight, player) => assert.ok(before[player].every((seen, id) => !seen || sight[id])));
            before = after;
        }
    }
});

test('the risk of a label is the share of all ways to fill in the hidden labels in which it loses', () => {
    let compared = 0;
    let between = 0;
    for (const { state, views } of foggyPositions(300, 12, FOGS)) {
        for (const view of views) {
            if (view.labels.filter((label) => label === Engine.HIDDEN).length > 5) {
                continue;
            }
            const all = everyGuess(view);
            assert.equal(Fog.count(view.board, Fog.openQuestions(view)), all.length);
            assert.ok(all.some((labels) => labels.every((label, id) => label === state.labels[id])));
            for (const { vertex, label } of Engine.getLegalMoves(view)) {
                const loses = all.filter((labels) => Engine.isLosingMove({ ...view, labels }, vertex, label)).length;
                const risk = Fog.risk(view, vertex, label);
                assert.ok(Math.abs(risk - loses / all.length) < 1e-12);
                assert.deepEqual([risk === 0, risk === 1], [loses === 0, loses === all.length]);
                compared += 1;
                between += loses > 0 && loses < all.length ? 1 : 0;
            }
        }
    }
    assert.ok(between > 1000, between + ' of ' + compared + ' risks between 0 and 1');
});

test('the boards that a player imagines agree with the view, are all different, and are drawn evenly', () => {
    const rng = mulberry32(5);
    for (const { views } of foggyPositions(120, 13, FOGS)) {
        for (const view of views) {
            const guesses = Fog.guesses(view, 20, rng);
            const total = Fog.count(view.board, Fog.openQuestions(view));
            assert.equal(new Set(guesses.map(({ labels }) => labels.join())).size, Math.min(20, total));
            for (const { labels } of guesses) {
                assert.ok(labels.every((label, id) => label !== Engine.HIDDEN && (view.labels[id] === Engine.HIDDEN || label === view.labels[id])));
                assert.ok(view.board.edges.every(({ a, b }) => labels[a] === 0 || labels[a] + labels[b] !== 0));
            }
        }
    }
    const view = foggyPositions(200, 14).flatMap(({ views }) => views).find((option) => {
        const total = Fog.count(option.board, Fog.openQuestions(option));
        return total >= 10 && total <= 30;
    });
    const all = everyGuess(view).map(String);
    const found = new Map(all.map((labels) => [labels, 0]));
    for (let i = 0; i < 500 * all.length; i += 1) {
        const labels = String(Fog.guesses(view, 1, rng)[0].labels);
        found.set(labels, found.get(labels) + 1);
    }
    const chiSquare = [...found.values()].reduce((sum, n) => sum + (n - 500) ** 2 / 500, 0);
    assert.equal(found.size, all.length);
    assert.ok(chiSquare < all.length - 1 + 5 * Math.sqrt(2 * (all.length - 1)), 'chi-square ' + chiSquare);
});

test('in the fog, the computer decides the same whatever the hidden labels are', () => {
    let changed = 0;
    for (const { state, views, rng } of foggyPositions(200, 15, FOGS)) {
        const others = Fog.guesses(views[1], 3, rng);
        for (const { labels } of others) {
            const history = state.history.map((move) => ({ ...move, label: labels[move.vertex] }));
            const view = Fog.view({ ...state, labels, history }, 1);
            assert.deepEqual(view, views[1]);
            changed += String(labels) !== String(state.labels) ? 1 : 0;
            for (const level of ['random', 'tactical']) {
                const move = (position) => AI.chooseMove(position, { level, isFoggy: true, rng: mulberry32(1) });
                assert.deepEqual(move(view), move(views[1]));
            }
        }
    }
    assert.ok(changed > 50, changed + ' positions with other hidden labels');
    // The page gives the computer the view of its player.
    assert.match(read('ui.js'), /const question = isFoggy \? Fog\.view\(state, 1\) : Engine\.cloneState\(state\);/);
});

test('in the fog, the tactical opponent takes the least risk, and the strategic one never a sure loss if there is another move', () => {
    for (const { views, rng } of foggyPositions(120, 16, FOGS)) {
        for (const view of views) {
            const moves = Engine.getLegalMoves(view);
            if (!moves.length) {
                continue;
            }
            const least = Math.min(...moves.map(({ vertex, label }) => Fog.risk(view, vertex, label)));
            const { vertex, label } = AI.chooseMove(view, { level: 'tactical', isFoggy: true, rng });
            assert.equal(Fog.risk(view, vertex, label), least);
            const other = AI.chooseMove(view, { level: 'strategic', isFoggy: true, rng, timeLimit: 10 });
            assert.ok(Engine.isLegalMove(view, other.vertex, other.label));
            assert.ok(least === 1 || Fog.risk(view, other.vertex, other.label) < 1);
        }
    }
});

test('in the fog, the strategic opponent is stronger than the tactical one on small boards, and that one than the novice', () => {
    const rng = mulberry32(17);
    const share = (first, second, games) => {
        let won = 0;
        for (let game = 0; game < games; game += 1) {
            const state = Engine.createGame(boardFor('small', 500 + game), game % 2);
            while (state.status === 'playing') {
                const player = state.currentPlayer;
                const level = player === 0 ? first : second;
                const { vertex, label } = AI.chooseMove(Fog.view(state, player), { level, isFoggy: true, rng, timeLimit: 40 });
                Engine.applyMove(state, vertex, label);
            }
            won += state.winner === 0 ? 1 : 0;
        }
        return won / games;
    };
    assert.ok(share('tactical', 'random', 60) > 0.9);
    assert.ok(share('strategic', 'tactical', 60) > 0.65);
});

// --- Words and pages ---

const read = (...names) => fs.readFileSync(path.join(__dirname, ...names), 'utf8');
const pages = LANGUAGES.map((language) => {
    const file = language === 'en-GB' ? 'index.html' : 'index.' + language.slice(0, 2) + '.html';
    // The address of the English page is that of the folder.
    const address = 'https://josephcmac.github.io/portfolio/tuckers-curse/' + (file === 'index.html' ? '' : file);
    return { language, file, address, html: read(file), isRightToLeft: ['he-IL', 'ar'].includes(language) };
});

test('every text of the program exists in every language, with the same places for values', () => {
    const places = (text) => (text.match(/\{\w+\}/g) || []).sort();
    for (const [key, row] of Object.entries(ROWS)) {
        assert.equal(row.length, LANGUAGES.length, key);
        for (const text of row) {
            assert.ok(text.length > 0, key);
            assert.deepEqual(places(text), places(row[0]), key);
        }
    }
    // The program asks for these texts and no others: some by their whole key, and some by a key in two parts.
    const asked = new Set(read('ui.js').match(/'[a-z]+\.[a-z0-9]+'/g).map((quoted) => quoted.slice(1, -1)));
    ['win', 'lose', 'player'].forEach((kind) => asked.add(kind + '.title').add(kind + '.text'));
    ['you', 'computer', 'player'].forEach((who) => asked.add('said.' + who));
    AI.LEVELS.forEach((level) => asked.add('hint.' + level));
    ['tactical', 'strategic'].forEach((level) => asked.add('fog.' + level));
    assert.deepEqual([...asked].sort(), Object.keys(ROWS).sort());
    assert.equal(translate('fr-CA', 'said.taken', { n: 3 }), 'Le sommet 3 a déjà une étiquette.');
    assert.equal(translate('nl', 'said.taken', { n: 3 }), 'Vertex 3 already has a label.');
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
    assert.ok(ids.length > 20);
    for (const { file, html } of pages) {
        for (const id of ids) {
            assert.equal(html.split(' id="' + id + '"').length - 1, 1, file + ': ' + id);
        }
        const scripts = [...html.matchAll(/<script src="(\w+)\.js/g)].map((match) => match[1]);
        assert.deepEqual(scripts, ['strings', 'triangulation', 'engine', 'fog', 'solver', 'ai', 'sound', 'ui'], file);
        for (const [size, { pairs, interior }] of Object.entries(Triangulation.SIZE_PRESETS)) {
            const words = html.match(new RegExp('<option value="' + size + '"[^>]*>([^<]*)'))[1];
            assert.equal(Number(words.match(/\d+/)[0]), 2 * pairs + interior, file + ': ' + size);
        }
        const levels = [...html.match(/id="difficulty-select">([\s\S]*?)<\/select>/)[1].matchAll(/value="(\w+)"/g)];
        assert.deepEqual(levels.map((match) => match[1]), [...AI.LEVELS], file);
    }
});

test('every page names its language and all the others, and is in the sitemap', () => {
    const sitemap = read('..', '..', 'sitemap.xml');
    for (const { language, file, address, html, isRightToLeft } of pages) {
        assert.ok(html.includes('<html lang="' + language + '"' + (isRightToLeft ? ' dir="rtl"' : '') + '>'), file);
        assert.ok(html.includes('<link rel="canonical" href="' + address + '">'), file);
        assert.equal(sitemap.split('<loc>' + address + '</loc>').length - 1, 1, file);
        for (const other of pages) {
            const link = 'rel="alternate" hreflang="' + other.language + '" href="' + other.address + '"';
            assert.ok(html.includes('<link ' + link + '>'), file + ': ' + other.language);
        }
    }
});

test('no label has a hyphen in place of the minus sign', () => {
    const hyphen = /(?<![\w-])-[12](?!\d)/g;
    assert.doesNotMatch(Object.values(ROWS).flat().join(' '), hyphen);
    for (const { file, html } of pages) {
        const descriptions = [...html.matchAll(/ content="([^"]*)"/g)].map((match) => match[1]);
        assert.doesNotMatch(descriptions.join(' '), hyphen, file);
        // The one exception says what to type on the keyboard, which has no other key for it.
        const words = html.replace(/<script[\s\S]*?<\/script>|<[^>]*>/g, ' ');
        assert.deepEqual(words.match(hyphen), ['-2'], file);
    }
});

test('on the pages from right to left, no label loses its sign to the other side of the number', () => {
    for (const { file, html } of pages.filter(({ isRightToLeft }) => isRightToLeft)) {
        const words = html.replace(/<svg[\s\S]*?<\/svg>/g, '');
        const labels = words.match(/.?.?[+\u2212][12](?!\d).?/g);
        assert.ok(labels.length > 30, file);
        for (const label of labels) {
            assert.match(label, /^(?:">[+\u2212]\d<|.?\u2066[+\u2212]\d\u2069)$/, file);
        }
    }
});

function runTests() {
    let failures = 0;
    for (const { name, run } of tests) {
        try {
            run();
            console.log('ok - ' + name);
        } catch (error) {
            failures += 1;
            console.error('not ok - ' + name + '\n  ' + error.message);
        }
    }
    console.log('\n' + (tests.length - failures) + '/' + tests.length + ' verification checks passed.');
    process.exitCode = failures ? 1 : 0;
}

/**
 * Who wins small boards with perfect play? The boards are those of the seeds 1, 2, 3 and so on. The pages give the
 * result for 1000 boards, so correct them if a change of the boards or the rules changes it.
 */
function measureBalance(count) {
    let first = 0;
    for (let seed = 1; seed <= count; seed += 1) {
        const board = boardFor('small', seed);
        const loses = new Solver(board).playerToMoveLoses(safeLabels(Engine.createGame(board, 0)));
        first += loses ? 0 : 1;
    }
    const share = first / count;
    const error = Math.sqrt((share * (1 - share)) / count);
    console.log(
        'With perfect play, the first player wins ' + first + ' of ' + count + ' small boards: ' +
            (100 * share).toFixed(1) + '% (standard error ' + (100 * error).toFixed(1) + '%).',
    );
}

const balance = process.argv.indexOf('--balance');
if (balance === -1) {
    runTests();
} else {
    measureBalance(Number(process.argv[balance + 1]) || 1000);
}
