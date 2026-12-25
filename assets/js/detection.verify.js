'use strict';

// Tests the figure "Detection" without the picture, and the page that explains it. It takes about 10 seconds:
//   node assets/js/detection.verify.js
//
// The wave is compared with a solution of the Schrödinger equation that does not use its series, and with a model
// that has a symmetric Hamiltonian, unitary evolution and repeated measurements. The sample is compared with the law
// that it should follow. The numbers that the explanation (detection/) takes from the model are calculated again, and
// its ten languages are compared with each other and with the homepage.

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {
    N, SIGMA, KAPPA, D, HORIZON, ALPHA, MODES, CELLS, bessel, Wave, Profile, Sample, beta, settled, expected,
    STILL, clockIn,
} = require('./detection.js');

const SAMPLES = 200;
/** What the explanation says about two of the tests below: so many decimal places, so many rings, so small a difference. */
const DECIMALS = 8;
const RINGS = 200;
const CLOSE = 1e-4;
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
const size = ([re, im]) => Math.hypot(re, im);
const times = ([a, b], [c, d]) => [a * c - b * d, a * d + b * c];

const wave = new Wave();
const truth = (t) => wave.at(t).survival;
/** |ψ|² at the radius r and the time t. */
const density = (r, t) => size(wave.amplitude(r, t).value) ** 2;

/** Simpson's rule with an even number of parts. */
function integral(f, from, to, parts) {
    const step = (to - from) / parts;
    let total = f(from) + f(to);
    for (let i = 1; i < parts; i += 1) {
        total += (i % 2 ? 4 : 2) * f(from + i * step);
    }
    return total * step / 3;
}

// --- The wave ---

test('The roots solve k J1(k) + iκ J0(k) = 0, and none is missing', () => {
    const f = (x, y) => {
        const [zeroRe, zeroIm, oneRe, oneIm] = bessel(x, y);
        const [re, im] = times([x, y], [oneRe, oneIm]);
        return [re - KAPPA * zeroIm, im + KAPPA * zeroRe];
    };
    const residual = largest(wave.k.map(([x, y]) => size(f(x, y))));
    assert.ok(residual < 1e-13);
    // How often f goes around 0 along a rectangle is the number of its roots inside. The rectangle ends between the
    // last root of the series and the next one. On the imaginary axis f has no root: there its imaginary part is
    // κ I0 > 0.
    const [right, top] = [(MODES - 0.25) * Math.PI, 3];
    const corners = [[0, -top], [right, -top], [right, top], [0, top], [0, -top]];
    let turns = 0;
    for (let side = 0; side < 4; side += 1) {
        const [from, to] = [corners[side], corners[side + 1]];
        const steps = Math.ceil(200 * Math.hypot(to[0] - from[0], to[1] - from[1]));
        let before = f(...from);
        for (let i = 1; i <= steps; i += 1) {
            const after = f(from[0] + (to[0] - from[0]) * i / steps, from[1] + (to[1] - from[1]) * i / steps);
            const turn = Math.atan2(before[0] * after[1] - before[1] * after[0], before[0] * after[0] + before[1] * after[1]);
            assert.ok(Math.abs(turn) < 1); // The steps are short enough to follow the angle.
            turns += turn;
            before = after;
        }
    }
    const inside = Math.round(turns / (2 * Math.PI));
    assert.equal(inside, MODES);
    assert.ok(wave.k.every(([x, y]) => x > 0 && x < right && y < 0 && y > -top));
    const written = wave.k.slice(0, 3).map(([x, y]) => `${x.toFixed(9)} − ${(-y).toFixed(9)}i`).join(', ');
    return `${inside} roots in the rectangle, as many as the series has terms; residual ${residual.toExponential(0)}; `
        + `the first three: ${written}`;
});

test('ψ obeys the Schrödinger equation i ∂ψ/∂t = −D Δψ', () => {
    // Differences of the fourth order in t, and in r from the derivative ∂ψ/∂r that the series gives.
    const h = 1e-3;
    const errors = [0.15, 0.4, 0.75].flatMap((r) => [0.05, 0.3, 0.9, 2.5].map((t) => {
        const fourth = (f) => f(-2).map((_, part) => (f(-2)[part] - 8 * f(-1)[part] + 8 * f(1)[part] - f(2)[part]) / (12 * h));
        const inTime = fourth((i) => wave.amplitude(r, t + i * h).value);
        const second = fourth((i) => wave.amplitude(r + i * h, t).slope);
        const { slope } = wave.amplitude(r, t);
        const laplace = [second[0] + slope[0] / r, second[1] + slope[1] / r];
        // i ∂ψ/∂t + D Δψ, compared with the size of its two parts
        return Math.hypot(-inTime[1] + D * laplace[0], inTime[0] + D * laplace[1]) / (size(inTime) + D * size(laplace));
    }));
    assert.ok(largest(errors) < 1e-7);
    return `at 12 places and times, the two sides differ by ${largest(errors).toExponential(0)} of their size at most`;
});

test('On the circle, ψ obeys the absorbing boundary condition ∂ψ/∂n = iκψ', () => {
    const errors = [0, 0.1, 0.3, 0.7, 1.5, 3, 4].map((t) => {
        const { value, slope } = wave.amplitude(1, t);
        return Math.hypot(slope[0] + KAPPA * value[1], slope[1] - KAPPA * value[0]) / (KAPPA * size(value));
    });
    assert.ok(largest(errors) < 1e-11);
    return `at 7 times, up to ${largest(errors).toExponential(0)} of its size`;
});

test('ψ₀ has the norm 1, and is nearly the Gaussian packet', () => {
    const norm = 2 * Math.PI * integral((r) => r * density(r, 0), 0, 1, 2000);
    assert.ok(Math.abs(norm - 1) < 1e-12 && Math.abs(truth(0) - 1) < 1e-12);
    const peak = size(wave.amplitude(0, 0).value);
    const gaussian = (r) => Math.exp(-r * r / (4 * SIGMA * SIGMA)) / (SIGMA * Math.sqrt(2 * Math.PI));
    const differences = Array.from({ length: 1001 }, (_, i) => {
        const [re, im] = wave.amplitude(i / 1000, 0).value;
        return Math.hypot(re - gaussian(i / 1000), im) / peak;
    });
    assert.ok(largest(differences) < 0.0022 && differences.indexOf(largest(differences)) === 1000);
    return `∫ |ψ₀|² = 1 ${norm < 1 ? '−' : '+'} ${Math.abs(norm - 1).toExponential(0)}; it differs from the Gaussian by `
        + `${(100 * largest(differences)).toFixed(2)}% of its height at most, and that on the circle`;
});

test('Pr(T > t) in closed form is the integral of |ψ_t|² over the disc', () => {
    const errors = [0.1, 0.3, 0.6, 1, 2, 4].map((t) =>
        2 * Math.PI * integral((r) => r * density(r, t), 0, 1, 2000) - truth(t));
    assert.ok(largest(errors) < 1e-11);
    return `at 6 times, up to ${largest(errors).toExponential(0)}`;
});

