/**
 * The figure "Is the triangle acute?": at the top of the homepage, and on the page that explains it (acute-triangle/).
 *
 * Three points on the unit circle are fixed and unknown to the observer; the figure draws them at random. N random points fall around the centre: both coordinates are
 * normal, with the mean 0 and the standard deviation EPSILON. An observer learns only how many of them, m, fall inside
 * the triangle, and tests H₀, "the triangle is right or obtuse", against H₁, "it is acute", at the level ALPHA.
 * The figure tells this in three steps.
 *  - The data. The triangle is hidden. The points fall. Each is grey at first, and then takes the colour of its answer:
 *    green for inside, or an empty ring for outside. A row of marks below the circle shows the answers alone.
 *  - The decision, with the p-value. H₀ is rejected in favour of H₁, or it is not rejected. A red line
 *    goes through H₀ in the first case, and a grey one through H₁ in the second. The triangle is still hidden.
 *  - The reality. The triangle appears.
 * The two hypotheses stand beside the circle in large letters. They are text of the page, not of the canvas.
 * A table counts how often the decision was right, and how often there was an error of each type. Below it, a plot shows
 * a measure from these counts after each experiment. A menu chooses the measure.
 *
 * The p-value is calculated from the formulas of the page, and every point is drawn from the normal distribution. Test:
 *   node assets/js/acute-triangle.verify.js
 *
 * The motion begins by itself and does not end, so the button that pauses it must stay (WCAG 2.2.2). With reduced
 * motion, the figure is a still image of a finished experiment.
 */
