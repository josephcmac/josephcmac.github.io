'use strict';

// Tests the sound of Sperner's Curse, Tucker's Curse and the Bus Stop Game without a browser. It takes a few seconds:
//   node assets/js/sound.verify.js
//
// It measures the voices, checks that the music says what the pages say about it, and that no recording has come in.

const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const { RATE, HOME, VOICES, ENDINGS } = require('./sound.js');

const ROOT = path.join(__dirname, '..', '..');
const games = path.join(ROOT, 'portfolio');
const Sperner = {
    ...require(path.join(games, 'sperners-curse', 'fog.js')),
    ...require(path.join(games, 'sperners-curse', 'engine.js')),
    ...require(path.join(games, 'sperners-curse', 'triangulation.js')),
    sound: require(path.join(games, 'sperners-curse', 'sound.js')),
};
const Tucker = {
    ...require(path.join(games, 'tuckers-curse', 'fog.js')),
    ...require(path.join(games, 'tuckers-curse', 'engine.js')),
    ...require(path.join(games, 'tuckers-curse', 'triangulation.js')),
    sound: require(path.join(games, 'tuckers-curse', 'sound.js')),
};
const Bus = {
    ...require(path.join(games, 'bus-stop-game', 'engine.js')),
    sound: require(path.join(games, 'bus-stop-game', 'sound.js')),
};

const random = Bus.createRandom(7);
const pick = (values) => values[Math.floor(random() * values.length)];
let passed = 0;
let total = 0;

function test(name, run) {
    total += 1;
    try {
        const report = run();
        passed += 1;
        console.log('✓ ' + name + (report ? ': ' + report : ''));
    } catch (error) {
        console.error('✗ ' + name + '\n  ' + error.message);
        process.exitCode = 1;
    }
}

/** Notes that the page can play: voices that exist, pitches within two octaves, and nothing too loud or in the past */
function assertNotes(notes) {
    assert.ok(notes.length > 0);
    for (const [when, voice, pitch, loud] of notes) {
        assert.ok(when >= 0 && when < 8 && voice in VOICES && Number.isInteger(pitch) && Math.abs(pitch) <= 24, String([when, voice, pitch]));
        assert.ok(loud > 0 && loud <= 0.6, voice + ' ' + loud);
    }
}

/** How strong a tone is in these samples */
function strength(samples, hertz) {
    let [re, im] = [0, 0];
    samples.forEach((sample, i) => {
        // The edges of the window are soft, so that a tone does not leak far to its sides.
        const value = sample * Math.sin((Math.PI * i) / samples.length) ** 2;
        re += value * Math.cos((2 * Math.PI * hertz * i) / RATE);
        im += value * Math.sin((2 * Math.PI * hertz * i) / RATE);
    });
    return Math.hypot(re, im);
}

test('every voice stays in bounds and ends in silence', () => {
    for (const [name, voice] of Object.entries(VOICES)) {
        const samples = voice(random);
        assert.ok(samples.every((sample) => Number.isFinite(sample) && Math.abs(sample) <= 0.8 + 1e-6), name);
        assert.equal(Math.abs(samples.at(-1)), 0, name);
        const average = samples.reduce((sum, sample) => sum + sample, 0) / samples.length;
        assert.ok(Math.abs(average) < 0.02, name + ': ' + average);
    }
    return Object.keys(VOICES).length + ' voices';
});

test('the voices with a pitch are in tune with each other', () => {
    const cents = ['bell', 'marimba', 'string', 'low'].map((name) => {
        const samples = VOICES[name](random).slice(0, RATE);
        const offsets = Array.from({ length: 121 }, (_, i) => i - 60);
        const loud = offsets.map((offset) => strength(samples, HOME * 2 ** (offset / 1200)));
        return [name, offsets[loud.indexOf(Math.max(...loud))]];
    });
    // An untrained ear begins to hear a difference at about 5 to 10 hundredths of a semitone.
    for (const [name, offset] of cents) {
        assert.ok(Math.abs(offset) <= 5, name + ' is ' + offset + ' cents off');
    }
    return cents.map(([name, offset]) => name + ' ' + offset).join(', ') + ' cents';
});

