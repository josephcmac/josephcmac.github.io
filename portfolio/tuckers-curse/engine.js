// The rules of Tucker's Curse.
//
// A label is +1, -1, +2 or -2, and 0 stands for "no label yet". Two labels are opposite if their sum is zero, and an
// edge between two opposite labels is complementary. Whoever completes a complementary edge loses.
(function (root, factory) {
    if (typeof module === 'object' && module.exports) {
        module.exports = factory();
    } else {
        root.TuckerEngine = factory();
    }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
    'use strict';

    const LABELS = Object.freeze([1, -1, 2, -2]);
    /**
     * In a game with fog, this stands for a label that a player does not see. Its sum with a label is never zero, so the
     * functions below count its vertex as taken, but not as a danger.
     */
    const HIDDEN = 9;

    function areOpposite(first, second) {
        return first !== 0 && first + second === 0;
    }

    function createGame(board, startingPlayer) {
        return {
            board,
            labels: board.vertices.map(() => 0),
            currentPlayer: startingPlayer === 1 ? 1 : 0,
            history: [],
            status: 'playing',
            winner: null,
            loser: null,
            // The complementary edges that ended the game
            cursedEdges: [],
        };
    }

    function cloneState(state) {
        return {
            ...state,
            labels: state.labels.slice(),
            history: state.history.slice(),
            cursedEdges: state.cursedEdges.slice(),
        };
    }

    /** The only label that the opposite vertex leaves for this one, or 0 if the choice is free. */
    function reservedLabel(state, vertex) {
        const { opposite } = state.board.vertices[vertex];
        const across = opposite === null ? 0 : state.labels[opposite];
        return across === 0 ? 0 : -across;
    }

    /** The labels that the rules allow for a vertex, whether or not they lose. */
    function getLegalLabels(state, vertex) {
        if (state.status !== 'playing' || state.labels[vertex] !== 0) {
            return [];
        }
        const reserved = reservedLabel(state, vertex);
        return reserved === 0 ? LABELS.slice() : [reserved];
    }

    function isLegalMove(state, vertex, label) {
        return state.board.vertices[vertex] !== undefined && getLegalLabels(state, vertex).includes(label);
    }

    /** The edges that become complementary if a vertex gets a label. */
    function completedEdges(state, vertex, label) {
        return state.board.edges
            .filter(({ a, b }) => {
                const other = a === vertex ? b : b === vertex ? a : null;
                return other !== null && areOpposite(state.labels[other], label);
            })
            .map((edge) => edge.id);
    }

    function isLosingMove(state, vertex, label) {
        return state.board.vertices[vertex].neighbours.some((other) => areOpposite(state.labels[other], label));
    }

    function getLegalMoves(state) {
        return state.board.vertices.flatMap(({ id }) =>
            getLegalLabels(state, id).map((label) => ({ vertex: id, label })),
        );
    }

    function getSafeMoves(state) {
        return getLegalMoves(state).filter(({ vertex, label }) => !isLosingMove(state, vertex, label));
    }

    function getUnlabelledCount(state) {
        return state.labels.filter((label) => label === 0).length;
    }

    /**
     * There is no draw to look for. A board that is full of labels obeys the boundary rule, so by Tucker's Lemma it has
     * a complementary edge, and the move that completed the first one has ended the game.
     */
    function applyMove(state, vertex, label) {
        if (!isLegalMove(state, vertex, label)) {
            throw new Error('Illegal move: vertex ' + vertex + ', label ' + label + '.');
        }

        const player = state.currentPlayer;
        const cursed = completedEdges(state, vertex, label);
        state.labels[vertex] = label;
        state.history.push({ vertex, label, player });

        if (cursed.length) {
            state.status = 'finished';
            state.loser = player;
            state.winner = 1 - player;
            state.cursedEdges = cursed;
        } else {
            state.currentPlayer = 1 - player;
        }
        return state;
    }

    function undoMove(state) {
        const move = state.history.pop();
        if (!move) {
            return null;
        }
        state.labels[move.vertex] = 0;
        state.currentPlayer = move.player;
        state.status = 'playing';
        state.winner = null;
        state.loser = null;
        state.cursedEdges = [];
        return move;
    }

    return {
        LABELS,
        HIDDEN,
        areOpposite,
        createGame,
        cloneState,
        reservedLabel,
        getLegalLabels,
        isLegalMove,
        completedEdges,
        isLosingMove,
        getLegalMoves,
        getSafeMoves,
        getUnlabelledCount,
        applyMove,
        undoMove,
    };
});
