// Tests the figure "Quantum chaos" of the homepage, and the page that explains it (quantum-chaos/). Run:
//   node assets/js/quantum-chaos.verify.js
// and, for the experiments of which the page gives the number that found the true direction (some minutes, or less with
// the four parts at the same time):
//   node assets/js/quantum-chaos.verify.js --experiments 1/4   … 4/4
//
// The figure is not trusted: each quantity is compared with a law that it should follow, or is calculated in another way.
'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
require('./quantum-chaos.states.js');
const {
    HALF, AREA, SIGMA, P, CROSSING, CROSSINGS, END, RUNS, ANGLES, H, PLACES, COLUMNS, uniform, bessel, inside, Picture, Laboratory,
} = require('./quantum-chaos.js');

const laboratory = new Laboratory(globalThis.stadiumStates);
const { states } = laboratory;
const sum = (values) => values.reduce((total, value) => total + value, 0);
const largest = (values) => values.reduce((most, value) => Math.max(most, Math.abs(value)), 0);

/** The smallest set of directions with 95% of the posterior: its size in degrees, and whether it holds the direction h. */
function region(posterior, h) {
    const order = Array.from(posterior.keys()).sort((a, b) => posterior[b] - posterior[a]);
    const all = sum(Array.from(posterior));
    let held = 0;
    let size = 0;
    while (held < 0.95 * all) {
        held += posterior[order[size]];
        size += 1;
    }
    return { degrees: size * 360 / ANGLES, holds: order.indexOf(h) < size };
}

/** How many experiments the page speaks of. Their seeds are 1, 2, 3, … */
const EXPERIMENTS = 200;
if (process.argv.includes('--experiments')) {
    const [part, parts] = process.argv[process.argv.indexOf('--experiments') + 1].split('/').map(Number);
    const degrees = [];
    let holds = 0;
    let share = 0;
    for (let seed = part; seed <= EXPERIMENTS; seed += parts) {
        const [{ direction }, ...clicks] = laboratory.experiment(seed);
        const found = region(clicks[RUNS - 1].posterior, direction);
        holds += found.holds;
        degrees.push(found.degrees);
        share = Math.max(share, ...clicks.map((click) => click.share));
    }
    degrees.sort((a, b) => a - b);
    console.log(`${degrees.length} experiments: ${holds} regions hold the direction; median size ${degrees[degrees.length >> 1]}°; `
        + `largest |ψ|² / bound ${share.toFixed(3)}`);
    process.exit(share < 1 ? 0 : 1);
}

const results = [];
function test(name, check) {
    try {
        results.push({ name, ok: true, numbers: check() });
    } catch (error) {
        results.push({ name, ok: false, error });
    }
}

/** The points of the walls: the straight one and the round one of the first quarter. */
const walls = Array.from({ length: 60 }, (_, i) => {
    const s = (i + 0.5) / 60 * (HALF + Math.PI / 2);
    return s < HALF ? [s, 1] : [HALF + Math.sin(s - HALF), Math.cos(s - HALF)];
});

/** Points and weights for an integral over the first quarter: Gauss–Legendre in the square and in polar coordinates. */
const quarter = (() => {
    const count = 44;
    const nodes = Array.from({ length: count }, (_, i) => {
        let x = Math.cos(Math.PI * (i + 0.75) / (count + 0.5));
        let slope = 0;
        for (let step = 0; step < 100; step += 1) {
            let [before, here] = [1, x];
            for (let n = 2; n <= count; n += 1) {
                [before, here] = [here, ((2 * n - 1) * x * here - (n - 1) * before) / n];
            }
            slope = count * (x * here - before) / (x * x - 1);
            const move = here / slope;
            x -= move;
            if (Math.abs(move) < 1e-15) {
                break;
            }
        }
        return [(x + 1) / 2, 1 / ((1 - x * x) * slope * slope)];
    });
    return nodes.flatMap(([a, u]) => nodes.flatMap(([b, v]) => [
        { x: a * HALF, y: b, weight: u * v * HALF },
        { x: HALF + a * Math.cos(b * Math.PI / 2), y: a * Math.sin(b * Math.PI / 2), weight: u * v * a * Math.PI / 2 },
    ]));
})();
const table = quarter.map(({ x, y }) => Float64Array.from(laboratory.at(x, y)));