test("Sperner's Curse: the music walks along edges and plays exactly the colours that it meets", () => {
    const { NOTES, BASSES, STEP, STEPS, walk, neighboursOf, phrase, pitchOf } = Sperner.sound;
    let notes = 0;
    for (const size of ['small', 'medium', 'large']) {
        for (let game = 0; game < 20; game += 1) {
            const board = Sperner.generateTriangulation({ size });
            const state = Sperner.createGame(board);
            const joined = new Set(board.edges.flatMap(({ a, b }) => [a + ' ' + b, b + ' ' + a]));
            assert.equal(board.vertices.reduce((sum, { id }) => sum + neighboursOf(board, id).length, 0), joined.size);
            while (state.status === 'playing') {
                const way = walk(board, state.vertexColors, random);
                assert.equal(way.length, STEPS);
                assert.ok(state.vertexColors[way[0]] !== null);
                assert.ok(way.every((id, i) => i === 0 || joined.has(way[i - 1] + ' ' + id)));
                // The same dice give the same walk, so that the notes can be compared with it.
                const seed = Math.floor(1e9 * random());
                const same = walk(board, state.vertexColors, Bus.createRandom(seed));
                const music = phrase(board, state.vertexColors, Bus.createRandom(seed));
                assertNotes(music.notes);
                assert.ok(BASSES.includes(music.notes[0][2]));
                assert.deepEqual(
                    music.notes.slice(1).map(([when, , pitch]) => [when, pitch]),
                    same.flatMap((id, i) => (state.vertexColors[id] === null ? [] : [[i * STEP, pitchOf(board.vertices[id], state.vertexColors[id])]])),
                );
                assert.ok(music.notes.slice(1).every(([, , pitch]) => NOTES.includes((pitch + 24) % 12)));
                notes += music.notes.length - 1;
                const move = pick(Sperner.getLegalMoves(state));
                Sperner.applyMove(state, move.vertex, move.colour);
            }
        }
    }
    return notes + ' notes';
});

test("Tucker's Curse: the second half of the music is the first half upside down", () => {
    const { DISTANCE, STEP, phrase, pitchOf } = Tucker.sound;
    for (const label of [1, 2]) {
        assert.equal(pitchOf(label) + pitchOf(-label), 0);
        assert.equal(pitchOf(label), DISTANCE[label]);
    }
    let phrases = 0;
    for (const size of ['small', 'medium', 'large']) {
        for (let game = 0; game < 20; game += 1) {
            const state = Tucker.createGame(Tucker.generateBoard(size));
            while (state.status === 'playing') {
                for (let i = 0; i < 4; i += 1) {
                    const { notes, length } = phrase(state, random);
                    assertNotes(notes);
                    const line = notes.filter(([, voice]) => voice === 'string');
                    const half = line.length / 2;
                    assert.ok(Number.isInteger(half) && Math.abs(length - line.length * STEP) < 1e-9);
                    for (let note = 0; note < half; note += 1) {
                        assert.equal(line[note][2] + line[note + half][2], 0);
                    }
                    phrases += 1;
                }
                const move = pick(Tucker.getLegalMoves(state));
                Tucker.applyMove(state, move.vertex, move.label);
            }
        }
    }
    return phrases + ' phrases';
});

test('in the fog, the music gives no hidden colour and no hidden label away', () => {
    let hidden = 0;
    const HIDDEN = Sperner.HIDDEN;
    for (let game = 0; game < 40; game += 1) {
        const colours = Sperner.createGame(Sperner.generateTriangulation({ size: 'medium' }));
        const labels = Tucker.createGame(Tucker.generateBoard('medium'));
        for (let i = 0; i < 8; i += 1) {
            const colour = pick(Sperner.getSafeMoves(colours));
            Sperner.applyMove(colours, colour.vertex, colour.colour);
            const label = pick(Tucker.getSafeMoves(labels));
            Tucker.applyMove(labels, label.vertex, label.label);
            for (const player of [0, 1, null]) {
                const seen = Sperner.view(colours, player).vertexColors;
                const seed = Math.floor(1e9 * random());
                // The music is the same as if the hidden vertices had no colour at all.
                assert.deepEqual(
                    Sperner.sound.phrase(colours.board, seen, Bus.createRandom(seed)),
                    Sperner.sound.phrase(colours.board, seen.map((value) => (value === HIDDEN ? null : value)), Bus.createRandom(seed)),
                );
                const view = Tucker.view(labels, player);
                for (const { pitch, loud } of Tucker.sound.melody(view, view.board.vertices.map(({ id }) => id)).filter((_, id) => view.labels[id] === HIDDEN)) {
                    assert.deepEqual([pitch, loud], [0, 0.05]);
                    hidden += 1;
                }
                hidden += seen.filter((value) => value === HIDDEN).length;
            }
        }
    }
    return hidden + ' hidden vertices';
});

test('Bus Stop Game: whoever stands is a note, whoever sits is a rest, and the music knows nothing more', () => {
    const { STEP, SCALE, phrase } = Bus.sound;
    for (const { settings } of Bus.LEVELS) {
        for (let i = 0; i < 200; i += 1) {
            const round = Bus.playRound(settings, random);
            const { notes } = phrase(round.stands, random);
            assertNotes(notes);
            const line = notes.filter(([, voice]) => voice === 'marimba');
            assert.deepEqual(line.map(([when]) => Math.round(when / STEP)), [...round.stands].flatMap((stands, person) => (stands ? [person] : [])));
            assert.ok(line.every(([, , pitch]) => SCALE.includes(pitch)));
        }
    }
    // It is given nobody but the crowd that is drawn.
    const ui = fs.readFileSync(path.join(games, 'bus-stop-game', 'ui.js'), 'utf8');
    assert.match(ui, /phrase: \(random\) => window\.BusStopSound\.phrase\(crowd, random\)/);
    assert.equal(phrase.length, 2);
});

