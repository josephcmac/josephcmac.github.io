// Checks Is She Bluffing?: node portfolio/is-she-bluffing/verify.js
//
// The exact chances of a bluffer are compared with many simulated evenings, in which she guesses as the lots allow. The
// plans that the game calls sound are judged again, and so are the same plans with one mistake. The numbers in the
// texts are calculated again in all ten languages, and the ten texts and pages are compared with each other.
'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Chances = require('./chances.js');
const Rules = require('./rules.js');
const Engine = require('./engine.js');
const Commissions = require('./commissions.js');

const CODES = ['en', 'pt', 'fr', 'es', 'it', 'de', 'he', 'ar', 'zh', 'ja'];
const TAGS = ['en-GB', 'pt-PT', 'fr-FR', 'es-ES', 'it-IT', 'de-DE', 'he-IL', 'ar', 'zh-CN', 'ja-JP'];
const TEXTS = Object.fromEntries(CODES.map((code) => [code, require(`./text.${code}.js`)]));
const HARMFUL = Object.keys(Engine.REQUESTS).filter((id) => !Engine.REQUESTS[id].isHarmless);
const HARMLESS = Object.keys(Engine.REQUESTS).filter((id) => Engine.REQUESTS[id].isHarmless);
const pageOf = (code) => (code === 'en' ? 'index.html' : `index.${code}.html`);
const thousand = (p) => Math.round(1000 * p);

const tests = [];
function test(name, run) {
    tests.push({ name, run });
}

/** Every text of a language with its place, for example "bar.brief" */
function flat(value, at = '') {
    if (typeof value === 'string') return [[at, value]];
    return Object.entries(value).flatMap(([key, inner]) => flat(inner, at ? `${at}.${key}` : key));
}

/** One evening of somebody who tastes nothing: the lots are drawn, and she names as many cups of a kind as there are */
function guessedRight({ evenings, pots, cups, draw }, random) {
    const isPots = draw.startsWith('pots');
    const each = isPots ? cups : 1;
    const inEvening = isPots ? pots : pots * cups;
    const blocks = { coin: 0, 'pots-coin': 0, all: 1, 'pots-all': 1, evening: evenings, 'pots-evening': evenings, pot: evenings * pots }[draw];
    const things = evenings * inEvening;
    if (!blocks) return each * Array.from({ length: things }, () => random() < 0.5).filter(Boolean).length;
    let right = 0;
    for (let i = 0; i < blocks; i += 1) {
        const half = Array.from({ length: things / blocks }, (_, j) => j % 2 === 0);
        const [lots, names] = [Rules.shuffle(half, random), Rules.shuffle(half, random)];
        right += lots.filter((kind, j) => kind === names[j]).length;
    }
    return each * right;
}

/** A commission as the player gets it, with the statistician's plan */
function commission([share, potNoise, tired, holds, ladies, wholePots, asks, pot, evening, budget, reference]) {
    const world = { share, potNoise, tired, holds, ladies, wholePots: Boolean(wholePots), asks: asks.split(' '), price: { cup: 1, pot, evening, stranger: 15 }, budget };
    const [evenings, pots, cups, draw, bar, spill] = reference;
    return { world, plan: { evenings, pots, cups, draw, bar, spill, server: 'stranger', making: 'mixed', grants: Engine.right(world) } };
}
const POOL = Commissions.POOL.map(commission);

test('night 1: a bluffer without help finds all eight cups once in 70 nights', () => {
    assert.equal(Math.round(1 / Chances.bluffer(8, 4)), 70);
});

test('night 2: the plan of the statistician keeps both limits, and eight cups cannot', () => {
    assert.ok(Chances.bluffer(18, 7) <= 0.05 && Chances.gift(18, 7) >= 0.8);
    for (let bar = 0; bar <= 4; bar += 1) assert.ok(Chances.bluffer(8, bar) > 0.05 || Chances.gift(8, bar) < 0.8);
});