test('The states are zero on the walls, and orthonormal', () => {
    const values = walls.map(([x, y]) => Array.from(laboratory.at(x, y)));
    const typical = 1 / Math.sqrt(AREA);
    const wall = Math.sqrt(sum(values.flat().map((value) => value * value)) / values.flat().length) / typical;
    assert.ok(wall < 0.003);
    let [norms, others] = [0, 0];
    for (let m = 0; m < states.length; m += 1) {
        for (let n = m; n < states.length && states[n].kind === states[m].kind; n += 1) {
            let product = 0;
            for (let i = 0; i < quarter.length; i += 1) {
                product += 4 * quarter[i].weight * table[i][m] * table[i][n];
            }
            if (m === n) {
                norms = Math.max(norms, Math.abs(product - 1));
            } else {
                others = Math.max(others, Math.abs(product));
            }
        }
    }
    assert.ok(norms < 0.003 && others < 0.003);
    return `on the walls ${(100 * wall).toFixed(2)}% of the mean size inside; the squared norms differ from 1 by ${norms.toExponential(1)} at most, `
        + `two states have the inner product ${others.toExponential(1)} at most`;
});

/** Weyl's law with its terms for the walls and for the corners, for a symmetry class of the stadium or of the disc. */
function weyl(k, area, wall, axes) {
    return (area * k * k - (wall + axes) * k) / (4 * Math.PI);
}
const axesOf = ({ oddX, oddY }, half) => (oddY ? 1 : -1) * (1 + half) + (oddX ? 1 : -1);

test('No state is missing: the number of states follows the law of Weyl', () => {
    const classes = [0, 1, 2, 3].map((kind) => states.filter((state) => state.kind === kind));
    const drift = classes.map((all) => sum(all.map((state, i) => i + 0.5 - weyl(state.k, AREA / 4, HALF + Math.PI / 2, axesOf(state, HALF)))) / all.length);
    assert.ok(classes.every((all) => all.every(({ k }, i) => i === 0 || k > all[i - 1].k)));
    // One missing state would move the mean of its class by about a half or more, wherever in the lower half it is missing.
    assert.ok(largest(drift) < 0.3);
    return `${states.length} states up to k = ${Math.max(...states.map(({ k }) => k)).toFixed(3)}; mean difference in the four classes `
        + drift.map((value) => value.toFixed(2)).join(', ');
});

/** The share of the gaps between neighbouring levels of a class that are below a quarter of the mean gap. */
const small = (levels) => {
    const gaps = levels.flatMap((all) => all.slice(1).map((value, i) => value - all[i]));
    return gaps.filter((gap) => gap < 0.25).length / gaps.length;
};
const stadiumLevels = [0, 1, 2, 3].map((kind) => states.filter((state) => state.kind === kind)
    .map((state) => weyl(state.k, AREA / 4, HALF + Math.PI / 2, axesOf(state, HALF))));
const stadiumGaps = small(stadiumLevels);
/** The same for each class by itself. */
const classGaps = stadiumLevels.map((levels) => small([levels]));
const discGaps = (() => {
    // The disc of the same radius, up to a wave number with about as many levels: the zeros of J_m.
    const limit = 50;
    const values = new Float64Array(80);
    return small([[0, 0], [0, 1], [1, 0], [1, 1]].map(([oddX, oddY]) => {
        const parity = (oddX + oddY) % 2;
        const found = [];
        for (let m = parity + (oddY && !parity ? 2 : 0); m < limit; m += 2) {
            let before = 0;
            for (let k = Math.max(m, 0.5); k < limit; k += 0.01) {
                const value = bessel(m, k, values)[m];
                if (before * value < 0) {
                    found.push(k - 0.01 * value / (value - before));
                }
                before = value;
            }
        }
        return found.sort((a, b) => a - b).map((k) => weyl(k, Math.PI / 4, Math.PI / 2, axesOf({ oddX, oddY }, 0)));
    }));
})();
test('The levels of the stadium keep apart, and those of the disc do not', () => {
    const [together, apart] = [1 - Math.exp(-1 / 4), 1 - Math.exp(-Math.PI / 64)];
    assert.ok(Math.abs(stadiumGaps - apart) < 0.03 && discGaps > 0.14);
    return `gaps below a quarter of the mean: stadium ${(100 * stadiumGaps).toFixed(1)}%, disc ${(100 * discGaps).toFixed(1)}%, `
        + `random matrices ${(100 * apart).toFixed(1)}%, independent levels ${(100 * together).toFixed(1)}%`;
});

