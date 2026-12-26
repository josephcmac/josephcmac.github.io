// A trio that plays at midnight: a bass, brushes and a piano, and the small sounds of the game. Everything is calculated.
const Sound = (() => {
    const RATE = 32000;
    const TURN = 2 * Math.PI;
    const noise = () => 2 * Math.random() - 1;
    let isOn = true;
    let band = null;
    let next = 0;
    let beat = 0;
    let clock = 0;
    let isHushed = false;

    function finish(samples) {
        const highest = samples.reduce((most, sample) => Math.max(most, Math.abs(sample)), 1e-9);
        const fade = 0.02 * RATE;
        return samples.map((sample, i) => ((0.8 * sample) / highest) * Math.min(1, (samples.length - 1 - i) / fade));
    }
    /** Tones that die away. Each is [hertz, seconds until it is 63% weaker, loud]. */
    function ringing(seconds, attack, tones) {
        const samples = new Float32Array(Math.round(seconds * RATE));
        for (const [hertz, fade, loud] of tones) for (let i = 0; i < samples.length; i += 1) samples[i] += loud * Math.min(1, i / RATE / attack) * Math.exp(-i / RATE / fade) * Math.sin((TURN * hertz * i) / RATE);
        return finish(samples);
    }
    function breath(seconds, dull, shape) {
        const samples = new Float32Array(Math.round(seconds * RATE));
        let last = 0;
        let before = 0;
        for (let i = 0; i < samples.length; i += 1) {
            const fresh = noise();
            last = dull * last + (1 - dull) * (fresh - 0.9 * before);
            before = fresh;
            samples[i] = last * shape(i / samples.length);
        }
        return finish(samples);
    }
    // Every voice sounds on the D it is named for; other notes play it faster or slower
    const VOICES = {
        bass: () => ringing(1.1, 0.004, [[73.42, 0.34, 1], [146.83, 0.2, 0.5], [220.25, 0.12, 0.26], [293.66, 0.07, 0.12], [1300, 0.008, 0.12]]),
        piano: () => ringing(1.6, 0.003, [[293.66, 0.5, 1], [587.9, 0.32, 0.42], [883, 0.2, 0.2], [1179, 0.13, 0.1], [2100, 0.012, 0.12]]),
        sweep: () => breath(0.3, 0.25, (part) => Math.sin(Math.PI * part) ** 1.5),
        tap: () => breath(0.11, 0.1, (part) => (1 - part) ** 3),
        voice: () => ringing(0.13, 0.012, [[293.66, 0.06, 1], [587.3, 0.05, 0.7], [881, 0.04, 0.45], [1762, 0.02, 0.14]]),
        clink: () => ringing(0.6, 0.001, [[1997, 0.13, 0.5], [3318, 0.08, 0.4], [5257, 0.04, 0.25]]),
        hiss: () => breath(0.7, 0.02, (part) => Math.min(1, part * 12) * (1 - part) ** 2),
        purr: () => breath(0.9, 0.93, (part) => Math.sin(Math.PI * part) * (0.55 + 0.45 * Math.sin(TURN * 23 * part))),
        bell: () => ringing(2.4, 0.002, [[587.3, 0.7, 0.6], [1621, 0.28, 0.2], [3171, 0.08, 0.1]]),
    };
    const buffers = {};

    function open() {
        const context = new AudioContext();
        const curve = Float32Array.from({ length: 1025 }, (_, i) => 0.8 * Math.tanh((i / 512 - 1) / 0.8));
        const knob = new GainNode(context);
        knob.connect(context.destination);
        const sum = new WaveShaperNode(context, { curve });
        sum.connect(knob);
        const echo = new AudioBuffer({ length: Math.round(1.1 * context.sampleRate), sampleRate: context.sampleRate });
        echo.copyToChannel(Float32Array.from({ length: echo.length }, (_, i) => noise() * Math.exp(-i / context.sampleRate / 0.2)), 0);
        const room = new ConvolverNode(context, { buffer: echo });
        const wet = new GainNode(context, { gain: 0.22 });
        room.connect(wet).connect(sum);
        return { context, knob, sum, room };
    }
    function wake() {
        try {
            band ??= open();
            band.context.resume().catch(() => {});
        } catch {
            return false; // A browser without sound: the game goes on without.
        }
        return true;
    }
    function sound(voice, at, semitones, loud) {
        const { context, sum, room } = band;
        if (!buffers[voice]) {
            const samples = VOICES[voice]();
            buffers[voice] = new AudioBuffer({ length: samples.length, sampleRate: RATE });
            buffers[voice].copyToChannel(samples, 0);
        }
        const gain = new GainNode(context, { gain: loud });
        gain.connect(sum);
        gain.connect(room);
        const source = new AudioBufferSourceNode(context, { buffer: buffers[voice], playbackRate: 2 ** (semitones / 12) });
        source.connect(gain);
        source.onended = () => gain.disconnect();
        source.start(Math.max(at, context.currentTime));
    }

    // Eight bars in D minor. The bass walks in quarter notes, the piano answers off the beat.
    const WALK = [0, 3, 7, 9, 10, 9, 7, 3, 5, 8, 12, 10, 8, 7, 5, 3, 0, 3, 5, 6, 7, 5, 3, 0, 8, 7, 5, 4, 7, 5, 4, 1];
    const CHORDS = [[3, 7, 10, 14], [3, 7, 9, 14], [8, 12, 15, 19], [8, 10, 15, 17], [3, 7, 10, 14], [3, 7, 9, 12], [8, 12, 14, 17], [1, 5, 7, 10]];
    const TEMPO = 60 / 112;
    const SWING = 0.64;
    function strike() {
        const at = next;
        const bar = Math.floor(beat / 4) % 8;
        const place = beat % 4;
        // While an evening runs, only bass and brushes go on, softly
        sound('bass', at, WALK[beat % 32], isHushed ? 0.22 : 0.5);
        sound('sweep', at, place % 2 ? 2 : 0, isHushed ? 0.03 : 0.05);
        if (place % 2 && !isHushed) {
            sound('tap', at, 0, 0.07);
            sound('tap', at + SWING * TEMPO, 0, 0.045);
        }
        const answers = [[0, SWING], [2, SWING], [1, SWING], [0, SWING]][bar % 4];
        if (place === answers[0] && !isHushed) for (const note of CHORDS[bar]) sound('piano', at + answers[1] * TEMPO, note, 0.075);
        if (bar % 4 === 3 && place === 2 && !isHushed) [14, 12, 10].forEach((note, i) => sound('piano', at + (i * TEMPO) / 3 + SWING * TEMPO, note + 5, 0.07));
        beat += 1;
        next += TEMPO;
    }
    /** The trio starts, and goes on until the page is closed or hidden */
    function trio() {
        if (!wake() || clock) return;
        next = band.context.currentTime + 0.08;
        clock = setInterval(() => {
            if (next < band.context.currentTime) next = band.context.currentTime + 0.05;
            while (next < band.context.currentTime + 0.3) strike();
        }, 80);
    }
    const Sound = {
        VOICES,
        RATE,
        trio,
        hush(value) {
            isHushed = value;
        },
        /** Plays notes: [seconds from now, voice, semitones, loud] */
        play(notes) {
            if (!isOn || !wake()) return;
            for (const [when, voice, semitones, loud] of notes) sound(voice, band.context.currentTime + 0.02 + when, semitones, loud);
        },
        get isOn() {
            return isOn;
        },
        set isOn(value) {
            isOn = value;
            if (band) band.knob.gain.setTargetAtTime(isOn ? 1 : 0, band.context.currentTime, 0.02);
        },
    };
    if (typeof document !== 'undefined') document.addEventListener('visibilitychange', () => {
        if (band) (document.hidden ? band.context.suspend() : band.context.resume()).catch(() => {});
    });
    return Sound;
})();
if (typeof module !== 'undefined') module.exports = Sound;
