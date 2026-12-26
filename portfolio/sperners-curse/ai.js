// The three opponents of Sperner's Curse. A move is { vertex, colour }.
(function (root, factory) {
    if (typeof module === 'object' && module.exports) {
        module.exports = factory(require('./engine.js'), require('./fog.js'));
    } else {
        root.SpernerAI = factory(root.SpernerEngine, root.SpernerFog);
    }
})(typeof globalThis !== 'undefined' ? globalThis : this, function (Engine, Fog) {
    'use strict';

    /** In milliseconds */
    const TIME_LIMITS = Object.freeze({ small: 430, medium: 380, large: 320 });
    /** On how many boards that agree with what they see the opponents try a move out in the fog */
    const TACTICAL_GUESSES = 12;
    const STRATEGIC_GUESSES = 12;

    /** One of the values at random */
    function pick(values, rng) {
        return values[Math.floor(rng() * values.length)];
    }

    function applyCloned(state, move) {
        const next = Engine.cloneState(state);
        Engine.applyMove(next, move.vertex, move.colour);
        return next;
    }

    /** Leaves the other player the fewest safe moves, and among such moves the most losing ones. */
    function chooseTacticalMove(state, { rng = Math.random } = {}) {
        const safe = Engine.getSafeMoves(state);
        const pool = safe.length ? safe : Engine.getLegalMoves(state);
        let bestSafe = Infinity;
        let bestTraps = -Infinity;
        let best = [];

        for (const move of pool) {
            const next = applyCloned(state, move);
            const nextLegal = Engine.getLegalMoves(next);
            const nextSafe = Engine.getSafeMoves(next);
            const safeCount = nextSafe.length;
            const trapCount = nextLegal.length - nextSafe.length;

            if (safeCount < bestSafe || (safeCount === bestSafe && trapCount > bestTraps)) {
                bestSafe = safeCount;
                bestTraps = trapCount;
                best = [move];
            } else if (safeCount === bestSafe && trapCount === bestTraps) {
                best.push(move);
            }
        }

        return pick(best, rng);
    }

    function staticOrderScore(state, move) {
        let traps = 0;
        const incidentTriangles = state.board.vertexTriangles[move.vertex];
        for (const triangleId of incidentTriangles) {
            const triangle = state.board.triangles[triangleId];
            const values = triangle.vertices.map((id) =>
                id === move.vertex ? move.colour : state.vertexColors[id],
            );
            const uncoloured = values.filter((value) => value === null).length;
            if (uncoloured === 1) {
                const placed = values.filter((value) => value !== null);
                if (placed[0] !== placed[1]) {
                    traps += 1;
                }
            }
        }
        return traps;
    }

    function orderMoves(state, moves, rng) {
        return moves
            .map((move) => ({
                move,
                score: staticOrderScore(state, move),
                tie: rng(),
            }))
            .sort((first, second) => second.score - first.score || first.tie - second.tie)
            .map((entry) => entry.move);
    }

    function rootOrder(state, moves, rng) {
        return moves
            .map((move) => {
                const next = applyCloned(state, move);
                const nextLegal = Engine.getLegalMoves(next);
                const nextSafe = Engine.getSafeMoves(next);
                return {
                    move,
                    safe: nextSafe.length,
                    traps: nextLegal.length - nextSafe.length,
                    tie: rng(),
                };
            })
            .sort(
                (first, second) =>
                    first.safe - second.safe || second.traps - first.traps || first.tie - second.tie,
            )
            .map((entry) => entry.move);
    }

    function evaluateState(safeCount, legalCount) {
        const ratio = safeCount / legalCount;
        const mobility = safeCount / (safeCount + 4);
        return ratio * 0.52 + mobility * 0.34 - (1 - ratio) * 0.14;
    }

    function stateKey(state) {
        return state.vertexColors.map((colour) => colour ?? '-').join('') + '|' + state.currentPlayer;
    }

    class SearchTimeout extends Error {}

    function negamax(state, depth, alpha, beta, context) {
        const originalAlpha = alpha;
        context.nodes += 1;
        if (context.nodes % 32 === 0 && performance.now() >= context.deadline) {
            throw new SearchTimeout();
        }

        if (state.status === 'finished') {
            return state.winner === state.currentPlayer ? 1 : -1;
        }

        const safe = Engine.getSafeMoves(state);
        if (!safe.length) {
            return -1;
        }
        if (depth <= 0) {
            return evaluateState(safe.length, Engine.getLegalMoves(state).length);
        }

        const key = stateKey(state);
        const cached = context.transposition.get(key);
        if (cached && cached.depth >= depth) {
            if (cached.flag === 'exact') {
                return cached.value;
            }
            if (cached.flag === 'lower') {
                alpha = Math.max(alpha, cached.value);
            } else if (cached.flag === 'upper') {
                beta = Math.min(beta, cached.value);
            }
            if (alpha >= beta) {
                return cached.value;
            }
        }

        const ordered = orderMoves(state, safe, context.rng);
        let best = -Infinity;

        for (const move of ordered) {
            const next = applyCloned(state, move);
            const value = -negamax(next, depth - 1, -beta, -alpha, context);
            if (value > best) {
                best = value;
            }
            if (value > alpha) {
                alpha = value;
            }
            if (alpha >= beta) {
                break;
            }
        }

        if (context.transposition.size > 200000) {
            context.transposition.clear();
        }
        const flag = best <= originalAlpha ? 'upper' : best >= beta ? 'lower' : 'exact';
        context.transposition.set(key, { depth, value: best, flag });

        return best;
    }

    /** Searches one move deeper after the other, until the time is over. */
    function chooseStrategicMove(state, { rng = Math.random, timeLimit = TIME_LIMITS[state.board.size], maxDepth = Infinity } = {}) {
        const safe = Engine.getSafeMoves(state);
        if (!safe.length) {
            return pick(Engine.getLegalMoves(state), rng);
        }
        if (safe.length === 1) {
            return safe[0];
        }

        const context = {
            deadline: performance.now() + timeLimit,
            nodes: 0,
            transposition: new Map(),
            rng,
        };

        const maximumDepth = Math.min(maxDepth, Engine.getUncolouredCount(state) + 1);
        let ordered = rootOrder(state, safe, rng);
        let bestMove = ordered[0];
        let bestScore = -Infinity;

        for (let depth = 1; depth <= maximumDepth; depth += 1) {
            let alpha = -Infinity;
            let localBest = null;
            let localBestScore = -Infinity;
            let completed = true;
            let searchedMoves = 0;
            let allSearchedAreLosses = true;

            for (const move of ordered) {
                if (performance.now() >= context.deadline) {
                    completed = false;
                    break;
                }

                const next = applyCloned(state, move);
                let value;
                try {
                    value = -negamax(next, depth - 1, -Infinity, -alpha, context);
                } catch (error) {
                    if (error instanceof SearchTimeout) {
                        completed = false;
                        break;
                    }
                    throw error;
                }

                searchedMoves += 1;
                if (value > -1) {
                    allSearchedAreLosses = false;
                }

                if (value > localBestScore) {
                    localBestScore = value;
                    localBest = move;
                }
                if (value > alpha) {
                    alpha = value;
                }
                if (alpha >= 1) {
                    break;
                }
            }

            const hasUnsearchedMoves = searchedMoves < ordered.length;
            if (
                localBest &&
                (completed || !hasUnsearchedMoves || allSearchedAreLosses || localBestScore > -1)
            ) {
                if (!completed && hasUnsearchedMoves && allSearchedAreLosses) {
                    bestMove = ordered[searchedMoves];
                } else {
                    bestMove = localBest;
                    bestScore = localBestScore;
                }
                if (completed) {
                    ordered = [bestMove].concat(ordered.filter((move) => move !== bestMove));
                }
            }

            if (!completed || bestScore >= 1 || bestScore <= -1) {
                break;
            }
            if (performance.now() >= context.deadline) {
                break;
            }
        }

        return bestMove;
    }

    // --- In the fog. These opponents get the view of their player from fog.js, and nothing else. ---

    /**
     * Of these moves, those with the least risk of losing at once. Among them, the one that leaves the other player the
     * fewest safe moves on boards that agree with the view, and among such moves the most losing ones.
     */
    function chooseCarefully(view, moves, boards, rng) {
        const total = Fog.count(view);
        const risks = moves.map(({ vertex, colour }) => Fog.risk(view, vertex, colour, total));
        const least = Math.min(...risks);
        const careful = moves.filter((_, index) => risks[index] === least);
        const scores = careful.map((move) => {
            let safe = 0;
            let traps = 0;
            for (const board of boards) {
                const next = applyCloned(board, move);
                const count = Engine.getSafeMoves(next).length;
                safe += count;
                traps += Engine.getLegalMoves(next).length - count;
            }
            return { safe, traps };
        });
        const bestSafe = Math.min(...scores.map(({ safe }) => safe));
        const bestTraps = Math.max(...scores.map(({ safe, traps }) => (safe === bestSafe ? traps : 0)));
        return pick(careful.filter((_, index) => scores[index].safe === bestSafe && scores[index].traps === bestTraps), rng);
    }

    function chooseTacticalMoveInFog(view, { rng = Math.random } = {}) {
        return chooseCarefully(view, Engine.getLegalMoves(view), Fog.guesses(view, TACTICAL_GUESSES, rng), rng);
    }

    /**
     * Looks ahead on boards that agree with the view, one move deeper after the other until the time is over, and takes
     * the move that does best there on average. Between equally good moves, it chooses as the tactical opponent does.
     */
    function chooseStrategicMoveInFog(view, { rng = Math.random, timeLimit = TIME_LIMITS[view.board.size] } = {}) {
        if (!view.vertexColors.includes(Engine.HIDDEN)) {
            return chooseStrategicMove(view, { rng, timeLimit });
        }
        const context = { deadline: performance.now() + timeLimit, nodes: 0, transposition: new Map(), rng };
        const boards = Fog.guesses(view, STRATEGIC_GUESSES, rng);
        const moves = Engine.getLegalMoves(view);
        // `negamax` takes only positions in which the game goes on, so a move that loses at once is counted here.
        const valueOn = (board, move, depth) =>
            Engine.isLosingMove(board, move.vertex, move.colour)
                ? -1
                : -negamax(applyCloned(board, move), depth, -Infinity, Infinity, context);
        let equal = moves;
        try {
            for (let depth = 0; depth < Engine.getUncolouredCount(view); depth += 1) {
                const values = moves.map((move) => boards.reduce((sum, board) => sum + valueOn(board, move, depth), 0));
                const best = Math.max(...values);
                equal = moves.filter((_, index) => values[index] > best - 1e-9);
            }
        } catch (error) {
            if (!(error instanceof SearchTimeout)) {
                throw error;
            }
        }
        return chooseCarefully(view, equal, boards, rng);
    }

    /** `state` is the position, or in a game with fog (`isFoggy`) the view of the player to move */
    function chooseMove(state, { level, isFoggy = false, ...options }) {
        if (state.status === 'finished') {
            return null;
        }
        if (isFoggy && level !== 'random') {
            return level === 'strategic' ? chooseStrategicMoveInFog(state, options) : chooseTacticalMoveInFog(state, options);
        }
        if (level === 'strategic') {
            return chooseStrategicMove(state, options);
        }
        if (level === 'tactical') {
            return chooseTacticalMove(state, options);
        }
        return pick(Engine.getLegalMoves(state), options.rng ?? Math.random);
    }

    return { chooseMove, chooseTacticalMove, chooseStrategicMove };
});