const h0 = 100;
const angle = 2 * Math.PI * h0 / ANGLES;
let apartFromGaussian = 0;
test('At the time 0 the wave is the Gaussian packet', () => {
    const { re, im } = laboratory.packets;
    const height = 1 / (SIGMA * Math.sqrt(2 * Math.PI));
    let phase = 0;
    for (const h of [0, h0, 777]) {
        const theta = 2 * Math.PI * h / ANGLES;
        for (let i = 0; i < 400; i += 1) {
            const [r, turn] = [Math.sqrt(i / 400) * 0.98, i * 2.4];
            const [x, y] = [r * Math.cos(turn), r * Math.sin(turn)];
            const values = laboratory.at(x, y);
            let [a, b] = [0, 0];
            for (let n = 0; n < values.length; n += 1) {
                a += re[h * values.length + n] * values[n];
                b += im[h * values.length + n] * values[n];
            }
            const size = height * Math.exp(-r * r / (4 * SIGMA * SIGMA));
            const along = P * (x * Math.cos(theta) + y * Math.sin(theta));
            phase = Math.max(phase, Math.hypot(a - size * Math.cos(along), b - size * Math.sin(along)) / height);
        }
    }
    apartFromGaussian = phase;
    assert.ok(phase < 0.01);
    return `the wave functions differ by ${(100 * phase).toFixed(2)}% of the height at most`;
});

test('The probability stays 1, and the packet moves as Ehrenfest’s theorem says until it meets a wall', () => {
    const { re, im } = laboratory.packet(h0);
    const moments = (t) => {
        let [total, along] = [0, 0];
        quarter.forEach(({ x, y, weight }, i) => {
            for (const [a, b] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) {
                let [real, imaginary] = [0, 0];
                states.forEach(({ k, oddX, oddY }, n) => {
                    const value = table[i][n] * (oddX ? a : 1) * (oddY ? b : 1);
                    const [cos, sin] = [Math.cos(k * k * t), -Math.sin(k * k * t)];
                    real += value * (re[n] * cos - im[n] * sin);
                    imaginary += value * (re[n] * sin + im[n] * cos);
                });
                const density = weight * (real * real + imaginary * imaginary);
                total += density;
                along += density * (a * x * Math.cos(angle) + b * y * Math.sin(angle));
            }
        });
        return [total, along / total];
    };
    const totals = [0, 0.1, 0.33, 0.77, 1].map((part) => moments(part * END)[0]);
    assert.ok(largest(totals.map((total) => total - 1)) < 0.002);
    const early = 0.2 * CROSSING;
    const [, way] = moments(early);
    assert.ok(Math.abs(way - 2 * P * early) < 0.002);
    return `the total differs from 1 by ${largest(totals.map((total) => total - 1)).toExponential(1)} at most; after a fifth of a crossing `
        + `the mean position is ${way.toFixed(4)}, and 2Pt = ${(2 * P * early).toFixed(4)}`;
});

test('What is drawn is the density of the sums, in every quarter of the picture', () => {
    const { re, im } = laboratory.packet(h0);
    const picture = new Picture(3);
    const random = uniform(5);
    let [worst, top] = [0, 0];
    for (const t of [0.03 * END, 0.4 * END, 0.9 * END]) {
        laboratory.wave.set(re, im, t);
        const seen = picture.take(laboratory.wave);
        for (let i = 0; i < 400; i += 1) {
            const [column, row] = [Math.floor(random() * picture.width), Math.floor(random() * picture.height)];
            const x = (column - picture.columns + 1) * H / 3;
            const y = -(row - picture.rows + 1) * H / 3;
            if (inside(x, y)) {
                const density = laboratory.density(h0, laboratory.turned(x, y, t));
                worst = Math.max(worst, Math.abs(density - seen[row * picture.width + column]) * AREA);
                top = Math.max(top, density * AREA);
            }
        }
    }
    assert.ok(worst < 0.06);
    assert.ok(PLACES.length > 0 && COLUMNS * H > 2);
    return `the difference is ${worst.toFixed(3)} at most, where the mean density is 1 and the largest ${top.toFixed(1)}`;
});

