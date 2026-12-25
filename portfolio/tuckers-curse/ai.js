// The three computer opponents of Tucker's Curse.
(function (root, factory) {
    if (typeof module === 'object' && module.exports) {
        module.exports = factory(require('./engine.js'), require('./solver.js'));
    } else {
        root.TuckerAI = factory(root.TuckerEngine, root.TuckerSolver);
    }
})(typeof globalThis !== 'undefined' ? globalThis : this, function (Engine, SolverModule) {
    'use strict';

    const { Solver, safeLabels, bitOf, now } = SolverModule;
    const LEVELS = Object.freeze(['random', 'tactical', 'strategic']);
    /** How long the strategic opponent may calculate, in milliseconds */
    const TIME_LIMIT = 900;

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

    function chooseMove(state, options) {
        const { level, rng = Math.random, timeLimit = TIME_LIMIT } = options || {};
        if (level === 'random') {
            return chooseRandomMove(state, rng);
        }
        return level === 'strategic' ? chooseStrategicMove(state, rng, timeLimit) : chooseTacticalMove(state, rng);
    }

    return { LEVELS, TIME_LIMIT, chooseMove, chooseRandomMove, chooseTacticalMove, chooseStrategicMove };
});
