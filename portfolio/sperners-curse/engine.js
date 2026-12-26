// The rules of Sperner's Curse: whoever completes a triangle with three colours loses.
//
// By Sperner's Lemma every complete colouring has such a triangle. So a game always ends with a loser, and never in a draw.
(function (root, factory) {
    if (typeof module === 'object' && module.exports) {
        module.exports = factory();
    } else {
        root.SpernerEngine = factory();
    }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
    'use strict';

    const COLOURS = Object.freeze([
        Object.freeze({ key: 'red', letter: 'R' }),
        Object.freeze({ key: 'green', letter: 'G' }),
        Object.freeze({ key: 'blue', letter: 'B' }),
    ]);
    /**
     * In a game with fog, this stands for a colour that a player does not see. The functions below count its vertex as
     * coloured, but not as a danger.
     */
    const HIDDEN = 9;

    function createGame(board, { startingPlayer = 0 } = {}) {
        return {
            board,
            /** The colour of each vertex, or null */
            vertexColors: board.vertices.map(({ fixedColor }) => fixedColor),
            currentPlayer: startingPlayer,
            moveHistory: [],
            status: 'playing',
            winner: null,
            loser: null,
            winningTriangles: [],
        };
    }

    function cloneState(state) {
        return {
            ...state,
            vertexColors: state.vertexColors.slice(),
            moveHistory: state.moveHistory.slice(),
            winningTriangles: state.winningTriangles.slice(),
        };
    }

    function getUncolouredCount(state) {
        return state.vertexColors.filter((colour) => colour === null).length;
    }

    function getLegalColours(state, vertex) {
        const isFree = state.status === 'playing' && state.vertexColors[vertex] === null;
        return isFree ? state.board.vertices[vertex].allowedColors : [];
    }

    function isLegalMove(state, vertex, colour) {
        return getLegalColours(state, vertex).includes(colour);
    }

    function getLegalMoves(state) {
        return state.board.vertices.flatMap(({ id }) => getLegalColours(state, id).map((colour) => ({ vertex: id, colour })));
    }

    /** The triangles that get three colours when this vertex gets this colour */
    function completedRainbowTriangles(state, vertex, colour) {
        return state.board.vertexTriangles[vertex].filter((id) => {
            const [a, b, c] = state.board.triangles[id].vertices.map((other) =>
                other === vertex ? colour : state.vertexColors[other]);
            // Three different colours are 0, 1 and 2. With a hidden one, the sum is larger than 3.
            return a !== null && b !== null && c !== null && a !== b && b !== c && c !== a && a + b + c === 3;
        });
    }

    function isLosingMove(state, vertex, colour) {
        return completedRainbowTriangles(state, vertex, colour).length > 0;
    }

    function getSafeMoves(state) {
        return getLegalMoves(state).filter(({ vertex, colour }) => !isLosingMove(state, vertex, colour));
    }

    function applyMove(state, vertex, colour) {
        if (!isLegalMove(state, vertex, colour)) {
            throw new Error('Illegal move: vertex ' + vertex + ', colour ' + colour + '.');
        }
        const player = state.currentPlayer;
        const rainbows = completedRainbowTriangles(state, vertex, colour);
        state.vertexColors[vertex] = colour;
        state.moveHistory.push({ vertex, colour, player });
        if (rainbows.length > 0) {
            state.status = 'finished';
            state.loser = player;
            state.winner = 1 - player;
            state.winningTriangles = rainbows;
        } else {
            state.currentPlayer = 1 - player;
        }
    }

    /** Takes back the last move and returns it. */
    function undoMove(state) {
        const move = state.moveHistory.pop();
        state.vertexColors[move.vertex] = null;
        state.currentPlayer = move.player;
        state.status = 'playing';
        state.winner = null;
        state.loser = null;
        state.winningTriangles = [];
        return move;
    }

    return {
        COLOURS,
        HIDDEN,
        createGame,
        cloneState,
        getUncolouredCount,
        getLegalColours,
        isLegalMove,
        getLegalMoves,
        completedRainbowTriangles,
        isLosingMove,
        getSafeMoves,
        applyMove,
        undoMove,
    };
});