test('The detections follow the Born rule', () => {
    // At each of the 40 times, the probability of the left half and of the lower half, against many detections.
    const experiments = Array.from({ length: 12 }, (_, i) => [...laboratory.experiment(5000 + i)]);
    const picture = new Picture(1);
    let [score, variance] = [0, 0];
    let share = 0;
    for (const [{ re, im }, ...clicks] of experiments) {
        for (const { x, y, t, share: part } of clicks) {
            assert.ok(inside(x, y));
            share = Math.max(share, part);
            laboratory.wave.set(re, im, t);
            const seen = picture.take(laboratory.wave);
            // The probability that a point has a smaller density than the detected one is uniform.
            const value = seen[Math.round(picture.rows - 1 - y / H) * picture.width + Math.round(picture.columns - 1 + x / H)];
            let [below, all] = [0, 0];
            for (let z = 0; z < seen.length; z += 1) {
                const [a, b] = [(z % picture.width - picture.columns + 1) * H, (Math.floor(z / picture.width) - picture.rows + 1) * H];
                if (inside(a, b)) {
                    all += seen[z];
                    below += seen[z] < value ? seen[z] : 0;
                }
            }
            score += below / all - 0.5;
            variance += 1 / 12;
        }
    }
    const z = score / Math.sqrt(variance);
    assert.ok(Math.abs(z) < 3.5);
    assert.ok(share < 1, 'the bound of the rejection was too low');
    return `${12 * RUNS} detections; their ranks have the mean ½ within ${Math.abs(z).toFixed(2)} standard errors; largest |ψ|² / bound ${share.toFixed(2)}`;
});

test('The posterior is Bayes’ rule for the likelihood of all detections together', () => {
    const [{ direction }, ...clicks] = laboratory.experiment(7);
    // Again, with the logarithms of all detections at once, and for some directions only
    const some = [direction, direction + 5, direction + 13, direction + 1430].map((h) => h % ANGLES);
    const logs = some.map((h) => sum(clicks.map(({ x, y, t }) => Math.log(laboratory.density(h, laboratory.turned(x, y, t))))));
    const { posterior } = clicks[RUNS - 1];
    const apart = largest(some.map((h, i) => posterior[h] / posterior[some[0]] / Math.exp(logs[i] - logs[0]) - 1));
    assert.ok(apart < 1e-5 && Math.max(...posterior) === 1);
    return `differs by ${apart.toExponential(1)} at most; the 95% region after ${RUNS} detections has ${region(posterior, direction).degrees}°`;
});

// --- The pages: the explanation in ten languages, and the homepage ---

const LANGUAGES = ['en-GB', 'pt-PT', 'fr-FR', 'es-ES', 'it-IT', 'de-DE', 'he-IL', 'ar', 'zh-CN', 'ja-JP'];
const read = (...names) => fs.readFileSync(path.join(__dirname, '..', '..', ...names), 'utf8');
/** A page is read when a test needs it, so that a missing page fails that test only. */
const pages = () => LANGUAGES.map((language) => {
    const file = language === 'en-GB' ? 'index.html' : `index.${language.slice(0, 2)}.html`;
    const address = `https://josephcmac.github.io/quantum-chaos/${file === 'index.html' ? '' : file}`;
    return { language, file, address, html: read('quantum-chaos', file), isRightToLeft: ['he-IL', 'ar'].includes(language) };
});
const articleOf = (html) => html.match(/<article>[\s\S]*<\/article>/)[0];
const wordsOf = (html) => html.replace(/<[^>]+>/g, '').replace(/&nbsp;|[\u00a0\u2009\u202f]/g, ' ').replace(/\s+/g, ' ').trim();
const SCRIPTS = (root) => new RegExp(`<script src="${root}assets/js/quantum-chaos\\.states\\.js\\?v=\\w+" defer></script>\\s*`
    + `<script src="${root}assets/js/quantum-chaos\\.js\\?v=\\w+" defer onerror="document\\.documentElement\\.dataset\\.noFigure = ''"></script>`);

