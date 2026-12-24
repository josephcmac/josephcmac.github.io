(function (root, factory) {
    if (typeof module === 'object' && module.exports) {
        module.exports = factory(require('./engine.js'));
    } else {
        root.SpernerAI = factory(root.SpernerEngine);
    }
})(typeof globalThis !== 'undefined' ? globalThis : this, function (Engine) {
    'use strict';

    const DEFAULT_TIME_LIMITS = Object.freeze({ small: 430, medium: 380, large: 320 });
    const LEVELS = Object.freeze(['random', 'tactical', 'strategic']);

    function now() {
        if (typeof performance !== 'undefined' && typeof performance.now === 'function') {
            return performance.now();
        }
        return Date.now();
    }

    function clamp(value, min, max) {
        return Math.min(max, Math.max(min, value));
    }

    function chooseRandomMove(state, options) {
        const moves = Engine.getLegalMoves(state);
        if (!moves.length) {
            return null;
        }
        const rng = (options && options.rng) || Math.random;
        return moves[Math.min(moves.length - 1, Math.floor(rng() * moves.length))];
    }

    function applyCloned(state, move) {
        const next = Engine.cloneState(state);
        Engine.applyMove(next, move.vertex, move.colour);
        return next;
    }

    function chooseTacticalMove(state, options) {
        const rng = (options && options.rng) || Math.random;
        const legal = Engine.getLegalMoves(state);
        if (!legal.length) {
            return null;
        }

        const safe = Engine.getSafeMoves(state);
        const pool = safe.length ? safe : legal;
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

        return best[Math.min(best.length - 1, Math.floor(rng() * best.length))];
    }

    function staticOrderScore(state, move) {
        let traps = 0;
        const incidentTriangles = state.board.vertexTriangles[move.vertex] || [];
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

    function evaluateState(state, safeMoves, legalMoves) {
        if (!legalMoves.length) {
            return 0;
        }
        const ratio = safeMoves.length / legalMoves.length;
        const mobility = safeMoves.length / (safeMoves.length + 4);
        const danger = (legalMoves.length - safeMoves.length) / legalMoves.length;
        return clamp(ratio * 0.52 + mobility * 0.34 - danger * 0.14, -0.95, 0.95);
    }

    function stateKey(state) {
        let key = '';
        for (const colour of state.vertexColors) {
            key += colour === null ? '-' : String(colour);
        }
        return key + '|' + state.currentPlayer;
    }

    function timeoutError() {
        const error = new Error('Search timeout');
        error.name = 'SearchTimeout';
        return error;
    }

    function negamax(state, depth, alpha, beta, context) {
        const originalAlpha = alpha;
        context.nodes += 1;
        if ((context.nodes & 31) === 0 && now() >= context.deadline) {
            throw timeoutError();
        }

        if (state.status === 'finished') {
            return state.draw ? 0 : state.winner === state.currentPlayer ? 1 : -1;
        }

        const legal = Engine.getLegalMoves(state);
        if (!legal.length) {
            return 0;
        }

        const safe = Engine.getSafeMoves(state);
        if (!safe.length) {
            return -1;
        }
        if (depth <= 0) {
            return evaluateState(state, safe, legal);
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

    function chooseStrategicMove(state, options) {
        const settings = options || {};
        const rng = settings.rng || Math.random;
        const legal = Engine.getLegalMoves(state);
        if (!legal.length) {
            return null;
        }

        const safe = Engine.getSafeMoves(state);
        if (!safe.length) {
            return legal[Math.min(legal.length - 1, Math.floor(rng() * legal.length))];
        }
        const pool = safe;
        if (pool.length === 1) {
            return pool[0];
        }

        const size = state.board && state.board.size ? state.board.size : 'medium';
        const defaultTime = DEFAULT_TIME_LIMITS[size] || 380;
        const timeLimit = clamp(
            Number.isFinite(settings.timeLimit) ? settings.timeLimit : defaultTime,
            30,
            5000,
        );
        const remaining = Engine.getUncolouredCount(state);
        const maximumDepth = Math.min(
            Number.isFinite(settings.maxDepth) ? settings.maxDepth : 64,
            remaining + 1,
        );

        const context = {
            deadline: now() + timeLimit,
            nodes: 0,
            transposition: new Map(),
            rng,
        };

        let ordered = rootOrder(state, pool, rng);
        let bestMove = ordered[0] || pool[0];
        let bestScore = -Infinity;

        for (let depth = 1; depth <= maximumDepth; depth += 1) {
            let alpha = -Infinity;
            let localBest = null;
            let localBestScore = -Infinity;
            let completed = true;
            let searchedMoves = 0;
            let allSearchedAreLosses = true;

            for (const move of ordered) {
                if (now() >= context.deadline) {
                    completed = false;
                    break;
                }

                const next = applyCloned(state, move);
                let value;
                try {
                    value = -negamax(next, depth - 1, -Infinity, -alpha, context);
                } catch (error) {
                    if (error && error.name === 'SearchTimeout') {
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
            if (now() >= context.deadline) {
                break;
            }
        }

        return bestMove;
    }

    function chooseMove(state, options) {
        const settings = options || {};
        const level = LEVELS.includes(settings.level) ? settings.level : 'tactical';
        if (level === 'random') {
            return chooseRandomMove(state, settings);
        }

        const legal = Engine.getLegalMoves(state);
        if (!legal.length) {
            return null;
        }
        const safe = Engine.getSafeMoves(state);

        let move = level === 'strategic' ? chooseStrategicMove(state, settings) : chooseTacticalMove(state, settings);

        if (!move) {
            move = safe.length ? safe[0] : legal[0];
        }
        if (
            safe.length &&
            (!Engine.isLegalMove(state, move.vertex, move.colour) ||
                Engine.isLosingMove(state, move.vertex, move.colour))
        ) {
            move = safe[0];
        }
        return move;
    }

    return {
        LEVELS,
        DEFAULT_TIME_LIMITS,
        chooseMove,
        chooseRandomMove,
        chooseTacticalMove,
        chooseStrategicMove,
    };
});
