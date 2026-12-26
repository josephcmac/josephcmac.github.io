// Checks the Bus Stop Game: node portfolio/bus-stop-game/verify.js
//
// The exact chances are compared with two other ways to find them: a calculation that follows every single person, and
// many simulated rounds. Every number in the texts of the pages is calculated again.
'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Engine = require('./engine.js');
const { LANGUAGES, ROWS, translate } = require('./strings.js');

const LEVELS = Engine.LEVELS.map(({ settings }) => settings);
const BUSES = [false, true];

const tests = [];
function test(name, run) {
    tests.push({ name, run });
}

function sum(values) {
    return values.reduce((total, value) => total + value, 0);
}

/** The chance that more than half of the crowd stands, without the bus and with it */
function moreThanHalf(settings) {
    return Engine.analyse(settings).counts.map((chances) =>
        sum(chances.filter((_, standing) => standing > settings.people / 2)),
    );
}

/** How often somebody is right who says "bus" if more than half of the crowd stands */
function trusting(settings) {
    const [without, withBus] = moreThanHalf(settings);
    return settings.prior * withBus + (1 - settings.prior) * (1 - without);
}

/**
 * The same table as `pairLaw`, but without its short cut: a state says of every single person whether they stand.
 * The first people in the crowd are the watchers.
 */
function lawOfEveryPerson({ people, watchers, enough, high, low, looks }, bus) {
    let law = new Float64Array(2 ** people);
    law[0] = 1;
    const countOf = (state) => state.toString(2).replaceAll('0', '').length;
    const counts = Array.from(law, (_, state) => countOf(state));
    for (let step = 0; step < looks * people; step += 1) {
        const next = new Float64Array(law.length);
        law.forEach((chance, state) => {
            for (let person = 0; person < people; person += 1) {
                const others = state & ~(1 << person);
                const hasReason = person < watchers ? bus : counts[others] >= enough;
                const stands = hasReason ? high : low;
                next[others | (1 << person)] += (chance * stands) / people;
                next[others] += (chance * (1 - stands)) / people;
            }
        });
        law = next;
    }
    const table = Array.from({ length: watchers + 1 }, () => new Array(people - watchers + 1).fill(0));
    law.forEach((chance, state) => {
        table[counts[state & (2 ** watchers - 1)]][counts[state >> watchers]] += chance;
    });
    return table;
}

/** All settings that take one value of each list */
function combine(lists) {
    return Object.entries(lists).reduce(
        (all, [name, values]) => all.flatMap((one) => values.map((value) => ({ ...one, [name]: value }))),
        [{}],
    );
}

// --- The rules of a round ---

test('a round tells how its crowd came about', () => {
    const random = Engine.createRandom(1);
    for (const settings of LEVELS) {
        for (let i = 0; i < 200; i += 1) {
            const { watches, stands, changes, steps } = Engine.playRound(settings, random);
            assert.equal(sum([...watches]), settings.watchers);
            assert.equal(steps, settings.people * settings.looks);
            const crowd = new Uint8Array(settings.people);
            let last = 0;
            for (const change of changes) {
                assert.ok(change.step > last && change.step <= steps);
                assert.notEqual(crowd[change.person] === 1, change.stands, 'a change changes something');
                crowd[change.person] = change.stands ? 1 : 0;
                last = change.step;
            }
            assert.deepEqual(crowd, stands);
        }
    }
});

test('the same seed gives the same rounds, and other seeds give other rounds', () => {
    const rounds = (seed) => {
        const random = Engine.createRandom(seed);
        return JSON.stringify(Array.from({ length: 3 }, () => Engine.playRound(LEVELS[2], random)));
    };
    assert.equal(rounds(7), rounds(7));
    assert.equal(new Set([0, 1, 2, 3, 4294967295].map(rounds)).size, 5);
});

test('the random numbers are spread evenly', () => {
    const cells = new Array(20).fill(0);
    const random = Engine.createRandom(3);
    for (let i = 0; i < 200000; i += 1) {
        const number = random();
        assert.ok(number >= 0 && number < 1);
        cells[Math.floor(number * 20)] += 1;
    }
    // Chi-squared with 19 degrees of freedom: it is above 43.8 in 1 of 1,000 cases.
    assert.ok(sum(cells.map((count) => (count - 10000) ** 2 / 10000)) < 43.8);
});