test('The numbers of the explanation are those of the model', () => {
    const [{ html }] = pages();
    const text = wordsOf(articleOf(html));
    const said = (pattern) => {
        const found = text.match(pattern);
        assert.ok(found, `the page does not say: ${pattern}`);
        return found.slice(1).map(Number);
    };
    const program = fs.readFileSync(path.join(__dirname, 'quantum-chaos.js'), 'utf8');
    assert.deepEqual(said(/, (\d+) detections of it/).concat(said(/In each of (\d+) runs/), said(/Red: (\d+) detections/), said(/is run (\d+) times/)),
        [RUNS, RUNS, RUNS, RUNS]);
    assert.equal(HALF, 1);
    said(/a square of side (2) between two half discs of radius (1)\./);
    const still = Number(program.match(/const STILL = ([\d.]+) \* END/)[1]);
    assert.deepEqual(said(/the moment after (\d+) detections/), [Math.floor(still * (RUNS + 1))]);
    assert.deepEqual(said(/An experiment takes (\d+) seconds/), [Number(program.match(/const RUN = (\d+);/)[1])]);
    assert.deepEqual(said(/the straight walls (\d+) times/), [CROSSINGS]);
    assert.ok(Math.abs(CROSSING * 2 * P - 2) < 1e-12);
    assert.deepEqual(said(/a grid of (\d+) directions/), [ANGLES]);
    assert.deepEqual(said(/In (\d+) experiments on the computer/), [EXPERIMENTS]);
    assert.ok(html.includes(`<mi>σ</mi><mo>=</mo><mn>3</mn><mo lspace="0" rspace="0">/</mo><mn>20</mn>`) && SIGMA === 3 / 20);
    assert.ok(html.includes(`<mn>0</mn></msub><mo>=</mo><mn>${P}</mn>`));
    assert.ok(html.includes(`<mn>${states.length}</mn></munderover>`));
    assert.equal(said(/found \d+ of the (\d+) states/)[0], states.length);
    const highest = Math.max(...states.map(({ k }) => k));
    const [limit] = said(/a wave number below (\d+)/);
    assert.ok(highest < limit && highest > limit - 0.1);
    const [independent, random, least, most, disc]
        = said(/independent levels, (\d+)%.*matrices about (\d+)%.*the share is between (\d+)% and (\d+)%.*it is (\d+)%/);
    assert.deepEqual([independent, random, least, most, disc],
        [1 - Math.exp(-1 / 4), 1 - Math.exp(-Math.PI / 64), Math.min(...classGaps), Math.max(...classGaps), discGaps]
        .map((share) => Math.round(100 * share)));
    const [gaussian] = said(/less than ([\d.]+)% of its height/);
    assert.ok(100 * apartFromGaussian < gaussian);
    return `the state at the time 0 is ${(100 * apartFromGaussian).toFixed(2)}% from the Gaussian`;
});

test('The pages of all languages have the same parts, formulas, links and numbers', () => {
    const [english, ...others] = pages();
    const partsOf = (html) => articleOf(html).replace(/<span class="keep">|<span dir="ltr">|<math[\s\S]*?<\/math>/g, '')
        .replace(/<\/span>/g, '').match(/<\/?[a-z][a-z0-9]*/g).join(' ');
    const linksOf = (html) => [...articleOf(html).matchAll(/<a href="([^"]*)"/g)].map((match) => match[1]);
    const paragraphs = (html) => [...articleOf(html).matchAll(/<(p|h1|h2|figcaption)\b[^>]*>([\s\S]*?)<\/\1>/g)].map((match) => match[2]);
    const formulasIn = (html) => paragraphs(html).map((inner) => (inner.match(/<math[\s\S]*?<\/math>/g) ?? []).sort());
    // Chinese and Japanese write a month as a number before 月.
    const numbersOf = (html) => paragraphs(html).map((inner) =>
        (wordsOf(inner.replace(/<math[\s\S]*?<\/math>/g, ' ')).replace(/\d+\s*月/g, ' ').match(/\d+(?:[.,]\d+)?/g) ?? [])
            .map((number) => number.replace(',', '.')).sort());
    assert.equal(linksOf(english.html)[0], '../#quantum-chaos');
    for (const { language, file, html } of others) {
        assert.deepEqual(formulasIn(html), formulasIn(english.html), file);
        assert.equal(partsOf(html), partsOf(english.html), file);
        assert.equal(linksOf(html)[0], `../?lang=${language.slice(0, 2)}#quantum-chaos`, file);
        assert.deepEqual(linksOf(html).slice(1).sort(), linksOf(english.html).slice(1).sort(), file);
        assert.deepEqual(numbersOf(html), numbersOf(english.html), file);
    }
    return `${others.length + 1} pages, each with ${formulasIn(english.html).flat().length} formulas and ${linksOf(english.html).length} links`;
});

