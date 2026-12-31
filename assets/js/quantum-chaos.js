/**
 * The figure "Quantum chaos": at the top of the homepage, and on the page that explains it to visitors (quantum-chaos/).
 *
 * A particle is free inside a stadium with hard walls. A classical particle moves chaotically there (Bunimovich 1979).
 * The quantum particle starts at the centre as a Gaussian wave packet that moves in the direction θ.
 *  - The grey is the probability density |ψ_t|² of its position at the time t of the clock.
 *  - A red dot is a detection. The experiment is run 40 times with the same θ. In each run the position is measured
 *    once: in run i at the time t_i. The point is drawn from |ψ|² at this time, by the Born rule.
 *  - The red ring outside the wall is the posterior distribution of θ, given the detections until now, from a uniform
 *    prior. Its thickness is in proportion to the posterior density, and the thickest place is always equally thick. The
 *    thin line marks the true θ. The ring is Bayes' rule with the exact likelihood |ψ_θ(t_i, x_i)|².
 *
 * The wave function is a sum over 592 stationary states of the stadium: see quantum-chaos.states.js. No step of time is
 * taken anywhere. How accurate the states are, and the other numbers of the explanation, are tested by
 *   node assets/js/quantum-chaos.verify.js
 *
 * This file is also the program of a worker, which prepares the states and the experiments, so that the page stays free.
 *
 * The motion begins by itself and does not end, so the button that pauses it must stay (WCAG 2.2.2). With reduced
 * motion, the figure is a still image of one moment.
 */