// --- Exact chances ---

test('the exact chances agree with a calculation that follows every single person', () => {
    const cases = combine({
        people: [6],
        watchers: [0, 1, 3, 5, 6],
        enough: [1, 2, 4, 5],
        high: [0.9, 1],
        low: [0, 0.35],
        looks: [1, 7],
    });
    for (const settings of cases) {
        for (const bus of BUSES) {
            const expected = lawOfEveryPerson(settings, bus);
            const law = Engine.pairLaw(settings, bus);
            assert.equal(law.length, settings.watchers + 1);
            law.forEach((row, w) => {
                assert.equal(row.length, expected[w].length);
                row.forEach((chance, f) => assert.ok(Math.abs(chance - expected[w][f]) < 1e-13, JSON.stringify(settings)));
            });
        }
    }
});

test('the exact chances add up to 1, for the largest and the smallest crowds too', () => {
    const { people, watchers, enough, looks } = Engine.LIMITS;
    const cases = combine({
        people: [people.min, people.max],
        watchers: [watchers.min, 7, watchers.max],
        enough: [enough.min, 9, enough.max],
        high: [0.5, 1],
        low: [0, 0.5],
        looks: [looks.min, looks.max],
        prior: [0.1, 0.9],
        marked: BUSES,
    });
    for (const settings of cases.map(Engine.fit)) {
        const { counts, watching, best } = Engine.analyse(settings);
        for (const chances of [...counts, ...watching]) {
            assert.ok(chances.every((chance) => chance >= 0));
            assert.ok(Math.abs(sum(chances) - 1) < 1e-11);
        }
        const { prior } = settings;
        assert.ok(Math.abs(best.right - prior * best.withBus - (1 - prior) * best.without) < 1e-12);
        // Always the same answer is right this often, so the best guess cannot be right less often.
        assert.ok(best.right > Math.max(prior, 1 - prior) - 1e-11 && best.right < 1 + 1e-11);
    }
});

test('simulated rounds agree with the exact chances in every level', () => {
    const rounds = 20000;
    // In a crowd with little time, one step more or less makes a difference.
    const hurried = { people: 10, watchers: 4, enough: 2, high: 0.95, low: 0.05, prior: 0.3, looks: 1, marked: true };
    const isNear = (share, chance, size) =>
        Math.abs(share - chance) <= 4.5 * Math.sqrt((chance * (1 - chance)) / size) + 1.5 / size;
    [...LEVELS, hurried].forEach((settings, level) => {
        const random = Engine.createRandom(100 + level);
        const { counts, chanceOfBus, best } = Engine.analyse(settings);
        const seen = BUSES.map(() => new Array(settings.people + 1).fill(0));
        const tally = Engine.emptyTally();
        const watched = new Array(settings.people).fill(0);
        for (let i = 0; i < rounds; i += 1) {
            const round = Engine.playRound(settings, random);
            round.watches.forEach((watches, place) => (watched[place] += watches));
            const standing = Engine.countStanding(round);
            seen[round.bus ? 1 : 0][standing.all] += 1;
            Engine.addGuess(tally, round.bus, Engine.bestGuess(chanceOfBus(standing)) ?? random() < 0.5);
        }
        // A watcher can be in every place equally often, so the places tell the visitor nothing.
        assert.ok(watched.every((count) => isNear(count / rounds, settings.watchers / settings.people, rounds)));
        const [without, withBus] = seen.map(sum);
        assert.ok(isNear(withBus / rounds, settings.prior, rounds));
        seen.forEach((row, bus) =>
            row.forEach((count, standing) => {
                const size = bus ? withBus : without;
                assert.ok(isNear(count / size, counts[bus][standing], size), `level ${level + 1}: ${standing} standing`);
            }),
        );
        const rates = Engine.rates(tally);
        assert.ok(isNear(rates.right, best.right, rounds), `level ${level + 1}: accuracy`);
        assert.ok(isNear(rates.withBus, best.withBus, withBus), `level ${level + 1}: sensitivity`);
        assert.ok(isNear(rates.without, best.without, without), `level ${level + 1}: specificity`);
    });
});

