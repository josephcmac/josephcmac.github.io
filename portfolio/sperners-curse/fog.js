// The fog of Sperner's Curse, after dark chess.
//
// Everybody sees which vertices have a colour. A player sees the colour itself only at the three corners, on the
// player's own vertices, and beside them.
//
// `view` makes a position out of what one player sees. The board, the help, the music and the computer get this view
// and never the true position, so none of them can give a hidden colour away.
(function (root, factory) {
    if (typeof module === 'object' && module.exports) {
        module.exports = factory(require('./engine.js'));
    } else {
        root.SpernerFog = factory(root.SpernerEngine);
    }
})(typeof globalThis !== 'undefined' ? globalThis : this, function (Engine) {
    'use strict';

    const { HIDDEN } = Engine;

    /** For each vertex, whether this player sees what is there. For `null`, it is what both players see. */
    function sight({ board, moveHistory }, player) {
        const seen = board.vertices.map(({ fixedColor }) => fixedColor !== null);
        for (const move of moveHistory) {
            if (move.player === player) {
                // The triangles around a vertex contain the vertex itself and all its neighbours.
                for (const triangle of board.vertexTriangles[move.vertex]) {
                    board.triangles[triangle].vertices.forEach((id) => (seen[id] = true));
                }
            }
        }
        return seen;
    }

    /** The position as this player sees it. The rules in engine.js work with it as with any other. */
    function view(state, player) {
        const seen = sight(state, player);
        return {
            ...state,
            vertexColors: state.vertexColors.map((colour, id) => (colour === null || seen[id] ? colour : HIDDEN)),
            moveHistory: state.moveHistory.map((move) => (seen[move.vertex] ? { ...move } : { ...move, colour: HIDDEN })),
            winningTriangles: state.winningTriangles.slice(),
        };
    }

    /**
     * In how many ways can the hidden colours be filled in? The game goes on, so no triangle has three colours. Hidden
     * vertices that share no full triangle do not influence each other, so the numbers for separate parts are multiplied.
     */
    function count(view) {
        const { board } = view;
        const guess = { ...view, vertexColors: view.vertexColors.slice() };
        const colours = guess.vertexColors;
        const links = new Map(colours.flatMap((colour, id) => (colour === HIDDEN ? [[id, new Set()]] : [])));
        for (const [id, linked] of links) {
            for (const triangle of board.vertexTriangles[id]) {
                const { vertices } = board.triangles[triangle];
                if (vertices.every((other) => colours[other] !== null)) {
                    vertices.filter((other) => other !== id && links.has(other)).forEach((other) => linked.add(other));
                }
            }
        }

        function ways(open) {
            let product = 1;
            const left = new Set(open);
            for (const start of left) {
                const part = [start];
                left.delete(start);
                for (const id of part) {
                    for (const other of links.get(id)) {
                        if (left.delete(other)) {
                            part.push(other);
                        }
                    }
                }
                product *= waysOfPart(part);
            }
            return product;
        }

        function waysOfPart(part) {
            const joined = (id) => part.filter((other) => links.get(id).has(other)).length;
            const middle = part.reduce((best, id) => (joined(id) > joined(best) ? id : best));
            const rest = part.filter((id) => id !== middle);
            let sum = 0;
            for (const colour of board.vertices[middle].allowedColors) {
                if (!Engine.isLosingMove(guess, middle, colour)) {
                    colours[middle] = colour;
                    sum += rest.length ? ways(rest) : 1;
                }
            }
            colours[middle] = HIDDEN;
            return sum;
        }

        return ways([...links.keys()]);
    }

    /** The view once a vertex has a colour */
    function fill(view, vertex, colour) {
        const vertexColors = view.vertexColors.slice();
        vertexColors[vertex] = colour;
        return { ...view, vertexColors };
    }

    /**
     * The chance that a move loses at once, if all ways to fill in the hidden colours are equally likely.
     * It is exactly 0 for a safe move and exactly 1 for one that is sure to lose. `total` is `count(view)`.
     */
    function risk(view, vertex, colour, total = count(view)) {
        if (Engine.isLosingMove(view, vertex, colour)) {
            return 1;
        }
        const isFoggy = view.board.vertexTriangles[vertex].some((triangle) =>
            view.board.triangles[triangle].vertices.some((id) => view.vertexColors[id] === HIDDEN));
        return isFoggy ? 1 - count(fill(view, vertex, colour)) / total : 0;
    }

    /** Positions without fog that agree with a view: all of them if there are at most `most`, or else a sample. */
    function guesses(view, most, rng) {
        const hidden = view.vertexColors.flatMap((colour, id) => (colour === HIDDEN ? [id] : []));
        const total = count(view);
        const numbers = new Set();
        while (numbers.size < Math.min(most, total)) {
            numbers.add(total <= most ? numbers.size : Math.floor(rng() * total));
        }
        // The ways to fill in the colours are numbered: first come those with the first colour on the first vertex.
        return [...numbers].map((number) => {
            let rest = number;
            let guess = view;
            for (const id of hidden) {
                for (const colour of view.board.vertices[id].allowedColors) {
                    if (Engine.isLosingMove(guess, id, colour)) {
                        continue;
                    }
                    const next = fill(guess, id, colour);
                    const ways = count(next);
                    if (rest < ways) {
                        guess = next;
                        break;
                    }
                    rest -= ways;
                }
            }
            return guess;
        });
    }

    return { sight, view, count, risk, guesses };
});
