// The music and the sounds of the Bus Stop Game.
//
// The crowd is the rhythm: the music goes from person to person, from left to right and row by row. Whoever stands is a
// note, and whoever sits is a rest. So nobody has written a melody, and every crowd has a rhythm of its own. The music
// knows only what the visitor sees. It never tells who a watcher is, or whether the bus is there.
(function (root, factory) {
    if (typeof module === 'object' && module.exports) {
        module.exports = factory();
    } else {
        root.BusStopSound = factory();
    }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
    'use strict';

    /** Two octaves of a scale with five notes, in semitones from D */
    const SCALE = Object.freeze([-5, -3, 0, 2, 4, 7, 9, 12, 14, 16]);
    /** From person to person the music goes up by so many notes of the scale, and round again from the bottom. */
    const STRIDE = 3;
    const BASSES = Object.freeze([-12, -17, -15]);
    /** Seconds from person to person */
    const STEP = 0.17;

    /** `stands` has one entry for each person: whether they stand. */
    function phrase(stands, random) {
        const first = Math.floor(random() * SCALE.length);
        const notes = [...stands].flatMap((isStanding, i) =>
            isStanding ? [[i * STEP, 'marimba', SCALE[(first + STRIDE * i) % SCALE.length], i % 4 === 0 ? 0.34 : 0.24]] : []);
        const basses = [...stands].flatMap((_, i) =>
            i % 8 === 0 ? [[i * STEP, 'low', BASSES[Math.floor(random() * BASSES.length)], 0.3]] : []);
        return { notes: [...basses, ...notes], length: stands.length * STEP };
    }

    const cues = {
        /** The fence opens: a bus with its doors, or wind. Then the guess was right or wrong. */
        open: (bus, isRight) => [
            ...(bus ? [[0, 'rumble', 0, 0.6], [0.95, 'hiss', 0, 0.2]] : [[0, 'wind', 0, 0.4]]),
            ...(isRight ? [7, 12] : [2, -3]).map((pitch, i) => [0.6 + 0.14 * i, 'marimba', pitch, 0.4]),
        ],
        next: () => [[0, 'knock', 7, 0.2]],
        begin: () => [0, 7, 4].map((pitch, i) => [0.1 * i, 'marimba', pitch, 0.32]),
        /** The rounds of a level once more: every right guess is the next note of the scale, and every wrong one a knock. */
        summary: (results) => {
            let right = 0;
            return results.map((isRight, i) => {
                const note = isRight ? ['marimba', SCALE[Math.min(2 + right++, SCALE.length - 1)], 0.38] : ['knock', -5, 0.3];
                return [0.15 * i, ...note];
            });
        },
        /** In the replay: somebody stands up or sits down. */
        change: (isStanding) => [[0, 'marimba', isStanding ? 12 : 0, 0.14]],
    };

    return { SCALE, STRIDE, BASSES, STEP, phrase, cues };
});
