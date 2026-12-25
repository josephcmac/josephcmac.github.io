// The three opponents of Sperner's Curse. A move is { vertex, colour }.
(function (root, factory) {
    if (typeof module === 'object' && module.exports) {
        module.exports = factory(require('./engine.js'));
    } else {
        root.SpernerAI = factory(root.SpernerEngine);
    }
})(typeof globalThis !== 'undefined' ? globalThis : this, function (Engine) {
    'use strict';

    /** In milliseconds */
    const TIME_LIMITS = Object.freeze({ small: 430, medium: 380, large: 320 });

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

    function chooseMove(state, { level, ...options }) {
        if (state.status === 'finished') {
            return null;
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