test('What the disc loses is what the detector finds: −dS/dt = 4πDκ |ψ(1, t)|², and nothing is left in the end', () => {
    const h = 1e-4;
    const errors = [0.1, 0.3, 0.6, 1, 2, 3.5].map((t) => {
        const fall = -(truth(t - 2 * h) - 8 * truth(t - h) + 8 * truth(t + h) - truth(t + 2 * h)) / (12 * h);
        const current = 4 * Math.PI * D * KAPPA * density(1, t);
        assert.ok(Math.abs(wave.at(t).density - current) < 1e-13);
        return (fall - current) / current;
    });
    assert.ok(largest(errors) < 1e-8);
    const rest = truth(40);
    assert.ok(rest > 0 && rest < 1e-15);
    // The slowest mode decides how fast the last runs click.
    const rate = -2 * D * times(wave.k[0], wave.k[0])[1];
    return `at 6 times, up to ${largest(errors).toExponential(0)} of the current; Pr(T > 40) = ${rest.toExponential(0)}; `
        + `in the end Pr(T > t) falls like exp(−${rate.toFixed(4)} t)`;
});

test('⟨T⟩ = 1, which sets the unit of time', () => {
    const { mean, variance } = wave.moments();
    // Again without the closed form: the integrals of S and of 2 t S, with a tail that the slowest mode gives.
    const rate = -2 * D * times(wave.k[0], wave.k[0])[1];
    const far = 30;
    const first = integral(truth, 0, far, 60000) + truth(far) / rate;
    const second = integral((t) => 2 * t * truth(t), 0, far, 60000) + 2 * truth(far) * (far / rate + 1 / rate ** 2);
    assert.ok(Math.abs(mean - 1) < 1e-13 && Math.abs(first - 1) < 1e-9 && Math.abs(second - first ** 2 - variance) < 1e-9);
    const natural = new Wave(SIGMA, KAPPA, 1, MODES).moments().mean;
    assert.ok(Math.abs(natural - D) < 1e-15);
    // With twice the D, time is half as long, so the variance is a quarter. This tells the mean squared from the mean,
    // which is 1.
    assert.ok(Math.abs(new Wave(SIGMA, KAPPA, 2 * D).moments().variance - variance / 4) < 1e-12);
    return `mean ${mean.toFixed(13)}, variance ${variance.toFixed(6)}; for a disc of the radius R the mean is `
        + `${natural.toFixed(6)} R²/D = ${(2 * natural).toFixed(6)} m R²/ħ`;
});

test('The series has enough terms', () => {
    const more = new Wave(SIGMA, KAPPA, D, MODES + 6);
    const errors = [0, 0.05, 0.2, 0.5, 1, 2, 4].flatMap((t) => [
        more.at(t).survival - truth(t),
        ...[0, 0.3, 0.6, 1].map((r) => size(more.amplitude(r, t).value) - size(wave.amplitude(r, t).value)),
    ]);
    assert.ok(largest(errors) < 2e-15);
    const first = size(more.weight[MODES]) / size(more.weight[0]);
    const last = size(more.weight[MODES - 1]) / size(more.weight[0]);
    // With one term less, the last term would be missing, and it is above the rounding of the sum.
    assert.ok(first < 2 ** -53 && last > 2 ** -53);
    return `${MODES} terms; the first that is left out is ${first.toExponential(0)} of the first term, and the last that is `
        + `kept ${last.toExponential(0)}; six more terms change ψ and Pr(T > t) by ${largest(errors).toExponential(0)} at most`;
});

test('A solution by finite volumes, which does not use the series, gives the same state at the time 0 and the same Pr(T > t)', () => {
    // Rings of equal width, the midpoint rule in time (Crank and Nicolson), and the boundary condition in the last
    // ring. Two grids, of which the second is three times as fine in the radius and in time; its error is a ninth.
    const checks = Array.from({ length: 4 * HORIZON }, (_, i) => (i + 1) / 4);
    const solve = (rings, steps) => {
        const h = 1 / rings;
        const radius = (j) => (j + 0.5) * h;
        // −Δ as a tridiagonal matrix: for ring j, lower[j] ψ[j−1] + diagonal[j] ψ[j] + upper[j] ψ[j+1].
        const lower = new Float64Array(rings);
        const upper = new Float64Array(rings);
        const diagonal = Array.from({ length: rings }, () => [0, 0]);
        for (let j = 0; j < rings; j += 1) {
            if (j > 0) {
                lower[j] = -(j * h) / (radius(j) * h * h);
                diagonal[j][0] -= lower[j];
            }
            if (j < rings - 1) {
                upper[j] = -((j + 1) * h) / (radius(j) * h * h);
                diagonal[j][0] -= upper[j];
            }
        }
        // On the circle ∂ψ/∂r = iκψ, and ψ there is ψ in the last ring plus half a step of this slope.
        const [re, im] = [1, -KAPPA * h / 2];
        const edge = [re / (re * re + im * im), -im / (re * re + im * im)];
        const flux = times([0, KAPPA], edge);
        diagonal[rings - 1][0] -= flux[0] / (radius(rings - 1) * h);
        diagonal[rings - 1][1] -= flux[1] / (radius(rings - 1) * h);
        /** One step of the midpoint rule: (1 + z (−Δ)) ψ(after) = (1 − z (−Δ)) ψ(before), for a complex number z. */
        const advance = (psi, z) => {
            const right = psi.map((value, j) => {
                const [dx, dy] = times(diagonal[j], value);
                const below = j > 0 ? psi[j - 1] : [0, 0];
                const above = j < rings - 1 ? psi[j + 1] : [0, 0];
                const [x, y] = times(z, [dx + lower[j] * below[0] + upper[j] * above[0], dy + lower[j] * below[1] + upper[j] * above[1]]);
                return [value[0] - x, value[1] - y];
            });
            // Thomas's algorithm for the matrix 1 + z (−Δ), whose rows are z lower, 1 + z diagonal, z upper
            const ahead = new Array(rings);
            const carry = new Array(rings);
            for (let j = 0; j < rings; j += 1) {
                const [mx, my] = times(z, diagonal[j]);
                let main = [1 + mx, my];
                let value = right[j];
                if (j > 0) {
                    const below = [z[0] * lower[j], z[1] * lower[j]];
                    const [ax, ay] = times(below, ahead[j - 1]);
                    const [vx, vy] = times(below, carry[j - 1]);
                    main = [main[0] - ax, main[1] - ay];
                    value = [value[0] - vx, value[1] - vy];
                }
                const inverse = [main[0] / (main[0] ** 2 + main[1] ** 2), -main[1] / (main[0] ** 2 + main[1] ** 2)];
                ahead[j] = times([z[0] * upper[j], z[1] * upper[j]], inverse);
                carry[j] = times(value, inverse);
            }
            const next = new Array(rings);
            next[rings - 1] = carry[rings - 1];
            for (let j = rings - 2; j >= 0; j -= 1) {
                const [x, y] = times(ahead[j], next[j + 1]);
                next[j] = [carry[j][0] - x, carry[j][1] - y];
            }
            return next;
        };
        const norm = (psi) => sum(psi.map(([x, y], j) => 2 * Math.PI * radius(j) * h * (x * x + y * y)));
        // The state at the time 0 is exp(σ²Δ) of a point at the centre. A quarter of the way there, at σ²/4, the
        // detector has no part in it yet: there it is the Gaussian exp(−r²/σ²) of the plane, up to exp(−1/σ²) = 1e-11
        // of its height. From there the heat equation ∂ψ/∂τ = Δψ is solved, with the same boundary condition.
        const warm = steps / 20;
        let psi = Array.from({ length: rings }, (_, j) => [Math.exp(-((radius(j) / SIGMA) ** 2)), 0]);
        for (let step = 0; step < warm; step += 1) {
            psi = advance(psi, [0.75 * SIGMA * SIGMA / warm / 2, 0]);
        }
        const start = norm(psi);
        const first = psi.map(([x, y]) => [x / Math.sqrt(start), y / Math.sqrt(start)]);
        // Then the Schrödinger equation: ∂ψ/∂t = −iD (−Δ) ψ.
        const dt = HORIZON / steps;
        const found = [];
        for (let step = 1; step <= steps; step += 1) {
            psi = advance(psi, [0, D * dt / 2]);
            const index = checks.findIndex((t) => Math.abs(t - step * dt) < dt / 2);
            if (index >= 0) {
                found[index] = norm(psi) / start;
            }
        }
        return { found, first, radius };
    };
    const coarse = solve(300, 4800);
    const fine = solve(900, 14400);
    // Richardson's step for a method of the second order, on two grids of which one is three times as fine
    const better = fine.found.map((value, i) => value + (value - coarse.found[i]) / 8);
    const errors = better.map((value, i) => value - truth(checks[i]));
    const rough = fine.found.map((value, i) => value - truth(checks[i]));
    // The state at the time 0, at the middle of every ring of the coarse grid, which is the middle of a ring of the
    // fine grid as well
    const peak = size(wave.amplitude(0, 0).value);
    const states = coarse.first.map((value, j) => {
        const twin = fine.first[3 * j + 1];
        const exact = wave.amplitude(coarse.radius(j), 0).value;
        return size([twin[0] + (twin[0] - value[0]) / 8 - exact[0], twin[1] + (twin[1] - value[1]) / 8 - exact[1]]) / peak;
    });
    // The explanation says that both agree to so many decimal places.
    assert.ok(largest(errors) < 0.5 * 10 ** -DECIMALS && largest(rough) < 2e-4 && largest(states) < 0.5 * 10 ** -DECIMALS);
    const shown = [0.5, 1, 2, 4].map((t) => checks.indexOf(t));
    return `the state at the time 0 differs from the series by ${largest(states).toExponential(0)} of its height at most; `
        + `Pr(T > t) at t = 0.5, 1, 2, 4: ${shown.map((i) => better[i].toFixed(9)).join(', ')}; the series gives `
        + `${shown.map((i) => truth(checks[i]).toFixed(9)).join(', ')}; largest difference at ${checks.length} times `
        + `${largest(errors).toExponential(0)} (${largest(rough).toExponential(0)} on the finer grid alone)`;
});

