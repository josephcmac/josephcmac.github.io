// The fog of Tucker's Curse, after dark chess.
//
// Everybody sees which vertices have a label. A player sees the label itself only on the boundary, where the vertex
// opposite would give it away, on the player's own vertices, and beside them.
//
// `view` makes a position out of what one player sees. The board, the help, the music and the computer get this view
// and never the true position, so none of them can give a hidden label away.
(function (root, factory) {
    if (typeof module === 'object' && module.exports) {
        module.exports = factory(require('./engine.js'));
    } else {
        root.TuckerFog = factory(root.TuckerEngine);
    }
})(typeof globalThis !== 'undefined' ? globalThis : this, function (Engine) {
    'use strict';

    const { LABELS, HIDDEN, areOpposite } = Engine;

    /** For each vertex, whether this player sees what is there. For `null`, it is what both players see. */
    function sight(state, player) {
        const own = new Set(state.history.filter((move) => move.player === player).map(({ vertex }) => vertex));
        return state.board.vertices.map(
            ({ id, opposite, neighbours }) => opposite !== null || own.has(id) || neighbours.some((other) => own.has(other)),
        );
    }

    /** The position as this player sees it. The rules in engine.js work with it as with any other. */
    function view(state, player) {
        const seen = sight(state, player);
        const shown = (vertex, label) => (label === 0 || seen[vertex] ? label : HIDDEN);
        return {
            ...state,
            labels: state.labels.map((label, vertex) => shown(vertex, label)),
            history: state.history.map((move) => ({ ...move, label: shown(move.vertex, move.label) })),
            cursedEdges: state.cursedEdges.slice(),
        };
    }

    /**
     * The hidden vertices, and for each of them the labels that agree with what is seen: the game goes on, so no two
     * neighbours are opposite.
     */
    function openQuestions({ board, labels }) {
        const options = new Map();
        for (const { id, neighbours } of board.vertices) {
            if (labels[id] === HIDDEN) {
                options.set(id, LABELS.filter((label) => !neighbours.some((other) => areOpposite(label, labels[other]))));
            }
        }
        return options;
    }

    /** The options of the other vertices once this one has a label */
    function fix(board, options, vertex, label) {
        const rest = new Map(options);
        rest.delete(vertex);
        for (const other of board.vertices[vertex].neighbours) {
            if (rest.has(other)) {
                rest.set(other, rest.get(other).filter((option) => !areOpposite(option, label)));
            }
        }
        return rest;
    }

    /**
     * In how many ways can the hidden labels be filled in? Hidden vertices that are not joined do not influence each
     * other, so the numbers for the separate parts are multiplied.
     */
    function count(board, options) {
        let product = 1;
        const left = new Set(options.keys());
        for (const start of left) {
            const part = [start];
            left.delete(start);
            for (const vertex of part) {
                for (const other of board.vertices[vertex].neighbours) {
                    if (left.delete(other)) {
                        part.push(other);
                    }
                }
            }
            const own = new Map(part.map((vertex) => [vertex, options.get(vertex)]));
            const joined = (vertex) => board.vertices[vertex].neighbours.filter((other) => own.has(other)).length;
            const middle = part.reduce((best, vertex) => (joined(vertex) > joined(best) ? vertex : best));
            product *= part.length === 1
                ? own.get(start).length
                : own.get(middle).reduce((sum, label) => sum + count(board, fix(board, own, middle, label)), 0);
        }
        return product;
    }

    /**
     * The chance that a move loses at once, if all ways to fill in the hidden labels are equally likely.
     * It is exactly 0 for a safe move and exactly 1 for one that is sure to lose.
     */
    function risk(view, vertex, label) {
        if (Engine.isLosingMove(view, vertex, label)) {
            return 1;
        }
        const options = openQuestions(view);
        const safe = new Map(options);
        for (const other of view.board.vertices[vertex].neighbours) {
            if (safe.has(other)) {
                safe.set(other, safe.get(other).filter((option) => !areOpposite(option, label)));
            }
        }
        return 1 - count(view.board, safe) / count(view.board, options);
    }

    /** Positions without fog that agree with a view: all of them if there are at most `most`, or else a sample. */
    function guesses(view, most, rng) {
        const { board } = view;
        const questions = openQuestions(view);
        const total = count(board, questions);
        const numbers = new Set();
        while (numbers.size < Math.min(most, total)) {
            numbers.add(total <= most ? numbers.size : Math.floor(rng() * total));
        }
        // The ways to fill in the labels are numbered: first come those with the first label on the first vertex.
        return [...numbers].map((number) => {
            const labels = view.labels.slice();
            let rest = number;
            let options = questions;
            for (const vertex of questions.keys()) {
                for (const label of options.get(vertex)) {
                    const next = fix(board, options, vertex, label);
                    const ways = count(board, next);
                    if (rest < ways) {
                        labels[vertex] = label;
                        options = next;
                        break;
                    }
                    rest -= ways;
                }
            }
            return { ...view, labels };
        });
    }

    return { sight, view, openQuestions, count, risk, guesses };
});
