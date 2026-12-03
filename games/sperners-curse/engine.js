(function (root, factory) {
    if (typeof module === 'object' && module.exports) {
        module.exports = factory();
    } else {
        root.SpernerEngine = factory();
    }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
    'use strict';

    const COLOURS = Object.freeze([
        Object.freeze({ id: 0, key: 'red', name: 'Red', letter: 'R' }),
        Object.freeze({ id: 1, key: 'green', name: 'Green', letter: 'G' }),
        Object.freeze({ id: 2, key: 'blue', name: 'Blue', letter: 'B' }),
    ]);

    const PLAYER_LABELS = Object.freeze(['Player 1', 'Player 2']);

    function getColour(colour) {
        return COLOURS[colour] || null;
    }

    function getPlayerLabel(player) {
        return PLAYER_LABELS[player] || 'Player';
    }

    function getUncolouredCount(state) {
        let count = 0;
        for (const colour of state.vertexColors) {
            if (colour === null) {
                count += 1;
            }
        }
        return count;
    }

    function isColourAllowed(board, vertexId, colour) {
        const vertex = board.vertices[vertexId];
        if (!vertex) {
            return false;
        }
        return vertex.allowedColors.includes(colour);
    }

    function isRainbowTriangle(colours) {
        if (!colours || colours.length !== 3 || colours.some((colour) => colour === null || colour === undefined)) {
            return false;
        }
        return new Set(colours).size === 3;
    }

    function createGame(board, options) {
        const settings = options || {};
        const vertexColors = board.vertices.map((vertex) =>
            vertex.fixedColor === null || vertex.fixedColor === undefined ? null : vertex.fixedColor,
        );
        const startingPlayer = settings.startingPlayer === 1 ? 1 : 0;
        const state = {
            board,
            vertexColors,
            currentPlayer: startingPlayer,
            startingPlayer,
            moveHistory: [],
            moveCount: 0,
            status: 'playing',
            winner: null,
            loser: null,
            winningTriangles: [],
            draw: false,
        };
        return state;
    }

    function resetGame(state, startingPlayer) {
        const start = startingPlayer === 1 ? 1 : 0;
        for (const vertex of state.board.vertices) {
            state.vertexColors[vertex.id] =
                vertex.fixedColor === null || vertex.fixedColor === undefined ? null : vertex.fixedColor;
        }
        state.currentPlayer = start;
        state.startingPlayer = start;
        state.moveHistory = [];
        state.moveCount = 0;
        state.status = 'playing';
        state.winner = null;
        state.loser = null;
        state.winningTriangles = [];
        state.draw = false;
        return state;
    }

    function cloneState(state) {
        return {
            board: state.board,
            vertexColors: state.vertexColors.slice(),
            currentPlayer: state.currentPlayer,
            startingPlayer: state.startingPlayer,
            moveHistory: state.moveHistory.slice(),
            moveCount: state.moveCount,
            status: state.status,
            winner: state.winner,
            loser: state.loser,
            winningTriangles: state.winningTriangles.slice(),
            draw: state.draw,
        };
    }

    function getLegalColours(state, vertexId) {
        if (state.status !== 'playing') {
            return [];
        }
        if (vertexId < 0 || vertexId >= state.board.vertices.length) {
            return [];
        }
        if (state.vertexColors[vertexId] !== null) {
            return [];
        }
        return state.board.vertices[vertexId].allowedColors.slice();
    }

    function isLegalMove(state, vertexId, colour) {
        if (state.status !== 'playing') {
            return false;
        }
        if (vertexId < 0 || vertexId >= state.board.vertices.length) {
            return false;
        }
        if (state.vertexColors[vertexId] !== null) {
            return false;
        }
        return isColourAllowed(state.board, vertexId, colour);
    }

    function getLegalMoves(state) {
        const moves = [];
        if (state.status !== 'playing') {
            return moves;
        }
        for (const vertex of state.board.vertices) {
            if (state.vertexColors[vertex.id] !== null) {
                continue;
            }
            for (const colour of vertex.allowedColors) {
                moves.push({ vertex: vertex.id, colour });
            }
        }
        return moves;
    }

    function completedRainbowTriangles(state, vertexId, colour) {
        const result = [];
        const incidentTriangles = state.board.vertexTriangles[vertexId] || [];
        for (const triangleId of incidentTriangles) {
            const triangle = state.board.triangles[triangleId];
            const colours = triangle.vertices.map((id) => (id === vertexId ? colour : state.vertexColors[id]));
            if (isRainbowTriangle(colours)) {
                result.push(triangleId);
            }
        }
        return result;
    }

    function isLosingMove(state, vertexId, colour) {
        if (!isLegalMove(state, vertexId, colour)) {
            return false;
        }
        const incidentTriangles = state.board.vertexTriangles[vertexId] || [];
        for (const triangleId of incidentTriangles) {
            const triangle = state.board.triangles[triangleId];
            let hasAll = true;
            const seen = new Set();
            for (const id of triangle.vertices) {
                const value = id === vertexId ? colour : state.vertexColors[id];
                if (value === null) {
                    hasAll = false;
                    break;
                }
                seen.add(value);
            }
            if (hasAll && seen.size === 3) {
                return true;
            }
        }
        return false;
    }

    function getSafeMoves(state) {
        return getLegalMoves(state).filter((move) => !isLosingMove(state, move.vertex, move.colour));
    }

    function getLosingMoves(state) {
        return getLegalMoves(state).filter((move) => isLosingMove(state, move.vertex, move.colour));
    }

    function applyMove(state, vertexId, colour) {
        if (!isLegalMove(state, vertexId, colour)) {
            throw new Error('Illegal move: vertex ' + vertexId + ', colour ' + colour + '.');
        }

        const player = state.currentPlayer;
        state.vertexColors[vertexId] = colour;
        const move = { vertex: vertexId, colour, player };
        state.moveHistory.push(move);
        state.moveCount = state.moveHistory.length;

        const rainbowTriangles = completedRainbowTriangles(state, vertexId, colour);
        if (rainbowTriangles.length) {
            state.status = 'finished';
            state.loser = player;
            state.winner = 1 - player;
            state.winningTriangles = rainbowTriangles;
            state.draw = false;
        } else {
            state.currentPlayer = 1 - player;
            if (getUncolouredCount(state) === 0) {
                state.status = 'finished';
                state.winner = null;
                state.loser = null;
                state.draw = true;
                state.winningTriangles = [];
            }
        }

        return { move, rainbowTriangles, losing: rainbowTriangles.length > 0 };
    }

    function undoMove(state) {
        const move = state.moveHistory.pop();
        if (!move) {
            return null;
        }

        state.vertexColors[move.vertex] = null;
        state.currentPlayer = move.player;
        state.moveCount = state.moveHistory.length;
        state.status = 'playing';
        state.winner = null;
        state.loser = null;
        state.winningTriangles = [];
        state.draw = false;
        return move;
    }

    function getRainbowTriangles(state) {
        const result = [];
        for (const triangle of state.board.triangles) {
            const colours = triangle.vertices.map((id) => state.vertexColors[id]);
            if (isRainbowTriangle(colours)) {
                result.push(triangle.id);
            }
        }
        return result;
    }

    function countSafeMovesForColour(state, colour) {
        let count = 0;
        for (const move of getLegalMoves(state)) {
            if (move.colour === colour && !isLosingMove(state, move.vertex, move.colour)) {
                count += 1;
            }
        }
        return count;
    }

    return {
        COLOURS,
        PLAYER_LABELS,
        getColour,
        getPlayerLabel,
        createGame,
        resetGame,
        cloneState,
        isColourAllowed,
        isRainbowTriangle,
        getLegalColours,
        isLegalMove,
        getLegalMoves,
        completedRainbowTriangles,
        isLosingMove,
        getSafeMoves,
        getLosingMoves,
        applyMove,
        undoMove,
        getUncolouredCount,
        getRainbowTriangles,
        countSafeMovesForColour,
    };
});