test('Usual quantum mechanics gives the same Pr(T > t): a symmetric Hamiltonian, unitary steps and a measurement after each', () => {
    // The disc is cut into rings of equal width, as above, and there is one more level: the detector, which is
    // coupled to the last ring alone. The Hamiltonian H is a real symmetric matrix, so exp(−iHτ) is unitary. After
    // every interval τ, a measurement asks whether the particle is in the detector. The answer "no" projects the
    // state with P = 1 − |d⟩⟨d|. So after n intervals without a click the state is (P exp(−iHτ) P)ⁿ ψ, and its squared
    // norm is the probability of that. For short intervals, this is the evolution with the boundary condition, if the
    // coupling g grows as the intervals shrink: g²τ/2 = γ, the rate at which the boundary condition empties the last
    // ring. With a coupling that stays the same, the detector stops clicking: the quantum Zeno effect.
    const checks = Array.from({ length: 4 * HORIZON }, (_, i) => (i + 1) / 4);
    /** The product of two complex matrices of the size n, each as [real parts, imaginary parts], row after row. */
    const product = ([ar, ai], [br, bi], n) => {
        const [cr, ci] = [new Float64Array(n * n), new Float64Array(n * n)];
        for (let i = 0; i < n; i += 1) {
            for (let k = 0; k < n; k += 1) {
                const [xr, xi] = [ar[i * n + k], ai[i * n + k]];
                if (xr !== 0 || xi !== 0) {
                    for (let j = 0; j < n; j += 1) {
                        cr[i * n + j] += xr * br[k * n + j] - xi * bi[k * n + j];
                        ci[i * n + j] += xr * bi[k * n + j] + xi * br[k * n + j];
                    }
                }
            }
        }
        return [cr, ci];
    };
    /**
     * Pr(no click until t) at the times of `checks`, with `intervals` measurements in a quarter of the unit of time,
     * and a coupling that fits `fitted` measurements in this time.
     */
    const solve = (rings, intervals, fitted = intervals, shifted = true) => {
        const h = 1 / rings;
        const n = rings + 1;
        // D times the length of an interval: the equation is i ∂ψ/∂t = −D Δψ.
        const tau = D / 4 / intervals;
        // On the circle ∂ψ/∂r = iκψ, and ψ there is ψ in the last ring plus half a step of this slope. This takes
        // (γb − iγ) ψ from the last ring: γb goes into H, and γ is the work of the detector.
        const b = KAPPA * h / 2;
        const gamma = 2 * KAPPA / (h * h * (2 * rings - 1) * (1 + b * b));
        const coupling = Math.sqrt(2 * gamma / (D / 4 / fitted));
        // Hτ. In the basis in which ring j counts with the square root of its area, −Δ is symmetric.
        const matrix = new Float64Array(n * n);
        for (let j = 1; j <= rings; j += 1) {
            matrix[(j - 1) * n + j - 1] = tau * (j < rings ? 2 / (h * h) : 2 * (rings - 1) / (h * h * (2 * rings - 1)) + (shifted ? gamma * b : 0));
            const next = j < rings ? -2 * j / (h * h * Math.sqrt((2 * j - 1) * (2 * j + 1))) : coupling;
            matrix[(j - 1) * n + j] = tau * next;
            matrix[j * n + j - 1] = tau * next;
        }
        // exp(−iHτ) as its series: Hτ is small.
        let term = [new Float64Array(n * n), new Float64Array(n * n)];
        for (let i = 0; i < n; i += 1) {
            term[0][i * n + i] = 1;
        }
        const unitary = [Float64Array.from(term[0]), new Float64Array(n * n)];
        const factor = [new Float64Array(n * n), Float64Array.from(matrix, (entry) => -entry)];
        for (let k = 1; k <= 24; k += 1) {
            term = product(term, factor, n);
            for (let i = 0; i < n * n; i += 1) {
                term[0][i] /= k;
                term[1][i] /= k;
                unitary[0][i] += term[0][i];
                unitary[1][i] += term[1][i];
            }
        }
        // How far is it from unitary? The largest entry of U*U − 1.
        let defect = 0;
        for (let i = 0; i < n; i += 1) {
            for (let j = 0; j < n; j += 1) {
                let [re, im] = [i === j ? -1 : 0, 0];
                for (let k = 0; k < n; k += 1) {
                    re += unitary[0][k * n + i] * unitary[0][k * n + j] + unitary[1][k * n + i] * unitary[1][k * n + j];
                    im += unitary[0][k * n + i] * unitary[1][k * n + j] - unitary[1][k * n + i] * unitary[0][k * n + j];
                }
                defect = Math.max(defect, Math.hypot(re, im));
            }
        }
        // P exp(−iHτ) P: without the row and the column of the detector. Then its power for a quarter of the unit.
        let step = [new Float64Array(rings * rings), new Float64Array(rings * rings)];
        for (let i = 0; i < rings; i += 1) {
            for (let j = 0; j < rings; j += 1) {
                step[0][i * rings + j] = unitary[0][i * n + j];
                step[1][i * rings + j] = unitary[1][i * n + j];
            }
        }
        let quarter = null;
        for (let left = intervals; left > 0; left = Math.floor(left / 2)) {
            if (left % 2) {
                quarter = quarter ? product(quarter, step, rings) : step;
            }
            if (left > 1) {
                step = product(step, step, rings);
            }
        }
        let psi = Array.from({ length: rings }, (_, j) => {
            const root = Math.sqrt(Math.PI * h * h * (2 * j + 1));
            const [re, im] = wave.amplitude((j + 0.5) * h, 0).value;
            return [root * re, root * im];
        });
        const norm = () => sum(psi.map(([x, y]) => x * x + y * y));
        const start = norm();
        const found = checks.map(() => {
            psi = psi.map((_, i) => {
                let [re, im] = [0, 0];
                for (let j = 0; j < rings; j += 1) {
                    re += quarter[0][i * rings + j] * psi[j][0] - quarter[1][i * rings + j] * psi[j][1];
                    im += quarter[0][i * rings + j] * psi[j][1] + quarter[1][i * rings + j] * psi[j][0];
                }
                return [re, im];
            });
            return norm() / start;
        });
        return { found, defect };
    };
    // Two lattices, of which the second has half the step and a quarter of the interval: its error is a quarter.
    const coarse = solve(RINGS / 2, 2 ** 13);
    const fine = solve(RINGS, 2 ** 15);
    const rough = fine.found.map((value, i) => value - truth(checks[i]));
    const errors = fine.found.map((value, i) => value + (value - coarse.found[i]) / 3 - truth(checks[i]));
    const ratio = largest(coarse.found.map((value, i) => value - truth(checks[i]))) / largest(rough);
    // The explanation says that the difference is less than this, and that it falls with the square of the step.
    assert.ok(largest(errors) < 5e-7 && largest(rough) < CLOSE && Math.abs(ratio - 4) < 0.05);
    assert.ok(coarse.defect < 1e-14 && fine.defect < 1e-14);
    // Without γb, the shift of the energy of the outermost ring, the difference falls only with the step itself.
    const [plainCoarse, plain] = [solve(RINGS / 4, 2 ** 11, 2 ** 11, false), solve(RINGS / 2, 2 ** 13, 2 ** 13, false)]
        .map(({ found }) => largest(found.map((value, i) => value - truth(checks[i]))));
    assert.ok(plain > CLOSE && Math.abs(plainCoarse / plain - 2) < 0.1, `ratio ${plainCoarse / plain}`);
    // The same coupling with intervals that are 256 and 1024 times shorter: the clicks become rare, in proportion.
    const [fitted, short, shorter] = [solve(50, 2 ** 11), solve(50, 2 ** 19, 2 ** 11), solve(50, 2 ** 21, 2 ** 11)];
    const clicked = [fitted, short, shorter].map(({ found }) => 1 - found[found.length - 1]);
    assert.ok(clicked[0] > 0.99 && clicked[2] < 0.02 && Math.abs(clicked[1] / clicked[2] - 4) < 0.1);
    return `${RINGS} rings and ${fine.found.length * 2 ** 15} measurements until t = ${HORIZON}: largest difference at ${checks.length} times `
        + `${largest(rough).toExponential(0)}; it falls to a quarter (${ratio.toFixed(3)}) with half the step, and Richardson's step `
        + `leaves ${largest(errors).toExponential(0)}; the steps are unitary up to ${Math.max(coarse.defect, fine.defect).toExponential(0)}. `
        + `With a coupling that is not raised, a click before t = ${HORIZON} has the probability ${percent(clicked[0])}, then `
        + `${percent(clicked[1])} with intervals 256 times shorter, and ${percent(clicked[2])} with 1024 times`;
});