test('where everybody watches the road, the number of people standing is binomial', () => {
    const { people, high, low } = LEVELS[0];
    const { counts } = Engine.analyse(LEVELS[0]);
    [low, high].forEach((stands, bus) => {
        let ways = 1;
        for (let standing = 0; standing <= people; standing += 1) {
            const chance = ways * stands ** standing * (1 - stands) ** (people - standing);
            assert.ok(Math.abs(counts[bus][standing] - chance) < 1e-8);
            ways = (ways * (people - standing)) / (standing + 1);
        }
    });
});

test('no rule for guessing from the number of people is right more often than the best guess', () => {
    const cases = combine({ people: [10], watchers: [0, 2, 5], enough: [2, 4, 8], high: [0.9], low: [0.1], looks: [5] });
    for (const settings of cases.flatMap((one) => [0.5, 0.3, 0.8].map((prior) => ({ ...one, prior, marked: false })))) {
        const { counts, best } = Engine.analyse(settings);
        let highest = 0;
        for (let rule = 0; rule < 2 ** 11; rule += 1) {
            const right = sum(counts[0].map((chance, z) => (rule >> z) & 1 ? settings.prior * counts[1][z] : (1 - settings.prior) * chance));
            highest = Math.max(highest, right);
        }
        assert.ok(Math.abs(highest - best.right) < 1e-12, JSON.stringify(settings));
    }
});

test('to know who the watchers are never makes the best guess worse', () => {
    const cases = combine({ people: [12], watchers: [0, 1, 4, 12], enough: [2, 5, 11], high: [0.8, 1], low: [0, 0.2], looks: [1, 20] });
    for (const settings of cases.flatMap((one) => [0.5, 0.2].map((prior) => ({ ...one, prior })))) {
        const [counted, marked] = BUSES.map((isMarked) => Engine.analyse({ ...settings, marked: isMarked }).best.right);
        assert.ok(marked > counted - 1e-12);
        // With people of one kind only, there is nothing to know.
        if (settings.watchers === 0 || settings.watchers === settings.people) {
            assert.ok(Math.abs(marked - counted) < 1e-12);
        }
    }
});

test('a crowd that does not see the road says nothing about the bus', () => {
    for (const settings of [LEVELS[4], { ...LEVELS[4], prior: 0.7 }]) {
        const { counts, chanceOfBus, best } = Engine.analyse(settings);
        assert.deepEqual(counts[0], counts[1]);
        for (let followers = 0; followers <= settings.people; followers += 1) {
            const chance = chanceOfBus({ watchers: 0, followers });
            assert.ok(Math.abs(chance - settings.prior) < 1e-12);
            assert.equal(Engine.bestGuess(chance), settings.prior === 0.5 ? null : true);
        }
        assert.ok(Math.abs(best.right - settings.prior) < 1e-11);
    }
});

// --- Settings and counts ---

test('settings are brought within the limits', () => {
    const wild = { people: 14.4, watchers: 99, enough: 40, high: 0.1 + 0.2, low: 9, prior: -1, looks: 7, marked: 1 };
    const fitted = { people: 14, watchers: 14, enough: 13, high: 0.5, low: 0.5, prior: 0.1, looks: 7, marked: true };
    assert.deepEqual(Engine.fit(wild), fitted);
    assert.equal(Engine.fit({ ...wild, prior: 0.1 + 0.2 }).prior, 0.3);
    for (const settings of LEVELS) {
        assert.deepEqual(Engine.fit(settings), { ...settings });
    }
});

test('the confusion matrix puts every guess in its place', () => {
    const tally = Engine.emptyTally();
    assert.deepEqual(Engine.rates(tally), { total: 0, right: null, withBus: null, without: null });
    const guesses = [[true, true, 3], [true, false, 1], [false, true, 2], [false, false, 4]];
    guesses.forEach(([bus, guess, times]) => {
        for (let i = 0; i < times; i += 1) {
            Engine.addGuess(tally, bus, guess);
        }
    });
    assert.deepEqual(tally, { busBus: 3, busNone: 1, noneBus: 2, noneNone: 4 });
    assert.deepEqual(Engine.rates(tally), { total: 10, right: 0.7, withBus: 0.75, without: 4 / 6 });
});

// --- What the texts say ---

