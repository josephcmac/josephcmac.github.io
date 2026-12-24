'use strict';

// Tests the mathematics of the figure on the homepage, "First exit", without the picture. It takes about 15 seconds:
//   node assets/js/walks.verify.js

const assert = require('node:assert/strict');
const { N, ALPHA, STEPS, HORIZON, Cohort, TERMS, truth, beta, settled, expected } = require('./walks.js');

const COHORTS = 200;
const TIMES = Array.from({ length: 100 * HORIZON }, (_, i) => (i + 1) / 100);
/** Halvings that find a quantile as exactly as the numbers allow. The picture does with fewer. */
const EXACT = 50;

const results = [];

/** Runs a test, which returns the numbers to report. */
function test(name, fn) {
    try {
        results.push({ name, ok: true, numbers: fn() });
    } catch (error) {
        results.push({ name, ok: false, error });
    }
}

const sum = (numbers) => numbers.reduce((total, number) => total + number, 0);
const largest = (numbers) => numbers.reduce((most, number) => Math.max(most, Math.abs(number)), 0);
const percent = (share) => `${(100 * share).toFixed(1)}%`;

// --- The simulation: 100,000 particles, in cohorts like those of the figure ---

const times = [];
const angles = [];
/** For each cohort, and for each of the times: does the band hold the truth? */
const covered = [];
for (let seed = 1; seed <= COHORTS; seed += 1) {
    const cohort = new Cohort(N, seed);
    const inBand = [];
    while (cohort.inside > 0 || cohort.time < HORIZON) {
        cohort.step();
        if (cohort.steps % (STEPS / 100) === 0 && cohort.time <= HORIZON) {
            const { low, high } = settled(cohort.time, cohort.inside);
            inBand.push(low <= truth(cohort.time) && truth(cohort.time) <= high);
        }
    }
    covered.push(inBand);
    for (const exit of cohort.exits) {
        times.push(exit.time);
        angles.push(exit.angle);
    }
}
times.sort((a, b) => a - b);
const particles = times.length;
const mean = sum(times) / particles;
const moment = (order) => sum(times.map((time) => (time - mean) ** order)) / particles;

test('The mean of τ is 1', () => {
    const error = Math.sqrt(moment(2) / particles);
    assert.ok(Math.abs(mean - 1) < 3 * error);
    return `${mean.toFixed(4)} from ${particles} particles, ${((mean - 1) / error).toFixed(1)} standard errors of ${error.toFixed(4)} from 1`;
});

test('The variance of τ is 1/2', () => {
    const variance = moment(2);
    const error = Math.sqrt((moment(4) - variance ** 2) / particles);
    assert.ok(Math.abs(variance - 0.5) < 3 * error);
    return `${variance.toFixed(4)}, ${((variance - 0.5) / error).toFixed(1)} standard errors of ${error.toFixed(4)} from 1/2`;
});

test('The exit times follow the law 1 − S*', () => {
    // Several particles can leave in the same step, so the empirical law is compared before and after each step.
    const distance = largest(times.flatMap((time, i) => [(i + 1) / particles, i / particles]
        .filter((_, after) => (after ? times[i - 1] !== time : times[i + 1] !== time))
        .map((share) => share - (1 - truth(time)))));
    assert.ok(distance < 0.01);
    return `Kolmogorov distance ${distance.toFixed(4)}; chance alone exceeds ${(1.358 / Math.sqrt(particles)).toFixed(4)} once in twenty times`;
});

test('The exit angles are uniform', () => {
    const sectors = new Array(36).fill(0);
    angles.forEach((angle) => { sectors[Math.floor((angle / (2 * Math.PI) + 0.5) * 36) % 36] += 1; });
    const each = particles / 36;
    const square = sum(sectors.map((count) => (count - each) ** 2 / each));
    const direction = (sum(angles.map(Math.cos)) ** 2 + sum(angles.map(Math.sin)) ** 2) / particles;
    // The limits are exceeded by chance once in a thousand times.
    assert.ok(square < 66.6 && Math.exp(-direction) > 0.001);
    return `36 sectors: chi-square ${square.toFixed(1)}, where 35 ± 8 is usual; Rayleigh's test: p = ${Math.exp(-direction).toFixed(2)}`;
});

// --- The truth ---

