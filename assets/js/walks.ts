/**
 * The figure at the top of the homepage: "First exit".
 *
 * One clock t drives two squares.
 *  - Left, the process. 500 particles set out from the centre of the unit disc and move as planar Brownian motion until
 *    they first leave it. A particle that has left becomes a tick on the circle, at the place of its exit.
 *  - Right, the inference. The survival function S(s) = P(τ > s) of the exit time τ is learned from these exits while
 *    they happen, by exact Bayesian updating. Red is the posterior mean. The pale band holds S(s) with a probability of
 *    95%, at each time s for itself. The dotted line is the prior mean, and the thin line is the truth. The vertical line
 *    is the present, s = t: to its left, everything is settled. Each exit leaves a second tick under the time axis.
 *
 * What is drawn at the right is exact, apart from rounding. The simulation at the left moves in short steps; see Cohort.
 *
 * The motion begins by itself and does not end, so the button that pauses it must stay (WCAG 2.2.2). With reduced
 * motion, the figure is a still image of the last moment of a run.
 *
 * The first half of this file is the mathematics, and knows nothing about the picture. To test it, run:
 *   node assets/js/walks.verify.js
 *
 * Compiled as a classic browser script, so that it also runs from file:// URLs. After a change, run:
 *   npx tsc --noEmit --strict --target es2022 walks.ts && npx esbuild walks.ts --minify --target=es2022 --outfile=walks.js
 */

/** Exists in Node, for the test, and not in a browser. */
declare const module: { exports: object } | undefined;