test('what the texts say without a number is true', () => {
    // Levels 1 and 2 look the same: less than 0.001 percentage points apart.
    const [first, second] = LEVELS.map((settings) => Engine.analyse(settings));
    first.counts.forEach((chances, bus) =>
        chances.forEach((chance, standing) => assert.ok(Math.abs(chance - second.counts[bus][standing]) < 1e-5)),
    );
    // Level 4: more than half of the crowd stands in fewer than 1 of 1,000 rounds, and "bus" is better from 3 on.
    assert.ok(moreThanHalf(LEVELS[3]).every((chance) => chance < 0.001));
    const { chanceOfBus } = Engine.analyse(LEVELS[3]);
    for (let standing = 0; standing <= 20; standing += 1) {
        const watchers = Math.min(3, standing);
        assert.equal(Engine.bestGuess(chanceOfBus({ watchers, followers: standing - watchers })), standing >= 3);
    }
    // Level 5: the same with the bus and without it.
    assert.equal(...moreThanHalf(LEVELS[4]));
    // The second experiment: with a bus, more than half of the crowd of level 3 stands almost always.
    assert.ok(moreThanHalf(LEVELS[2])[1] > 0.9999);
    // The third one: without mistakes, only watchers stand, and only if the bus is there.
    const flawless = { ...LEVELS[2], low: 0 };
    assert.ok(Engine.analyse(flawless).best.right > 0.999);
    assert.equal(Engine.pairLaw(flawless, false)[0][0], 1);
    assert.ok(Engine.pairLaw(flawless, true).every((row) => row.slice(1).every((chance) => chance === 0)));
    // Every level has 400 steps and an even chance of the bus, and people stand with the chances 0.9 and 0.1.
    for (const { people, looks, prior, high, low } of LEVELS) {
        assert.deepEqual([people * looks, prior, high, low], [400, 0.5, 0.9, 0.1]);
    }
});

const read = (...names) => fs.readFileSync(path.join(__dirname, ...names), 'utf8');
const pages = LANGUAGES.map((language) => {
    const file = language === 'en-GB' ? 'index.html' : 'index.' + language.slice(0, 2) + '.html';
    // The address of the English page is that of the folder.
    const address = 'https://josephcmac.github.io/portfolio/bus-stop-game/' + (file === 'index.html' ? '' : file);
    return { language, file, address, html: read(file), isRightToLeft: ['he-IL', 'ar'].includes(language) };
});

/** A number as a language writes it. Kinds of spaces and invisible marks do not count. */
function written(language, value, options) {
    return simplify(new Intl.NumberFormat(language + '-u-nu-latn', options).format(value));
}

function simplify(text) {
    return text.replace(/&nbsp;|[\u00a0\u2009\u202f]/g, ' ').replace(/[\u200e\u200f]/g, '');
}

test('every number in the texts is right, in every language', () => {
    const [, , easilyLed, hardToMove, , marked] = LEVELS;
    const best = (settings) => Engine.analyse(settings).best.right;
    // At least two of the three watchers
    const majority = Engine.analyse(marked).watching.map(([none, one, two, three]) => [none + one, two + three]);
    const larger = { ...easilyLed, people: 40 };
    const stricter = { ...easilyLed, enough: 8 };
    const shares = [
        moreThanHalf(easilyLed)[0], moreThanHalf(LEVELS[4])[0], best(marked), (majority[0][0] + majority[1][1]) / 2,
        best(larger), best(easilyLed), moreThanHalf(stricter)[0], moreThanHalf(stricter)[1], best(hardToMove),
    ];
    const states = (easilyLed.watchers + 1) * (easilyLed.people - easilyLed.watchers + 1);
    for (const { language, file, html } of pages) {
        const text = simplify(html);
        for (const share of shares) {
            const words = written(language, share, { style: 'percent', minimumFractionDigits: 1, maximumFractionDigits: 1 });
            assert.ok(text.includes(words), file + ': ' + words);
        }
        for (const number of [states, 2 ** easilyLed.people]) {
            assert.ok(text.replace(/<[^>]*>/g, ' ').includes(written(language, number)), file + ': ' + number);
        }
        const lesson = (level) => simplify(translate(language, 'lesson.' + level));
        const whole = (share) => written(language, share, { style: 'percent' });
        assert.ok(lesson(3).includes(whole(moreThanHalf(easilyLed)[0])), file);
        assert.ok(lesson(6).includes(whole(best(marked))) && lesson(6).includes(whole(best(easilyLed))), file);
    }
    // Some of these numbers stand on a page twice. So no other share with a decimal may stand there, and each one must stand
    // as often as in English. A whole number may come more often: "above 50% or below 50%".
    const percentagesOf = (html) => {
        const text = simplify(html.replace(/<script[\s\S]*?<\/script>|<[^>]*>/g, ' '));
        const numbers = [...text.matchAll(/(\d+(?:[.,]\d+)?) ?%/g)].map(([, number]) => number.replace(',', '.'));
        const isWhole = (number) => !number.includes('.');
        return { precise: numbers.filter((number) => !isWhole(number)).sort(), whole: [...new Set(numbers.filter(isWhole))].sort() };
    };
    const known = [...shares, ...LEVELS.map(trusting), ...LEVELS.map(best), 0.999].map((share) => (100 * share).toFixed(1));
    const [english, ...others] = pages.map(({ html }) => percentagesOf(html));
    assert.ok(english.precise.length > 20);
    assert.deepEqual(english.precise.filter((share) => !known.includes(share)), []);
    others.forEach((percentages, i) => assert.deepEqual(percentages, english, pages[i + 1].file));
});

