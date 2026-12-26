// The fog of Sperner's Curse, after dark chess.
//
// Everybody sees which vertices have a colour. A player always sees the colour itself at the three corners and on the
// player's own vertices. Elsewhere, chance decides whether it is under a cloud.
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

    /** Without other settings, the fog is that of dark chess: everything beside the own vertices is visible, and nothing else. */
    const CLASSIC = Object.freeze({ near: 0, far: 1 });

    /**
     * The fog of one game, to be kept in `state.fog`. `near` and `far` are the chances of a cloud beside a vertex of the
     * player and farther away. `draws` has a random number from 0 to 1 for each player and each vertex, and there is a
     * cloud where it is below the chance. The numbers do not depend on the colour, so a cloud says nothing about it. They stay
     * the same for the whole game, and `near` is never above `far`, so what a player has seen never goes back into the fog.
     */
    function createFog(board, { near, far }, rng = Math.random) {
        return { near: Math.min(near, far), far, draws: [0, 1].map(() => board.vertices.map(() => rng())) };
    }

    /** For each vertex, whether this player sees what is there. For `null`, it is only what the rules show to everybody. */
    function sight({ board, moveHistory, fog }, player) {
        const { near, far, draws } = fog ?? CLASSIC;
        const own = new Set(moveHistory.filter((move) => move.player === player).map(({ vertex }) => vertex));
        const isBesideOwn = (id) =>
            board.vertexTriangles[id].some((triangle) => board.triangles[triangle].vertices.some((other) => own.has(other)));
        return board.vertices.map(({ id, fixedColor }) => {
            if (fixedColor !== null || own.has(id)) {
                return true;
            }
            if (player === null) {
                return false;
            }
            return (draws?.[player][id] ?? 0) >= (isBesideOwn(id) ? near : far);
        });
    }

    /** The player's own vertices that the other player sees as clouds */
    function secrets(state, player) {
        const seen = sight(state, 1 - player);
        return state.moveHistory.filter((move) => move.player === player && !seen[move.vertex]).map(({ vertex }) => vertex);
    }

    /**
     * The position as this player sees it. The rules in engine.js work with it as with any other. It does not contain the
     * fog, because that would tell what the other player sees.
     */
    function view({ fog, ...state }, player) {
        const seen = sight({ ...state, fog }, player);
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

    return { CLASSIC, createFog, sight, secrets, view, count, risk, guesses };
});
