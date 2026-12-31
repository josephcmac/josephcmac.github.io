/**
 * Tests the figure "Is the triangle acute?" and the pages that explain it. Run with:
 *   node assets/js/acute-triangle.verify.js
 * The formulas are compared with other ways to calculate the same numbers: a numerical integral over the triangle, a
 * closed form with the error function, and simulated experiments with fixed seeds.
 */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {
    N, EPSILON, ALPHA, LARGEST_NULL, LARGEST, CRITICAL, chanceNumber, point, sector, chance, binomial, tail, pValue,
    power, vertices, isInside, experiment, outcomeOf, MEASURES, measure, calculation, LONG_RUN,
} = require('./acute-triangle.js');

/** Uniform numbers in [0, 1) from a seed (mulberry32), so that these tests can be repeated. The figure has no seed. */
function uniform(seed) {
    let a = seed >>> 0;
    return () => {
        a = (a + 0x6D2B79F5) | 0;
        let t = Math.imul(a ^ (a >>> 15), 1 | a);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

/** Triangles with known arcs: two acute, one right, one obtuse and one narrow acute. */
const TRIANGLES = [[130, 120, 110], [160, 110, 90], [90, 90, 180], [60, 100, 200], [18, 171, 171]]
    .map((arcs) => arcs.map((arc) => arc * Math.PI / 180));

const near = (a, b, most) => assert.ok(Math.abs(a - b) <= most, `${a} is not ${b}`);
/** The normal distribution function, from its integral (Simpson's rule). */
const normal = (z) => {
    const f = (x) => Math.exp(-x * x / 2) / Math.sqrt(2 * Math.PI);
    const steps = 2000;
    let sum = f(0) + f(z);
    for (let i = 1; i < steps; i += 1) sum += (i % 2 ? 4 : 2) * f(z * i / steps);
    return 0.5 + sum * z / steps / 3;
};
/** The probability of a triangle, by a midpoint rule on small triangles: it knows nothing of arcs and signs. */
const byArea = ([a, b, c]) => {
    const n = 800;
    const area = Math.abs((b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x)) / 2 / (n * n);
    let sum = 0;
    const add = (i, j) => {
        const [u, v] = [i / n, j / n];
        const x = a.x + u * (b.x - a.x) + v * (c.x - a.x);
        const y = a.y + u * (b.y - a.y) + v * (c.y - a.y);
        sum += Math.exp(-(x * x + y * y) / (2 * EPSILON ** 2));
    };
    for (let i = 0; i < n; i += 1) {
        for (let j = 0; i + j < n; j += 1) {
            add(i + 1 / 3, j + 1 / 3);
            if (i + j < n - 1) add(i + 2 / 3, j + 2 / 3);
        }
    }
    return sum * area / (2 * Math.PI * EPSILON ** 2);
};
const someArcs = (random) => {
    const [a, b] = [random(), random()].sort((x, y) => x - y);
    return [a, b - a, 1 - b].map((part) => 2 * Math.PI * part);
};

test('q is the normal probability of the triangle', (t) => {
    const random = uniform(1);
    let most = 0;
    [...TRIANGLES, ...Array.from({ length: 40 }, () => someArcs(random))].forEach((arcs) => {
        most = Math.max(most, Math.abs(chance(arcs) - byArea(vertices(arcs, random() * 7))));
    });
    assert.ok(most < 2e-6, String(most));
    t.diagnostic(`45 triangles, largest difference ${most.toExponential(1)}`);
});

test('g is concave, its derivative is that of the page, and q₀ has the closed form', () => {
    const s = 1 / EPSILON;
    let before = 0;
    for (let i = 1; i < 300; i += 1) {
        const arc = Math.PI * i / 300;
        const [sin, cos] = [Math.sin(arc / 2), Math.cos(arc / 2)];
        // What is subtracted from a constant: it must grow with the arc.
        const part = s * sin / Math.sqrt(2 * Math.PI) * Math.exp(-((s * cos) ** 2) / 2) * (normal(s * sin) - 0.5);
        const slope = (1 - Math.exp(-s * s / 2)) / (2 * Math.PI) - part;
        near(slope, (sector(arc + 1e-5) - sector(arc - 1e-5)) / 2e-5, 1e-6);
        assert.ok(part > before);
        before = part;
    }
    near(sector(Math.PI), 0, 1e-12);
    near(LARGEST_NULL, (2 * normal(s / Math.SQRT2) - 1) ** 2 / 2, 1e-10);
});

test('No triangle that is not acute has a larger q than q₀, and none at all a larger one than the equilateral', (t) => {
    const random = uniform(2);
    let [highNull, high] = [0, 0];
    for (let i = 0; i < 100000; i += 1) {
        const arcs = someArcs(random);
        const q = chance(arcs);
        high = Math.max(high, q);
        if (Math.max(...arcs) >= Math.PI) highNull = Math.max(highNull, q);
    }
    assert.ok(highNull < LARGEST_NULL && high <= LARGEST + 1e-12);
    t.diagnostic(`100000 triangles: ${highNull.toFixed(4)} < ${LARGEST_NULL.toFixed(4)}, ${high.toFixed(4)} < ${LARGEST.toFixed(4)}`);
});

test('The test has its level, and rejects exactly if the p-value is at most α', () => {
    near(binomial(0.3).reduce((a, b) => a + b), 1, 1e-12);
    assert.ok(power(LARGEST_NULL) <= ALPHA && tail(LARGEST_NULL, CRITICAL - 1) > ALPHA);
    assert.equal(pValue(0).toFixed(12), '1.000000000000');
    for (let m = 0; m <= N; m += 1) assert.equal(pValue(m) <= ALPHA, m >= CRITICAL);
    // The randomized test: its size is α.
    const gamma = (ALPHA - tail(LARGEST_NULL, CRITICAL)) / binomial(LARGEST_NULL)[CRITICAL - 1];
    assert.ok(gamma >= 0 && gamma < 1);
});

/** The means over all triangles with uniform vertices: a midpoint rule over the arcs, which are uniform on a triangle. */
const means = (() => {
    const n = 480;
    const sum = { acute: 0, blind: 0, power: 0, obtuse: 0, error: 0 };
    const add = (i, j) => {
        const arcs = [i, j, n - i - j].map((part) => 2 * Math.PI * part / n);
        const q = chance(arcs);
        if (Math.max(...arcs) < Math.PI) {
            sum.acute += 1;
            sum.power += power(q);
            sum.blind += q <= LARGEST_NULL;
        } else {
            sum.obtuse += 1;
            sum.error += power(q);
        }
    };
    for (let i = 0; i < n; i += 1) {
        for (let j = 0; i + j < n; j += 1) {
            add(i + 1 / 3, j + 1 / 3);
            if (i + j < n - 1) add(i + 2 / 3, j + 2 / 3);
        }
    }
    return { acute: sum.acute / (sum.acute + sum.obtuse), blind: sum.blind / sum.acute, power: sum.power / sum.acute, error: sum.error / sum.obtuse };
})();

test('For each kind of triangle, simulated points reject as often as calculated', (t) => {
    const random = uniform(3);
    const RUNS = 20000;
    TRIANGLES.forEach((arcs) => {
        const corners = vertices(arcs, 7 * random());
        let [rejected, inside] = [0, 0];
        for (let i = 0; i < RUNS; i += 1) {
            let count = 0;
            for (let j = 0; j < N; j += 1) count += isInside(corners, point(random));
            inside += count;
            rejected += count >= CRITICAL;
        }
        const [q, p] = [chance(arcs), power(chance(arcs))];
        near(inside / RUNS / N, q, 4 * Math.sqrt(q * (1 - q) / RUNS / N));
        near(rejected / RUNS, p, 4 * Math.sqrt(p * (1 - p) / RUNS) + 1 / RUNS);
        t.diagnostic(`q ${q.toFixed(4)}, inside ${(inside / RUNS / N).toFixed(4)}; power ${p.toFixed(4)}, rejected ${(rejected / RUNS).toFixed(4)}`);
    });
});

/** The experiments of the figure as they are, from a source of uniform numbers. */
const simulate = (random, runs) => {
    const sum = { acute: 0, rejected: 0, wrong: 0 };
    for (let i = 0; i < runs; i += 1) {
        const { kind, arcs, turn, points, count } = experiment(random);
        near(arcs.reduce((a, b) => a + b), 2 * Math.PI, 1e-12);
        // Acute exactly if the centre is inside
        assert.equal(kind === 'acute', isInside(vertices(arcs, turn), { x: 0, y: 0 }));
        assert.equal(points.length, N);
        sum.acute += kind === 'acute';
        sum.rejected += kind === 'acute' && count >= CRITICAL;
        sum.wrong += kind !== 'acute' && count >= CRITICAL;
    }
    near(sum.acute / runs, means.acute, 5 * Math.sqrt(3 / 16 / runs));
    near(sum.rejected / sum.acute, means.power, 5 * Math.sqrt(0.25 / sum.acute));
    near(sum.wrong / (runs - sum.acute), means.error, 5 * Math.sqrt(means.error / (runs - sum.acute)) + 1 / runs);
    return `acute ${(sum.acute / runs).toFixed(4)}, power ${(sum.rejected / sum.acute).toFixed(4)}, wrong rejections ${sum.wrong} of ${runs - sum.acute}`;
};

test('Random triangles are acute, and are found to be so, as often as calculated', (t) => {
    near(means.acute, 1 / 4, 1e-9);
    t.diagnostic(`calculated: power ${means.power.toFixed(4)}, wrong rejections ${(100 * means.error).toFixed(4)}%`);
    t.diagnostic(`from a seed: ${simulate(uniform(5), 40000)}`);
    t.diagnostic(`from the source of the figure: ${simulate(chanceNumber, 40000)}`);
});

test('The random numbers of the figure are uniform and never 1', () => {
    const [n, cells] = [200000, Array(20).fill(0)];
    for (let i = 0; i < n; i += 1) {
        const value = chanceNumber();
        assert.ok(value >= 0 && value < 1);
        cells[Math.floor(value * 20)] += 1;
    }
    const square = cells.reduce((sum, count) => sum + (count - n / 20) ** 2 / (n / 20), 0);
    // Chi-squared with 19 degrees of freedom is above 60 about once in 250000 times.
    assert.ok(square < 60, String(square));
});

test('The vertices and the points of the figure are random as the page says, each drawn anew', (t) => {
    // The figure has no other source: every experiment takes its numbers from chanceNumber, and that from crypto.
    const code = fs.readFileSync(path.join(__dirname, 'acute-triangle.js'), 'utf8');
    assert.ok(!code.includes('Math.random'));
    assert.deepEqual([...new Set(code.match(/(?<!function )\bexperiment\([^)]*\)/g))], ['experiment(chanceNumber)']);
    assert.match(code, /function chanceNumber\(\) \{\s*const \[high, low\] = crypto\.getRandomValues\(new Uint32Array\(2\)\);/);

    const turns = 2 * Math.PI;
    const [angles, directions, distances, xs, ys, firsts] = [[], [], [], [], [], []];
    for (let i = 0; i < 5000; i += 1) {
        let drawn = 0;
        const { arcs, turn, points } = experiment(() => {
            drawn += 1;
            return chanceNumber();
        });
        // Three numbers for the vertices and two for each point: none is used twice.
        assert.equal(drawn, 3 + 2 * N);
        angles.push(turn / turns, (turn + arcs[0]) / turns, (turn + arcs[0] + arcs[1]) / turns);
        firsts.push(arcs[0]);
        points.forEach(({ x, y }) => {
            directions.push((Math.atan2(y, x) / turns + 1) % 1);
            distances.push(1 - Math.exp(-(x * x + y * y) / (2 * EPSILON ** 2)));
            xs.push(x);
            ys.push(y);
        });
    }
    /** Uniform numbers fill 20 cells equally. With 19 degrees of freedom, 60 is passed about once in 250000 times. */
    const isUniform = (name, values) => {
        const cells = Array(20).fill(0);
        values.forEach((value) => { cells[Math.min(Math.floor(value * 20), 19)] += 1; });
        const square = cells.reduce((sum, count) => sum + (count - values.length / 20) ** 2 / (values.length / 20), 0);
        t.diagnostic(`${name}: ${values.length} values, chi-squared ${square.toFixed(1)} (19 expected)`);
        assert.ok(square < 60, name);
    };
    isUniform('angles of the vertices', angles);
    isUniform('directions of the points', directions);
    isUniform('distances of the points', distances);
    /** Independent numbers have a correlation of about 0. Five standard errors are passed about once in 1.7 million times. */
    const areIndependent = (name, a, b) => {
        const mean = (values) => values.reduce((sum, value) => sum + value, 0) / values.length;
        const [ma, mb] = [mean(a), mean(b)];
        const product = (u, mu, v, mv) => u.reduce((sum, value, i) => sum + (value - mu) * (v[i] - mv), 0);
        const errors = product(a, ma, b, mb) / Math.sqrt(product(a, ma, a, ma) * product(b, mb, b, mb)) * Math.sqrt(a.length);
        t.diagnostic(`${name}: correlation of ${errors.toFixed(2)} standard errors`);
        assert.ok(Math.abs(errors) < 5, name);
    };
    areIndependent('the two coordinates of a point', xs, ys);
    areIndependent('a point and the next one', xs.slice(1), xs.slice(0, -1));
    areIndependent('a triangle and the next one', firsts.slice(1), firsts.slice(0, -1));
});

test('An experiment is put into the case that its triangle and its count of points say', () => {
    const cases = [['acute', CRITICAL, 'hit'], ['acute', CRITICAL - 1, 'miss'], ['obtuse', CRITICAL, 'alarm'], ['obtuse', CRITICAL - 1, 'pass']];
    cases.forEach(([kind, count, name]) => assert.equal(outcomeOf({ kind, count }), name));
});

test('The measures of the plot are those of their definitions, and have the calculated values in the long run', () => {
    // From a list of single triangles: is it acute, and was H₀ rejected?
    const share = (list, among, of) => {
        const chosen = list.filter(among);
        return chosen.length ? chosen.filter(of).length / chosen.length : null;
    };
    const definitions = {
        prevalence: (list) => share(list, () => true, ([acute]) => acute),
        accuracy: (list) => share(list, () => true, ([acute, rejected]) => acute === rejected),
        sensitivity: (list) => share(list, ([acute]) => acute, ([, rejected]) => rejected),
        specificity: (list) => share(list, ([acute]) => !acute, ([, rejected]) => !rejected),
        precision: (list) => share(list, ([, rejected]) => rejected, ([acute]) => acute),
        negative: (list) => share(list, ([, rejected]) => !rejected, ([acute]) => !acute),
        falsePositive: (list) => share(list, ([acute]) => !acute, ([, rejected]) => rejected),
        falseNegative: (list) => share(list, ([acute]) => acute, ([, rejected]) => !rejected),
        // The harmonic mean of precision and sensitivity
        f1: (list) => {
            const [p, r] = [definitions.precision(list), definitions.sensitivity(list)];
            return p && r ? 2 / (1 / p + 1 / r) : (list.some(([acute, rejected]) => acute || rejected) ? 0 : null);
        },
        // The correlation of the two columns
        mcc: (list) => {
            const mean = (f) => list.reduce((sum, one) => sum + f(one), 0) / list.length;
            const [a, r] = [mean(([acute]) => +acute), mean(([, rejected]) => +rejected)];
            const below = Math.sqrt(a * (1 - a) * r * (1 - r));
            return below ? (mean(([acute, rejected]) => acute * rejected) - a * r) / below : null;
        },
    };
    assert.deepEqual(Object.keys(definitions).slice(0, -1), Object.keys(MEASURES));
    const random = uniform(8);
    for (let i = 0; i < 2000; i += 1) {
        const [size, acute, rejected] = [1 + Math.floor(12 * random()), random(), random()];
        const list = Array.from({ length: size }, () => [random() < acute, random() < rejected]);
        const count = (a, r) => list.filter((one) => one[0] === a && one[1] === r).length;
        const counts = { hit: count(true, true), miss: count(true, false), alarm: count(false, true), pass: count(false, false) };
        for (const [name, define] of Object.entries(definitions)) {
            const [value, expected] = [measure(name, counts), define(list)];
            if (expected === null || value === null) assert.equal(value, expected, name);
            else near(value, expected, 1e-12);
            // What the figure writes gives the same value.
            const written = new Function(`return ${calculation(name, counts).replace(/·/g, '*').replace(/−/g, '-').replace(/√/g, 'Math.sqrt')}`)();
            if (value === null) assert.ok(!Number.isFinite(written), name);
            else near(written, value, 1e-12);
        }
    }
    near(measure('prevalence', LONG_RUN), means.acute, 1e-12);
    near(measure('sensitivity', LONG_RUN), means.power, 1e-4);
    near(measure('falsePositive', LONG_RUN), means.error, 5e-6);
});

// --- The pages ---

const LANGUAGES = ['en-GB', 'pt-PT', 'fr-FR', 'es-ES', 'it-IT', 'de-DE', 'he-IL', 'ar', 'zh-CN', 'ja-JP'];
const read = (...names) => fs.readFileSync(path.join(__dirname, '..', '..', ...names), 'utf8');
const pages = () => LANGUAGES.map((language) => {
    const file = language === 'en-GB' ? 'index.html' : `index.${language.slice(0, 2)}.html`;
    return { language, file, html: read('acute-triangle', file),
        address: `https://josephcmac.github.io/acute-triangle/${file === 'index.html' ? '' : file}` };
});
const articleOf = (html) => html.match(/<article>[\s\S]*<\/article>/)[0];
const wordsOf = (html) => html.replace(/<[^>]+>/g, '').replace(/[\u00a0\u202f]/g, ' ').replace(/\s+/g, ' ').trim();

test('The numbers of the explanation are those of the model', () => {
    const { html } = pages()[0];
    const text = wordsOf(articleOf(html));
    const said = (pattern) => {
        const found = text.match(pattern);
        assert.ok(found, `the page does not say: ${pattern}`);
        return found.slice(1);
    };
    assert.deepEqual(said(/There q0 is ([\d.]+), and H0 is rejected if at least (\d+) of the (\d+) points fall inside\. The size is ([\d.]+)\./),
        [LARGEST_NULL.toFixed(3), String(CRITICAL), String(N), power(LARGEST_NULL).toFixed(4)]);
    assert.deepEqual(said(/acute with a probability of (\d+)%/), [(100 * means.acute).toFixed(0)]);
    assert.deepEqual(said(/the power is ([\d.]+), so about (\d+)% of them are missed/), [means.power.toFixed(3), (100 - 100 * means.power).toFixed(0)]);
    assert.deepEqual(said(/, about (\d+)% of the acute triangles, for which no test helps/), [(100 * means.blind).toFixed(0)]);
    assert.deepEqual(said(/rejected in about ([\d.]+)% of the experiments/), [(100 * means.error).toFixed(2)]);
    assert.deepEqual(said(/each of the (\d+) points, the observer learns/), [String(N)]);
    assert.deepEqual(said(/If (\d+) points or more are inside/), [String(CRITICAL)]);
    assert.deepEqual(said(/hidden, and (\d+) random points.* with (\d+) points or more inside/), [String(N), String(CRITICAL)]);
    assert.ok(html.includes(`<mi>n</mi><mo>=</mo><mn>${N}</mn>`));
    assert.ok(EPSILON === 1 / 10 && html.includes('<mi>ε</mi><mo>=</mo><mn>1</mn><mo lspace="0" rspace="0">/</mo><mn>10</mn>'));
    assert.ok(ALPHA === 1 / 20 && html.includes('<mi>α</mi><mo>=</mo><mn>1</mn><mo lspace="0" rspace="0">/</mo><mn>20</mn>'));
});

test('The pages of all languages have the same parts, formulas, links and numbers', () => {
    const [english, ...others] = pages();
    const partsOf = (html) => articleOf(html).replace(/<span class="keep">|<span dir="ltr">|<math[\s\S]*?<\/math>/g, '')
        .replace(/<\/span>/g, '').match(/<\/?[a-z][a-z0-9]*/g).join(' ');
    const linksOf = (html) => [...articleOf(html).matchAll(/<a href="([^"]*)"/g)].map((match) => match[1]);
    const paragraphs = (html) => [...articleOf(html).matchAll(/<(p|h1|h2|figcaption)\b[^>]*>([\s\S]*?)<\/\1>/g)].map((match) => match[2]);
    const formulasIn = (html) => paragraphs(html).map((inner) => (inner.match(/<math[\s\S]*?<\/math>/g) ?? []).sort());
    const numbersOf = (html) => paragraphs(html).map((inner) =>
        (wordsOf(inner.replace(/<math[\s\S]*?<\/math>/g, ' ')).match(/\d+(?:[.,]\d+)?/g) ?? [])
            .map((number) => number.replace(',', '.')).sort());
    for (const { language, file, html } of others) {
        assert.deepEqual(formulasIn(html), formulasIn(english.html), file);
        assert.equal(partsOf(html), partsOf(english.html), file);
        assert.equal(linksOf(html)[0], `../?lang=${language.slice(0, 2)}#acute-triangle`, file);
        assert.deepEqual(linksOf(html).slice(1), linksOf(english.html).slice(1), file);
        assert.deepEqual(numbersOf(html), numbersOf(english.html), file);
    }
});

test('Every page names all languages, is in the sitemap, and shows the figure of the homepage in the same words', () => {
    const [sitemap, home] = [read('sitemap.xml'), read('index.html')];
    const window = {};
    new Function('window', read('assets', 'js', 'messages.js'))(window);
    const block = (html) => html.match(/<figure class="acute-triangle"[\s\S]*?<\/figure>/)[0];
    // Every text of the figure, in its order, without the counts of the table and the names of the hypotheses
    const wordsIn = (html) => block(html).replace(/<strong data-count>0<\/strong>|<b>H<sub>.<\/sub><\/b>/g, '').split(/<[^>]+>/).map(wordsOf).filter(Boolean);
    const keys = [...block(home).matchAll(/data-i18n="triangle\.(\w+)"/g)].map((match) => match[1]);
    assert.equal(keys.length, 47);
    const script = (root) => new RegExp(`<script src="${root}assets/js/acute-triangle\\.js\\?v=\\w+" defer onerror=`);
    assert.match(home, script(''));
    const all = pages();
    for (const { language, file, address, html } of all) {
        assert.equal(sitemap.split(`<loc>${address}</loc>`).length - 1, 1, file);
        all.forEach((other) => assert.ok(html.includes(`hreflang="${other.language}" href="${other.address}">`), file));
        assert.match(html, script('\\.\\./'), file);
        const messages = window.homepageMessages[language];
        const here = language === 'en-GB' ? wordsIn(home) : keys.map((key) => wordsOf(messages[`triangle.${key}`]));
        assert.ok(here.every((words) => words.length > 0), file);
        // The link to the page is on the homepage only.
        assert.deepEqual(wordsIn(html), here.filter((_, i) => keys[i] !== 'explain'), file);
    }
});