// --- The sample: 100,000 runs, in samples like those of the figure ---

const clicks = [];
/** For each sample, and for each of the times: does the band hold the truth? */
const covered = [];
for (let seed = 1; seed <= SAMPLES; seed += 1) {
    const sample = new Sample(wave, seed);
    covered.push(TIMES.map((s) => {
        const { low, high } = settled(s, N - sample.clicked(s));
        return low <= truth(s) && truth(s) <= high;
    }));
    clicks.push(...sample.clicks);
}
const runs = clicks.length;
const moments = (() => {
    const mean = sum(clicks.map(({ time }) => time)) / runs;
    const moment = (order) => sum(clicks.map(({ time }) => (time - mean) ** order)) / runs;
    return { mean, variance: moment(2), fourth: moment(4) };
})();

test('The time of a run solves ‖ψ_T‖² = U', () => {
    const shares = [1e-12, 1e-6, 0.001, 0.02, 0.3, 0.5, 0.9, 0.99, 0.9999, 1 - 1e-9, 1 - 1e-13];
    const errors = shares.map((share) => (truth(wave.time(share)) - share) / share);
    assert.ok(largest(errors) < 1e-12);
    assert.equal(wave.time(0), Infinity);
    return `for U from 10⁻¹² to 1 − 10⁻¹³, up to ${largest(errors).toExponential(0)}`;
});

test('The mean of T is 1', () => {
    const error = Math.sqrt(moments.variance / runs);
    assert.ok(Math.abs(moments.mean - 1) < 3 * error);
    return `${moments.mean.toFixed(4)} from ${runs} runs, ${((moments.mean - 1) / error).toFixed(1)} standard errors of `
        + `${error.toFixed(4)} from 1`;
});

test('The variance of T is that of the wave', () => {
    const { variance } = wave.moments();
    const error = Math.sqrt((moments.fourth - moments.variance ** 2) / runs);
    assert.ok(Math.abs(moments.variance - variance) < 3 * error);
    return `${moments.variance.toFixed(4)}, ${((moments.variance - variance) / error).toFixed(1)} standard errors of `
        + `${error.toFixed(4)} from ${variance.toFixed(4)}`;
});