test('the table of the levels is right, in every language', () => {
    for (const { language, file, html } of pages) {
        const table = html.match(/<table class="data-table level-table">([\s\S]*?)<\/table>/)[1];
        const rows = [...table.matchAll(/<tr><th scope="row">.*<\/tr>/g)].map(([row]) =>
            [...row.matchAll(/<t[hd][^>]*>(.*?)<\/t[hd]>/g)].map(([, cell]) => simplify(cell.replace(/<[^>]*>/g, ''))),
        );
        assert.equal(rows.length, LEVELS.length, file);
        const percent = (share) => written(language, share, { style: 'percent', minimumFractionDigits: 1, maximumFractionDigits: 1 });
        const shareWords = (share) =>
            share > 0.999 ? simplify(translate(language, 'chance.over', { chance: percent(0.999) })) : percent(share);
        LEVELS.forEach((settings, level) => {
            const [name, watchers, enough, trustingEvery, best] = rows[level];
            assert.equal(Number.parseInt(name, 10), level + 1, file);
            assert.equal(watchers, String(settings.watchers), file);
            assert.ok(settings.watchers === settings.people ? !/\d/.test(enough) : enough === String(settings.enough), file);
            assert.equal(trustingEvery, shareWords(trusting(settings)), file);
            assert.equal(best, shareWords(Engine.analyse(settings).best.right), file);
        });
    }
});

// --- Words and pages ---

