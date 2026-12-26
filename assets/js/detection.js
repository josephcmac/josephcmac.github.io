/**
 * The figure "Detection", on the page that explains it to visitors (detection/). Until December 2026 it was also at the
 * top of the homepage.
 *
 * One clock t drives two squares.
 *  - The first, the quantum system. A particle is prepared at the centre of the unit disc Ω as a wave packet that is very
 *    nearly Gaussian. Inside the disc it is free: its wave function obeys the Schrödinger equation i ∂ψ/∂t = −D Δψ,
 *    with D = ħ / 2m. The circle is an idealised detector: there ψ obeys the absorbing boundary condition
 *    ∂ψ/∂n = iκψ. Werner considered conditions of this kind in 1987, and Tumulka proposed this one as the rule for
 *    such a detector (arXiv 2016, Annals of Physics 2022).
 *    In each run of the experiment the detector clicks once, at a random time T and at a random place of the circle.
 *    By this rule, Pr(T > t) = ‖ψ_t‖², and the density of the click in time and place is the probability current
 *    through the circle, 2Dκ |ψ_t|².
 *    The grey is the wave function ψ_t of a run in which the detector has not clicked yet: see drawSystem. It is the
 *    same in every run, and nothing in it is random. A tick on the circle is the click of one of 500 runs, at its
 *    place. Before its click, nothing is drawn for a run: the model gives the particle no position.
 *  - The second, the inference. The function S(s) = Pr(T > s) of the detection time is learned from these clicks while
 *    they happen, by exact Bayesian updating. Red is the posterior mean. The pale band holds S(s) with a probability
 *    of 95%, at each time s separately; two grey lines are its edges. The dotted line is the prior mean, and the thin
 *    line in the colour of the text is the truth, ‖ψ_s‖². The vertical line is the present, s = t: to its left,
 *    everything is settled. Each click leaves a second tick under the time axis.
 *
 * Everything that is drawn is exact, apart from rounding and from what is said at Profile: ψ is a series of 10 terms,
 * and no step of time is taken anywhere.
 *
 * In what sense this is quantum mechanics, although ψ loses norm, and what is not known: see "The model" below.
 *
 * The motion begins by itself and does not end, so the button that pauses it must stay (WCAG 2.2.2). With reduced
 * motion, the figure is a still image of one moment of a sample: the mean detection time. There the wave function,
 * the clicks until then and the band on both sides of the present can all be seen.
 *
 * The first half of this file is the mathematics, and knows nothing about the picture. To test it, run:
 *   node assets/js/detection.verify.js
 */
