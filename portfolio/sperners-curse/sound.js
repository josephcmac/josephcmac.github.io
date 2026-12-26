// The music and the sounds of Sperner's Curse.
//
// The three colours are three notes: red is D, green is F and blue is A. The music walks along the edges of the board,
// and every coloured vertex that it meets gives its note, higher at the top of the board than at the bottom. So nobody
// has written a melody. The curse is the moment when all three notes sound at once.
(function (root, factory) {
    if (typeof module === 'object' && module.exports) {
        module.exports = factory(require('../../assets/js/sound.js'), require('./engine.js'));
    } else {
        root.SpernerSound = factory(root.GameSound, root.SpernerEngine);
    }
})(typeof globalThis !== 'undefined' ? globalThis : this, function (GameSound, Engine) {
    'use strict';

    const { curse } = GameSound;
    const { HIDDEN } = Engine;

    /** The notes of red, green and blue, in semitones from D */
    const NOTES = Object.freeze([0, 3, 7]);
    /** The bass has D, B flat, G, C or F, and all three colours go with each of them. */
    const BASSES = Object.freeze([-12, -16, -19, -14, -9]);
    const STEPS = 12;
    /** Seconds from vertex to vertex */
    const STEP = 0.27;

    /** The note of a vertex with this colour. The board is 920 units high. */
    function pitchOf({ y }, colour) {
        return NOTES[colour] + (y < 310 ? 12 : y < 620 ? 0 : -12);
    }

    function neighboursOf(board, id) {
        const around = board.vertexTriangles[id].flatMap((triangle) => board.triangles[triangle].vertices);
        return [...new Set(around)].filter((other) => other !== id);
    }

    /** A walk along the edges, from a vertex that has a colour. It turns back only where there is no other way. */
    function walk(board, colours, random) {
        const pick = (values) => values[Math.floor(random() * values.length)];
        const path = [pick(board.vertices.map(({ id }) => id).filter((id) => colours[id] !== null))];
        while (path.length < STEPS) {
            const ways = neighboursOf(board, path.at(-1));
            const onward = ways.filter((id) => id !== path.at(-2));
            path.push(pick(onward.length ? onward : ways));
        }
        return path;
    }

    /** `seen` has the colours as the listeners see them. One that is hidden in the fog is a rest, like no colour at all. */
    function phrase(board, seen, random) {
        const colours = seen.map((colour) => (colour === HIDDEN ? null : colour));
        const notes = walk(board, colours, random).flatMap((id, i) =>
            colours[id] === null ? [] : [[i * STEP, 'bell', pitchOf(board.vertices[id], colours[id]), 0.3]]);
        const bass = BASSES[Math.floor(random() * BASSES.length)];
        return { notes: [[0, 'low', bass, 0.32], ...notes], length: STEPS * STEP };
    }

    const cues = {
        /** A vertex is chosen, but it has no colour yet. */
        pick: () => [[0, 'knock', 12, 0.12]],
        /** A vertex gets its colour. The other side has the voice of a string. */
        place: (vertex, colour, isOther) => [
            [0, 'knock', 0, 0.25],
            [0.02, isOther ? 'string' : 'bell', pitchOf(vertex, colour), 0.4],
        ],
        /** A colour goes into the fog. Its note would give it away, so there is only a breath of wind. */
        hide: () => [[0, 'knock', 0, 0.22], [0.02, 'wind', 0, 0.2]],
        undo: () => [[0, 'knock', 5, 0.25], [0.09, 'knock', 0, 0.25]],
        /** The three corners, which have their colours from the start */
        begin: () => NOTES.map((pitch, i) => [0.13 * i, 'bell', pitch, 0.3]),
        end: (kind) => curse('bell', NOTES, kind),
    };

    return { NOTES, BASSES, STEPS, STEP, pitchOf, neighboursOf, walk, phrase, cues };
});
