// The music and the sounds of Tucker's Curse.
//
// Two opposite labels are two notes with D exactly in the middle: +1 is a tone above it and -1 a tone below, +2 is a
// fifth above and -2 a fifth below. The music goes once round the edge of the disc. Opposite vertices there have
// opposite labels, so the second half of the way is the first one upside down. Or it walks through the disc, and answers
// itself upside down. So nobody has written a melody. The curse is the moment when a note meets its mirror image.
(function (root, factory) {
    if (typeof module === 'object' && module.exports) {
        module.exports = factory(require('../../assets/js/sound.js'), require('./engine.js'));
    } else {
        root.TuckerSound = factory(root.GameSound, root.TuckerEngine);
    }
})(typeof globalThis !== 'undefined' ? globalThis : this, function (GameSound, Engine) {
    'use strict';

    const { curse } = GameSound;
    const { HIDDEN, reservedLabel } = Engine;

    /** Semitones from D for the labels 1 and 2 */
    const DISTANCE = Object.freeze({ 1: 2, 2: 7 });
    const BASS = -12;
    const WALK = 8;
    /** Seconds from vertex to vertex */
    const STEP = 0.24;

    /** The note of a label. No label is 0, the mirror itself. */
    function pitchOf(label) {
        return label === 0 ? 0 : Math.sign(label) * DISTANCE[Math.abs(label)];
    }

    /**
     * One note for each vertex of a way. A label that is only reserved is soft. A vertex without a label is a breath, and
     * so is one whose label is hidden in the fog.
     */
    function melody(state, path) {
        return path.map((id) => {
            const label = state.labels[id] === HIDDEN ? 0 : state.labels[id];
            const reserved = label ? 0 : reservedLabel(state, id);
            return { pitch: pitchOf(label || reserved), loud: label ? 0.36 : reserved ? 0.2 : 0.05 };
        });
    }

    /** Once round the edge of the disc, from any vertex there */
    function round({ boundaryCount }, random) {
        const from = Math.floor(random() * boundaryCount);
        return Array.from({ length: boundaryCount }, (_, i) => (from + i) % boundaryCount);
    }

    function walk({ vertices }, random) {
        const path = [Math.floor(random() * vertices.length)];
        while (path.length < WALK) {
            const { neighbours } = vertices[path.at(-1)];
            const onward = neighbours.filter((id) => id !== path.at(-2));
            const ways = onward.length ? onward : neighbours;
            path.push(ways[Math.floor(random() * ways.length)]);
        }
        return path;
    }

    function phrase(state, random) {
        const isRound = random() < 0.5;
        const heard = melody(state, isRound ? round(state.board, random) : walk(state.board, random));
        const line = isRound ? heard : [...heard, ...heard.map(({ pitch, loud }) => ({ pitch: -pitch, loud }))];
        return {
            notes: [
                [0, 'low', BASS, 0.3],
                [(line.length / 2) * STEP, 'low', BASS, 0.22],
                ...line.map(({ pitch, loud }, i) => [i * STEP, 'string', pitch, loud]),
            ],
            length: line.length * STEP,
        };
    }

    const cues = {
        /** A vertex is chosen, but it has no label yet. */
        pick: () => [[0, 'knock', 12, 0.12]],
        /** A vertex gets its label. At the edge the opposite vertex answers, because only the opposite label is left there. */
        place: (label, hasOpposite) => [
            [0, 'knock', 0, 0.22],
            [0.02, 'string', pitchOf(label), 0.45],
            ...(hasOpposite ? [[0.2, 'string', pitchOf(-label), 0.16]] : []),
        ],
        /** A label goes into the fog. Its note would give it away, so there is only a breath of wind. */
        hide: () => [[0, 'knock', 0, 0.22], [0.02, 'wind', 0, 0.2]],
        undo: () => [[0, 'knock', 5, 0.25], [0.09, 'knock', 0, 0.25]],
        begin: () => [2, 1, -1, -2].map((label, i) => [0.12 * i, 'string', pitchOf(label), 0.3]),
        end: (label, kind) => curse('string', [pitchOf(label), pitchOf(-label)], kind),
    };

    return { DISTANCE, WALK, STEP, pitchOf, melody, round, walk, phrase, cues };
});