test('the chances of a bluffer agree with 40,000 simulated evenings for each way to draw lots', () => {
    const random = Rules.generator(1935);
    const plans = [
        { evenings: 1, pots: 3, cups: 4, draw: 'all' }, { evenings: 2, pots: 2, cups: 4, draw: 'evening' }, { evenings: 2, pots: 3, cups: 4, draw: 'pot' }, { evenings: 2, pots: 2, cups: 4, draw: 'coin' },
        { evenings: 2, pots: 4, cups: 3, draw: 'pots-all' }, { evenings: 3, pots: 4, cups: 2, draw: 'pots-evening' }, { evenings: 2, pots: 5, cups: 2, draw: 'pots-coin' },
    ];
    for (const plan of plans) {
        const exact = Engine.guesses(plan);
        assert.ok(Math.abs(exact.reduce((sum, p) => sum + p, 0) - 1) < 1e-12);
        const seen = Array(exact.length).fill(0);
        for (let i = 0; i < 40000; i += 1) seen[guessedRight(plan, random)] += 1 / 40000;
        for (let bar = 0; bar < exact.length; bar += 1) assert.ok(Math.abs(Engine.tail(exact, bar) - Engine.tail(seen, bar)) < 0.012, `${plan.draw}, bar ${bar}`);
    }
});

test('night 3: four plans win, all with lots inside each pot, and every other plan has a reason to lose', () => {
    const won = [];
    for (let pots = 2; pots <= 6; pots += 1) for (const cups of [2, 4, 6]) for (const spread of ['whole', 'all', 'pot']) for (let bar = 1; bar <= (pots * cups) / 2; bar += 1) {
        const judged = Engine.judgePots({ pots, cups, spread, bar });
        if (judged?.wins) won.push(`${pots}x${cups} ${spread} ${bar}`);
        else if (judged) assert.ok(judged.faults.length > 0);
    }
    assert.deepEqual(won, ['3x6 pot 7', '4x6 pot 9', '5x4 pot 8', '6x4 pot 9']);
});

test('night 4: only the right answer to all six wishes wins', () => {
    const three = (list) => list.flatMap((a, i) => list.slice(i + 1).flatMap((b, j) => list.slice(i + j + 2).map((c) => [a, b, c])));
    for (const harmful of three(HARMFUL)) for (const harmless of three(HARMLESS)) for (let answers = 0; answers < 64; answers += 1) {
        const asks = [...harmful, ...harmless];
        const judged = Engine.judgeCharm(asks, asks.filter((_, i) => (answers >> i) & 1));
        assert.equal(judged.wins, answers === 0b111000, `${asks} ${answers}`);
    }
});

test('night 4: the numbers in the texts of all languages are right', () => {
    const [fair] = [Engine.judgeCharm([], [])];
    for (const code of CODES) {
        const T = TEXTS[code].charm;
        for (const id of Object.keys(Engine.REQUESTS)) {
            const isHarmful = HARMFUL.includes(id);
            const judged = Engine.judgeCharm([id], isHarmful ? [id] : []);
            const [changed, before] = isHarmful ? [judged.fooled, fair.fooled] : [judged.found, fair.found];
            if (thousand(changed) === 1000) continue;
            for (const n of [changed, before]) assert.match(T.wishes[id].number, new RegExp(`(^|\\D)${thousand(n)}(\\D|$)`), `${code} ${id}`);
        }
        for (const n of [fair.fooled, fair.found]) assert.match(T.wonNumber, new RegExp(`(^|\\D)${thousand(n)}(\\D|$)`), code);
    }
});

test('night 5: the plan of the statistician wins every commission', () => {
    for (const { world, plan } of POOL) {
        const judged = Engine.audit(world, plan);
        assert.ok(judged.wins && judged.price <= world.budget, JSON.stringify(world));
        assert.deepEqual(Engine.faults(world, plan), []);
    }
});