test('The detection times follow the law 1 − ‖ψ_t‖²', () => {
    const sorted = clicks.map(({ time }) => time).sort((a, b) => a - b);
    const distance = largest(sorted.flatMap((time, i) => [(i + 1) / runs, i / runs].map((share) => share - (1 - truth(time)))));
    assert.ok(distance < 1.95 / Math.sqrt(runs)); // Chance alone exceeds this once in a thousand times.
    return `Kolmogorov distance ${distance.toFixed(4)}; chance alone exceeds ${(1.358 / Math.sqrt(runs)).toFixed(4)} `
        + `once in twenty times`;
});

test('The places are uniform on the circle, and independent of the times', () => {
    const sectors = new Array(36).fill(0);
    clicks.forEach(({ angle }) => { sectors[Math.floor(angle / (2 * Math.PI) * 36)] += 1; });
    const each = runs / 36;
    const square = sum(sectors.map((count) => (count - each) ** 2 / each));
    const direction = (sum(clicks.map(({ angle }) => Math.cos(angle))) ** 2
        + sum(clicks.map(({ angle }) => Math.sin(angle))) ** 2) / runs;
    // Quarters of the circle against quarters of the runs in the order of time: 9 degrees of freedom.
    const table = Array.from({ length: 4 }, () => new Array(4).fill(0));
    const ranked = [...clicks].sort((one, other) => one.time - other.time);
    ranked.forEach(({ angle }, rank) => { table[Math.floor(4 * rank / runs)][Math.floor(angle / (2 * Math.PI) * 4)] += 1; });
    const columns = [0, 1, 2, 3].map((column) => sum(table.map((row) => row[column])));
    const together = sum(table.flatMap((row) => row.map((count, column) => {
        const usual = sum(row) * columns[column] / runs;
        return (count - usual) ** 2 / usual;
    })));
    // The limits are exceeded by chance once in a thousand times. With these 200 samples the last number is one that
    // chance exceeds once in a hundred times; with the eleven groups of 200 samples that follow, it is 8.4 on average.
    assert.ok(square < 66.6 && Math.exp(-direction) > 0.001 && together < 27.9);
    return `36 sectors: chi-square ${square.toFixed(1)}, where 35 ± 8 is usual; Rayleigh's test: p = `
        + `${Math.exp(-direction).toFixed(2)}; times against places: chi-square ${together.toFixed(1)}, where 9 ± 4 is usual`;
});

// --- The picture ---

test('The grey is right between the radii at which the picture knows the wave', () => {
    const profile = new Profile(wave);
    const peak = profile.at(0)[0];
    // The grey of a place is in proportion to |ψ|. The ink is 245 of the 255 levels of a screen away from the paper.
    const levels = 245;
    let error = 0;
    let most = 0;
    for (let step = 0; step <= 2000; step += 1) {
        const t = HORIZON * step / 2000;
        const tones = Array.from(profile.at(t), (value) => Math.sqrt(value / peak));
        most = Math.max(most, ...tones);
        for (let i = 0; i < CELLS; i += 1) {
            for (const part of [0.25, 0.5, 0.75]) {
                const exact = Math.sqrt(density((i + part) / CELLS, t) / peak);
                error = Math.max(error, Math.abs(exact - (tones[i] + part * (tones[i + 1] - tones[i]))));
            }
        }
    }
    assert.ok(most === 1 && error * levels < 0.1);
    return `${CELLS} parts of the radius: at most ${(error * levels).toFixed(2)} of a level of grey; |ψ| is never larger than `
        + `at the centre at the time 0`;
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
    const quantile = (law, share) => {
        let [low, high] = [0, 1];
        for (let i = 0; i < EXACT; i += 1) {
            const middle = (low + high) / 2;
            [low, high] = law(middle) < share ? [middle, high] : [low, middle];
        }
        return low;
    };
    const errors = [0.2, 0.5, 0.9, 1.5, 2.5].flatMap((t) => [0.02, 0.1, 0.5, 1.4].flatMap((later) => {
        const s = t + later;
        const waiting = Math.round(N * truth(t));
        const now = ALPHA * Math.exp(-t) + waiting;
        const first = beta(now, ALPHA + N - now);
        const second = beta(ALPHA * Math.exp(-s), ALPHA * (Math.exp(-t) - Math.exp(-s)));
        // Early, S(t) is almost surely close to 1. So the cells divide the part of [0, 1] where it is, up to 10⁻¹².
        const [from, to] = [quantile(first, 1e-12), quantile(first, 1 - 1e-12)];
        const cells = 16000;
        const { low, high } = expected(s, t, waiting, EXACT);
        return [[low, 0.025], [high, 0.975]].map(([edge, share]) => sum(Array.from({ length: cells }, (_, i) => {
            const [a, b] = [from + (to - from) * i / cells, from + (to - from) * (i + 1) / cells];
            const middle = (a + b) / 2;
            return (first(b) - first(a)) * (edge < middle ? second(edge / middle) : 1);
        })) - share);
    }));
    // What is left is the error of this integral: with four times as many cells it is 3e-6.
    assert.ok(largest(errors) < 5e-5);
    return `its edges leave out 2.5% of that law, up to ${largest(errors).toExponential(0)}`;
});

test('The band joins at the present, and only falls', () => {
    let steps = 0;
    for (const t of [0.05, 0.3, 0.8, 1.4, 2.2, 3.5]) {
        const waiting = Math.round(N * truth(t));
        let before = settled(t, waiting, EXACT);
        const next = expected(t + 1e-9, t, waiting, EXACT);
        assert.ok(largest([next.low - before.low, next.high - before.high, next.mean - before.mean]) < 1e-6);
        for (const s of TIMES.filter((time) => time > t)) {
            const point = expected(s, t, waiting, EXACT);
            assert.ok(point.low <= before.low && point.high <= before.high && point.mean < before.mean);
            before = point;
            steps += 1;
        }
    }
    return `${steps} steps along the axis`;
});

test('A sample has as many runs as the page says, and it counts every click', () => {
    [1, 2, 3].forEach((seed) => {
        const sample = new Sample(wave, seed);
        const moments = sample.clicks.map(({ time }) => time);
        assert.equal(moments.length, N);
        assert.ok(sample.clicked(0) === 0 && sample.clicked(Infinity) === N);
        moments.forEach((time, i) => {
            assert.ok(i === 0 || time > moments[i - 1]);
            assert.ok(sample.clicked(time) === i + 1 && sample.clicked(time * (1 - 1e-12)) === i);
        });
    });
    return `${N} runs, counted one by one in three samples`;
});