(() => {
    'use strict';

    // ===== The mathematics =====

    const N = 40;
    const EPSILON = 0.1;
    const ALPHA = 0.05;

    /**
     * A uniform number in [0, 1), with 53 random bits. They come from the cryptographic generator of the browser, which
     * the operating system seeds from physical noise. So no triangle and no point can be predicted or repeated.
     */
    function chanceNumber() {
        const [high, low] = crypto.getRandomValues(new Uint32Array(2));
        return ((high >>> 5) * 2 ** 26 + (low >>> 6)) / 2 ** 53;
    }

    /** Two independent normal numbers with the standard deviation EPSILON (Box and Muller). */
    function point(random) {
        const r = EPSILON * Math.sqrt(-2 * Math.log(1 - random()));
        const angle = 2 * Math.PI * random();
        return { x: r * Math.cos(angle), y: r * Math.sin(angle) };
    }

    /**
     * g(φ): the probability of the triangle between the centre and the two ends of an arc φ ≤ π. The page gives it as an
     * integral over the angle u. Here the variable is the place y = h tan u on the chord, at the distance h from the
     * centre, because the integrand is then smooth for every arc, also for a half circle. By Simpson's rule.
     */
    function sector(arc) {
        const STEPS = 200;
        const h = Math.cos(arc / 2);
        const step = Math.sin(arc / 2) / STEPS;
        let sum = 0;
        for (let i = 0; i <= STEPS; i += 1) {
            const weight = i === 0 || i === STEPS ? 1 : 2 + 2 * (i % 2);
            const square = Math.max(h * h + (i * step) ** 2, 1e-12);
            sum += weight * -Math.expm1(-square / (2 * EPSILON * EPSILON)) / square;
        }
        return h * sum * step / 3 / Math.PI;
    }

    /** q: the probability that a point falls inside the triangle whose vertices divide the circle into these arcs. */
    function chance(arcs) {
        return arcs.reduce((sum, arc) => sum + (arc <= Math.PI ? sector(arc) : -sector(2 * Math.PI - arc)), 0);
    }

    /** The probabilities of 0, …, N points inside. */
    function binomial(q) {
        const out = [];
        let choose = 1;
        for (let j = 0; j <= N; j += 1) {
            out.push(choose * q ** j * (1 - q) ** (N - j));
            choose *= (N - j) / (j + 1);
        }
        return out;
    }

    /** The probability of m points inside or more. */
    const tail = (q, m) => binomial(q).reduceRight((sum, value, j) => (j >= m ? sum + value : sum), 0);

    /** The largest q of a triangle that is not acute (right and isosceles), and the largest of all (equilateral). */
    const LARGEST_NULL = 2 * sector(Math.PI / 2);
    const LARGEST = 3 * sector(2 * Math.PI / 3);
    /** H₀ is rejected if the count is CRITICAL or more. */
    const CRITICAL = Array.from({ length: N + 2 }, (_, m) => m).find((m) => tail(LARGEST_NULL, m) <= ALPHA);
    const pValue = (m) => tail(LARGEST_NULL, m);
    const power = (q) => tail(q, CRITICAL);

    /** The vertices, against the clock from the angle `turn`. */
    const vertices = (arcs, turn) => [0, arcs[0], arcs[0] + arcs[1]]
        .map((angle) => ({ x: Math.cos(turn + angle), y: Math.sin(turn + angle) }));

    const isInside = ([a, b, c], p) => [[a, b], [b, c], [c, a]]
        .every(([s, e]) => (e.x - s.x) * (p.y - s.y) - (e.y - s.y) * (p.x - s.x) > 0);

    /**
     * One experiment, from a source of uniform numbers. The vertices are three independent uniform points on the circle.
     * The triangle is acute if every arc is shorter than a half circle. A right one has the probability 0.
     */
    function experiment(random) {
        const [a, b, c] = [random(), random(), random()].map((part) => 2 * Math.PI * part).sort((x, y) => x - y);
        const arcs = [b - a, c - b, 2 * Math.PI - (c - a)];
        const turn = a;
        const kind = Math.max(...arcs) < Math.PI ? 'acute' : 'obtuse';
        const corners = vertices(arcs, turn);
        const points = Array.from({ length: N }, () => {
            const p = point(random);
            return { ...p, inside: isInside(corners, p) };
        });
        return { kind, arcs, turn, points, count: points.filter(({ inside }) => inside).length };
    }

    /** The case: H₀ is false and rejected (hit) or not (miss), or it is true and rejected (alarm) or not (pass). */
    function outcomeOf({ kind, count }) {
        const isRejected = count >= CRITICAL;
        return kind === 'acute' ? (isRejected ? 'hit' : 'miss') : (isRejected ? 'alarm' : 'pass');
    }

    /**
     * Measures from the four counts. An acute triangle is a positive case, and a rejection of H₀ a positive result. Each
     * is a sum of counts divided by another one. Only the correlation of Matthews (mcc) is not, and is calculated apart.
     */
    const ALL = ['hit', 'miss', 'alarm', 'pass'];
    const MEASURES = {
        prevalence: [['hit', 'miss'], ALL],
        accuracy: [['hit', 'pass'], ALL],
        sensitivity: [['hit'], ['hit', 'miss']],
        specificity: [['pass'], ['alarm', 'pass']],
        precision: [['hit'], ['hit', 'alarm']],
        negative: [['pass'], ['miss', 'pass']],
        falsePositive: [['alarm'], ['alarm', 'pass']],
        falseNegative: [['miss'], ['hit', 'miss']],
        f1: [['hit', 'hit'], ['hit', 'hit', 'miss', 'alarm']],
    };

    /** The value of a measure, or null where it is not defined because the denominator is 0. */
    function measure(name, counts) {
        const sum = (cases) => cases.reduce((total, one) => total + counts[one], 0);
        if (name === 'mcc') {
            const { hit, miss, alarm, pass } = counts;
            const below = Math.sqrt((hit + alarm) * (hit + miss) * (pass + alarm) * (pass + miss));
            return below === 0 ? null : (hit * pass - alarm * miss) / below;
        }
        const [above, below] = MEASURES[name].map(sum);
        return below === 0 ? null : above / below;
    }

    /** The same in words, with the counts in their places. */
    function calculation(name, counts) {
        const { hit, miss, alarm, pass } = counts;
        if (name === 'mcc') {
            return `(${hit} · ${pass} − ${alarm} · ${miss}) / √(${hit + alarm} · ${hit + miss} · ${pass + alarm} · ${pass + miss})`;
        }
        return MEASURES[name].map((cases) => cases.map((one) => counts[one]).join(' + '))
            .map((sum) => (sum.includes('+') ? `(${sum})` : sum)).join(' / ');
    }

    /**
     * The share of each case in the long run: 1/4 of the triangles are acute, the mean power for them is 0.8494, and
     * H₀ is rejected for 0.03% of the others. The test calculates these means from all triangles.
     */
    const LONG_RUN = { hit: 0.8494 / 4, miss: 0.1506 / 4, alarm: 3 * 0.0003 / 4, pass: 3 * 0.9997 / 4 };

    if (typeof module === 'object' && module.exports) {
        module.exports = {
            N, EPSILON, ALPHA, LARGEST_NULL, LARGEST, CRITICAL, chanceNumber, point, sector, chance, binomial, tail,
            pValue, power, vertices, isInside, experiment, outcomeOf, MEASURES, measure, calculation, LONG_RUN,
        };
        return;
    }

    // ===== The picture =====

    /**
     * Seconds: the last picture fades away; the time between two points, and from a point to its answer; the decision
     * stands alone; the triangle appears; and the rest, to compare the decision with it.
     */
    const CHANGE = 0.8;
    const BETWEEN = 0.2;
    const ANSWER = 0.4;
    const DECISION = 3;
    const FADE = 1.6;
    const REST = 7;
    /** Experiments that the button beside the plot adds at once */
    const MORE = 100;
    const FALL = N * BETWEEN + ANSWER;
    const REVEAL = FALL + DECISION;
    const END = REVEAL + FADE + REST;
    /** Half the width of the field around the circle. The points stay far inside it. */
    const FIELD = 1.02;
    const smooth = (f) => f * f * (3 - 2 * f);
    /** How much of the time from `from` to `to` has passed, from 0 to 1. */
    const part = (time, from, to) => Math.min(Math.max((time - from) / (to - from), 0), 1);
    /** Seconds for the ripple of a point that lands. */
    const RIPPLE = 0.7;

    const formatNumber = (value, digits) => new Intl.NumberFormat(`${document.documentElement.lang || 'en'}-u-nu-latn`,
        { minimumFractionDigits: digits, maximumFractionDigits: digits }).format(value);

    /**
     * The plot of a measure from the four counts, after each experiment. A dashed line shows its value in the long run.
     * The menu chooses the measure. The calculation stands beside the plot, with the counts of the table.
     */
    class Plot {
        history = [];

        constructor(menu, plot, value, calculation, longRun) {
            Object.assign(this, { menu, plot, value, calculation, longRun });
            menu.addEventListener('change', () => this.draw());
            // The browser can bring back the choice of an earlier visit.
            window.addEventListener('pageshow', () => this.draw());
            new ResizeObserver(([{ contentRect: { width, height } }]) => {
                Object.assign(this, { width, height });
                this.draw();
            }).observe(plot);
        }

        show(history) {
            this.history = history;
            this.draw();
        }

        draw() {
            const { history, width, height } = this;
            const name = this.menu.value;
            const say = (number) => (number === null ? '–' : formatNumber(number, 3));
            const now = history.at(-1) ?? { hit: 0, miss: 0, alarm: 0, pass: 0 };
            const expected = measure(name, LONG_RUN);
            this.value.textContent = say(measure(name, now));
            this.calculation.textContent = calculation(name, now);
            this.longRun.textContent = say(expected);
            if (!width || !height) {
                return; // It is hidden, for example on paper.
            }
            const lowest = name === 'mcc' ? -1 : 0;
            const last = [10, 20, 50].flatMap((n) => [n, 10 * n, 100 * n, 1000 * n]).sort((a, b) => a - b)
                .find((n) => n >= history.length) ?? history.length;
            const [left, right, top, bottom] = [34, width - 8, 10, height - 26];
            const x = (n) => (left + (right - left) * n / last).toFixed(1);
            const y = (v) => (bottom - (bottom - top) * (v - lowest) / (1 - lowest)).toFixed(1);
            const rows = [lowest, (lowest + 1) / 2, 1].map((v) => `<path class="grid" d="M${left} ${y(v)}H${right}"/>`
                + `<text x="${left - 10}" y="${y(v)}" dy="0.35em" text-anchor="end">${formatNumber(v, v % 1 ? 1 : 0)}</text>`);
            const parts = String(last).startsWith('2') ? 4 : 5;
            const columns = Array.from({ length: parts + 1 }, (_, i) => i * last / parts)
                .map((n) => `<text x="${x(n)}" y="${height - 4}" text-anchor="${n === last ? 'end' : 'middle'}">${n}</text>`);
            // The line has a gap where the measure is not defined.
            let line = '';
            const dots = [];
            let isOpen = false;
            history.forEach((counts, i) => {
                const v = measure(name, counts);
                if (v !== null) {
                    line += `${isOpen ? 'L' : 'M'}${x(i + 1)} ${y(v)}`;
                    if (history.length <= 50 || i === history.length - 1) {
                        dots.push(`<circle cx="${x(i + 1)}" cy="${y(v)}" r="${i === history.length - 1 ? 6 : 3}"/>`);
                    }
                }
                isOpen = v !== null;
            });
            this.plot.setAttribute('viewBox', `0 0 ${width} ${height}`);
            this.plot.innerHTML = `${rows.join('')}${columns.join('')}`
                + `<path class="long-run" d="M${left} ${y(expected)}H${right}"/><path class="line" d="${line}"/>${dots.join('')}`;
        }
    }

    class Figure {
        seconds = 0;
        paused = false;
        inSight = false;
        halfInSight = false;
        /** The clock first starts when enough of the figure is in sight, or when the visitor asks for it. */
        started = false;
        frame = null;
        lastTime = 0;
        previous = null;
        colours = null;
        reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

        constructor(canvas, context, pause, restart, steps, tally, hypotheses, result, plot, more) {
            this.canvas = canvas;
            this.context = context;
            this.pause = pause;
            this.steps = steps;
            this.tally = tally;
            this.hypotheses = hypotheses;
            this.result = result;
            this.plot = plot;
            this.current = experiment(chanceNumber);
            restart.hidden = false;

            const sizes = new ResizeObserver((entries) => this.resize(entries[entries.length - 1].contentRect));
            sizes.observe(canvas);
            const watchRatio = () => {
                window.matchMedia(`(resolution: ${window.devicePixelRatio}dppx)`).addEventListener('change', () => {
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
            const redraw = () => {
                this.colours = null;
                this.previous = null;
                this.draw();
                this.plot.draw();
            };
            new MutationObserver(redraw)
                .observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme', 'lang'] });
            // The system can change the colours too: its dark theme, or more contrast.
            ['(prefers-color-scheme: dark)', '(prefers-contrast: more)', '(forced-colors: active)'].forEach((query) =>
                window.matchMedia(query).addEventListener('change', redraw));
            document.fonts?.ready.then(redraw);
            document.addEventListener('visibilitychange', () => this.sync());
            pause.addEventListener('click', () => {
                this.paused = !this.paused;
                this.started ||= !this.paused;
                this.sync();
            });
            restart.addEventListener('click', () => {
                this.paused = false;
                this.started = true;
                this.restart();
                this.draw();
                this.sync();
            });
            // They come from the same source and are decided by the same test. Only their pictures are left out.
            more.addEventListener('click', () => {
                this.count(Array.from({ length: MORE }, () => experiment(chanceNumber)));
            });
            this.reducedMotion.addEventListener('change', () => {
                this.draw();
                this.sync();
            });
            this.sync();
        }

        /** From the start: the counts of the four cases too. */
        restart() {
            this.tally.querySelectorAll('[data-count]').forEach((number) => {
                number.textContent = '0';
                number.dataset.count = '0';
            });
            this.plot.show([]);
            this.next();
        }

        /** The next experiment. Where there is motion, the last picture fades away over it. */
        next() {
            this.previous = this.reducedMotion.matches ? null : this.copy();
            this.current = experiment(chanceNumber);
            this.seconds = -CHANGE;
        }

        copy() {
            const copy = document.createElement('canvas');
            copy.width = this.canvas.width;
            copy.height = this.canvas.height;
            copy.getContext('2d').drawImage(this.canvas, 0, 0);
            return copy;
        }

        // --- Motion ---

        get runs() {
            const isSeen = this.inSight && (this.halfInSight || this.started) && !document.hidden;
            return isSeen && !this.paused && !this.reducedMotion.matches;
        }

        /** The time of the picture: with reduced motion, the end. */
        get time() {
            return this.reducedMotion.matches ? END : this.seconds;
        }

        onFrame = (now) => {
            // After a long frame, the clock is late: it never jumps.
            this.seconds += Math.min(Math.max(now - this.lastTime, 0) / 1000, 0.1);
            this.lastTime = now;
            if (this.seconds >= END) {
                this.next();
            }
            this.showProgress();
            // In the circle, nothing moves while the decision and the comparison stand.
            if (this.seconds < FALL + RIPPLE + 0.1 || (this.seconds >= REVEAL && this.seconds < REVEAL + FADE + 0.5)) {
                this.draw();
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
            this.width = width;
            this.height = height;
            this.previous = null;
            this.canvas.width = Math.round(width * this.ratio);
            this.canvas.height = Math.round(height * this.ratio);
            this.draw();
            this.sync();
        }

        /**
         * Shows the words of the three steps that are true now, and counts the experiment once the triangle is there.
         */
        say(isDecided, isRevealed) {
            const { count } = this.current;
            const isRejected = count >= CRITICAL;
            const outcome = isRevealed ? outcomeOf(this.current) : 'wait';
            const now = ['data', isDecided ? (isRejected ? 'rejected' : 'kept') : 'pending', outcome].join(' ');
            if (this.steps.dataset.now !== now) {
                this.steps.dataset.now = now;
                this.hypotheses.dataset.now = now;
                this.tally.dataset.now = isRevealed ? outcome : '';
            }
            const p = pValue(count);
            // A p-value is never 0, and it is 1 only without any point inside.
            const value = p < 0.0001 ? `p < ${formatNumber(0.0001, 4)}`
                : p > 0.9999 && count > 0 ? `p > ${formatNumber(0.9999, 4)}` : `p = ${formatNumber(p, 4)}`;
            const words = isDecided ? value : 'p = …';
            if (this.result.textContent !== words) {
                this.result.textContent = words;
            }
            if (isRevealed && !this.current.isCounted) {
                this.current.isCounted = true;
                this.count([this.current]);
            }
        }

        /** Adds finished experiments to the table and to the plot. */
        count(experiments) {
            const history = [...this.plot.history];
            experiments.forEach((one) => {
                const before = history.at(-1) ?? { hit: 0, miss: 0, alarm: 0, pass: 0 };
                const outcome = outcomeOf(one);
                history.push({ ...before, [outcome]: before[outcome] + 1 });
            });
            Object.entries(history.at(-1)).forEach(([outcome, count]) => {
                const number = this.tally.querySelector(`[data-case="${outcome}"] [data-count]`);
                number.textContent = String(count);
                number.dataset.count = String(count);
                number.style.setProperty('--digits', String(count).length);
            });
            this.plot.show(history);
        }

        /** The line above each step fills while the step lasts. */
        showProgress() {
            const { time } = this;
            [part(time, 0, FALL), part(time, FALL, REVEAL), part(time, REVEAL, END)].forEach((done, i) => {
                this.steps.children[i].style.setProperty('--done', done.toFixed(4));
            });
        }

        draw() {
            if (!this.width) {
                return; // The canvas has no size yet.
            }
            const { context, canvas, width, height, current, time } = this;
            if (!this.colours) {
                const style = window.getComputedStyle(canvas);
                this.colours = Object.fromEntries(['paper', 'tint', 'ink', 'ink-soft', 'green']
                    .map((name) => [name, style.getPropertyValue(`--${name}`).trim()]));
                this.family = style.fontFamily;
            }
            context.setTransform(canvas.width / width, 0, 0, canvas.height / height, 0, 0);
            context.fillStyle = this.colours.paper;
            context.fillRect(0, 0, width, height);
            context.lineCap = 'round';

            const { arcs, turn } = current;
            const fallen = Math.min(Math.max(Math.floor(time / BETWEEN + 1e-9), 0), N);
            const answered = Math.min(Math.max(Math.floor((time - ANSWER) / BETWEEN + 1e-9), 0), N);
            const isDecided = answered === N;
            this.say(isDecided, time >= REVEAL);
            this.showProgress();

            this.drawField(width, vertices(arcs, turn), part(time, REVEAL, REVEAL + FADE), fallen, answered);
            this.drawAnswers(width, (width + height) / 2, answered);

            if (this.previous && time < 0) {
                context.setTransform(1, 0, 0, 1, 0, 0);
                context.globalAlpha = smooth(-time / CHANGE);
                context.drawImage(this.previous, 0, 0);
                context.globalAlpha = 1;
            }
        }

        line(points, colour, width = 1, dash = []) {
            const { context } = this;
            context.beginPath();
            points.forEach(([x, y]) => context.lineTo(x, y));
            context.strokeStyle = colour;
            context.lineWidth = width;
            context.setLineDash(dash);
            context.stroke();
            context.setLineDash([]);
        }

        disc(x, y, radius, fill, stroke, width = 1.5) {
            const { context } = this;
            context.beginPath();
            context.arc(x, y, radius, 0, 2 * Math.PI);
            context.fillStyle = fill;
            context.fill();
            if (stroke) {
                context.strokeStyle = stroke;
                context.lineWidth = width;
                context.stroke();
            }
        }

        /** Draws something as far as it has appeared. */
        fade(share, paint) {
            if (share > 0) {
                this.context.globalAlpha = share;
                paint();
                this.context.globalAlpha = 1;
            }
        }

        /** A mark for a point: full and green if it is inside, or else an empty ring. */
        mark(x, y, radius, inside) {
            const { green, paper, ink } = this.colours;
            this.disc(x, y, radius, inside ? green : paper, inside ? paper : ink, inside ? 0.75 : 1.25);
        }

        /**
         * The disc and the points. When the triangle is shown, its vertices come first, then every side grows from one
         * vertex to the next, and at last the inside takes a light green.
         */
        drawField(side, corners, shown, fallen, answered) {
            const { context, current, time } = this;
            const { ink, paper, tint, green, 'ink-soft': soft } = this.colours;
            const scale = side / 2 / FIELD;
            const at = ({ x, y }) => [side / 2 + x * scale, side / 2 - y * scale];
            this.disc(side / 2, side / 2, scale, tint, soft, 1);
            // It stands for the hidden triangle: in its colour, close to the circle, and outside it
            this.fade(1 - smooth(part(shown, 0, 0.3)), () => {
                context.font = `600 ${Math.round(0.24 * scale)}px ${this.family}`;
                context.textAlign = 'center';
                context.textBaseline = 'middle';
                context.fillStyle = green;
                context.fillText('?', ...at({ x: 0.83, y: 0.83 }));
            });
            const places = corners.map(at);
            this.fade(0.14 * smooth(part(shown, 0.5, 1)), () => {
                context.beginPath();
                places.forEach(([x, y]) => context.lineTo(x, y));
                context.fillStyle = green;
                context.fill();
            });
            const [x, y] = at({ x: 0, y: 0 });
            const arm = scale * 0.03;
            this.line([[x - arm, y], [x + arm, y]], soft);
            this.line([[x, y - arm], [x, y + arm]], soft);

            const radius = Math.max(2.5, side / 135);
            const ripple = (place, age, colour) => {
                if (age > 0 && age < 1) {
                    context.beginPath();
                    context.arc(...place, radius * (1 + 5 * (1 - (1 - age) ** 3)), 0, 2 * Math.PI);
                    context.strokeStyle = colour;
                    context.lineWidth = 1.5;
                    this.fade(0.7 * (1 - age), () => context.stroke());
                }
            };
            current.points.slice(0, fallen).forEach((p, i) => {
                const place = at(p);
                const lands = (i + 1) * BETWEEN;
                if (i < answered) {
                    ripple(place, part(time, lands + ANSWER, lands + ANSWER + RIPPLE), p.inside ? green : ink);
                    this.mark(...place, radius, p.inside);
                    return;
                }
                // A new point is grey until its answer comes.
                this.disc(...place, radius * smooth(part(time, lands - 0.01, lands + 0.15)), soft, paper, 0.75);
            });

            const grown = smooth(part(shown, 0.15, 0.75));
            if (grown > 0) {
                places.forEach(([ax, ay], i) => {
                    const [bx, by] = places[(i + 1) % 3];
                    this.line([[ax, ay], [ax + (bx - ax) * grown, ay + (by - ay) * grown]], green, Math.max(2.5, side / 190));
                });
            }
            const size = Math.max(5, side / 90) * smooth(part(shown, 0, 0.25));
            if (size > 0) {
                places.forEach(([vx, vy]) => this.disc(vx, vy, size, green, paper, 2));
            }
        }

        /** The data of the observer: for each point, inside or outside. A dot stands for a point to come. */
        drawAnswers(side, y, answered) {
            const step = side / N;
            this.current.points.forEach(({ inside }, i) => {
                const x = (i + 0.5) * step;
                if (i < answered) {
                    this.mark(x, y, Math.min(0.34 * step, 5), inside);
                } else {
                    this.disc(x, y, 1, this.colours['ink-soft']);
                }
            });
        }
    }

    const figure = document.getElementById('acute-triangle');
    const canvas = document.getElementById('acute-triangle-canvas');
    const pause = document.getElementById('acute-triangle-pause');
    const restart = document.getElementById('acute-triangle-restart');
    const steps = document.getElementById('acute-triangle-steps');
    const tally = document.getElementById('acute-triangle-tally');
    const hypotheses = document.getElementById('acute-triangle-hypotheses');
    const result = document.getElementById('acute-triangle-result');
    const measured = ['measure', 'plot', 'value', 'calculation', 'long-run']
        .map((name) => document.getElementById(`acute-triangle-${name}`));
    const more = document.getElementById('acute-triangle-more');
    const context = canvas instanceof HTMLCanvasElement ? canvas.getContext('2d') : null;
    if (context && pause && restart && steps && tally && hypotheses && result && more && measured.every(Boolean)) {
        new Figure(canvas, context, pause, restart, steps, tally, hypotheses, result, new Plot(...measured), more);
    } else if (figure) {
        figure.hidden = true;
    }
})();