(() => {
    'use strict';

    // ===== The mathematics =====

    // The stadium: a square of the side 2 between two half discs of the radius 1, with its centre at 0. In the unit of
    // time used here, the wave function obeys i ∂ψ/∂t = −Δψ. So a state with the wave number k has the energy k², and a
    // packet with the wave number P moves at the speed 2P.

    /** Half the length of the straight walls. */
    const HALF = 1;
    const AREA = Math.PI + 4 * HALF;
    /** The width of the packet: the standard deviation of each coordinate at the time 0. */
    const SIGMA = 0.15;
    /** The mean wave number of the packet. */
    const P = 20;
    /** The time in which the packet crosses the distance 2 between the straight walls. */
    const CROSSING = 2 / (2 * P);
    const CROSSINGS = 14;
    const END = CROSSINGS * CROSSING;
    const RUNS = 40;
    /** The directions for which the posterior is calculated: four in a degree. */
    const ANGLES = 1440;

    /** Uniform numbers in [0, 1) from a seed (mulberry32). */
    function uniform(seed) {
        let a = seed >>> 0;
        return () => {
            a = (a + 0x6D2B79F5) | 0;
            let t = Math.imul(a ^ (a >>> 15), 1 | a);
            t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
            return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
        };
    }

    /** Bessel's functions J_0 to J_top at x > 0, into `out`: Miller's recurrence, from high orders down. */
    function bessel(top, x, out) {
        const start = 2 * Math.ceil((Math.max(top, x) + 36) / 2);
        let above = 0;
        let here = 1e-280;
        let sum = 0;
        for (let n = start; n > 0; n -= 1) {
            const below = 2 * n / x * here - above;
            above = here;
            here = below;
            if (n - 1 <= top) {
                out[n - 1] = here;
            }
            if (n % 2 === 1 && n > 1) {
                sum += 2 * here;
            }
            if (Math.abs(here) > 1e180) {
                above *= 1e-180;
                here *= 1e-180;
                sum *= 1e-180;
                for (let j = n - 1; j <= top; j += 1) {
                    out[j] *= 1e-180;
                }
            }
        }
        sum += here; // J_0 + 2 J_2 + 2 J_4 + … = 1
        for (let j = 0; j <= top; j += 1) {
            out[j] /= sum;
        }
        return out;
    }

    /**
     * The states. Each is a sum of J_m(k r) cos(m φ), or sin(m φ) if it is odd in y, over the orders
     * m = first, first + 2, …: even orders if the state has the same symmetry in x and in y, or else odd ones.
     * So it solves Δu = −k² u exactly, and only the walls are approximate. In the file, a coefficient is given for
     * J_m(k r) divided by its largest value on 400 points of the stadium's radius.
     */
    function unpack({ counts, k, unit, coefficients }) {
        const bytes = Uint8Array.from(atob(coefficients), (letter) => letter.charCodeAt(0));
        const numbers = new DataView(bytes.buffer);
        const states = [];
        let at = 0;
        [[0, 0], [0, 1], [1, 0], [1, 1]].forEach(([oddX, oddY], kind) => {
            for (let i = 0; i < counts[kind]; i += 1) {
                const wave = k[states.length];
                const terms = Math.floor(wave) + 10;
                const parity = (oddX + oddY) % 2;
                const first = parity + (oddY && !parity ? 2 : 0);
                const top = first + 2 * (terms - 1);
                const most = new Float64Array(terms);
                const values = new Float64Array(top + 1);
                for (let g = 0; g < 400; g += 1) {
                    bessel(top, wave * (0.005 + g * 1.995 / 399), values);
                    for (let j = 0; j < terms; j += 1) {
                        most[j] = Math.max(most[j], Math.abs(values[first + 2 * j]));
                    }
                }
                const a = most.map((size, j) => numbers.getInt16(at + 2 * j, true) * unit[states.length] / size);
                at += 2 * terms;
                states.push({ k: wave, kind, oddX, oddY, first, top, a });
            }
        });
        return states;
    }

    // A quarter of the stadium on a grid. Some cells beyond the wall are kept, because the interpolation needs them.
    const CELLS = 56; // in the length 1: more than ten in the shortest wavelength
    const H = 1 / CELLS;
    const COLUMNS = 2 * CELLS + 4;
    const ROWS = CELLS + 4;
    const PLACES = Int32Array.from(Array.from({ length: COLUMNS * ROWS }, (_, i) => i).filter((i) =>
        Math.hypot(Math.max(0, (i % COLUMNS) * H - HALF), Math.floor(i / COLUMNS) * H) < 1 + 3.6 * H));

    /** The four weights of the cubic that goes through the values at −1, 0, 1 and 2, at the point f between 0 and 1. */
    const cubic = (f) => [
        -f * (f - 1) * (f - 2) / 6, (f + 1) * (f - 1) * (f - 2) / 2, -(f + 1) * f * (f - 2) / 2, (f + 1) * f * (f - 1) / 6,
    ];

    const inside = (x, y) => Math.hypot(Math.max(0, Math.abs(x) - HALF), y) < 1;

    /** A state on the places of the grid, into `out` from `offset` on. The radial parts come from a fine table. */
    function tabulate({ k, oddY, first, top, a }, out, offset) {
        const far = 2.1;
        const steps = Math.ceil(24 * k);
        const terms = a.length;
        const table = new Float64Array((steps + 1) * terms);
        const values = new Float64Array(top + 1);
        for (let g = 0; g <= steps; g += 1) {
            bessel(top, Math.max(k * far * g / steps, 1e-9), values);
            for (let j = 0; j < terms; j += 1) {
                table[g * terms + j] = a[j] * values[first + 2 * j];
            }
        }
        PLACES.forEach((place, z) => {
            const x = (place % COLUMNS) * H;
            const y = Math.floor(place / COLUMNS) * H;
            const at = Math.hypot(x, y) / far * steps;
            const g = Math.min(Math.max(Math.floor(at), 1), steps - 2);
            const [w0, w1, w2, w3] = cubic(at - g);
            const angle = Math.atan2(y, x);
            const [turn, slide] = [Math.cos(2 * angle), Math.sin(2 * angle)];
            let [cos, sin] = [Math.cos(first * angle), Math.sin(first * angle)];
            const row = g * terms;
            let sum = 0;
            for (let j = 0; j < terms; j += 1) {
                sum += (w0 * table[row - terms + j] + w1 * table[row + j] + w2 * table[row + terms + j]
                    + w3 * table[row + 2 * terms + j]) * (oddY ? sin : cos);
                [cos, sin] = [cos * turn - sin * slide, sin * turn + cos * slide];
            }
            out[offset + z] = sum;
        });
    }

    /**
     * The inner products ⟨u|ψ_θ⟩ of all states u with the packet ψ_θ = exp(−r²/4σ² + i P r·θ) / σ√2π, for all directions θ.
     * A state is a sum of plane waves of the wave number k, and the Fourier transform of a Gaussian is a Gaussian. This
     * gives, for a term a J_m(k r) cos(m φ), with the modified Bessel function I_m,
     *   a √(8π) σ exp(−σ²(k² + P²)) i^m I_m(2σ²kP) cos(m θ).
     * What the packet would have beyond the walls is about 0.00001 of its height at most, and it is not cut off here.
     */
    function overlaps(states) {
        const size = states.length;
        const re = new Float64Array(ANGLES * size);
        const im = new Float64Array(ANGLES * size);
        const POINTS = 128;
        states.forEach(({ k, oddY, first, a }, n) => {
            const z = 2 * SIGMA * SIGMA * k * P;
            const front = Math.sqrt(8 * Math.PI) * SIGMA * Math.exp(-SIGMA * SIGMA * (k - P) ** 2);
            // I_m(z) exp(−z), from its integral, and the sign of i^m, or of i^(m−1) for odd orders
            const weights = a.map((value, j) => {
                const m = first + 2 * j;
                let sum = 0;
                for (let u = 0; u < POINTS; u += 1) {
                    const angle = 2 * Math.PI * u / POINTS;
                    sum += Math.exp(z * (Math.cos(angle) - 1)) * Math.cos(m * angle);
                }
                return front * value * sum / POINTS * (Math.floor(m / 2) % 2 ? -1 : 1);
            });
            const out = first % 2 ? im : re;
            for (let h = 0; h < ANGLES; h += 1) {
                const angle = 2 * Math.PI * h / ANGLES;
                let sum = 0;
                for (let j = 0; j < weights.length; j += 1) {
                    sum += weights[j] * (oddY ? Math.sin : Math.cos)((first + 2 * j) * angle);
                }
                out[h * size + n] = sum;
            }
        });
        // The norm is 1, apart from the errors of the states and what lies above them. So make it 1.
        for (let h = 0; h < ANGLES; h += 1) {
            let sum = 0;
            for (let i = h * size; i < (h + 1) * size; i += 1) {
                sum += re[i] ** 2 + im[i] ** 2;
            }
            const norm = Math.sqrt(sum);
            for (let i = h * size; i < (h + 1) * size; i += 1) {
                re[i] /= norm;
                im[i] /= norm;
            }
        }
        return { re, im };
    }

    /** The wave function at a time, on the grid: one part for each kind of symmetry. */
    class Wave {
        /** `grid` holds the states on the grid, one after the other. */
        constructor(k, kinds, grid) {
            this.k = k;
            this.kinds = kinds;
            this.grid = grid;
            this.re = Array.from({ length: 4 }, () => new Float32Array(COLUMNS * ROWS));
            this.im = Array.from({ length: 4 }, () => new Float32Array(COLUMNS * ROWS));
            this.real = new Float32Array(PLACES.length);
            this.imaginary = new Float32Array(PLACES.length);
        }

        /** Sets the wave function that begins with the coefficients re + i im to the time t. */
        set(re, im, t) {
            const count = PLACES.length;
            const { real, imaginary } = this;
            for (let kind = 0, n = 0; kind < 4; kind += 1) {
                real.fill(0);
                imaginary.fill(0);
                for (; n < this.k.length && this.kinds[n] === kind; n += 1) {
                    const angle = -this.k[n] * this.k[n] * t;
                    const [cos, sin] = [Math.cos(angle), Math.sin(angle)];
                    const a = re[n] * cos - im[n] * sin;
                    const b = re[n] * sin + im[n] * cos;
                    if (a * a + b * b < 1e-11) {
                        continue; // It cannot be seen.
                    }
                    const from = n * count;
                    for (let z = 0; z < count; z += 1) {
                        const value = this.grid[from + z];
                        real[z] += a * value;
                        imaginary[z] += b * value;
                    }
                }
                for (let z = 0; z < count; z += 1) {
                    this.re[kind][PLACES[z]] = real[z];
                    this.im[kind][PLACES[z]] = imaginary[z];
                }
            }
        }
    }

    /**
     * The density |ψ|² of a wave on the whole stadium, `fine` times as fine as the grid. The four kinds of symmetry are
     * interpolated on the quarter by cubics, first along x and then along y, and then put together.
     */
    class Picture {
        constructor(fine) {
            this.fine = fine;
            this.columns = (2 * CELLS + 1) * fine + 1;
            this.rows = (CELLS + 1) * fine + 1;
            this.width = 2 * this.columns - 1;
            this.height = 2 * this.rows - 1;
            this.density = new Float32Array(this.width * this.height);
            this.weights = Array.from({ length: fine }, (_, i) => cubic(i / fine));
            this.parts = Array.from({ length: 8 }, () => new Float32Array(this.columns * this.rows));
            this.half = new Float32Array(this.columns * ROWS);
        }

        refine(values, oddX, oddY, out) {
            const { fine, columns, rows, weights, half } = this;
            for (let j = 0; j < ROWS; j += 1) {
                const row = j * COLUMNS;
                for (let i = 0; i < columns; i += 1) {
                    const cell = Math.floor(i / fine);
                    const w = weights[i % fine];
                    // Beyond the axis lies the mirror image.
                    const before = cell ? values[row + cell - 1] : (oddX ? -1 : 1) * values[row + 1];
                    half[j * columns + i] = w[0] * before + w[1] * values[row + cell] + w[2] * values[row + cell + 1]
                        + w[3] * values[row + cell + 2];
                }
            }
            for (let j = 0; j < rows; j += 1) {
                const cell = Math.floor(j / fine);
                const [w0, w1, w2, w3] = weights[j % fine];
                const sign = cell || !oddY ? w0 : -w0;
                const before = (cell ? cell - 1 : 1) * columns;
                const row = cell * columns;
                for (let i = 0; i < columns; i += 1) {
                    out[j * columns + i] = sign * half[before + i] + w1 * half[row + i] + w2 * half[row + columns + i]
                        + w3 * half[row + 2 * columns + i];
                }
            }
        }

        take(wave) {
            const { columns, rows, width, height, density, parts } = this;
            for (let kind = 0; kind < 4; kind += 1) {
                this.refine(wave.re[kind], kind > 1, kind % 2 === 1, parts[kind]);
                this.refine(wave.im[kind], kind > 1, kind % 2 === 1, parts[4 + kind]);
            }
            const [a, b, c, d, e, f, g, h] = parts;
            for (let j = 0; j < rows; j += 1) {
                // The first row of the picture is the top, where y is largest.
                const up = (rows - 1 - j) * width + columns - 1;
                const down = (height - rows + j) * width + columns - 1;
                for (let i = 0, z = j * columns; i < columns; i += 1, z += 1) {
                    const evenRe = a[z] + b[z], oddRe = c[z] + d[z], evenIm = e[z] + f[z], oddIm = g[z] + h[z];
                    const lowEvenRe = a[z] - b[z], lowOddRe = c[z] - d[z], lowEvenIm = e[z] - f[z], lowOddIm = g[z] - h[z];
                    density[up + i] = (evenRe + oddRe) ** 2 + (evenIm + oddIm) ** 2;
                    density[up - i] = (evenRe - oddRe) ** 2 + (evenIm - oddIm) ** 2;
                    density[down + i] = (lowEvenRe + lowOddRe) ** 2 + (lowEvenIm + lowOddIm) ** 2;
                    density[down - i] = (lowEvenRe - lowOddRe) ** 2 + (lowEvenIm - lowOddIm) ** 2;
                }
            }
            return density;
        }
    }

    /** What the worker holds: the states, the packets of all directions, and the experiments that are drawn from them. */
    class Laboratory {
        constructor(file) {
            this.states = unpack(file);
            this.grid = new Float32Array(this.states.length * PLACES.length);
            this.states.forEach((state, n) => tabulate(state, this.grid, n * PLACES.length));
            this.k = Float64Array.from(this.states, ({ k }) => k);
            this.kinds = Uint8Array.from(this.states, ({ kind }) => kind);
            this.wave = new Wave(this.k, this.kinds, this.grid);
            this.values = new Float64Array(this.states.length);
            this.scratch = new Float64Array(Math.max(...this.states.map(({ top }) => top)) + 1);
        }

        /** The packets: only the experiments need them. */
        get packets() {
            this.kept ??= overlaps(this.states);
            return this.kept;
        }

        packet(h) {
            const { re, im } = this.packets;
            const size = this.states.length;
            return { re: re.slice(h * size, (h + 1) * size), im: im.slice(h * size, (h + 1) * size) };
        }

        /** The values of all states at a point, from their sums and not from the grid. */
        at(x, y) {
            const angle = Math.atan2(y, x);
            const r = Math.max(Math.hypot(x, y), 1e-9);
            const [turn, slide] = [Math.cos(2 * angle), Math.sin(2 * angle)];
            this.states.forEach(({ k, oddY, first, top, a }, n) => {
                bessel(top, k * r, this.scratch);
                let [cos, sin] = [Math.cos(first * angle), Math.sin(first * angle)];
                let sum = 0;
                for (let j = 0; j < a.length; j += 1) {
                    sum += a[j] * this.scratch[first + 2 * j] * (oddY ? sin : cos);
                    [cos, sin] = [cos * turn - sin * slide, sin * turn + cos * slide];
                }
                this.values[n] = sum;
            });
            return this.values;
        }

        /** The states at a point, turned to the time t: their sums with the coefficients of a packet give ψ(t, x). */
        turned(x, y, t) {
            const values = this.at(x, y);
            return [Math.cos, Math.sin].map((part) => values.map((value, n) => value * part(-this.k[n] * this.k[n] * t)));
        }

        /** |ψ|² for the packet of the direction h, at a point and a time given by `turned`. */
        density(h, [cos, sin]) {
            const { re, im } = this.packets;
            const from = h * cos.length;
            let real = 0;
            let imaginary = 0;
            for (let n = 0; n < cos.length; n += 1) {
                real += re[from + n] * cos[n] - im[from + n] * sin[n];
                imaginary += re[from + n] * sin[n] + im[from + n] * cos[n];
            }
            return real * real + imaginary * imaginary;
        }

        /**
         * One experiment, from a seed: first its direction, and then the detections one by one, each with the posterior
         * after it. The point of a detection is drawn by rejection: a uniform point of the stadium is kept with the
         * probability |ψ|² / bound. The bound is the largest value on the grid and a fifth more, for what lies between.
         */
        * experiment(seed) {
            const random = uniform(seed);
            const h = Math.floor(random() * ANGLES);
            const { re, im } = this.packet(h);
            yield { direction: h, re, im };
            const evidence = new Float64Array(ANGLES);
            const coarse = this.coarse ??= new Picture(1);
            for (let i = 1; i <= RUNS; i += 1) {
                const t = END * i / (RUNS + 1);
                this.wave.set(re, im, t);
                const seen = coarse.take(this.wave);
                let most = 0;
                for (let z = 0; z < seen.length; z += 1) {
                    const x = (z % coarse.width - coarse.columns + 1) * H;
                    const y = (Math.floor(z / coarse.width) - coarse.rows + 1) * H;
                    if (seen[z] > most && inside(x, y)) {
                        most = seen[z];
                    }
                }
                const bound = 1.2 * most;
                let click = null;
                while (!click) {
                    const x = (2 * random() - 1) * (1 + HALF);
                    const y = 2 * random() - 1;
                    if (!inside(x, y)) {
                        continue;
                    }
                    const values = this.turned(x, y, t);
                    const density = this.density(h, values);
                    if (random() * bound < density) {
                        click = { x, y, t, values, share: density / bound };
                    }
                }
                let largest = -Infinity;
                for (let g = 0; g < ANGLES; g += 1) {
                    evidence[g] += Math.log(this.density(g, click.values));
                    largest = Math.max(largest, evidence[g]);
                }
                // The posterior density, in units of its largest value
                const posterior = Float32Array.from(evidence, (value) => Math.exp(value - largest));
                yield { x: click.x, y: click.y, t, share: click.share, posterior };
            }
        }
    }

    // --- The worker ---

    if (typeof WorkerGlobalScope === 'function' && self instanceof WorkerGlobalScope) {
        let laboratory = null;
        let work = null;
        let seed = 0;
        // One step at a time, so that a new wish of the page can stop the work on an old one.
        const step = () => {
            const { value, done } = work.next();
            if (done) {
                work = null;
                return;
            }
            self.postMessage({ seed, ...value });
            setTimeout(step);
        };
        self.addEventListener('message', ({ data }) => {
            if (data.file) {
                laboratory = new Laboratory(data.file);
                self.postMessage({ k: laboratory.k, kinds: laboratory.kinds, grid: laboratory.grid });
                return;
            }
            const idle = !work;
            seed = data.seed;
            work = laboratory.experiment(seed);
            if (idle) {
                step();
            }
        });
        return;
    }

    if (typeof module === 'object' && module.exports) {
        module.exports = {
            HALF, AREA, SIGMA, P, CROSSING, CROSSINGS, END, RUNS, ANGLES, H, PLACES, COLUMNS, uniform, bessel, unpack, inside,
            Wave, Picture, Laboratory,
        };
        return;
    }

    // ===== The picture =====

    /** Seconds: an experiment, the rest at its end, and the change to the next one. */
    const RUN = 36;
    const REST = 1.5;
    const FADE = 1.2;
    /** The calculation is much more expensive than the browser's animation callback. */
    const FRAME_INTERVAL = 1000 / 30;
    /** The moment that a still picture shows. */
    const STILL = 0.55 * END;
    /** Half the width and half the height of the canvas, in the unit of the stadium. The style sheet has them too. */
    const [ACROSS, UP] = [2.14, 1.14];
    /** The ring: its distance from the wall, its greatest thickness, and how far the line of the truth reaches. */
    const GAP = 0.025;
    const THICK = 0.09;
    const REACH = 0.13;
    /** The grey is 1 − exp(−TONE |ψ|² AREA): in proportion to a small density, and never darker than the ink. */
    const TONE = 0.6;
    /** For the table of the greys: a density of 16 times the mean is ink. */
    const GREYS = 2048;
    const DARKEST = 16;

    /** Where the ray from the centre in the direction h meets the wall, and the outward normal there. */
    const WALL = Array.from({ length: ANGLES }, (_, h) => {
        const [cos, sin] = [Math.cos(2 * Math.PI * h / ANGLES), Math.sin(2 * Math.PI * h / ANGLES)];
        if (Math.abs(cos) <= HALF * Math.abs(sin)) {
            return [cos / Math.abs(sin), Math.sign(sin), 0, Math.sign(sin)];
        }
        // On a half disc: |r (cos, sin) − (±1, 0)| = 1
        const r = 2 * Math.abs(cos);
        return [r * cos, r * sin, r * cos - Math.sign(cos), r * sin];
    });

    class Figure {
        seconds = 0;
        paused = false;
        inSight = false;
        halfInSight = false;
        /** The clock first starts when enough of the figure is in sight, or when the visitor asks for it. */
        started = false;
        frame = null;
        lastTime = 0;
        lastDraw = 0;
        drawnSeconds = 0;
        colours = null;
        previous = null;
        /** The experiment that is shown, and the one that is ready to follow it: { seed, direction, re, im, clicks }. */
        current = null;
        next = null;
        /** Whether the visitor waits for another experiment. */
        wanted = false;
        reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

        constructor(canvas, context, pause, repeat, worker) {
            this.canvas = canvas;
            this.context = context;
            this.pause = pause;
            this.worker = worker;
            this.image = document.createElement('canvas');
            // Each visit begins with another experiment.
            this.seed = Date.now() >>> 0;
            repeat.hidden = false;
            this.sync();
            worker.addEventListener('message', ({ data }) => this.receive(data));
            worker.postMessage({ file: globalThis.stadiumStates });

            const sizes = new ResizeObserver((entries) => this.resize(entries[entries.length - 1].contentRect));
            sizes.observe(canvas);
            const watchRatio = () => {
                this.ratioQuery = window.matchMedia(`(resolution: ${window.devicePixelRatio}dppx)`);
                this.ratioQuery.addEventListener('change', () => {
                    sizes.unobserve(canvas);
                    sizes.observe(canvas);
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
            new MutationObserver(() => this.redraw())
                .observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
            // The system can change the colours too: its dark theme, or more contrast.
            ['(prefers-color-scheme: dark)', '(prefers-contrast: more)', '(forced-colors: active)'].forEach((query) =>
                window.matchMedia(query).addEventListener('change', () => this.redraw()));
            document.addEventListener('visibilitychange', () => this.sync());
            pause.addEventListener('click', () => {
                this.paused = !this.paused;
                this.started ||= !this.paused;
                this.sync();
            });
            repeat.addEventListener('click', () => this.repeat());
            this.reducedMotion.addEventListener('change', () => {
                this.redraw();
                this.sync();
            });
        }

        // --- The worker ---

        ask() {
            this.seed += 1;
            this.worker.postMessage({ seed: this.seed });
        }

        receive({ seed, k, kinds, grid, direction, re, im, ...click }) {
            if (grid) {
                this.wave = new Wave(k, kinds, grid);
                this.ask();
                return;
            }
            if (re) {
                this.next = { seed, direction, re, im, clicks: [] };
                if (!this.current || this.wanted) {
                    this.show();
                }
                return;
            }
            const experiment = [this.current, this.next].find((one) => one?.seed === seed);
            if (!experiment) {
                return; // The visitor has asked for another one.
            }
            experiment.clicks.push(click);
            if (experiment.clicks.length === RUNS && !this.next) {
                this.ask();
            }
            // A still picture waits for its last click, and is then drawn once.
            if (this.reducedMotion.matches && experiment === this.current && click.t <= STILL && STILL < click.t + END / (RUNS + 1)) {
                this.draw();
            }
        }

        /** Shows the next experiment. Where there is motion, the last picture of this one fades away over it. */
        show() {
            this.previous = this.current && !this.reducedMotion.matches ? this.copy() : null;
            this.current = this.next;
            this.next = null;
            this.wanted = false;
            this.seconds = this.previous ? -FADE : 0;
            if (this.current.clicks.length === RUNS) {
                this.ask();
            }
            this.draw();
            this.sync();
        }

        /** The visitor asks for the next experiment. Its clock runs as soon as any of the figure is in sight. */
        repeat() {
            this.paused = false;
            this.started = true;
            this.wanted = true;
            if (this.next) {
                this.show();
            } else if (this.current && this.current.clicks.length < RUNS) {
                this.ask(); // The worker leaves the present one.
            }
            this.sync();
        }

        // --- Motion ---

        get runs() {
            const isSeen = this.inSight && (this.halfInSight || this.started) && !document.hidden;
            return Boolean(this.current) && isSeen && !this.paused && !this.reducedMotion.matches;
        }

        get time() {
            return this.reducedMotion.matches ? STILL : END * Math.min(Math.max(this.seconds, 0) / RUN, 1);
        }

        onFrame = (now) => {
            // After a long frame, the clock is late: it never jumps.
            this.seconds += Math.min(Math.max(now - this.lastTime, 0) / 1000, 0.1);
            this.lastTime = now;
            if (this.seconds >= RUN + REST && this.next) {
                this.show();
            } else if (now - this.lastDraw >= FRAME_INTERVAL - 0.5 &&
                (this.seconds < RUN || this.drawnSeconds < RUN)) {
                this.draw();
                const intervals = Math.max(1, Math.floor((now - this.lastDraw + 0.5) / FRAME_INTERVAL));
                this.lastDraw += intervals * FRAME_INTERVAL;
            }
            this.frame = this.runs ? window.requestAnimationFrame(this.onFrame) : null;
        };

        sync() {
            // The button is there while there is motion to pause.
            this.pause.hidden = this.reducedMotion.matches;
            this.pause.toggleAttribute('data-paused', this.paused);
            if (this.runs && this.frame === null) {
                this.started = true;
                this.lastTime = performance.now();
                this.lastDraw = this.lastTime - FRAME_INTERVAL;
                this.frame = window.requestAnimationFrame(this.onFrame);
            } else if (!this.runs && this.frame !== null) {
                window.cancelAnimationFrame(this.frame);
                this.frame = null;
            }
        }

        // --- Drawing ---

        resize({ width, height }) {
            if (!width || !height) {
                return; // It is hidden, for example on paper.
            }
            this.ratio = Math.min(window.devicePixelRatio || 1, 3);
            this.canvas.width = Math.round(width * this.ratio);
            this.canvas.height = Math.round(height * this.ratio);
            // A small figure needs no more points than its pixels can show.
            const fine = this.canvas.width > 1000 && width > 600 ? 3 : 2;
            if (this.picture?.fine !== fine) {
                this.picture = new Picture(fine);
                this.image.width = this.picture.width;
                this.image.height = this.picture.height;
                this.brush = this.image.getContext('2d');
                this.pixels = this.brush.createImageData(this.picture.width, this.picture.height);
            }
            this.redraw();
            this.sync();
        }

        /** Draws after a change after which the previous picture does not fit any more. */
        redraw() {
            this.previous = null;
            this.colours = null;
            this.draw();
        }

        copy() {
            const copy = document.createElement('canvas');
            copy.width = this.canvas.width;
            copy.height = this.canvas.height;
            copy.getContext('2d')?.drawImage(this.canvas, 0, 0);
            return copy;
        }

        /** The red, green and blue of a colour of the style sheet. */
        parts(colour) {
            // The canvas turns an opaque colour into #rrggbb.
            this.context.fillStyle = colour;
            return this.context.fillStyle.match(/[0-9a-f]{2}/gi).map((part) => parseInt(part, 16));
        }

        /** The wave, from the paper to the ink. */
        paintWave(paper, ink) {
            const { picture, pixels, current } = this;
            this.wave.set(current.re, current.im, this.time);
            const density = picture.take(this.wave);
            if (this.greysOf !== paper + ink) {
                this.greysOf = paper + ink;
                const [from, to] = [paper, ink].map((colour) => this.parts(colour));
                const bytes = new Uint8Array(4 * (GREYS + 1));
                for (let i = 0; i <= GREYS; i += 1) {
                    const share = 1 - Math.exp(-TONE * DARKEST * i / GREYS);
                    bytes.set([...from.map((part, c) => Math.round(part + share * (to[c] - part))), 255], 4 * i);
                }
                this.greys = new Uint32Array(bytes.buffer);
            }
            const out = new Uint32Array(pixels.data.buffer);
            const scale = GREYS * AREA / DARKEST;
            for (let z = 0; z < out.length; z += 1) {
                out[z] = this.greys[Math.min(density[z] * scale + 0.5, GREYS) | 0];
            }
            this.brush.putImageData(pixels, 0, 0);
        }

        /** The wall of the stadium. */
        trace() {
            const { context } = this;
            context.beginPath();
            context.moveTo(-HALF, -1);
            context.arc(HALF, 0, 1, -Math.PI / 2, Math.PI / 2);
            context.arc(-HALF, 0, 1, Math.PI / 2, 3 * Math.PI / 2);
            context.closePath();
        }

        draw() {
            const { context, canvas, current, ratio } = this;
            if (!this.picture) {
                return; // The canvas has no size yet.
            }
            this.drawnSeconds = this.seconds;
            if (!this.colours) {
                const style = window.getComputedStyle(canvas);
                this.colours = ['--paper', '--ink', '--red'].map((name) => style.getPropertyValue(name).trim());
            }
            const [paper, ink, red] = this.colours;
            const scale = canvas.width / (2 * ACROSS);
            const pixel = ratio / scale;
            context.setTransform(1, 0, 0, 1, 0, 0);
            context.fillStyle = paper;
            context.fillRect(0, 0, canvas.width, canvas.height);
            // The unit of the stadium, with y downwards as on every screen: so y changes its sign below.
            context.setTransform(scale, 0, 0, scale, canvas.width / 2, canvas.height / 2);

            const { time } = this;
            const count = current?.clicks.findLastIndex(({ t }) => t <= time) + 1;
            const isReady = current && this.wave && (!this.reducedMotion.matches || current.clicks.some(({ t }) => t > STILL - END / (RUNS + 1)));
            if (isReady) {
                this.paintWave(paper, ink);
                const step = H / this.picture.fine;
                context.save();
                this.trace();
                context.clip();
                context.imageSmoothingEnabled = true;
                context.imageSmoothingQuality = 'high';
                context.drawImage(this.image, -this.picture.width * step / 2, -this.picture.height * step / 2,
                    this.picture.width * step, this.picture.height * step);
                context.restore();
            }
            this.trace();
            context.strokeStyle = ink;
            context.lineWidth = 1.25 * pixel;
            context.stroke();
            if (isReady) {
                this.drawRing(count, red, ink, pixel);
                this.drawClicks(count, red, paper, pixel);
            }

            if (this.previous && this.seconds < 0) {
                context.setTransform(1, 0, 0, 1, 0, 0);
                context.globalAlpha = -this.seconds / FADE;
                context.drawImage(this.previous, 0, 0);
                context.globalAlpha = 1;
            }
        }

        /** How far the change after the last detection has gone, from 0 to 1. It takes less than half a second. */
        change(count) {
            if (!count || this.reducedMotion.matches) {
                return 1;
            }
            const f = Math.min((this.time - this.current.clicks[count - 1].t) / END * RUN / 0.45, 1);
            return f * f * (3 - 2 * f);
        }

        drawRing(count, red, ink, pixel) {
            const { context } = this;
            const { clicks, direction } = this.current;
            const share = this.change(count);
            // Before the first detection, the posterior is the prior: the same in every direction.
            const after = clicks[count - 1]?.posterior;
            const before = clicks[count - 2]?.posterior;
            context.fillStyle = red;
            context.beginPath();
            for (let i = 0; i <= ANGLES; i += 1) {
                const h = i % ANGLES;
                const [x, y, across, up] = WALL[h];
                const far = GAP + THICK * (share * (after?.[h] ?? 1) + (1 - share) * (before?.[h] ?? 1));
                context.lineTo(x + across * far, -y - up * far);
            }
            for (let i = ANGLES; i >= 0; i -= 1) {
                const [x, y, across, up] = WALL[i % ANGLES];
                context.lineTo(x + across * GAP, -y - up * GAP);
            }
            context.fill();
            const [x, y, across, up] = WALL[direction];
            context.strokeStyle = ink;
            context.lineWidth = 1.5 * pixel;
            context.beginPath();
            context.moveTo(x, -y);
            context.lineTo(x + across * REACH, -y - up * REACH);
            context.stroke();
        }

        drawClicks(count, red, paper, pixel) {
            const { context } = this;
            const radius = Math.max(0.0135, 2 * pixel);
            const edge = Math.min(0.006, 1.5 * pixel);
            this.current.clicks.slice(0, count).forEach(({ x, y }, i) => {
                // The newest one is larger for a moment.
                const size = radius * (i === count - 1 ? 1 + 1.6 * (1 - this.change(count)) : 1);
                [[paper, size + edge], [red, size]].forEach(([colour, r]) => {
                    context.fillStyle = colour;
                    context.beginPath();
                    context.arc(x, -y, r, 0, 2 * Math.PI);
                    context.fill();
                });
            });
        }
    }

    /** Run the same experiment in short steps when a browser cannot start a worker, including on file URLs. */
    function localLaboratory() {
        const listeners = [];
        let laboratory;
        let generation = 0;
        const send = (data) => listeners.forEach((listener) => listener({ data }));
        return {
            addEventListener(type, listener) {
                if (type === 'message') listeners.push(listener);
            },
            postMessage(data) {
                if (data.file) {
                    laboratory = new Laboratory(data.file);
                    setTimeout(() => send({ k: laboratory.k, kinds: laboratory.kinds, grid: laboratory.grid }));
                    return;
                }
                const current = ++generation;
                const work = laboratory.experiment(data.seed);
                const step = () => {
                    if (current !== generation) return;
                    const { value, done } = work.next();
                    if (done) return;
                    send({ seed: data.seed, ...value });
                    setTimeout(step);
                };
                setTimeout(step);
            },
        };
    }

    /** Keep the figure usable if worker construction or loading fails. */
    function laboratoryConnection() {
        const listeners = [];
        let worker;
        let local = false;
        let file;
        const forward = ({ data }) => listeners.forEach((listener) => listener({ data }));
        const fallback = () => {
            if (local) return;
            local = true;
            worker?.terminate();
            worker = localLaboratory();
            worker.addEventListener('message', forward);
            if (file) worker.postMessage({ file });
            // The figure asks for an experiment when it receives the grid.
        };
        try {
            if (location.protocol === 'file:' || typeof Worker !== 'function') {
                fallback();
            } else {
                worker = new Worker(figureScript.src);
                worker.addEventListener('message', forward);
                worker.addEventListener('error', fallback);
            }
        } catch {
            fallback();
        }
        return {
            addEventListener(type, listener) {
                if (type === 'message') listeners.push(listener);
            },
            postMessage(data) {
                if (data.file) file = data.file;
                worker.postMessage(data);
            },
        };
    }

    // Capture this while the script is running. Observer callbacks have no currentScript.
    const figureScript = document.currentScript;
    const figure = document.getElementById('quantum-chaos');
    const canvas = document.getElementById('quantum-chaos-canvas');
    const pause = document.getElementById('quantum-chaos-pause');
    const repeat = document.getElementById('quantum-chaos-repeat');
    const context = canvas instanceof HTMLCanvasElement ? canvas.getContext('2d') : null;
    const hide = () => {
        if (figure) {
            figure.hidden = true;
        }
    };
    if (!context || !pause || !repeat || !figureScript?.dataset.states) {
        hide();
        return;
    }
    function start() {
        const mount = () => {
            try {
                if (!globalThis.stadiumStates) throw new Error('Missing states');
                new Figure(canvas, context, pause, repeat, laboratoryConnection());
            } catch {
                hide();
            }
        };
        if (globalThis.stadiumStates) {
            mount();
            return;
        }
        const states = document.createElement('script');
        states.src = figureScript.dataset.states;
        states.onload = mount;
        states.onerror = hide;
        document.head.append(states);
    }

    // Fetch the states and start the worker only when the figure is near the viewport.
    if (typeof IntersectionObserver === 'function') {
        const nearby = new IntersectionObserver((entries) => {
            if (entries.some(({ isIntersecting }) => isIntersecting)) {
                nearby.disconnect();
                start();
            }
        }, { rootMargin: '400px' });
        nearby.observe(canvas);
    } else {
        start();
    }
})();