test('At t = 4, the band holds the truth at about 95% of the times', () => {
    const share = (flags) => sum(flags.map(Number)) / flags.length;
    const shares = covered.map(share);
    // Until 0.2, hardly a run has clicked. The prior expects clicks from the start, so the truth is then above the band.
    // At the first two times, the picture's 16 halvings also round the upper edge down, by up to 2^-16.
    const early = TIMES.filter((s) => s <= 0.2).length;
    const first = share(covered.flatMap((flags) => flags.slice(0, early)));
    const later = share(covered.flatMap((flags) => flags.slice(early)));
    assert.ok(later > 0.92 && later < 0.98);
    return `${percent(shares[0])} in the first sample; over ${SAMPLES} samples ${percent(share(covered.flat()))} on average: `
        + `${percent(first)} at the times until 0.2, and ${percent(later)} after them`;
});

// --- The pages: the explanation in ten languages, and the homepage ---

const LANGUAGES = ['en-GB', 'pt-PT', 'fr-FR', 'es-ES', 'it-IT', 'de-DE', 'he-IL', 'ar', 'zh-CN', 'ja-JP'];
const read = (...names) => fs.readFileSync(path.join(__dirname, '..', '..', ...names), 'utf8');
/** A page of the explanation. It is read when a test needs it, so that a missing page fails that test only. */
const page = (language) => {
    const file = language === 'en-GB' ? 'index.html' : `index.${language.slice(0, 2)}.html`;
    // The address of the English page is that of the folder.
    const address = `https://josephcmac.github.io/detection/${file === 'index.html' ? '' : file}`;
    return { language, file, address, html: read('detection', file), isRightToLeft: ['he-IL', 'ar'].includes(language) };
};
const pages = () => LANGUAGES.map(page);
const articleOf = (html) => html.match(/<article>[\s\S]*<\/article>/)[0];
const formulasOf = (html) => html.match(/<math[\s\S]*?<\/math>/g);
/** The words of a piece of a page, without its tags. Kinds of spaces do not count. */
const wordsOf = (html) => html.replace(/<[^>]+>/g, '').replace(/&nbsp;|[\u00a0\u2009\u202f]/g, ' ').replace(/\s+/g, ' ').trim();

/** Bessel's function Y of the order 0 or 1 at a real x between 1/2 and 12, from its two integrals. */
function second(order, x) {
    const wave = (angle) => Math.sin(x * Math.sin(angle) - order * angle);
    const tail = (t) => 2 * (order ? Math.sinh(t) : 1) * Math.exp(-x * Math.sinh(t));
    // Beyond this, the second integrand is below exp(−40).
    const far = Math.asinh(40 / x);
    return (integral(wave, 0, Math.PI, 4000) - integral(tail, 0, far, 2000)) / Math.PI;
}