test('every text of the program exists in every language, with the same places for values', () => {
    const places = (text) => (text.match(/\{\w+\}/g) || []).sort();
    for (const [key, row] of Object.entries(ROWS)) {
        assert.equal(row.length, LANGUAGES.length, key);
        for (const text of row) {
            assert.ok(text.length > 0, key);
            assert.deepEqual(places(text), places(row[0]), key);
        }
    }
    // The program asks for these texts and no others: some by their whole key, and some by a key in two parts.
    const script = read('ui.js');
    const asked = new Set(Object.keys(ROWS).filter((key) => script.includes("'" + key + "'")));
    ['busBus', 'busNone', 'noneBus', 'noneNone'].forEach((name) => asked.add('result.' + name));
    ['good', 'unlucky', 'lucky', 'wrong', 'even'].forEach((name) => asked.add('remark.' + name));
    LEVELS.forEach((_, level) => asked.add('level.' + (level + 1)).add('lesson.' + (level + 1)));
    asked.add('level.' + (LEVELS.length + 1));
    assert.deepEqual([...asked].sort(), Object.keys(ROWS).sort());
    const named = [...script.matchAll(/say\('(\w+)'/g), ...script.matchAll(/'([a-z]+\.[A-Za-z]+)'/g)].map((match) => match[1]);
    assert.ok(named.length > 30);
    assert.deepEqual(named.filter((key) => !ROWS[key]), []);
    // The lesson of level 4 calls the button by the name that is written on it.
    for (const { language, file, html } of pages) {
        const label = html.match(/id="guess-bus">[\s\S]*?<\/svg>\s*([^<]+)<\/button>/)[1].trim();
        const quoted = translate(language, 'lesson.4').match(/[“«„「]\u00a0?([^”»“」\u00a0]+)\u00a0?[”»“」]/)[1];
        assert.equal(quoted, label, file);
    }
    assert.equal(translate('fr-CA', 'round', { round: 3 }), translate('fr-FR', 'round', { round: 3 }));
    assert.equal(translate('nl', 'round', { round: 3 }), 'Round 3');
});

test('every page has all that the program looks for', () => {
    const script = read('ui.js');
    const sliders = script.match(/const SLIDERS = \[([^\]]+)\]/)[1].match(/\w+/g);
    assert.deepEqual([...sliders].sort(), Object.keys(Engine.LIMITS).sort());
    const listed = script.match(/for \(const id of \[([\s\S]+?)\.\.\.SLIDERS/)[1].match(/[\w-]+/g);
    const ids = [...listed, ...sliders, ...sliders.map((name) => name + '-value')];
    assert.ok(ids.length > 50);
    for (const { language, file, html } of pages) {
        for (const id of ids) {
            assert.equal(html.split(' id="' + id + '"').length - 1, 1, file + ': ' + id);
        }
        const scripts = [...html.matchAll(/<script src="(\w+)\.js/g)].map((match) => match[1]);
        assert.deepEqual(scripts, ['strings', 'engine', 'scene', 'sound', 'ui'], file);
        for (const [name, { min, max, step }] of Object.entries(Engine.LIMITS)) {
            const slider = `<input type="range" id="${name}" min="${min}" max="${max}" step="${step}">`;
            assert.ok(html.includes(slider), file + ': ' + name);
        }
        const levels = [...html.matchAll(/<input type="radio" name="level" value="(\d)"[^>]* aria-label="([^"]*)"/g)];
        assert.deepEqual(
            levels.map(([, value, name]) => [value, name]),
            Array.from({ length: LEVELS.length + 1 }, (_, i) => [
                String(i + 1),
                i + 1 + '. ' + translate(language, 'level.' + (i + 1)).replaceAll('"', '&quot;'),
            ]),
            file,
        );
    }
});

test('the pages of all languages have the same parts and the same formulas', () => {
    const partsOf = (html) => html.match(/<main[\s\S]*<\/main>/)[0].match(/<\/?[a-z][a-z0-9]*/g).join(' ');
    // Numbers are written in different ways, and all else in a formula is the same.
    const formulasOf = (html) =>
        html.match(/<math[\s\S]*?<\/math>/g).map((formula) => formula.replace(/<(mn|mtext)>[\d.,\s\u00a0\u202f]+<\/\1>/g, '#'));
    const [english, ...others] = pages;
    for (const { file, html } of others) {
        assert.deepEqual(formulasOf(html).sort(), formulasOf(english.html).sort(), file);
        const withoutFormulas = (page) => partsOf(page.replace(/<span class="keep">|<math[\s\S]*?<\/math>/g, '').replace(/<\/span>/g, ''));
        assert.equal(withoutFormulas(html), withoutFormulas(english.html), file);
    }
});

test('every page names its language and all the others, and is in the sitemap', () => {
    const sitemap = read('..', '..', 'sitemap.xml');
    for (const { language, file, address, html, isRightToLeft } of pages) {
        assert.ok(html.includes('<html lang="' + language + '"' + (isRightToLeft ? ' dir="rtl"' : '') + '>'), file);
        assert.ok(html.includes('<link rel="canonical" href="' + address + '">'), file);
        assert.equal(sitemap.split('<loc>' + address + '</loc>').length - 1, 1, file);
        for (const other of pages) {
            const link = 'rel="alternate" hreflang="' + other.language + '" href="' + other.address + '"';
            assert.ok(html.includes('<link ' + link + '>'), file + ': ' + other.language);
        }
    }
});

let failures = 0;
for (const { name, run } of tests) {
    try {
        run();
        console.log('ok - ' + name);
    } catch (error) {
        failures += 1;
        console.error('not ok - ' + name + '\n  ' + error.message);
    }
}
console.log('\n' + (tests.length - failures) + '/' + tests.length + ' verification checks passed.');
process.exitCode = failures ? 1 : 0;