test('The series has the right zeros and moments', () => {
    const zeros = TERMS.map(({ rate }) => 2 * Math.sqrt(rate));
    assert.ok(largest([2.404826, 5.520078, 8.653728, 11.791534, 14.930918].map((zero, n) => zero - zeros[n])) < 1e-6);
    // The integral of S is the mean, and that of 2 t S is the second moment.
    const first = sum(TERMS.map(({ weight, rate }) => weight / rate));
    const second = sum(TERMS.map(({ weight, rate }) => 2 * weight / rate ** 2));
    // The terms that are left out matter only before t = 0.02, where the series is not used.
    assert.ok(Math.abs(first - 1) < 1e-4 && Math.abs(second - 1.5) < 1e-4);
    return `mean ${first.toFixed(6)}, variance ${(second - first ** 2).toFixed(6)}`;
});

// --- The inference ---

test('At t = 0, the figure shows exactly the prior', () => {
    const quantile = (law, share) => {
        let [low, high] = [0, 1];
        for (let i = 0; i < EXACT; i += 1) {
            const middle = (low + high) / 2;
            [low, high] = law(middle) < share ? [middle, high] : [low, middle];
        }
        return low;
    };
    const errors = TIMES.map((s) => {
        const shown = expected(s, 0, N, EXACT);
        const prior = beta(ALPHA * Math.exp(-s), ALPHA * (1 - Math.exp(-s)));
        return [shown.mean - Math.exp(-s), shown.low - quantile(prior, 0.025), shown.high - quantile(prior, 0.975)];
    });
    assert.ok(largest(errors.flat()) < 1e-8);
    return `the mean and both edges of the band differ from those of the prior by at most ${largest(errors.flat()).toExponential(0)}`;
});

test('Ahead of the present, the band is that of the product S(t) V', () => {
    // The law of the product, by integrating over S(t): so not in the way in which the figure finds it.
    const errors = [0.2, 0.5, 0.9, 1.5, 2.5].flatMap((t) => [0.02, 0.1, 0.5, 1.4].flatMap((later) => {
        const s = t + later;
        const inside = Math.round(N * truth(t));
        const now = ALPHA * Math.exp(-t) + inside;
        const first = beta(now, ALPHA + N - now);
        const second = beta(ALPHA * Math.exp(-s), ALPHA * (Math.exp(-t) - Math.exp(-s)));
        const cells = 4000;
        const { low, high } = expected(s, t, inside, EXACT);
        return [[low, 0.025], [high, 0.975]].map(([edge, share]) => sum(Array.from({ length: cells }, (_, i) => {
            const [from, to] = [i / cells, (i + 1) / cells];
            const middle = (from + to) / 2;
            return ((i + 1 < cells ? first(to) : 1) - (i > 0 ? first(from) : 0)) * (edge < middle ? second(edge / middle) : 1);
        })) - share);
    }));
    assert.ok(largest(errors) < 1e-3);
    return `its edges leave out 2.5% of that law, up to ${largest(errors).toExponential(0)}`;
});

test('The band joins at the present, and only falls', () => {
    let steps = 0;
    for (const t of [0.05, 0.3, 0.8, 1.4, 2.2, 3.5]) {
        const inside = Math.round(N * truth(t));
        let before = settled(t, inside, EXACT);
        const next = expected(t + 1e-9, t, inside, EXACT);
        assert.ok(largest([next.low - before.low, next.high - before.high, next.mean - before.mean]) < 1e-6);
        for (const s of TIMES.filter((time) => time > t)) {
            const point = expected(s, t, inside, EXACT);
            assert.ok(point.low <= before.low && point.high <= before.high && point.mean < before.mean);
            before = point;
            steps += 1;
        }
    }
    return `${steps} steps along the axis`;
});

test('At t = 4, the band holds the truth at about 95% of the times', () => {
    const share = (flags) => sum(flags.map(Number)) / flags.length;
    const shares = covered.map(share);
    // Until 0.1, no particle has left as a rule. The truth is then above the band, but by less than a millionth.
    const early = TIMES.filter((s) => s <= 0.1).length;
    const later = share(covered.flatMap((flags) => flags.slice(early)));
    assert.ok(later > 0.92 && later < 0.98);
    return `${percent(shares[0])} in the first cohort; over ${COHORTS} cohorts ${percent(share(covered.flat()))} on average, `
        + `and ${percent(later)} at the times after 0.1`;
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