(() => {
    'use strict';

    // ===== The mathematics =====

    // The radius of the disc is 1, and time is measured in mean detection times.

    /** Runs of the experiment in a sample. */
    const N = 500;
    /**
     * The width of the packet, in radii of the disc. At the start, |ψ|² is the normal law with this standard deviation
     * in each coordinate, as nearly as the detector allows: see Wave.
     */
    const SIGMA = 1 / 5;
    /**
     * The wave number of the detector. From a flat detector, a plane wave of the wave number q that meets it at a right
     * angle comes back with the amplitude (q − κ) / (q + κ): such a detector absorbs the wave number κ completely, and
     * reflects a part of every other one. The circle reflects a part of every wave: of a circular wave it absorbs
     * about 99.5% at most, and this at q = κ. The detector is tuned to the packet: κ² is the mean of the squared wave
     * number of the Gaussian packet, 1 / (2σ²). This is a convention, not an optimum.
     */
    const KAPPA = 1 / (SIGMA * Math.SQRT2);
    /**
     * D = ħ / 2m in i ∂ψ/∂t = −D Δψ. It only sets the unit of time, and is chosen so that ⟨T⟩ = 1. For a disc of the
     * radius R, the mean detection time is this number times R² / D, which is 0.38418… m R² / ħ.
     */
    const D = 0.19209128029850395;
    /** The clock and the time axis run from 0 to here. */
    const HORIZON = 4;
    /** Weight of the prior, as a number of observations. */
    const ALPHA = 8;
    /** Weight of the posterior. */
    const TOTAL = ALPHA + N;
    /** Terms of the series for ψ: the fewest for which the first that is left out is below the rounding of the sum. */
    const MODES = 10;
    /** Parts of the radius at whose ends the picture knows the wave. See Profile. */
    const CELLS = 64;

    /** Uniform random numbers in [0, 1) from a seed: the generator sfc32 of Chris Doty-Humphrey. */
    function uniform(seed) {
        let [a, b, c, counter] = [0, seed | 0, 0, 1];
        const next = () => {
            const sum = (a + b + counter) | 0;
            counter = (counter + 1) | 0;
            a = b ^ (b >>> 9);
            b = (c + (c << 3)) | 0;
            c = (((c << 21) | (c >>> 11)) + sum) | 0;
            return (sum >>> 0) / 2 ** 32;
        };
        // The first numbers still depend on the seed in a simple way.
        for (let i = 0; i < 12; i += 1) {
            next();
        }
        return next;
    }

    // --- Complex numbers, as [real part, imaginary part] ---

    const times = ([a, b], [c, d]) => [a * c - b * d, a * d + b * c];
    const over = ([a, b], [c, d]) => [(a * c + b * d) / (c * c + d * d), (b * c - a * d) / (c * c + d * d)];

    /**
     * The Bessel functions J0 and J1 at the complex number x + iy, as [Re J0, Im J0, Re J1, Im J1].
     *
     * From Bessel's integral over a whole period: J0(z) is the mean of cos(z sin θ), and J1(z) that of
     * sin θ sin(z sin θ). For a periodic function, equal steps are exact up to rounding, and by symmetry a quarter of
     * the period is enough.
     */
    function bessel(x, y) {
        const size = Math.hypot(x, y);
        const points = Math.ceil((size + 12 * Math.cbrt(size) + 30) / 4);
        let zeroRe = 0;
        let zeroIm = 0;
        let oneRe = 0;
        let oneIm = 0;
        for (let i = 0; i < points; i += 1) {
            const sine = Math.sin(Math.PI * (i + 0.5) / (2 * points));
            // cos(a + ib) = cos a cosh b − i sin a sinh b, and sin(a + ib) = sin a cosh b + i cos a sinh b.
            const grow = Math.exp(y * sine);
            const cosh = (grow + 1 / grow) / 2;
            const sinh = (grow - 1 / grow) / 2;
            const cos = Math.cos(x * sine);
            const sin = Math.sin(x * sine);
            zeroRe += cos * cosh;
            zeroIm -= sin * sinh;
            oneRe += sine * sin * cosh;
            oneIm += sine * cos * sinh;
        }
        return [zeroRe / points, zeroIm / points, oneRe / points, oneIm / points];
    }

    // --- The model ---
    //
    // The space of states is the Hilbert space L²(Ω). The Hamiltonian H = −D Δ, with the boundary condition
    // ∂ψ/∂n = iκψ, is not self-adjoint: Im ⟨ψ, Hψ⟩ = −Dκ ∫ |ψ|² over the circle. So W_t = exp(−itH) is not a unitary
    // group but a semigroup of contractions, and ‖W_t ψ‖² falls: it is the probability that the detector has not
    // clicked. The law of the click, 2Dκ |ψ_t(x)|² dt dx on [0, ∞) × ∂Ω, is a positive-operator-valued measure.
    // Frolov, Teufel and Tumulka proved all this in 2025, for every bounded region with a Lipschitz boundary.
    //
    // This does not contradict quantum mechanics: the same probabilities come from a larger system with a
    // self-adjoint Hamiltonian and an ordinary measurement of a position. Give every point x of the circle a line,
    // with the coordinate ξ, on which a wave u only moves towards larger ξ, with a speed c. The disc is joined to the
    // lines at ξ = 0: the Hamiltonian is −D Δ on the disc and −ic ∂/∂ξ on the lines, and on the circle
    // ∂ψ/∂n − iκψ = a u(0−) and ∂ψ/∂n + iκψ = a u(0+), with |a|² = 2cκ / D. This Hamiltonian is self-adjoint, so its
    // evolution is unitary. If the lines are empty at the start, nothing ever arrives from ξ < 0. Then the first
    // condition is the boundary condition of the model, and ψ_t is the part of the state that is still in the disc.
    // The part on the lines is u(ξ, x, t) = (2iκ / a) ψ(x, t − ξ/c) for 0 < ξ < ct. To find the particle on a line at
    // ξ is to learn that the detector clicked at T = t − ξ/c, at x; the Born rule for this position gives the
    // density 2Dκ |ψ_T(x)|². To find the lines empty leaves the state ψ_t, up to its norm.
    //
    // What this shows, and what it does not. Such a larger system exists for every semigroup of contractions, by a
    // theorem of Sz.-Nagy, and for every positive-operator-valued measure, by a theorem of Naimark. So it shows that
    // the model is consistent, not that a detector in a laboratory behaves like this. And its energy has no lower
    // bound: the spectrum of this Hamiltonian is the whole real line.
    //
    // The rule is a model of an idealised detector. Other simple rules have been proposed. One study finds
    // predictions of this one that contradict existing data, and concludes that the usual detectors do not behave like
    // this: see "In what sense this is quantum mechanics" in detection/index.html.

    /**
     * The first roots k of k J1(k) + iκ J0(k) = 0 in the right half of the plane. They lie below the real axis.
     *
     * Far from 0, J0(k) ≈ √(2/πk) cos(k − π/4) and J1(k) ≈ √(2/πk) sin(k − π/4). This turns the equation into
     * k = (m + 1/4) π − i artanh(κ/k) for m = 0, 1, …, which is solved by repeating it. Newton's method goes on from
     * there with the true functions. The tests count the roots, to see that none is missing.
     */
    function roots(kappa, count) {
        return Array.from({ length: count }, (_, m) => {
            let k = [(m + 0.5) * Math.PI, -0.5];
            for (let i = 0; i < 60; i += 1) {
                const ratio = over([kappa, 0], k);
                // artanh(q) = log((1 + q) / (1 − q)) / 2
                const [re, im] = over([1 + ratio[0], ratio[1]], [1 - ratio[0], -ratio[1]]);
                k = [(m + 0.25) * Math.PI + Math.atan2(im, re) / 2, -Math.log(Math.hypot(re, im)) / 2];
            }
            for (let i = 0; i < 8; i += 1) {
                const [zeroRe, zeroIm, oneRe, oneIm] = bessel(k[0], k[1]);
                const value = times(k, [oneRe, oneIm]);
                const slope = times(k, [zeroRe, zeroIm]); // (k J1)′ = k J0 and J0′ = −J1
                const step = over([value[0] - kappa * zeroIm, value[1] + kappa * zeroRe],
                    [slope[0] + kappa * oneIm, slope[1] - kappa * oneRe]);
                k = [k[0] - step[0], k[1] - step[1]];
            }
            return k;
        });
    }

    /**
     * The wave function ψ_t = W_t ψ_0 of a run in which the detector has not clicked yet. It is the same for every run,
     * and nothing in it is random. It is not normalized again while time passes: its squared norm is Pr(T > t), and
     * ψ_t / ‖ψ_t‖ is the state of the particle, given that there was no click.
     *
     * With rotational symmetry, the solutions of the equation and of the boundary condition are the modes
     * J0(k r) exp(−i D k² t), over the roots k above. Two modes are orthogonal without complex conjugation:
     * ∫ J0(k r) J0(k′ r) r dr = 0 over [0, 1], and ∫ J0(k r)² r dr = (J0(k)² + J1(k)²) / 2. So a point at the centre
     * is the sum of all modes, each divided by this integral, and
     *
     *   ψ(r, t) = C Σ exp(−(σ² + i D t) k²) J0(k r) / ∫ J0(k r)² r dr.
     *
     * That is exp(z Δ) of a point at the centre, with z = σ² + i D t: the heat kernel of the disc with this boundary
     * condition, at a complex time. In the plane it is the Gaussian packet: there, ψ = σ √(2/π) exp(−r² / (4z)) / (2z).
     * In the disc it is the packet that fits the detector: at the start it differs from the Gaussian by 0.0021 of its
     * height at most, and that on the circle. The Gaussian itself, cut at the circle, would not obey the boundary
     * condition, and its series would need hundreds of terms.
     */
    class Wave {
        constructor(sigma = SIGMA, kappa = KAPPA, diffusion = D, modes = MODES) {
            this.kappa = kappa;
            this.diffusion = diffusion;
            this.modes = modes;
            this.k = roots(kappa, modes);
            /** k² */
            this.square = this.k.map((k) => times(k, k));
            /** The factor of J0(k r) in ψ at the time 0. */
            this.weight = this.k.map((k, m) => {
                const [zeroRe, zeroIm, oneRe, oneIm] = bessel(k[0], k[1]);
                const [zero, one] = [times([zeroRe, zeroIm], [zeroRe, zeroIm]), times([oneRe, oneIm], [oneRe, oneIm])];
                const [re, im] = this.square[m];
                const size = Math.exp(-sigma * sigma * re);
                return over([size * Math.cos(sigma * sigma * im), -size * Math.sin(sigma * sigma * im)],
                    [(zero[0] + one[0]) / 2, (zero[1] + one[1]) / 2]);
            });
            /** The same, times J0(k): the part of the mode in ψ(1, 0). */
            this.edge = this.k.map((k, m) => times(this.weight[m], bessel(k[0], k[1])));
            /** 1 / (k² − conj(k′²)) for each pair of modes, the real parts and then the imaginary parts. */
            this.pairs = new Float64Array(2 * modes * modes);
            this.square.forEach(([re, im], m) => this.square.forEach(([otherRe, otherIm], n) => {
                [this.pairs[m * modes + n], this.pairs[modes * modes + m * modes + n]]
                    = over([1, 0], [re - otherRe, im + otherIm]);
            }));
            /** exp(−i D k² t) for each mode at the time of the last call of `turns`: real parts, then imaginary parts. */
            this.turn = new Float64Array(2 * modes);
            this.part = new Float64Array(2 * modes);
            const norm = Math.sqrt(this.at(0).survival);
            for (const list of [this.weight, this.edge]) {
                list.forEach((value, m) => { list[m] = [value[0] / norm, value[1] / norm]; });
            }
            /** Pr(T > t) at t = 0, 0.01, …, HORIZON: the truth of the second square, and a first guess for `time`. */
            this.table = Float64Array.from({ length: 100 * HORIZON + 1 }, (_, i) => this.at(i / 100).survival);
        }

        /** exp(−i D k² t) for each mode. */
        turns(t) {
            const { modes, turn, square, diffusion } = this;
            for (let m = 0; m < modes; m += 1) {
                const size = Math.exp(diffusion * square[m][1] * t);
                turn[m] = size * Math.cos(diffusion * square[m][0] * t);
                turn[modes + m] = -size * Math.sin(diffusion * square[m][0] * t);
            }
            return turn;
        }

        /**
         * Pr(T > t) and the density of T at t.
         *
         * The density is the current through the circle, 2Dκ |ψ(1, t)|² times its length 2π. Pr(T > t) is the squared
         * norm of ψ, and in closed form: ∫ J0(k r) conj(J0(k′ r)) r dr = −2iκ J0(k) conj(J0(k′)) / (k² − conj(k′²)).
         */
        at(t) {
            const { modes, pairs, part, edge } = this;
            const turn = this.turns(t);
            let re = 0;
            let im = 0;
            let sum = 0;
            for (let m = 0; m < modes; m += 1) {
                part[m] = edge[m][0] * turn[m] - edge[m][1] * turn[modes + m];
                part[modes + m] = edge[m][0] * turn[modes + m] + edge[m][1] * turn[m];
                re += part[m];
                im += part[modes + m];
            }
            for (let m = 0, pair = 0; m < modes; m += 1) {
                for (let n = 0; n < modes; n += 1, pair += 1) {
                    // The imaginary part of part[m] conj(part[n]) / (k² − conj(k′²))
                    sum += (part[m] * part[n] + part[modes + m] * part[modes + n]) * pairs[modes * modes + pair]
                        + (part[modes + m] * part[n] - part[m] * part[modes + n]) * pairs[pair];
                }
            }
            const factor = 4 * Math.PI * this.kappa;
            return { survival: factor * sum, density: factor * this.diffusion * (re * re + im * im) };
        }

        /** The expectation value ⟨T⟩ and the variance of T: from the integrals of Pr(T > t) and of 2t Pr(T > t), term by term. */
        moments() {
            const { modes } = this;
            let [first, second] = [0, 0];
            for (let m = 0; m < modes; m += 1) {
                for (let n = 0; n < modes; n += 1) {
                    const gap = [this.pairs[m * modes + n], this.pairs[modes * modes + m * modes + n]];
                    const product = times(this.edge[m], [this.edge[n][0], -this.edge[n][1]]);
                    const square = times(product, times(gap, gap));
                    first -= square[0];
                    second -= times(square, gap)[1];
                }
            }
            const mean = 4 * Math.PI * this.kappa / this.diffusion * first;
            return { mean, variance: 8 * Math.PI * this.kappa / this.diffusion ** 2 * second - mean ** 2 };
        }

        /** ψ and ∂ψ/∂r at the radius r and the time t. */
        amplitude(r, t) {
            const { modes } = this;
            const turn = this.turns(t);
            const value = [0, 0];
            const slope = [0, 0];
            this.k.forEach((k, m) => {
                const [zeroRe, zeroIm, oneRe, oneIm] = bessel(k[0] * r, k[1] * r);
                const factor = times(this.weight[m], [turn[m], turn[modes + m]]);
                const [zero, one] = [times(factor, [zeroRe, zeroIm]), times(times(factor, k), [oneRe, oneIm])];
                value[0] += zero[0];
                value[1] += zero[1];
                slope[0] -= one[0];
                slope[1] -= one[1];
            });
            return { value, slope };
        }

        /** The time t at which Pr(T > t) = share. */
        time(share) {
            if (!(share > 0)) {
                return Infinity; // Such a run never clicks. One uniform number in 2³² is 0.
            }
            // Between which two entries of the table, or how far behind it?
            const { table } = this;
            let [early, late] = [0, table.length - 1];
            if (share > table[late]) {
                while (late - early > 1) {
                    const middle = (early + late) >> 1;
                    [early, late] = table[middle] > share ? [middle, late] : [early, middle];
                }
                [early, late] = [early / 100, late / 100];
            } else {
                for ([early, late] = [HORIZON, 2 * HORIZON]; this.at(late).survival > share; late *= 2) {
                    early = late;
                }
            }
            // Newton's method, and halving where it would leave the interval.
            let t = (early + late) / 2;
            for (let i = 0; i < 200; i += 1) {
                const { survival, density } = this.at(t);
                if (survival > share) {
                    early = t;
                } else {
                    late = t;
                }
                const step = (survival - share) / density;
                if (Math.abs(step) < 1e-8 * t) {
                    return t + step; // The next step would be the square of this one: below rounding.
                }
                t = t + step > early && t + step < late ? t + step : (early + late) / 2;
                if (late - early < 1e-15 * late) {
                    break;
                }
            }
            return t;
        }
    }

    /**
     * |ψ|² at the radii 0, 1/CELLS, …, 1, for the picture. Between two of these radii the picture goes straight from
     * one grey to the next. With 64 parts, this is wrong by less than a tenth of one of the 255 levels of a grey.
     */
    class Profile {
        constructor(wave, cells = CELLS) {
            const { modes } = wave;
            this.wave = wave;
            this.cells = cells;
            /** For each mode and each radius: its weight times J0(k r). Real parts, then imaginary parts. */
            this.zero = new Float64Array(2 * modes * (cells + 1));
            wave.k.forEach((k, m) => {
                for (let i = 0; i <= cells; i += 1) {
                    const [zeroRe, zeroIm] = bessel(k[0] * i / cells, k[1] * i / cells);
                    const at = m * (cells + 1) + i;
                    [this.zero[at], this.zero[modes * (cells + 1) + at]] = times(wave.weight[m], [zeroRe, zeroIm]);
                }
            });
            this.density = new Float64Array(cells + 1);
        }

        /** |ψ|² at each of the radii, at the time t. */
        at(t) {
            const { wave, cells, zero, density } = this;
            const { modes } = wave;
            const turn = wave.turns(t);
            const imaginary = modes * (cells + 1);
            for (let i = 0; i <= cells; i += 1) {
                let re = 0;
                let im = 0;
                for (let m = 0, at = i; m < modes; m += 1, at += cells + 1) {
                    re += zero[at] * turn[m] - zero[imaginary + at] * turn[modes + m];
                    im += zero[at] * turn[modes + m] + zero[imaginary + at] * turn[m];
                }
                density[i] = re * re + im * im;
            }
            return density;
        }
    }

    // --- The Beta law ---

    const LANCZOS = [676.5203681218851, -1259.1392167224028, 771.32342877765313, -176.61502916214059,
        12.507343278686905, -0.13857109526572012, 9.9843695780195716e-6, 1.5056327351493116e-7];

    function logGamma(x) {
        const series = LANCZOS.reduce((total, coefficient, i) => total + coefficient / (x + i + 1), 0.99999999999980993);
        return (x + 0.5) * Math.log(x + 7.5) - (x + 7.5) + Math.log(Math.sqrt(2 * Math.PI) * series / x);
    }

    /** The continued fraction of the incomplete beta function, by Lentz's method. */
    function betaFraction(x, a, b) {
        const safe = (value) => Math.abs(value) < 1e-300 ? 1e-300 : value;
        let c = 1;
        let d = 1 / safe(1 - (a + b) * x / (a + 1));
        let result = d;
        for (let m = 1; m < 500; m += 1) {
            const even = m * (b - m) * x / ((a + 2 * m - 1) * (a + 2 * m));
            d = 1 / safe(1 + even * d);
            c = safe(1 + even / c);
            result *= c * d;
            const odd = -(a + m) * (a + b + m) * x / ((a + 2 * m) * (a + 2 * m + 1));
            d = 1 / safe(1 + odd * d);
            c = safe(1 + odd / c);
            result *= c * d;
            if (Math.abs(c * d - 1) < 1e-13) {
                break;
            }
        }
        return result;
    }

    /** The distribution function of Beta(a, b): the regularized incomplete beta function. */
    function beta(a, b) {
        const constant = logGamma(a + b) - logGamma(a) - logGamma(b);
        return (x) => {
            const front = Math.exp(constant + a * Math.log(x) + b * Math.log1p(-x));
            return x < (a + 1) / (a + b + 2)
                ? front * betaFraction(x, a, b) / a
                : 1 - front * betaFraction(1 - x, b, a) / b;
        };
    }

    // --- The inference: F ~ DP(α, Exp(1)) for the law F of T. So the prior mean of S(s) is exp(−s) ---

    /** Finds the quantiles by halving [0, 1]. For the picture, 16 times are enough: 2⁻¹⁶ of its height is invisible. */
    function posterior(s, mean, law, halvings = 16) {
        const [low, high] = [0.025, 0.975].map((share) => {
            let quantile = 0;
            for (let i = 0, half = 0.5; i < halvings; i += 1, half /= 2) {
                if (law(quantile + half) < share) {
                    quantile += half;
                }
            }
            return quantile;
        });
        return { s, mean, low, high };
    }

    /** S(s) at a time s that has passed, if so many runs were still waiting for their click at s: a Beta law. */
    function settled(s, waiting, halvings) {
        if (s === 0) {
            return { s, mean: 1, low: 1, high: 1 };
        }
        const later = ALPHA * Math.exp(-s) + waiting;
        return posterior(s, later / TOTAL, beta(later, TOTAL - later), halvings);
    }

    /**
     * S(s) at a time s still to come, if so many runs are still waiting for their click at the present time t.
     *
     * These runs are censored at t: all that is known of them is T > t. Hence S(s) = S(t) V, with the independent
     * factors S(t) ~ Beta(α e^−t + waiting, α (1 − e^−t) + N − waiting) and V ~ Beta(α e^−s, α (e^−t − e^−s)).
     *
     * The law of this product needs no approximation, as it is a finite mixture. If m of the runs that wait were known
     * to outlast s, then S(s) would follow the law Beta(α e^−s + m, …) of a time that has passed. And m follows Pólya's
     * urn: one run after the other either outlasts s, with a weight of α e^−s plus the number of those that did
     * before it, or does not, with a weight of α (e^−t − e^−s) plus the number of those that did not.
     *
     * (A Beta law with the same mean and variance is the usual shortcut. Here it would be wrong by up to 0.08, and the
     * upper edge of the band would rise after t, which a survival function cannot do.)
     */
    function expected(s, t, waiting, halvings) {
        const outlast = ALPHA * Math.exp(-s);
        const between = ALPHA * Math.exp(-t) - outlast;
        // P(at most m runs outlast s), for m = 0, 1, … and up to a common factor.
        const atMost = new Float64Array(waiting + 1);
        for (let m = 0, weight = 1, sum = 0; m <= waiting; m += 1) {
            sum += weight;
            atMost[m] = sum;
            weight *= (waiting - m) * (outlast + m) / ((m + 1) * (between + waiting - m - 1));
        }
        const more = (m) => 1 - atMost[m] / atMost[waiting];

        // The distribution functions of the laws for m and for m + 1 differ at x by one term,
        //   Γ(total) / (Γ(a + 1) Γ(total − a)) x^a (1 − x)^(total − a − 1), with a = α e^−s + m.
        // So that of the mixture is the one for m = 0, less all these terms, each times P(more than m outlast s).
        const none = beta(outlast, TOTAL - outlast);
        const constant = logGamma(TOTAL);
        const law = (x) => {
            let result = none(x);
            if (waiting > 0) {
                // The terms rise to a peak and fall again. The sum goes from there to both sides, as far as they matter.
                const peak = Math.min(Math.max(Math.round(x * TOTAL - outlast), 0), waiting - 1);
                const a = outlast + peak;
                const highest = Math.exp(constant - logGamma(a + 1) - logGamma(TOTAL - a)
                    + a * Math.log(x) + (TOTAL - a - 1) * Math.log1p(-x));
                /** The term for m + 1, divided by the term for m. */
                const ratio = (m) => (TOTAL - outlast - m - 1) * x / ((outlast + m + 1) * (1 - x));
                for (let m = peak, term = highest; m < waiting && term > 1e-10; term *= ratio(m), m += 1) {
                    result -= term * more(m);
                }
                for (let m = peak - 1, term = highest; m >= 0 && term > 1e-10; m -= 1) {
                    term /= ratio(m);
                    result -= term * more(m);
                }
            }
            return result;
        };
        return posterior(s, (ALPHA * Math.exp(-t) + waiting) / TOTAL * Math.exp(t - s), law, halvings);
    }

    // --- The sample ---

    /**
     * N runs of the experiment, each with a particle that is prepared anew. A run ends with one click of the detector,
     * at the time T and at a place of the circle. By the rule of this detector, Pr(T > t) = ‖ψ_t‖²; and as ψ_t
     * has the symmetry of the disc, the place is uniform on the circle and independent of T. So a run is two uniform
     * random numbers: U, which gives T as the solution of ‖ψ_T‖² = U, and the angle of the place. T follows its law
     * exactly: no step of time is taken.
     *
     * The numbers come from a generator of pseudo-random numbers. Nothing in a simulation is random as a click is.
     */
    class Sample {
        constructor(wave, seed, size = N) {
            const random = uniform(seed);
            const clicks = Array.from({ length: size }, () => {
                const time = wave.time(random());
                return { time, angle: 2 * Math.PI * random() };
            });
            /** In the order of time. */
            this.clicks = clicks.sort((one, other) => one.time - other.time);
        }

        /** How many runs have clicked until the time t. */
        clicked(t) {
            let [low, high] = [0, this.clicks.length];
            while (low < high) {
                const middle = (low + high) >> 1;
                [low, high] = this.clicks[middle].time <= t ? [middle + 1, high] : [low, middle];
            }
            return low;
        }
    }

    // --- What the figure shows ---

    /** The moment that the figure shows where motion is reduced: the mean detection time. */
    const STILL = 1;

    /** Writes the time of the clock with the decimal sign of a language, as the explanation does, and with the digits 0–9. */
    const clockIn = (language) => new Intl.NumberFormat(language, {
        numberingSystem: 'latn', minimumFractionDigits: 2, maximumFractionDigits: 2,
    }).format;

    if (typeof module === 'object' && module.exports) {
        module.exports = {
            N, SIGMA, KAPPA, D, HORIZON, ALPHA, MODES, CELLS, uniform, bessel, roots, Wave, Profile, Sample, beta, settled,
            expected, STILL, clockIn,
        };
        return;
    }

    // ===== The picture =====

    /** In seconds: the clock runs from 0 to its end, the result stays, and the next sample fades in. */
    const RUN = 20;
    const REST = 3;
    const FADE = 0.8;

    /** Points of the curves that lie ahead of the present. */
    const AHEAD = 48;

    /**
     * Room for type above and below a square, and between the first square and the room above the second one where they
     * stand one below the other. In the size of the type. The style sheet adds it to the height of the squares.
     */
    const ABOVE = 2;
    const BELOW = 4;
    const BETWEEN = 1.5;

    const WAVE = new Wave();
    const PROFILE = new Profile(WAVE);
    /** |ψ|² at the centre at the time 0: the largest value that it ever has. */
    const PEAK = PROFILE.at(0)[0];

    /** The truth and the prior mean, as they are drawn. */
    const TIMES = Array.from({ length: 100 * HORIZON + 1 }, (_, i) => i / 100);
    const TRUTH = WAVE.table;
    const PRIOR = TIMES.map((s) => Math.exp(-s));

    /** A sample, and what is learned from it while the clock runs. */
    class Experiment {
        /** The present. */
        time = 0;
        /** The posterior at the times 0, 0.01, 0.02, … that have passed. Later clicks do not change it. */
        past = [settled(0, N)];

        constructor(seed) {
            this.sample = new Sample(WAVE, seed);
        }

        /** Runs that still wait for their click. */
        get waiting() {
            return N - this.sample.clicked(this.time);
        }

        /** Moves the present to the time t. */
        advance(time) {
            while ((this.past.length - 1) / 100 > time) {
                this.past.pop();
            }
            for (let s = this.past.length / 100; s <= time; s = this.past.length / 100) {
                this.past.push(settled(s, N - this.sample.clicked(s)));
            }
            this.time = time;
        }

        /** The posterior along the whole axis. Just ahead of the present the band opens quickly, so points stand closer. */
        posteriors() {
            const { time, waiting } = this;
            const curve = [...this.past, settled(time, waiting)];
            for (let i = 1; i <= AHEAD && time < HORIZON; i += 1) {
                curve.push(expected(time + (HORIZON - time) * (i / AHEAD) ** 2, time, waiting));
            }
            return curve;
        }
    }

    class Figure {
        seed = Date.now();
        experiment = new Experiment(this.seed);
        /** Since the clock started. Below 0, the last picture of the previous experiment is fading away. */
        seconds = 0;
        previous = null;

        width = 0;
        height = 0;
        ratio = 1;

        paused = false;
        /** What the page shows of the canvas: any of it, and half of it or as much of it as fills half of the window. */
        inSight = false;
        halfInSight = false;
        /** The clock first starts when so much of the figure is in sight, or when the visitor asks for an experiment. */
        started = false;
        frame = null;
        lastTime = 0;
        reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

        constructor(canvas, context, pause, repeat) {
            this.canvas = canvas;
            this.context = context;
            this.pause = pause;
            // The buttons are shown before the canvas is measured: they move it.
            repeat.hidden = false;
            this.sync();
            const sizes = new ResizeObserver((entries) => this.resize(entries[entries.length - 1]));
            // The pixels of the screen that the canvas covers can change while its size in the style sheet stays: when it
            // moves by a part of a pixel, with the zoom of the browser, or on another screen. A browser that counts these
            // pixels reports each change of their number. The others throw an error here, and report the size only.
            const watch = () => {
                try {
                    sizes.observe(canvas, { box: 'device-pixel-content-box' });
                } catch {
                    sizes.observe(canvas);
                }
            };
            watch();
            // For those others, the bitmap is made again when the ratio of the pixels changes: an element that is
            // observed anew reports its size. The figure keeps the query, so that the browser cannot drop it.
            const watchRatio = () => {
                this.density = window.matchMedia(`(resolution: ${window.devicePixelRatio}dppx)`);
                this.density.addEventListener('change', () => {
                    sizes.unobserve(canvas);
                    watch();
                    watchRatio();
                }, { once: true });
            };
            watchRatio();
            new IntersectionObserver((entries) => {
                const { isIntersecting, intersectionRatio, intersectionRect, rootBounds } = entries[entries.length - 1];
                this.inSight = isIntersecting;
                // A low window cannot show half of a tall canvas. There, what fills half of the window is enough.
                this.halfInSight = isIntersecting && (intersectionRatio >= 0.5
                    || intersectionRect.height >= (rootBounds?.height ?? window.innerHeight) / 2);
                this.sync();
            }, { threshold: Array.from({ length: 11 }, (_, i) => i / 20) }).observe(canvas);
            // The homepage changes its language in place.
            const readLanguage = () => {
                this.clock = clockIn(document.documentElement.lang);
            };
            readLanguage();
            new MutationObserver(() => {
                readLanguage();
                this.redraw();
            }).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme', 'lang'] });
            document.fonts.addEventListener('loadingdone', () => this.draw());
            document.addEventListener('visibilitychange', () => this.sync());
            pause.addEventListener('click', () => {
                this.paused = !this.paused;
                // Who asks for motion gets it, even where less than half of the figure is in sight.
                this.started ||= !this.paused;
                this.sync();
            });
            repeat.addEventListener('click', () => this.repeat());
            this.reducedMotion.addEventListener('change', () => {
                this.redraw();
                this.sync();
            });
        }

        // --- Motion ---

        /** Whether the clock runs. With reduced motion it never does: the figure shows one moment. */
        get runs() {
            const isSeen = this.inSight && (this.halfInSight || this.started) && !document.hidden;
            return isSeen && !this.paused && !this.reducedMotion.matches;
        }

        /** The moment of the experiment that is shown. */
        get time() {
            return this.reducedMotion.matches ? STILL : HORIZON * Math.min(Math.max(this.seconds, 0) / RUN, 1);
        }

        onFrame = (now) => {
            // After a long frame, the clock is late: it never jumps.
            this.seconds += Math.min(Math.max(now - this.lastTime, 0) / 1000, 0.1);
            this.lastTime = now;
            if (this.seconds >= RUN + REST) {
                this.renew();
            }
            this.draw();
            this.frame = this.runs ? window.requestAnimationFrame(this.onFrame) : null;
        };

        /** Begins the next experiment. Where there is motion, the last picture of this one fades away over it. */
        renew() {
            this.previous = this.reducedMotion.matches ? null : this.picture();
            this.seed += 1;
            this.experiment = new Experiment(this.seed);
            this.seconds = -FADE;
        }

        /** The visitor asks for the next experiment. Its clock runs as soon as any of the figure is in sight. */
        repeat() {
            this.renew();
            this.paused = false;
            this.started = true;
            this.draw();
            this.sync();
        }

        sync() {
            // The button is there while there is motion to pause.
            this.pause.hidden = this.reducedMotion.matches;
            this.pause.toggleAttribute('data-paused', this.paused);
            if (this.runs && this.frame === null) {
                this.started = true;
                this.lastTime = performance.now();
                this.frame = window.requestAnimationFrame(this.onFrame);
            } else if (!this.runs && this.frame !== null) {
                window.cancelAnimationFrame(this.frame);
                this.frame = null;
            }
        }

        // --- Drawing ---

        /** Takes the size that the page gives the canvas, as its observer reports it. */
        resize({ contentRect, devicePixelContentBoxSize }) {
            const { width, height } = contentRect;
            if (!width || !height) {
                return; // It is hidden, for example on paper.
            }
            this.ratio = Math.min(window.devicePixelRatio || 1, 3);
            // The bitmap gets the pixels of the screen that the canvas covers. Rounding its size can miss their number by
            // one, and then the browser stretches the bitmap and every thin line is spread over two pixels. A browser
            // that counts them knows the number. Most count in pixels of the screen. Some count in pixels of the style
            // sheet: a browser that imitates the screen of a phone does. Where the count is neither, as when the ratio
            // is capped at 3, the size is rounded.
            const [counted] = devicePixelContentBoxSize ?? [];
            const pixels = (length, count) => {
                if (Math.abs(count - length * this.ratio) <= 1) {
                    return count;
                }
                return Math.round((Math.abs(count - length) <= 1 ? count : length) * this.ratio);
            };
            this.canvas.width = pixels(width, counted?.inlineSize);
            this.canvas.height = pixels(height, counted?.blockSize);
            this.width = this.canvas.width / this.ratio;
            this.height = this.canvas.height / this.ratio;
            this.redraw();
            this.sync();
        }

        /** Draws after a change after which the previous picture does not fit any more: of the size, colours, language or motion. */
        redraw() {
            this.previous = null;
            this.draw();
        }

        picture() {
            const copy = document.createElement('canvas');
            copy.width = this.canvas.width;
            copy.height = this.canvas.height;
            copy.getContext('2d')?.drawImage(this.canvas, 0, 0);
            return copy;
        }

        /** The thinnest line: about one pixel of the style sheet, and always whole pixels of the bitmap. */
        get hair() {
            return Math.max(Math.floor(this.ratio), 1) / this.ratio;
        }

        whole(length) {
            return Math.round(length * this.ratio) / this.ratio;
        }

        /** The red, green and blue of a colour of the style sheet, each from 0 to 255. */
        parts(colour) {
            // The canvas turns an opaque colour that is a name, hexadecimal, rgb() or hsl() into #rrggbb, and the style
            // sheet writes its colours so. Others, such as oklch(), would stay as they are.
            this.context.fillStyle = colour;
            return this.context.fillStyle.match(/[0-9a-f]{2}/gi).map((part) => parseInt(part, 16));
        }

        draw() {
            const { context, width, height, ratio } = this;
            const style = window.getComputedStyle(this.canvas);
            const colour = (name) => style.getPropertyValue(name).trim();
            const em = parseFloat(style.fontSize);
            const look = {
                ink: colour('--ink'), grey: colour('--edge'), pale: colour('--tint-strong'), red: colour('--red'),
                paper: colour('--paper'), em,
            };
            const stacked = height > width;
            const side = this.whole(stacked
                ? Math.min((height - (2 * ABOVE + BETWEEN + BELOW) * em) / 2, width)
                : Math.min(height - (ABOVE + BELOW) * em, (width - 1.5 * em) / 2));
            if (side <= 0) {
                return; // There is no room.
            }
            const second = this.whole(width - side);
            this.experiment.advance(this.time);

            context.setTransform(1, 0, 0, 1, 0, 0);
            context.fillStyle = look.paper;
            context.fillRect(0, 0, this.canvas.width, this.canvas.height);
            context.font = `${style.fontSize} ${style.fontFamily}`;

            const place = (x, y) =>
                context.setTransform(ratio, 0, 0, ratio, Math.round(x * ratio), Math.round(y * ratio));
            place(stacked ? second : 0, ABOVE * em);
            this.drawSystem(side, look);
            place(second, stacked ? side + (2 * ABOVE + BETWEEN) * em : ABOVE * em);
            this.drawInference(side, look);

            if (this.previous && this.seconds < 0) {
                context.setTransform(1, 0, 0, 1, 0, 0);
                context.globalAlpha = -this.seconds / FADE;
                context.drawImage(this.previous, 0, 0);
                context.globalAlpha = 1;
            }
        }

        drawSystem(side, { ink, paper, em }) {
            const { context, hair } = this;
            const { sample, time, waiting } = this.experiment;
            const radius = side / 2;

            /**
             * The grey is the wave function ψ_t of a run in which the detector has not clicked yet. It lies between
             * the paper and the ink, in proportion to the absolute value |ψ_t|: it is the paper where this is 0, and
             * the ink where it is as large as it ever gets, which is at the centre at the time 0. The integral of
             * |ψ_t|² over the disc is Pr(T > t), so the grey fades as the clicks come.
             */
            const density = PROFILE.at(time);
            const [from, to] = [paper, ink].map((colour) => this.parts(colour));
            // As for the ticks, the distance 1 of the model is the outer edge of the circle that is drawn.
            const gradient = context.createRadialGradient(radius, radius, 0, radius, radius, radius);
            density.forEach((value, i) => {
                const share = Math.sqrt(value / PEAK);
                gradient.addColorStop(i / CELLS,
                    `rgb(${from.map((part, c) => Math.round(part + share * (to[c] - part))).join(', ')})`);
            });
            context.fillStyle = gradient;
            context.beginPath();
            context.arc(radius, radius, radius - hair / 2, 0, 2 * Math.PI);
            context.fill();

            // The detector, with a tick for every click, at the place of the click
            context.strokeStyle = ink;
            context.lineWidth = hair;
            context.beginPath();
            context.arc(radius, radius, radius - hair / 2, 0, 2 * Math.PI);
            for (let i = 0; i < N - waiting; i += 1) {
                const [across, down] = [Math.cos(sample.clicks[i].angle), Math.sin(sample.clicks[i].angle)];
                const inner = radius - 0.6 * em;
                context.moveTo(radius + radius * across, radius + radius * down);
                context.lineTo(radius + inner * across, radius + inner * down);
            }
            context.stroke();

            context.fillStyle = ink;
            context.fillText(`${waiting} / ${N}`, 0, -0.7 * em);
        }

        drawInference(side, { ink, grey, pale, red, em }) {
            const { context, hair } = this;
            const { sample, time, waiting } = this.experiment;
            const curve = this.experiment.posteriors();
            const x = (s) => side * s / HORIZON;
            const y = (probability) => side * (1 - probability);
            const trace = (points, value) =>
                points.forEach((point) => context.lineTo(x(point.s), y(value(point))));
            const line = (values) => {
                context.beginPath();
                values.forEach((value, i) => context.lineTo(x(TIMES[i]), y(value)));
                context.stroke();
            };

            // The band stays above the time axis, also the line of its lower edge.
            context.save();
            context.beginPath();
            context.rect(0, 0, side, side - hair);
            context.clip();
            context.fillStyle = pale;
            context.beginPath();
            trace(curve, ({ high }) => high);
            trace([...curve].reverse(), ({ low }) => low);
            context.fill();
            // Its two edges, so that the band is not known by a pale tint alone.
            context.strokeStyle = grey;
            context.lineWidth = hair;
            context.lineJoin = 'round';
            [({ high }) => high, ({ low }) => low].forEach((edge) => {
                context.beginPath();
                trace(curve, edge);
                context.stroke();
            });
            context.restore();

            context.strokeStyle = grey;
            context.lineWidth = 0.125 * em;
            context.lineCap = 'round';
            context.setLineDash([0, 0.32 * em]);
            line(PRIOR);
            context.setLineDash([]);
            context.lineCap = 'butt';

            // The present
            context.fillStyle = ink;
            context.fillRect(this.whole(Math.min(x(time), side - hair)), 0, hair, side);

            context.strokeStyle = ink;
            context.lineWidth = hair;
            line(TRUTH);

            context.strokeStyle = red;
            context.lineWidth = 2;
            context.lineJoin = 'round';
            context.beginPath();
            trace(curve, ({ mean }) => mean);
            context.stroke();

            // The two axes, and a tick under the time axis for every click. A tick is about half as wide as the thinnest line
            // where the screen has the pixels for it. It covers whole pixels, or it would be grey where it stands alone.
            context.fillRect(0, 0, hair, side);
            context.fillRect(0, side - hair, side, hair);
            const tick = Math.max(Math.round(this.ratio / 2), 1) / this.ratio;
            context.beginPath();
            for (let i = 0; i < N - waiting; i += 1) {
                context.rect(this.whole(x(sample.clicks[i].time)), side, tick, this.whole(0.5 * em));
            }
            context.fill();

            // Ticks and their labels. A label stays inside the square: it begins at the first tick, ends at the last one,
            // and stands under those between them.
            const digit = context.measureText('0').width;
            const height = 0.71 * em;
            for (let s = 0; s <= HORIZON; s += 1) {
                const part = s / HORIZON;
                context.fillRect(this.whole(part * (side - hair)), side, hair, 0.8 * em);
                context.fillText(String(s), part * (side - digit), side + 1.15 * em + height);
            }
            const labels = [['0', 0], ['½', 0.5], ['1', 1]];
            for (const [label, probability] of labels) {
                context.fillRect(-0.3 * em, this.whole((1 - probability) * (side - hair)), 0.3 * em, hair);
                context.fillText(label, -0.5 * em - context.measureText(label).width, y(probability) + probability * height);
            }
            context.fillText('Pr(T > t)', 0, -0.7 * em);

            // The clock, in its unit: the expectation value ⟨T⟩. The font of the page has no angle brackets, and a font
            // of the visitor may have none either. So the two brackets are drawn.
            const base = side + 3.5 * em;
            const wide = 0.24 * em;
            let left = 0;
            const write = (text) => {
                context.fillText(text, left, base);
                left += context.measureText(text).width;
            };
            const bracket = (tip, ends) => {
                context.beginPath();
                context.moveTo(left + ends, base - 0.86 * em);
                context.lineTo(left + tip, base - 0.3 * em);
                context.lineTo(left + ends, base + 0.26 * em);
                context.stroke();
                left += wide;
            };
            context.strokeStyle = ink;
            context.lineWidth = 0.08 * em;
            write('t / ');
            bracket(0, wide);
            left += 0.07 * em;
            write('T');
            left += 0.07 * em;
            bracket(wide, 0);
            write(` = ${this.clock(time)}`);
        }
    }

    const figure = document.getElementById('detection');
    const canvas = document.getElementById('detection-canvas');
    const pause = document.getElementById('detection-pause');
    const repeat = document.getElementById('detection-repeat');
    const context = canvas instanceof HTMLCanvasElement ? canvas.getContext('2d') : null;
    if (canvas instanceof HTMLCanvasElement && context && pause && repeat) {
        new Figure(canvas, context, pause, repeat);
    } else if (figure) {
        figure.hidden = true;
    }
})();