test('The numbers that the explanation takes from the model are calculated again', () => {
    const english = page('en-GB');
    const text = wordsOf(articleOf(english.html));
    const maths = formulasOf(articleOf(english.html)).join('');
    /** The numbers that the page gives in the place that the pattern describes. */
    const said = (pattern) => {
        const found = text.match(pattern);
        assert.ok(found, `the page does not say: ${pattern}`);
        return found.slice(1);
    };
    const inFormula = (markup) => assert.ok(maths.includes(markup), `no formula has: ${markup}`);

    // The state at the time 0 and the Gaussian
    const peak = size(wave.amplitude(0, 0).value);
    const gaussian = (r) => Math.exp(-r * r / (4 * SIGMA * SIGMA)) / (SIGMA * Math.sqrt(2 * Math.PI));
    const apart = largest(Array.from({ length: 1001 }, (_, i) => {
        const [re, im] = wave.amplitude(i / 1000, 0).value;
        return Math.hypot(re - gaussian(i / 1000), im) / peak;
    }));
    assert.deepEqual(said(/by at most ([\d.]+)% of its height/), [(100 * apart).toFixed(2)]);
    assert.equal(SIGMA, 1 / 5);
    inFormula('<mi>σ</mi><mo>=</mo><mfrac><mn>1</mn><mn>5</mn></mfrac>');
    assert.ok(Math.abs(2 * (KAPPA * SIGMA) ** 2 - 1) < 1e-15);
    inFormula('<msup><mi>κ</mi><mn>2</mn></msup><mo>=</mo><mn>1</mn><mo lspace="0" rspace="0">/</mo><mo stretchy="false">(</mo><mn>2</mn><msup><mi>σ</mi><mn>2</mn></msup>');

    // The grey at the centre: it fades, becomes stronger again, and what a packet without the detector would do
    const tone = (t) => size(wave.amplitude(0, t).value) / peak;
    const free = (t) => 1 / Math.hypot(1, D * t / SIGMA ** 2);
    const moments = Array.from({ length: 20001 }, (_, i) => i / 10000);
    const turns = moments.slice(1, -1).filter((t) => (tone(t) - tone(t - 1e-4)) * (tone(t + 1e-4) - tone(t)) < 0);
    const [faintest, strongest] = turns;
    assert.ok(tone(faintest) < tone(faintest - 0.01) && tone(strongest) > tone(strongest - 0.01));
    assert.deepEqual(said(/the clock under the curves shows ([\d.]+), and each repetition/), [clockIn('en-GB')(STILL)]);
    assert.deepEqual(said(/until the clock under the curves shows ([\d.]+)\. Then it becomes stronger again, until ([\d.]+)\./),
        [faintest.toFixed(2), strongest.toFixed(2)]);
    // The reflected wave first takes from the centre and then adds to it. Without it, the grey at the centre only fades.
    assert.ok(tone(faintest) < free(faintest) && tone(strongest) > free(strongest));
    assert.ok(moments.slice(1).every((t) => free(t) < free(t - 1e-4)));
    // Until the reflected wave is back at the centre, the centre fades as the free packet does: so `free` is the packet
    // without the detector.
    assert.ok([0.05, 0.1].every((t) => Math.abs(tone(t) - free(t)) < 1e-7));

    // The unit of time
    const natural = 2 * new Wave(SIGMA, KAPPA, 1, MODES).moments().mean;
    assert.deepEqual(said(/which is ([\d.]+) times/), [natural.toFixed(3)]);
    // For an electron: its mass in kilograms and the reduced Planck constant in joule seconds (CODATA 2018).
    const [mass, planck] = [9.1093837015e-31, 1.054571817e-34];
    const [radius] = said(/a radius of (\d+) micrometre/).map(Number);
    const unit = natural * mass * (radius * 1e-6) ** 2 / planck;
    assert.deepEqual(said(/this unit is about ([\d.]+) nanoseconds/), [(unit * 1e9).toFixed(1)]);
    said(/For an electron in a disc with a radius of \d+ micrometre, this unit is about [\d.]+ nanoseconds/);

    // The detector: the share of a circular wave of the real wave number q that it absorbs
    const absorbed = (q) => {
        const [zero, , one] = bessel(q, 0);
        const [beyond, other] = [second(0, q), second(1, q)];
        // J1 Y0 − J0 Y1 = 2 / πq: so the two functions Y are right
        assert.ok(Math.abs(one * beyond - zero * other - 2 / (Math.PI * q)) < 1e-12);
        return 8 * KAPPA / Math.PI / ((q * one + KAPPA * beyond) ** 2 + (KAPPA * zero - q * other) ** 2);
    };
    const numbers = Array.from({ length: 1151 }, (_, i) => 0.5 + i / 100);
    const shares = numbers.map(absorbed);
    const most = Math.max(...shares);
    // The share is largest exactly at q = κ: the derivative of its denominator is 2 (q² − κ²) (J0 J1 + Y0 Y1), and
    // J0² + Y0² only falls. So no share of the grid is above the one at κ, and the largest of them lies beside κ.
    const atKappa = absorbed(KAPPA);
    assert.ok(atKappa < 1 && most <= atKappa && Math.abs(numbers[shares.indexOf(most)] - KAPPA) <= 0.005);
    assert.deepEqual(said(/of a circular wave it absorbs about ([\d.]+)% at most/), [(100 * atKappa).toFixed(1)]);

    // The sample and the inference
    assert.deepEqual(said(/is run (\d+) times\. The figure/).concat(said(/and measured, (\d+) times/), said(/and the (\d+) pairs are/),
        said(/a cloud of (\d+) particles/), said(/a new sample of (\d+) runs/), said(/posterior, n = (\d+)\./),
        said(/is run (\d+) times, and each click/)).map(Number), [N, N, N, N, N, N, N]);
    inFormula(`<mi>n</mi><mo>=</mo><mn>${N}</mn>`);
    assert.deepEqual(said(/it weighs as much as (\d+) runs/).map(Number), [ALPHA]);
    inFormula(`<mi>α</mi><mo>=</mo><mn>${ALPHA}</mn>`);
    const levels = [[0.3, 400], [1, 190], [2.5, 20]].map(([s, waiting]) => {
        const { low, high } = settled(s, waiting, EXACT);
        const law = beta(ALPHA * Math.exp(-s) + waiting, ALPHA * (1 - Math.exp(-s)) + N - waiting);
        return law(high) - law(low);
    });
    const [level] = said(/a posterior probability of (\d+)%/).map(Number);
    assert.ok(largest(levels.map((found) => found - level / 100)) < 1e-9);

    // The formulas of their own, as the page shows them. The tests above calculate with the same formulas.
    [
        '<mo>=</mo><mfrac><mrow><mi>ℏ</mi><mi>κ</mi></mrow><mi>m</mi></mfrac><mspace width="0.17em"></mspace><msub><mo>∫</mo><mi>B</mi></msub>',
        '<mo>=</mo><mo form="prefix">−</mo><mfrac><msup><mi>ℏ</mi><mn>2</mn></msup><mrow><mn>2</mn><mi>m</mi></mrow></mfrac><mspace width="0.17em"></mspace><msup><mo lspace="0" rspace="0">∇</mo><mn>2</mn></msup>',
        '<mo>≈</mo><mfrac><mn>1</mn><mrow><mi>σ</mi><msqrt><mrow><mn>2</mn><mi>π</mi></mrow></msqrt></mrow></mfrac>',
        '<mo form="prefix">−</mo><mfrac><msup><mrow><mo stretchy="false" lspace="0" rspace="0">|</mo><mi>x</mi><mo stretchy="false" lspace="0" rspace="0">|</mo></mrow><mn>2</mn></msup><mrow><mn>4</mn><msup><mi>σ</mi><mn>2</mn></msup></mrow></mfrac>',
        '<mo>=</mo><mi>i</mi><mi>κ</mi><mspace width="0.17em"></mspace><mi>ψ</mi><mo stretchy="false">(</mo><mi>t</mi><mo>,</mo><mi>x</mi><mo stretchy="false">)</mo><mo>,</mo><mspace width="1.2em"></mspace><mi>x</mi><mo>∈</mo><mrow><mo lspace="0" rspace="0">∂</mo>',
        '<mi>exp</mi><mrow><mo>(</mo><mfrac><mi>t</mi><mrow><mi>i</mi><mi>ℏ</mi></mrow></mfrac><mspace width="0.17em"></mspace><mi>H</mi><mo>)</mo></mrow>',
        '<mi>exp</mi><mrow><mo>(</mo><mo form="prefix">−</mo><mfrac><mrow><mi>i</mi><mi>ℏ</mi><msup><mi>k</mi><mn>2</mn></msup><mi>t</mi></mrow><mrow><mn>2</mn><mi>m</mi></mrow></mfrac><mo>)</mo></mrow>',
        '<mrow><mi>k</mi><mspace width="0.17em"></mspace><msub><mi>J</mi><mn>1</mn></msub><mo stretchy="false">(</mo><mi>k</mi><mo stretchy="false">)</mo><mo>+</mo><mi>i</mi><mi>κ</mi><mspace width="0.17em"></mspace><msub><mi>J</mi><mn>0</mn></msub><mo stretchy="false">(</mo><mi>k</mi><mo stretchy="false">)</mo><mo>=</mo><mn>0</mn>',
        '<mi>Beta</mi><mo stretchy="false">(</mo><mi>α</mi><mspace width="0.17em"></mspace><msup><mi>e</mi><mrow><mo form="prefix">−</mo><mi>s</mi></mrow></msup><mo>+</mo><mi>N</mi><mo stretchy="false">(</mo><mi>s</mi><mo stretchy="false">)</mo><mo>,</mo><mi>α</mi><mspace width="0.17em"></mspace><mo stretchy="false">(</mo><mn>1</mn><mo>−</mo><msup><mi>e</mi><mrow><mo form="prefix">−</mo><mi>s</mi></mrow></msup><mo stretchy="false">)</mo><mo>+</mo><mi>n</mi><mo>−</mo><mi>N</mi><mo stretchy="false">(</mo><mi>s</mi><mo stretchy="false">)</mo><mo stretchy="false">)</mo>',
        '<mo>=</mo><msup><mrow><mo stretchy="false" lspace="0" rspace="0">‖</mo><mi>ψ</mi><mo stretchy="false">(</mo><mi>t</mi><mo stretchy="false">)</mo><mo stretchy="false" lspace="0" rspace="0">‖</mo></mrow><mn>2</mn></msup><mo>=</mo>',
        '<mrow><mi>m</mi><mspace width="0.17em"></mspace><msup><mi>R</mi><mn>2</mn></msup><mo lspace="0" rspace="0">/</mo><mi>ℏ</mi></mrow>',
    ].forEach(inFormula);

    // The calculation, and what the page says about the tests above
    assert.deepEqual(said(/With (\d+) terms/).map(Number), [MODES]);
    assert.deepEqual(said(/to (\d+) decimal places/).map(Number), [DECIMALS]);
    assert.deepEqual(said(/cut into (\d+) rings: the difference is less than ([\d.]+),/).map(Number), [RINGS, CLOSE]);
    return `at the time 0, ${(100 * apart).toFixed(4)}% of the height; the centre is faintest at t = ${faintest.toFixed(4)} `
        + `(${tone(faintest).toFixed(4)} of the first height, and ${free(faintest).toFixed(4)} without the detector) and strongest again at `
        + `${strongest.toFixed(4)} (${tone(strongest).toFixed(4)}, and ${free(strongest).toFixed(4)}); ⟨T⟩ = ${natural.toFixed(6)} m R²/ħ, which is `
        + `${(unit * 1e9).toFixed(3)} ns for an electron and R = 1 µm; a circular wave is absorbed up to ${(100 * most).toFixed(3)}%, `
        + `at the wave number ${numbers[shares.indexOf(most)].toFixed(2)}, and κ = ${KAPPA.toFixed(2)}`;
});

