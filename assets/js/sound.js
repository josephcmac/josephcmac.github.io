// The sound of the games Sperner's Curse, Tucker's Curse and Bus Stop Game.
//
// There is no recording and no written melody here. The browser calculates every tone, and the music is the position of
// the game itself: each game has a file sound.js, which reads the board or the crowd and turns it into notes.
//
// A note is [when, voice, pitch, loud]: seconds from now, a key of VOICES, semitones from the D above middle C, and how
// loud from 0 to 1. All but the last part of this file works without a browser, so that Node can test it.
(function (root, factory) {
    if (typeof module === 'object' && module.exports) {
        module.exports = factory();
    } else {
        root.GameSound = factory();
    }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
    'use strict';

    /** Samples per second. The voices keep their own rate, so that they sound the same on every device. */
    const RATE = 32000;
    /** The D above middle C, in hertz. Every voice that has a pitch is calculated on this note. */
    const HOME = 293.665;
    const TURN = 2 * Math.PI;

    // --- The voices ---

    function noise(random) {
        return 2 * random() - 1;
    }

    /** Brings the loudest sample to 0.8, and lets the last part fade, so that the end is not heard as a click. */
    function finish(samples) {
        const highest = samples.reduce((most, sample) => Math.max(most, Math.abs(sample)), 0);
        const fade = Math.round(0.03 * RATE);
        return samples.map((sample, i) => ((0.8 * sample) / highest) * Math.min(1, (samples.length - 1 - i) / fade));
    }

    /** A thing that rings in a few tones. Each is [how many times the pitch, seconds until it is 63% weaker, loud]. */
    function ringing(seconds, attack, tones) {
        const samples = new Float32Array(seconds * RATE);
        for (const [times, fade, loud] of tones) {
            for (let i = 0; i < samples.length; i += 1) {
                const t = i / RATE;
                samples[i] += loud * Math.min(1, t / attack) * Math.exp(-t / fade) * Math.sin(TURN * times * HOME * t);
            }
        }
        return finish(samples);
    }

    /**
     * A plucked string, after Karplus and Strong: a pluck of noise runs round a loop as long as one wave, and every
     * round wears it smoother. Two samples are mixed in each round, in such a way that the pitch is exact.
     */
    function plucked(random) {
        const samples = new Float32Array(2.4 * RATE);
        const wave = RATE / HOME;
        const round = Math.floor(wave);
        const part = wave - round;
        for (let i = 0; i < samples.length; i += 1) {
            samples[i] =
                i <= round
                    ? noise(random)
                    : 0.996 * ((1 - part) * samples[i - round] + part * samples[i - round - 1]);
        }
        return finish(samples);
    }

    /** Noise that is made duller, `dull` from 0 to 1, and swells and dies away as `shape` says */
    function breath(random, seconds, dull, shape) {
        const samples = new Float32Array(seconds * RATE);
        let last = 0;
        for (let i = 0; i < samples.length; i += 1) {
            last = dull * last + (1 - dull) * noise(random);
            samples[i] = last * shape(i / samples.length);
        }
        return finish(samples);
    }

    /** The engine of a bus that comes nearer and stands still: dull beats, first faster and then slower */
    function rumble(random) {
        const samples = new Float32Array(1.6 * RATE);
        let beat = 0;
        let last = 0;
        for (let i = 0; i < samples.length; i += 1) {
            const part = i / samples.length;
            beat += (46 - 18 * part) / RATE;
            last = 0.93 * last + 0.07 * (1 - 2 * (beat % 1) + 0.5 * noise(random));
            samples[i] = last * Math.sin(Math.PI * part ** 0.6) ** 2;
        }
        return finish(samples);
    }

    const VOICES = {
        /** A free bar of metal rings at 1, 2.76 and 5.40 times its pitch. */
        bell: () => ringing(3.2, 0.002, [[1, 0.8, 0.6], [2.76, 0.3, 0.2], [5.4, 0.08, 0.12]]),
        /** The bar of a marimba is cut so that its second tone is two octaves above the first. */
        marimba: () => ringing(1.4, 0.002, [[1, 0.26, 0.7], [4, 0.07, 0.2], [10, 0.02, 0.1]]),
        string: plucked,
        /** A soft tone for the bass */
        low: () => ringing(3.6, 0.12, [[1, 0.9, 0.6], [2, 0.6, 0.3], [3, 0.4, 0.15]]),
        /** A knock on wood */
        knock: () => ringing(0.3, 0.001, [[1, 0.03, 0.6], [2.3, 0.018, 0.4], [5.1, 0.008, 0.25]]),
        /** The doors of a bus */
        hiss: (random) => breath(random, 0.45, 0.2, (part) => (1 - part) ** 2 * Math.min(1, 20 * part)),
        /** Wind on an empty road */
        wind: (random) => breath(random, 1.8, 0.94, (part) => Math.sin(Math.PI * part) ** 2),
        rumble,
    };

    // --- What the games have in common ---

    /** The end of a game against the computer or between two people: a rise in major, a fall in minor, or an open fifth */
    const ENDINGS = {
        win: [0, 4, 7, 12],
        lose: [7, 3, 0, -5],
        two: [0, 7],
    };

    /** The curse: the notes that must not meet sound at once, over two basses a semitone apart. Then the ending comes. */
    function curse(voice, pitches, kind) {
        return [
            [0, 'low', -19, 0.4],
            [0, 'low', -18, 0.4],
            ...pitches.map((pitch) => [0, voice, pitch, 0.35]),
            ...ENDINGS[kind].map((pitch, i) => [1.3 + 0.16 * i, voice, pitch, 0.3]),
        ];
    }

    // --- From here on, everything needs the browser ---

    const STORAGE_KEY = 'games-sound';
    /** After so many phrases without a move the music stops, until the next move. */
    const PATIENCE = 14;
    const MUSIC = 0.5;

    function read() {
        try {
            return window.localStorage.getItem(STORAGE_KEY) !== 'off';
        } catch {
            return true; // Without storage, every page begins with sound.
        }
    }

    function store(isOn) {
        try {
            window.localStorage.setItem(STORAGE_KEY, isOn ? 'on' : 'off');
        } catch {
            // The choice still holds for this page.
        }
    }

    /** The one AudioContext of the page, and what plays on it */
    function open(phrase, isHeard) {
        const context = new AudioContext();
        const buffers = {};
        const plug = (node, into) => {
            node.connect(into);
            return node;
        };
        const bufferOf = (samples) => {
            const buffer = new AudioBuffer({ length: samples.length, sampleRate: RATE });
            buffer.copyToChannel(samples, 0);
            return buffer;
        };

        // However much sounds at once, the sum bends before it could crackle.
        const curve = Float32Array.from({ length: 1025 }, (_, i) => 0.8 * Math.tanh((i / 512 - 1) / 0.8));
        const knob = plug(new GainNode(context), context.destination);
        const sum = plug(new WaveShaperNode(context, { curve }), knob);
        // A small echo, as in a room
        const echo = Float32Array.from({ length: 0.9 * RATE }, (_, i) => noise(Math.random) * Math.exp(-i / RATE / 0.16));
        const room = plug(new ConvolverNode(context), plug(new GainNode(context, { gain: 0.22 }), sum));
        const echoBuffer = new AudioBuffer({ length: echo.length, sampleRate: context.sampleRate });
        echoBuffer.copyToChannel(echo, 0);
        room.buffer = echoBuffer;

        /** Plays notes, and returns when the last of them begins. */
        function play(notes, loudness = 1) {
            const now = context.currentTime + 0.02;
            for (const [when, voice, pitch, loud] of notes) {
                // A voice is calculated when it is first needed, so that the first move stays quick.
                buffers[voice] ??= bufferOf(VOICES[voice](Math.random));
                const gain = plug(new GainNode(context, { gain: loud * loudness }), sum);
                gain.connect(room);
                const source = plug(new AudioBufferSourceNode(context, { buffer: buffers[voice], playbackRate: 2 ** (pitch / 12) }), gain);
                source.onended = () => gain.disconnect();
                source.start(now + when);
            }
        }

        let timer = 0;
        let phrases = 0;
        let busyUntil = 0;
        function goOn() {
            if (!isHeard() || context.state !== 'running' || context.currentTime < busyUntil) {
                timer = window.setTimeout(goOn, 500);
                return;
            }
            const { notes, length } = phrase(Math.random);
            play(notes, MUSIC);
            busyUntil = context.currentTime + length;
            phrases += 1;
            // The rests grow, so that a page left open falls silent by and by.
            timer = phrases < PATIENCE ? window.setTimeout(goOn, 1000 * (length + 0.8 + phrases / 3)) : 0;
        }

        return {
            context,
            knob,
            play,
            /** After a move, the music begins again or goes on. */
            wake() {
                phrases = 0;
                if (context.currentTime >= busyUntil) {
                    window.clearTimeout(timer);
                    timer = window.setTimeout(goOn, 1200);
                } else if (timer === 0) {
                    timer = window.setTimeout(goOn, 1000 * (busyUntil - context.currentTime + 0.8));
                }
            },
        };
    }

    /**
     * Gives a page its sound.
     *
     *   button, state   the button that turns the sound on and off, and the place in it for the words `on` or `off`
     *   words           { on, off }
     *   cues            for each name a function that gives the notes of a sound
     *   phrase          a function that gives the next part of the music, { notes, length }, from the position of now
     *
     * No sound begins before the visitor has done something in the game. Sounds whose page is hidden fade out.
     */
    function create({ button, state, words, cues, phrase }) {
        let isOn = read();
        /** `null` stands for a browser that has no sound, or refuses it. The game goes on without. */
        let band;

        const isHeard = () => isOn && !document.hidden;

        function render() {
            button.setAttribute('aria-pressed', String(isOn));
            state.textContent = isOn ? words.on : words.off;
        }

        /** The sound runs while it is wanted and the page is in view. Otherwise it fades out, and then all of it sleeps. */
        function sync() {
            if (!band) {
                return;
            }
            const { context, knob } = band;
            knob.gain.setTargetAtTime(isHeard() ? 1 : 0, context.currentTime, 0.015);
            if (isHeard()) {
                context.resume().catch(() => {});
            } else {
                window.setTimeout(() => !isHeard() && context.suspend().catch(() => {}), 120);
            }
        }

        function start() {
            // Browsers let no sound begin before a click or a key.
            if (band === undefined && isOn && navigator.userActivation?.hasBeenActive !== false) {
                try {
                    band = open(phrase, isHeard);
                } catch {
                    band = null;
                }
            }
            sync();
        }

        function cue(name, ...values) {
            if (!isHeard()) {
                return;
            }
            start();
            if (band) {
                band.play(cues[name](...values));
                band.wake();
            }
        }

        button.addEventListener('click', () => {
            isOn = !isOn;
            store(isOn);
            render();
            start();
            band?.wake();
        });
        document.addEventListener('visibilitychange', sync);
        render();
        return { cue };
    }

    return { RATE, HOME, VOICES, ENDINGS, curse, create };
});
