// The three computer opponents of Tucker's Curse.
(function (root, factory) {
    if (typeof module === 'object' && module.exports) {
        module.exports = factory(require('./engine.js'), require('./fog.js'), require('./solver.js'));
    } else {
        root.TuckerAI = factory(root.TuckerEngine, root.TuckerFog, root.TuckerSolver);
    }
})(typeof globalThis !== 'undefined' ? globalThis : this, function (Engine, Fog, SolverModule) {
    'use strict';

    const { Solver, safeLabels, bitOf, now } = SolverModule;
    const LEVELS = Object.freeze(['random', 'tactical', 'strategic']);
    /** How long the strategic opponent may calculate, in milliseconds */
    const TIME_LIMIT = 900;
    /** On how many boards that agree with what they see the opponents try a move out in the fog */
    const TACTICAL_GUESSES = 12;
    const STRATEGIC_GUESSES = 24;

    function pick(moves, rng) {
        return moves.length ? moves[Math.min(moves.length - 1, Math.floor(rng() * moves.length))] : null;
    }

    function best(moves, score, rng) {
        const scores = moves.map(score);
        const highest = Math.max(...scores);
        return pick(moves.filter((_, index) => scores[index] === highest), rng);
    }

    function safeRepliesAfter(state, move) {
        return Engine.getSafeMoves(Engine.applyMove(Engine.cloneState(state), move.vertex, move.label)).length;
    }

    /** Any move that the rules allow, with equal chances, also one that loses at once */
    function chooseRandomMove(state, rng) {
        return pick(Engine.getLegalMoves(state), rng);
    }

    /** A safe move that leaves the other player the fewest safe moves */
    function chooseTacticalMove(state, rng) {
        const safe = Engine.getSafeMoves(state);
        return safe.length ? best(safe, (move) => -safeRepliesAfter(state, move), rng) : chooseRandomMove(state, rng);
    }

    /**
     * Calculates the rest of the game. As soon as the time is enough for that, this opponent plays without mistakes: it
     * takes a move that wins by force, and if there is none, the move after which the other player has the fewest ways
     * to win. Before that, it takes the tactical move among those that are not known to lose.
     */
    function chooseStrategicMove(state, rng, timeLimit) {
        const safe = Engine.getSafeMoves(state);
        if (!safe.length) {
            return chooseRandomMove(state, rng);
        }

        const end = now() + timeLimit;
        const solver = new Solver(state.board);
        const position = safeLabels(state);
        const after = (labels, move) =>
            solver.place(labels, new Uint8Array(labels.length), move.vertex, bitOf(move.label));

        // Every move gets a little time, and then the undecided ones get twice as much, and so on. In this way one
        // difficult move does not take the time from an easy one that wins.
        let undecided = safe
            .map((move) => ({ move, labels: after(position, move), order: rng() }))
            .sort((first, second) => first.order - second.order);
        const losing = [];
        for (let share = timeLimit / 64; undecided.length && now() < end; share *= 2) {
            const remaining = [];
            for (const option of undecided) {
                const wins = solver.playerToMoveLoses(option.labels, Math.min(end, now() + share));
                if (wins) {
                    return option.move;
                }
                (wins === false ? losing : remaining).push(option);
            }
            undecided = remaining;
        }
        if (undecided.length) {
            return best(undecided.map((option) => option.move), (move) => -safeRepliesAfter(state, move), rng);
        }

        // Every move loses against best play. The other player shall at least have to find the right answers.
        const chance = ({ move, labels }) => {
            const replies = Engine.getSafeMoves(Engine.applyMove(Engine.cloneState(state), move.vertex, move.label));
            const mistakes = replies.filter(
                (reply) => solver.playerToMoveLoses(after(labels, reply), end) === false,
            ).length;
            return replies.length ? mistakes / replies.length : 0;
        };
        return best(losing, chance, rng).move;
    }

    // --- In the fog. These opponents get the view of their player from fog.js, and nothing else. ---

    /** The moves with the least risk of losing at once */
    function leastRisky(view, moves) {
        const risks = moves.map(({ vertex, label }) => Fog.risk(view, vertex, label));
        const least = Math.min(...risks);
        return moves.filter((_, index) => risks[index] === least);
    }

    /** Of these moves, one with the least risk, and among those the one that leaves the other player the fewest safe moves on average */
    function tactical(view, moves, boards, rng) {
        const score = (move) => -boards.reduce((sum, guess) => sum + safeRepliesAfter(guess, move), 0);
        return best(leastRisky(view, moves), score, rng);
    }

    /** Chooses as `tactical` does among all moves */
    function chooseTacticalMoveInFog(view, rng) {
        const boards = Fog.guesses(view, TACTICAL_GUESSES, rng);
        return tactical(view, Engine.getLegalMoves(view), boards, rng);
    }

    /**
     * Tries every move on boards that agree with the view, and takes the one that wins most often there. A board where
     * the time is not enough to see the end counts as half a win. Between equally good moves, it chooses as `tactical` does.
     */
    function chooseStrategicMoveInFog(view, rng, timeLimit) {
        if (!view.labels.includes(Engine.HIDDEN)) {
            return chooseStrategicMove(view, rng, timeLimit);
        }
        const moves = Engine.getLegalMoves(view);
        const end = now() + timeLimit;
        const solver = new Solver(view.board);
        const boards = Fog.guesses(view, STRATEGIC_GUESSES, rng).map((guess) => ({ guess, position: safeLabels(guess) }));
        const options = moves.map((move) => ({ move, wins: 0, open: [] }));
        for (const { guess, position } of boards) {
            for (const option of options) {
                const { vertex, label } = option.move;
                if (!Engine.isLosingMove(guess, vertex, label)) {
                    option.open.push(solver.place(position, new Uint8Array(position.length), vertex, bitOf(label)));
                }
            }
        }
        // As without fog, every question gets a little time first, and the undecided ones get more and more.
        for (let share = timeLimit / 4096; now() < end && options.some(({ open }) => open.length); share *= 2) {
            for (const option of options) {
                option.open = option.open.filter((labels) => {
                    const wins = now() < end ? solver.playerToMoveLoses(labels, Math.min(end, now() + share)) : undefined;
                    option.wins += wins ? 1 : 0;
                    return wins === undefined;
                });
            }
        }
        const scoreOf = ({ wins, open }) => wins + open.length / 2;
        const highest = Math.max(...options.map(scoreOf));
        const equal = options.filter((option) => scoreOf(option) === highest).map(({ move }) => move);
        return tactical(view, equal, boards.slice(0, TACTICAL_GUESSES).map(({ guess }) => guess), rng);
    }

    /** `state` is the position, or in a game with fog (`isFoggy`) the view of the player to move */
    function chooseMove(state, options) {
        const { level, rng = Math.random, timeLimit = TIME_LIMIT, isFoggy = false } = options || {};
        if (level === 'random' || !Engine.getLegalMoves(state).length) {
            return chooseRandomMove(state, rng);
        }
        if (isFoggy) {
            return level === 'strategic'
                ? chooseStrategicMoveInFog(state, rng, timeLimit)
                : chooseTacticalMoveInFog(state, rng);
        }
        return level === 'strategic' ? chooseStrategicMove(state, rng, timeLimit) : chooseTacticalMove(state, rng);
    }

    return { LEVELS, TIME_LIMIT, chooseMove, chooseRandomMove, chooseTacticalMove, chooseStrategicMove };
});