test('Every page names its language and all the others, is in the sitemap and loads the figure', () => {
    const sitemap = read('sitemap.xml');
    const all = pages();
    for (const { language, file, address, html, isRightToLeft } of all) {
        assert.ok(html.includes(`<html lang="${language}"${isRightToLeft ? ' dir="rtl"' : ''}>`), file);
        assert.ok(html.includes(`<link rel="canonical" href="${address}">`), file);
        assert.equal(sitemap.split(`<loc>${address}</loc>`).length - 1, 1, file);
        for (const other of all) {
            assert.ok(html.includes(`<link rel="alternate" hreflang="${other.language}" href="${other.address}">`), `${file}: ${other.language}`);
        }
        assert.match(html, SCRIPTS('\\.\\./'), file);
    }
    return `${all.length} pages`;
});

test('The homepage shows the same figure, with the same words, in every language', () => {
    const home = read('index.html');
    const keys = ['caption', 'aria', 'pause', 'play', 'repeat', 'explain'];
    const window = {};
    new Function('window', read('assets', 'js', 'messages.js'))(window);
    const messages = window.homepageMessages;
    const block = (html) => html.match(/<figure class="quantum-chaos"[\s\S]*?<\/figure>/)[0];
    const wordsIn = (html) => [...block(html).matchAll(/<(figcaption|p|span|button|a)\b[^>]*>([^<]*)<\/\1>/g)].map(([, , words]) => wordsOf(words));
    const waits = (html) => [...block(html).matchAll(/<button\b[^>]*>/g)].map(([tag]) => / hidden>$/.test(tag));
    assert.deepEqual([...block(home).matchAll(/data-i18n="chaos\.(\w+)"/g)].map((match) => match[1]), keys);
    assert.ok(block(home).includes('<a class="button-plain" href="quantum-chaos/" data-i18n="chaos.explain">'));
    assert.deepEqual(waits(home), [true, true]);
    assert.match(home, SCRIPTS(''));
    const style = read('assets', 'css', 'style.css');
    assert.ok(/\[data-no-figure\] \.quantum-chaos,\s*\.quantum-chaos\[hidden\] \{\s*display: none;/.test(style));
    // The canvas has the shape for which the script draws.
    const shape = fs.readFileSync(path.join(__dirname, 'quantum-chaos.js'), 'utf8').match(/\[ACROSS, UP\] = \[([\d.]+), ([\d.]+)\]/);
    assert.ok(style.includes(`aspect-ratio: ${shape[1]} / ${shape[2]};`));
    for (const { language, file, html, isRightToLeft } of pages()) {
        const here = language === 'en-GB' ? wordsIn(home) : keys.map((key) => messages[language][`chaos.${key}`]);
        assert.ok(here.every((words) => typeof words === 'string' && words.length > 0), file);
        assert.ok(here[here.length - 1].endsWith(isRightToLeft ? ' ←' : ' →'), file);
        assert.deepEqual(wordsIn(html), here.slice(0, -1).map(wordsOf), file);
        assert.deepEqual(waits(html), [true, true], file);
        assert.ok(language === 'en-GB' || Object.keys(messages[language]).every((key) => !key.startsWith('detection.')), file);
    }
    return `${keys.length} texts in ${LANGUAGES.length} languages`;
});

for (const { name, ok, numbers, error } of results) {
    if (ok) {
        console.log(`ok - ${name}: ${numbers}`);
    } else {
        console.error(`not ok - ${name}\n  ${error.message}`);
    }
}
const passed = results.filter(({ ok }) => ok).length;
console.log(`\n${passed}/${results.length} checks passed.`);
process.exitCode = passed === results.length ? 0 : 1;