test('The pages of all languages have the same parts, formulas, links and numbers', () => {
    const [english, ...others] = pages();
    // A formula stands where the grammar of the language puts it, so the formulas and the spans around them are left out.
    const partsOf = (html) => articleOf(html).replace(/<span class="keep">|<span dir="ltr">|<math[\s\S]*?<\/math>/g, '')
        .replace(/<\/span>/g, '').match(/<\/?[a-z][a-z0-9]*/g).join(' ');
    const linksOf = (html) => [...articleOf(html).matchAll(/<a href="([^"]*)"/g)].map((match) => match[1]);
    /**
     * The numbers of each paragraph outside its formulas, as English writes them. Chinese and Japanese write a month as
     * a number before 月, where English writes its name: that number is left out.
     */
    const numbersOf = (html) => [...articleOf(html).matchAll(/<(p|h1|h2|figcaption)[^>]*>([\s\S]*?)<\/\1>/g)].map(([, , inner]) =>
        (wordsOf(inner.replace(/<math[\s\S]*?<\/math>/g, ' ')).replace(/\d+\s*月/g, ' ').match(/\d+(?:[.,]\d+)?/g) ?? [])
            .map((number) => number.replace(',', '.')).sort());
    /** The formulas of each paragraph, sorted: inside a paragraph a language may put them in another order. */
    const formulasIn = (html) => [...articleOf(html).matchAll(/<(p|h1|h2|figcaption)\b[^>]*>([\s\S]*?)<\/\1>/g)].map(([, , inner]) =>
        (formulasOf(inner) ?? []).slice().sort());
    // The clock of the figure writes its time as the text does. The first two are found in the test of the numbers.
    for (const { language, file, html } of pages()) {
        const words = wordsOf(articleOf(html));
        for (const time of [0.53, 0.72, STILL]) {
            assert.ok(words.includes(clockIn(language)(time)), `${file}: ${clockIn(language)(time)}`);
        }
    }
    // The first link leads back to the figure of the homepage, in the language of the page.
    assert.equal(linksOf(english.html)[0], '../#detection');
    for (const { language, file, html } of others) {
        assert.deepEqual(formulasOf(html).slice().sort(), formulasOf(english.html).slice().sort(), file);
        assert.deepEqual(formulasIn(html), formulasIn(english.html), file);
        assert.equal(partsOf(html), partsOf(english.html), file);
        assert.equal(linksOf(html)[0], `../?lang=${language.slice(0, 2)}#detection`, file);
        // A language may put two links of a sentence in another order.
        assert.deepEqual(linksOf(html).slice(1).sort(), linksOf(english.html).slice(1).sort(), file);
        assert.deepEqual(numbersOf(html), numbersOf(english.html), file);
    }
    // The list of what to read is the same in every language, in English.
    const reading = (html) => html.match(/<ul class="reading">[\s\S]*?<\/ul>/)[0];
    assert.ok(others.every(({ html }) => reading(html) === reading(english.html)));
    return `${others.length + 1} pages, each with ${formulasOf(english.html).length} formulas, ${linksOf(english.html).length} links and `
        + `${numbersOf(english.html).flat().length} numbers outside the formulas`;
});

test('Every page names its language and all the others, and is in the sitemap', () => {
    const sitemap = read('sitemap.xml');
    const all = pages();
    for (const { language, file, address, html, isRightToLeft } of all) {
        assert.ok(html.includes(`<html lang="${language}"${isRightToLeft ? ' dir="rtl"' : ''}>`), file);
        assert.ok(html.includes(`<link rel="canonical" href="${address}">`), file);
        assert.equal(sitemap.split(`<loc>${address}</loc>`).length - 1, 1, file);
        for (const other of all) {
            assert.ok(html.includes(`<link rel="alternate" hreflang="${other.language}" href="${other.address}">`), `${file}: ${other.language}`);
        }
        assert.ok(html.includes('<link rel="alternate" hreflang="x-default" href="https://josephcmac.github.io/detection/">'), file);
        // Where the script does not arrive, its tag hides the figure.
        assert.match(html, /<script src="\.\.\/assets\/js\/detection\.js\?v=\w+" defer onerror="document\.documentElement\.dataset\.noFigure = ''"><\/script>/, file);
    }
    return `${all.length} pages`;
});

test('The homepage shows the same figure, with the same words, in every language', () => {
    const home = read('index.html');
    const keys = ['caption', 'aria', 'pause', 'play', 'repeat', 'explain'];
    const window = {};
    new Function('window', read('assets', 'js', 'messages.js'))(window);
    const messages = window.homepageMessages;
    const block = (html) => html.match(/<figure class="detection"[\s\S]*?<\/figure>/)[0];
    /** The words of the figure of a page, in the order of the keys. The page of the explanation has no link to itself. */
    const wordsIn = (html) => [...block(html).matchAll(/<(figcaption|p|span|button|a)\b[^>]*>([^<]*)<\/\1>/g)].map(([, , words]) => wordsOf(words));
    const shown = [...block(home).matchAll(/data-i18n="detection\.(\w+)"/g)].map((match) => match[1]);
    assert.deepEqual(shown, keys);
    assert.ok(block(home).includes('<a class="button-plain" href="detection/" data-i18n="detection.explain">'));
    // The script shows the two buttons: without it they would do nothing. The link works without it.
    const waits = (html) => [...block(html).matchAll(/<button\b[^>]*>/g)].map(([tag]) => / hidden>$/.test(tag));
    assert.deepEqual(waits(home), [true, true]);
    assert.match(home, /<script src="assets\/js\/detection\.js\?v=\w+" defer onerror="document\.documentElement\.dataset\.noFigure = ''"><\/script>/);
    assert.ok(/\[data-no-figure\] \.detection,\s*\.detection\[hidden\] \{\s*display: none;/.test(read('assets', 'css', 'style.css')));
    for (const { language, file, html, isRightToLeft } of pages()) {
        const here = language === 'en-GB' ? wordsIn(home) : keys.map((key) => messages[language][`detection.${key}`]);
        assert.ok(here.every((words) => typeof words === 'string' && words.length > 0), file);
        // The link to the explanation ends with an arrow in the direction of reading.
        assert.ok(here[here.length - 1].endsWith(isRightToLeft ? ' ←' : ' →'), file);
        assert.deepEqual(wordsIn(html), here.slice(0, -1).map(wordsOf), file);
        assert.deepEqual(waits(html), [true, true], file);
        if (language !== 'en-GB') {
            assert.equal(Object.keys(messages[language]).filter((key) => key.startsWith('detection.')).length, keys.length, file);
        }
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