test('every sound of the three games can be played', () => {
    const board = Sperner.generateTriangulation({ size: 'small' });
    const kinds = Object.keys(ENDINGS);
    const sounds = [
        ...[0, 1, 2].flatMap((colour) => board.vertices.flatMap((vertex) => [true, false].map((other) => Sperner.sound.cues.place(vertex, colour, other)))),
        ...kinds.map((kind) => Sperner.sound.cues.end(kind)),
        ...[1, -1, 2, -2].flatMap((label) => [
            ...[true, false].map((edge) => Tucker.sound.cues.place(label, edge)),
            ...kinds.map((kind) => Tucker.sound.cues.end(label, kind)),
        ]),
        ...[Sperner, Tucker].flatMap(({ sound }) => [sound.cues.pick(), sound.cues.undo(), sound.cues.begin()]),
        ...[true, false].flatMap((bus) => [true, false].map((right) => Bus.sound.cues.open(bus, right))),
        ...[true, false].map(Bus.sound.cues.change),
        Sperner.sound.cues.hide(),
        Tucker.sound.cues.hide(),
        Bus.sound.cues.next(),
        Bus.sound.cues.begin(),
        ...Array.from({ length: 50 }, () => Bus.sound.cues.summary(Array.from({ length: 10 }, () => random() < 0.6))),
    ];
    sounds.forEach(assertNotes);
    // Each program asks only for sounds that exist, and for all of them.
    for (const [folder, { sound }] of [['sperners-curse', Sperner], ['tuckers-curse', Tucker], ['bus-stop-game', Bus]]) {
        const asked = fs.readFileSync(path.join(games, folder, 'ui.js'), 'utf8').matchAll(/sound\.cue\('(\w+)'/g);
        assert.deepEqual([...new Set([...asked].map((match) => match[1]))].sort(), Object.keys(sound.cues).sort(), folder);
    }
    return sounds.length + ' sounds';
});

test('the site has no recording, and loads none from anywhere', () => {
    const files = execFileSync('git', ['ls-files', '-co', '--exclude-standard'], { cwd: ROOT, encoding: 'utf8' }).trim().split('\n');
    assert.deepEqual(files.filter((file) => /\.(mp3|ogg|oga|opus|wav|m4a|aac|flac|aiff?|mid|midi|weba|webm|mp4|sf2)$/i.test(file)), []);
    const texts = files.filter((file) => /\.(html|js|mjs|ts|tsx)$/.test(file) && !file.endsWith('sound.verify.js') && fs.existsSync(path.join(ROOT, file)));
    for (const file of texts) {
        const text = fs.readFileSync(path.join(ROOT, file), 'utf8');
        // Three.js brings a loader for sounds with it, which the game of the cat never uses.
        const own = file.endsWith('jewel.js') ? text.replace(/decodeAudioData/g, '') : text;
        assert.doesNotMatch(own, /<audio\b|data:audio\/|decodeAudioData|new Audio\(/, file);
    }
    return files.length + ' files';
});

test('every page of the three games loads the sound and has its button, turned on and in its language', () => {
    let pages = 0;
    for (const [folder, name] of [['sperners-curse', 'Sperner'], ['tuckers-curse', 'Tucker'], ['bus-stop-game', 'Bus']]) {
        const { LANGUAGES, translate } = require(path.join(games, folder, 'strings.js'));
        const htmls = fs.readdirSync(path.join(games, folder)).filter((file) => file.endsWith('.html'));
        assert.equal(htmls.length, LANGUAGES.length, name);
        for (const file of htmls) {
            const html = fs.readFileSync(path.join(games, folder, file), 'utf8');
            const language = html.match(/<html lang="([^"]+)"/)[1];
            const place = html.match(/id="sound-button" aria-pressed="true">\S+ <span id="sound-state" aria-hidden="true">([^<]+)</);
            assert.equal(place?.[1], translate(language, 'sound.on'), folder + '/' + file);
            const order = ['../../assets/js/sound.js', '"sound.js', '"ui.js'].map((script) => html.indexOf(script));
            assert.ok(order[0] > 0 && order[0] < order[1] && order[1] < order[2], folder + '/' + file);
            pages += 1;
        }
    }
    return pages + ' pages';
});

console.log('\n' + passed + '/' + total + ' checks passed.');