test('night 5: one mistake is enough to lose, and the game names it', () => {
    for (const { world, plan } of POOL) {
        const mistakes = { server: { server: 'witness' }, making: { making: 'apart' }, spilt: { spill: 'hers' } };
        for (const [name, change] of Object.entries(mistakes)) {
            const bad = { ...plan, ...change };
            assert.ok(!Engine.audit(world, bad).wins && Engine.faults(world, bad).includes(name), `${name} ${JSON.stringify(world)}`);
        }
    }
});

test('night 5: eight cups, as in the famous experiment, win no commission, even with everything else right', () => {
    for (const { world } of POOL) for (const { evenings, pots, cups, draw } of Engine.shapes(world)) {
        if (evenings * pots * cups !== 8) continue;
        for (let bar = 5; bar <= 8; bar += 1) {
            const plan = { evenings, pots, cups, draw, bar, server: 'stranger', making: 'mixed', spill: 'spares', grants: Engine.right(world) };
            assert.ok(!Engine.audit(world, plan).wins, JSON.stringify([world, plan]));
        }
    }
});

test('the texts of the ten languages have the same places, numbers and gaps', () => {
    const english = flat(TEXTS.en);
    const gaps = (text) => [...new Set(text.match(/\{\w+\}/g))].sort().join();
    const numbers = (text) => (text.replace(/\{\w+\}/g, '').match(/\d+/g) ?? []).sort().join();
    for (const code of CODES) {
        const other = flat(TEXTS[code]);
        assert.deepEqual(other.map(([at]) => at), english.map(([at]) => at), code);
        other.forEach(([at, text], i) => {
            assert.ok(text.trim(), `${code} ${at}`);
            assert.equal(gaps(text), gaps(english[i][1]), `${code} ${at}`);
            if (!text.includes('.html')) assert.equal(numbers(text), numbers(english[i][1]), `${code} ${at}`);
        });
    }
});

test('the links lead to pages of this site in the same language', () => {
    for (const code of CODES) {
        const links = flat(TEXTS[code]).filter(([, text]) => text.endsWith('.html') && !text.startsWith('..')).map(([, text]) => text);
        assert.ok(links.length > 10);
        for (const link of links) {
            assert.ok(code === 'en' ? !/\.\w\w\.html$/.test(link) : link.endsWith(`.${code}.html`), link);
            assert.ok(fs.existsSync(path.join(__dirname, TEXTS[code].blog, link)), `${code} ${link}`);
        }
        const services = path.join(__dirname, TEXTS[code].statistician.url);
        assert.ok(fs.existsSync(services.endsWith('.html') ? services : path.join(services, 'index.html')), services);
    }
});

test('the ten pages differ only in their words', () => {
    const shape = (code) => fs.readFileSync(path.join(__dirname, pageOf(code)), 'utf8')
        .replace(/(content|title|lang)="[^"]*"/g, '$1').replace(/ dir="rtl"/, '').replace(/\?v=\w+/g, '').replaceAll(`text.${code}.js`, 'text.js')
        .replace(/href="[^"]*"/g, 'href').replace(/>[^<]*</g, '><');
    CODES.forEach((code, i) => {
        assert.equal(shape(code), shape('en'), code);
        const page = fs.readFileSync(path.join(__dirname, pageOf(code)), 'utf8');
        assert.ok(page.includes(`<html lang="${TAGS[i]}"${['he', 'ar'].includes(code) ? ' dir="rtl"' : ''}>`), code);
        for (const [j, tag] of TAGS.entries()) assert.ok(page.includes(`hreflang="${tag}" href="https://josephcmac.github.io/portfolio/is-she-bluffing/${CODES[j] === 'en' ? '' : pageOf(CODES[j])}"`), `${code} ${tag}`);
    });
});

let failures = 0;
for (const { name, run } of tests) {
    try {
        run();
        console.log('ok - ' + name);
    } catch (error) {
        failures += 1;
        console.error('not ok - ' + name + '\n  ' + error.message.slice(0, 600));
    }
}
console.log('\n' + (tests.length - failures) + '/' + tests.length + ' verification checks passed.');
process.exitCode = failures ? 1 : 0;