(() => {
    // ===== The mathematics =====

    // The radius of the disc is 1, and time is measured in mean exit times.

    /** Particles in a cohort. */
    const N = 500;
    /** Diffusion coefficient: dX = √(2D) dW. In the unit disc, E[τ] = 1 / (4D) = 1 and Var[τ] = 1 / (32D²) = 1/2. */
    const D = 1 / 4;
    /** Steps of the simulation in one unit of time, whatever the frame rate. The posterior is kept after every 15th. */
    const STEPS = 1500;
    /** The clock and the time axis run from 0 to here. */
    const HORIZON = 4;
    /** Weight of the prior, as a number of observations. */
    const ALPHA = 8;
    /** Weight of the posterior. */
    const TOTAL = ALPHA + N;

    // --- The process ---

    /** Uniform random numbers in [0, 1) from a seed: the generator sfc32 of Chris Doty-Humphrey. */
    function uniform(seed: number): () => number {
        let [a, b, c, counter] = [0, seed | 0, 0, 1];
        const next = (): number => {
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

    interface Exit {
        readonly time: number;
        readonly angle: number;
    }

    /**
     * Particles that set out from the centre of the unit disc at time 0 and move until they first leave it.
     *
     * If a particle were only looked at after each step, excursions between two steps would be missed, and τ would come
     * out 2% too long. The Brownian bridge corrects this. What remains is the curvature of the circle within a step, and
     * it is too small to be seen: four million particles gave a mean of 0.9997, with a standard error of 0.0004.
     */
    class Cohort {
        /** Where the particles are. Those still inside stand in the first `inside` places. */
        readonly x: Float64Array;
        readonly y: Float64Array;
        inside: number;
        /** In the order of time. */
        readonly exits: Exit[] = [];
        steps = 0;
        private readonly random: () => number;

        constructor(size: number, seed: number) {
            this.x = new Float64Array(size);
            this.y = new Float64Array(size);
            this.inside = size;
            this.random = uniform(seed);
        }

        get time(): number {
            return this.steps / STEPS;
        }

        /** Moves every particle inside by one step. */
        step(): void {
            const { x, y, random } = this;
            const deviation = Math.sqrt(2 * D / STEPS);
            for (let i = this.inside - 1; i >= 0; i -= 1) {
                // A Gaussian increment in the plane, from its length and its direction (Box and Muller).
                const length = deviation * Math.sqrt(-2 * Math.log(1 - random()));
                const direction = 2 * Math.PI * random();
                const toX = x[i] + length * Math.cos(direction);
                const toY = y[i] + length * Math.sin(direction);
                // Distances from the circle, before and after the step. A path between two points inside still leaves
                // the disc on its way with the probability exp(−before · after / (D dt)).
                const before = 1 - Math.sqrt(x[i] * x[i] + y[i] * y[i]);
                const after = 1 - Math.sqrt(toX * toX + toY * toY);
                if (after > 0 && random() >= Math.exp(-before * after * STEPS / D)) {
                    x[i] = toX;
                    y[i] = toY;
                    continue;
                }
                // It leaves in the middle of the step, where the straight way to its end meets the circle. If the end is
                // inside, the way goes to the mirror image of the end, outside.
                const part = before / (before + Math.abs(after));
                this.exits.push({
                    time: (this.steps + 0.5) / STEPS,
                    angle: Math.atan2(y[i] + part * (toY - y[i]), x[i] + part * (toX - x[i])),
                });
                // The last particle inside takes its place. It has already moved.
                this.inside -= 1;
                x[i] = x[this.inside];
                y[i] = y[this.inside];
            }
            this.steps += 1;
        }
    }

    // --- The truth: P(τ > t) = Σ 2 / (j J1(j)) exp(−j² D t), over the positive zeros j of J0 ---

    /** The Bessel function of the first kind of order 0 or 1, from Bessel's integral over a whole period. */
    function bessel(order: 0 | 1, x: number): number {
        // For a periodic function, equal steps are exact up to rounding. This many are enough for every x up to 150.
        const points = 192;
        let sum = 0;
        for (let i = 0; i < points; i += 1) {
            const angle = 2 * Math.PI * i / points;
            sum += Math.cos(order * angle - x * Math.sin(angle));
        }
        return sum / points;
    }

    const TERMS = Array.from({ length: 40 }, (_, n) => {
        let zero = (n + 0.75) * Math.PI;
        for (let i = 0; i < 4; i += 1) {
            zero += bessel(0, zero) / bessel(1, zero); // Newton's method, as J0′ = −J1
        }
        return { weight: 2 / (zero * bessel(1, zero)), rate: zero * zero * D };
    });

    function truth(t: number): number {
        if (t < 0.02) {
            return 1; // The series converges slowly here, and hardly one particle in 10²¹ has left by then.
        }
        const sum = TERMS.reduce((total, { weight, rate }) => total + weight * Math.exp(-rate * t), 0);
        return Math.min(Math.max(sum, 0), 1);
    }

    // --- The Beta law ---

    const LANCZOS = [676.5203681218851, -1259.1392167224028, 771.32342877765313, -176.61502916214059,
        12.507343278686905, -0.13857109526572012, 9.9843695780195716e-6, 1.5056327351493116e-7];

    function logGamma(x: number): number {
        const series = LANCZOS.reduce((total, coefficient, i) => total + coefficient / (x + i + 1), 0.99999999999980993);
        return (x + 0.5) * Math.log(x + 7.5) - (x + 7.5) + Math.log(Math.sqrt(2 * Math.PI) * series / x);
    }

    /** The continued fraction of the incomplete beta function, by Lentz's method. */
    function betaFraction(x: number, a: number, b: number): number {
        const safe = (value: number): number => Math.abs(value) < 1e-300 ? 1e-300 : value;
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

    type Law = (x: number) => number;

    /** The distribution function of Beta(a, b): the regularized incomplete beta function. */
    function beta(a: number, b: number): Law {
        const constant = logGamma(a + b) - logGamma(a) - logGamma(b);
        return (x) => {
            const front = Math.exp(constant + a * Math.log(x) + b * Math.log1p(-x));
            return x < (a + 1) / (a + b + 2)
                ? front * betaFraction(x, a, b) / a
                : 1 - front * betaFraction(1 - x, b, a) / b;
        };
    }

    // --- The inference: F ~ DP(α, Exp(1)) for the law F of τ. So the prior mean of S(s) is exp(−s) ---

    /** What is known of S(s). */
    interface Posterior {
        readonly s: number;
        readonly mean: number;
        /** The quantiles for 2.5% and for 97.5%. */
        readonly low: number;
        readonly high: number;
    }

    /** Finds the quantiles by halving [0, 1]. For the picture, 16 times are enough: 2⁻¹⁶ of its height is invisible. */
    function posterior(s: number, mean: number, law: Law, halvings = 16): Posterior {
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

    /** S(s) at a time s that has passed, if so many particles were inside at s: a Beta law. */
    function settled(s: number, inside: number, halvings?: number): Posterior {
        if (s === 0) {
            return { s, mean: 1, low: 1, high: 1 };
        }
        const later = ALPHA * Math.exp(-s) + inside;
        return posterior(s, later / TOTAL, beta(later, TOTAL - later), halvings);
    }

    /**
     * S(s) at a time s still to come, if so many particles are inside at the present time t.
     *
     * These particles are censored at t: all that is known of them is τ > t. Hence S(s) = S(t) V, with the independent
     * factors S(t) ~ Beta(α e^−t + inside, α (1 − e^−t) + N − inside) and V ~ Beta(α e^−s, α (e^−t − e^−s)).
     *
     * The law of this product needs no approximation, as it is a finite mixture. If m of the particles inside were known
     * to outlast s, then S(s) would follow the law Beta(α e^−s + m, …) of a time that has passed. And m follows Pólya's
     * urn: one particle after the other either outlasts s, with a weight of α e^−s plus the number of those that did
     * before it, or does not, with a weight of α (e^−t − e^−s) plus the number of those that did not.
     *
     * (A Beta law with the same mean and variance is the usual shortcut. Here it would be wrong by up to 0.07, and the
     * upper edge of the band would rise after t, which a survival function cannot do.)
     */
    function expected(s: number, t: number, inside: number, halvings?: number): Posterior {
        const outlast = ALPHA * Math.exp(-s);
        const between = ALPHA * Math.exp(-t) - outlast;
        // P(at most m particles outlast s), for m = 0, 1, … and up to a common factor.
        const atMost = new Float64Array(inside + 1);
        for (let m = 0, weight = 1, sum = 0; m <= inside; m += 1) {
            sum += weight;
            atMost[m] = sum;
            weight *= (inside - m) * (outlast + m) / ((m + 1) * (between + inside - m - 1));
        }
        const more = (m: number): number => 1 - atMost[m] / atMost[inside];

        // The distribution functions of the laws for m and for m + 1 differ at x by one term,
        //   Γ(total) / (Γ(a + 1) Γ(total − a)) x^a (1 − x)^(total − a − 1), with a = α e^−s + m.
        // So that of the mixture is the one for m = 0, less all these terms, each times P(more than m outlast s).
        const none = beta(outlast, TOTAL - outlast);
        const constant = logGamma(TOTAL);
        const law = (x: number): number => {
            let result = none(x);
            if (inside > 0) {
                // The terms rise to a peak and fall again. The sum goes from there to both sides, as far as they matter.
                const peak = Math.min(Math.max(Math.round(x * TOTAL - outlast), 0), inside - 1);
                const a = outlast + peak;
                const highest = Math.exp(constant - logGamma(a + 1) - logGamma(TOTAL - a)
                    + a * Math.log(x) + (TOTAL - a - 1) * Math.log1p(-x));
                /** The term for m + 1, divided by the term for m. */
                const ratio = (m: number): number => (TOTAL - outlast - m - 1) * x / ((outlast + m + 1) * (1 - x));
                for (let m = peak, term = highest; m < inside && term > 1e-10; term *= ratio(m), m += 1) {
                    result -= term * more(m);
                }
                for (let m = peak - 1, term = highest; m >= 0 && term > 1e-10; m -= 1) {
                    term /= ratio(m);
                    result -= term * more(m);
                }
            }
            return result;
        };
        return posterior(s, (ALPHA * Math.exp(-t) + inside) / TOTAL * Math.exp(t - s), law, halvings);
    }

    if (typeof module === 'object' && module.exports) {
        module.exports = { N, ALPHA, STEPS, HORIZON, uniform, Cohort, TERMS, truth, beta, settled, expected };
        return;
    }

    // ===== The picture =====

    /** In seconds: the clock runs from 0 to its end, the result stays, and the next cohort fades in. */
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

    /** The truth and the prior mean, as they are drawn. */
    const TIMES = Array.from({ length: 100 * HORIZON + 1 }, (_, i) => i / 100);
    const TRUTH = TIMES.map(truth);
    const PRIOR = TIMES.map((s) => Math.exp(-s));

    /** A cohort, and what is learned from it while the clock runs. */
    class Experiment {
        readonly cohort: Cohort;
        /** The posterior at the times 0, 0.01, 0.02, … that have passed. Later exits do not change it. */
        private readonly past = [settled(0, N)];

        constructor(seed: number) {
            this.cohort = new Cohort(N, seed);
        }

        advance(time: number): void {
            while (this.cohort.time < time) {
                this.cohort.step();
                if (this.cohort.steps % (STEPS / 100) === 0) {
                    this.past.push(settled(this.cohort.time, this.cohort.inside));
                }
            }
        }

        /** The posterior along the whole axis. Just ahead of the present the band opens quickly, so points stand closer. */
        posteriors(): Posterior[] {
            const { time, inside } = this.cohort;
            const curve = [...this.past, settled(time, inside)];
            for (let i = 1; i <= AHEAD && time < HORIZON; i += 1) {
                curve.push(expected(time + (HORIZON - time) * (i / AHEAD) ** 2, time, inside));
            }
            return curve;
        }
    }

    /** The colours and the size of the type, from the style sheet. */
    interface Look {
        readonly ink: string;
        readonly grey: string;
        readonly pale: string;
        readonly red: string;
        readonly em: number;
    }

    class Figure {
        private seed = Date.now();
        private experiment = new Experiment(this.seed);
        /** Since the clock started. Below 0, the last picture of the previous experiment is fading away. */
        private seconds = 0;
        private previous: HTMLCanvasElement | null = null;

        private width = 0;
        private height = 0;
        private ratio = 1;

        private paused = false;
        private inSight = false;
        private frame: number | null = null;
        private lastTime = 0;
        private readonly reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

        constructor(
            private readonly canvas: HTMLCanvasElement,
            private readonly context: CanvasRenderingContext2D,
            private readonly button: HTMLElement,
        ) {
            new ResizeObserver(() => this.resize()).observe(canvas);
            new IntersectionObserver((entries) => {
                // The clock first starts when half of the figure is in sight. After that, it runs while any of it is.
                const { isIntersecting, intersectionRatio } = entries[entries.length - 1];
                this.inSight = isIntersecting && (intersectionRatio >= 0.5 || this.seconds !== 0);
                this.sync();
            }, { threshold: [0, 0.5] }).observe(canvas);
            new MutationObserver(() => this.redraw())
                .observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
            document.fonts.addEventListener('loadingdone', () => this.draw());
            document.addEventListener('visibilitychange', () => this.sync());
            button.addEventListener('click', () => {
                this.paused = !this.paused;
                this.sync();
            });
            // Safari before 14 only supports the deprecated addListener.
            if (typeof this.reducedMotion.addEventListener === 'function') {
                this.reducedMotion.addEventListener('change', () => this.sync());
            } else {
                this.reducedMotion.addListener(() => this.sync());
            }
        }

        // --- Motion ---

        /** Whether the clock runs. With reduced motion, it runs to its end unseen. */
        private get runs(): boolean {
            return this.reducedMotion.matches
                ? this.seconds < RUN
                : this.inSight && !this.paused && !document.hidden;
        }

        private readonly onFrame = (now: number): void => {
            // After a long frame, the clock is late: it never jumps. Unseen, it takes half a second in each frame. That is
            // little enough to keep the page responsive while the still image is being made.
            this.seconds = this.reducedMotion.matches
                ? Math.min(this.seconds + 0.5, RUN)
                : this.seconds + Math.min(Math.max(now - this.lastTime, 0) / 1000, 0.1);
            this.lastTime = now;
            if (this.seconds >= RUN + REST) {
                this.previous = this.picture();
                this.seed += 1;
                this.experiment = new Experiment(this.seed);
                this.seconds = -FADE;
            }
            this.experiment.advance(HORIZON * Math.min(Math.max(this.seconds, 0) / RUN, 1));
            this.draw();
            this.frame = this.runs ? window.requestAnimationFrame(this.onFrame) : null;
        };

        private sync(): void {
            // The button is there while there is motion to pause.
            this.button.hidden = this.reducedMotion.matches;
            this.button.toggleAttribute('data-paused', this.paused);
            if (this.runs && this.frame === null) {
                this.lastTime = performance.now();
                this.frame = window.requestAnimationFrame(this.onFrame);
            } else if (!this.runs && this.frame !== null) {
                window.cancelAnimationFrame(this.frame);
                this.frame = null;
            }
        }

        // --- Drawing ---

        private resize(): void {
            const { clientWidth: width, clientHeight: height } = this.canvas;
            if (!width || !height) {
                return; // It is hidden, for example on paper.
            }
            this.width = width;
            this.height = height;
            this.ratio = Math.min(window.devicePixelRatio || 1, 3);
            this.canvas.width = Math.round(width * this.ratio);
            this.canvas.height = Math.round(height * this.ratio);
            this.redraw();
            this.sync();
        }

        /** Draws after a change of the size or of the colours, when the previous picture does not fit any more. */
        private redraw(): void {
            this.previous = null;
            this.draw();
        }

        private picture(): HTMLCanvasElement {
            const copy = document.createElement('canvas');
            copy.width = this.canvas.width;
            copy.height = this.canvas.height;
            copy.getContext('2d')?.drawImage(this.canvas, 0, 0);
            return copy;
        }

        /** The thinnest line: about one pixel of the style sheet, and always whole pixels of the screen. */
        private get hair(): number {
            return Math.max(Math.floor(this.ratio), 1) / this.ratio;
        }

        private whole(length: number): number {
            return Math.round(length * this.ratio) / this.ratio;
        }

        private draw(): void {
            const { context, width, height, ratio } = this;
            const style = window.getComputedStyle(this.canvas);
            const colour = (name: string): string => style.getPropertyValue(name).trim();
            const em = parseFloat(style.fontSize);
            const look = {
                ink: colour('--ink'), grey: colour('--edge'), pale: colour('--tint-strong'), red: colour('--red'), em,
            };
            const stacked = height > width;
            const side = this.whole(stacked
                ? Math.min((height - (2 * ABOVE + BETWEEN + BELOW) * em) / 2, width)
                : Math.min(height - (ABOVE + BELOW) * em, (width - 1.5 * em) / 2));
            if (side <= 0 || (this.reducedMotion.matches && this.seconds < RUN)) {
                return; // There is no room, or the still image is not ready.
            }
            const second = this.whole(width - side);

            context.setTransform(1, 0, 0, 1, 0, 0);
            context.fillStyle = colour('--paper');
            context.fillRect(0, 0, this.canvas.width, this.canvas.height);
            context.font = `${style.fontSize} ${style.fontFamily}`;

            const place = (x: number, y: number): void =>
                context.setTransform(ratio, 0, 0, ratio, Math.round(x * ratio), Math.round(y * ratio));
            place(stacked ? second : 0, ABOVE * em);
            this.drawProcess(side, look);
            place(second, stacked ? side + (2 * ABOVE + BETWEEN) * em : ABOVE * em);
            this.drawInference(side, look);

            if (this.previous && this.seconds < 0) {
                context.setTransform(1, 0, 0, 1, 0, 0);
                context.globalAlpha = -this.seconds / FADE;
                context.drawImage(this.previous, 0, 0);
                context.globalAlpha = 1;
            }
        }

        private drawProcess(side: number, { ink, em }: Look): void {
            const { context, hair } = this;
            const { x, y, inside, exits } = this.experiment.cohort;
            const radius = side / 2;

            context.strokeStyle = ink;
            context.lineWidth = hair;
            context.beginPath();
            context.arc(radius, radius, radius - hair / 2, 0, 2 * Math.PI);
            for (const { angle } of exits) {
                const [across, down] = [Math.cos(angle), Math.sin(angle)];
                const inner = radius - 0.6 * em;
                context.moveTo(radius + radius * across, radius + radius * down);
                context.lineTo(radius + inner * across, radius + inner * down);
            }
            context.stroke();

            const dot = 0.1 * em;
            context.fillStyle = ink;
            context.beginPath();
            for (let i = 0; i < inside; i += 1) {
                const [across, down] = [radius + radius * x[i], radius + radius * y[i]];
                context.moveTo(across + dot, down);
                context.arc(across, down, dot, 0, 2 * Math.PI);
            }
            context.fill();

            context.fillText(`${inside} / ${N}`, 0, -0.7 * em);
        }

        private drawInference(side: number, { ink, grey, pale, red, em }: Look): void {
            const { context, hair } = this;
            const { time, exits } = this.experiment.cohort;
            const curve = this.experiment.posteriors();
            const x = (s: number): number => side * s / HORIZON;
            const y = (probability: number): number => side * (1 - probability);
            const trace = (points: Posterior[], value: (point: Posterior) => number): void =>
                points.forEach((point) => context.lineTo(x(point.s), y(value(point))));
            const line = (values: number[]): void => {
                context.beginPath();
                values.forEach((value, i) => context.lineTo(x(TIMES[i]), y(value)));
                context.stroke();
            };

            context.fillStyle = pale;
            context.beginPath();
            trace(curve, ({ high }) => high);
            trace([...curve].reverse(), ({ low }) => low);
            context.fill();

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

            // The two axes, and a tick under the time axis for every exit
            context.fillRect(0, 0, hair, side);
            context.fillRect(0, side - hair, side, hair);
            context.beginPath();
            exits.forEach((exit) => context.rect(x(exit.time), side, 0.5, 0.5 * em));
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
            const labels: [string, number][] = [['0', 0], ['½', 0.5], ['1', 1]];
            for (const [label, probability] of labels) {
                context.fillRect(-0.3 * em, this.whole((1 - probability) * (side - hair)), 0.3 * em, hair);
                context.fillText(label, -0.5 * em - context.measureText(label).width, y(probability) + probability * height);
            }
            context.fillText('P(τ > t)', 0, -0.7 * em);
            context.fillText(`t / E[τ] = ${time.toFixed(2)}`, 0, side + 3.5 * em);
        }
    }

    const figure = document.getElementById('walks');
    const canvas = document.getElementById('walks-canvas');
    const button = document.getElementById('walks-pause');
    const context = canvas instanceof HTMLCanvasElement ? canvas.getContext('2d') : null;
    if (canvas instanceof HTMLCanvasElement && context && button) {
        new Figure(canvas, context, button);
    } else if (figure) {
        figure.hidden = true;
    }
})();
