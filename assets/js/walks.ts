/**
 * The figure at the top of the homepage: a simulation of random walks.
 *
 * A thousand walks set out from one point at the left. Each step goes up or down with equal chance, and chance decides
 * it only when the walk comes to take it. Everything in the picture is made from these walks:
 *  - The lines are the steps that walks have taken so far. A line is thicker where more of them passed.
 *  - The dots are the walks on their way.
 *  - The bars at the right count the walks that have ended, by the height of their end.
 *  - The curve is the same count, smoothed.
 *  - The red line is the walk that sets out first, and the red bar is where it ends.
 * No bar and no curve is prepared, and what the theory predicts is not drawn.
 *
 * The motion begins when the figure is in sight and ends by itself within five seconds. This is why the figure needs no
 * button to pause it (WCAG 2.2.2): keep it so, or add one. With reduced motion, the same simulation runs at once, and
 * only its result is shown.
 *
 * Compiled as a classic browser script, so that it also runs from file:// URLs. After a change, run:
 *   npx tsc --noEmit --strict --target es2022 walks.ts && npx esbuild walks.ts --minify --target=es2022 --outfile=walks.js
 */

(() => {
    const WALKS = 1000;
    /** In seconds: how long walks keep setting out, and how long each of them takes. Together, less than five. */
    const SETTING_OUT = 3.2;
    const CROSSING = 1.7;
    /** Share of the width that the walks take. The bars get the rest. */
    const WALKS_WIDTH = 0.8;
    /** Half of the height, in standard deviations of the end. Hardly any walk goes further. */
    const DEVIATIONS = 4;

    interface Walk {
        /** When it sets out, in seconds. */
        readonly start: number;
        /** How many of its steps went up, after 0, 1, 2, … steps. The last step is the one that it is taking now. */
        readonly ups: number[];
    }

    const sum = (numbers: number[]): number => numbers.reduce((total, number) => total + number, 0);

    /** The walks and their count. This part knows nothing about the picture. */
    class Simulation {
        private time = 0;
        /** The walk that sets out first. */
        readonly first: Walk = { start: 0, ups: [0] };
        /** The walks that have not ended. */
        walks: Walk[] = [this.first];
        /** taken[i][k] = [down, up]: how many walks have taken this step, after i steps of which k went up. */
        readonly taken: [number, number][][];
        /** ends[k]: how many walks ended with k steps up. */
        readonly ends: number[];

        constructor(readonly steps: number) {
            this.taken = Array.from({ length: steps }, (_, i) =>
                Array.from({ length: i + 1 }, (): [number, number] => [0, 0]));
            this.ends = new Array(steps + 1).fill(0);
            while (this.walks.length < WALKS) {
                // The middle of three random moments: few walks set out at the beginning or at the end.
                const moments = [Math.random(), Math.random(), Math.random()].sort((a, b) => a - b);
                this.walks.push({ start: SETTING_OUT * moments[1], ups: [0] });
            }
        }

        get over(): boolean {
            return this.walks.length === 0;
        }

        /** How far a walk has come, in steps. */
        progress(walk: Walk): number {
            return Math.min(Math.max((this.time - walk.start) / CROSSING, 0), 1) * this.steps;
        }

        /** Lets time pass. The walks take their steps, and those that arrive are counted. */
        advance(seconds: number): void {
            this.time += seconds;
            this.walks = this.walks.filter((walk) => {
                const progress = this.progress(walk);
                for (let i = walk.ups.length - 1; i < progress; i += 1) {
                    // A new step begins, so the one before it is complete.
                    this.countStep(walk, i - 1);
                    walk.ups.push(walk.ups[i] + (Math.random() < 0.5 ? 1 : 0));
                }
                if (progress < this.steps) {
                    return true;
                }
                this.countStep(walk, this.steps - 1);
                this.ends[walk.ups[this.steps]] += 1;
                return false;
            });
        }

        private countStep({ ups }: Walk, i: number): void {
            if (i >= 0) {
                this.taken[i][ups[i]][ups[i + 1] - ups[i]] += 1;
            }
        }

        /**
         * The count of the ends, smoothed: a kernel density estimate with a normal kernel, in walks instead of shares.
         * The bandwidth follows Scott's rule, from the spread of the ends themselves. Without a spread there is no curve.
         */
        smoothedEnds(): (ups: number) => number {
            const count = sum(this.ends);
            const mean = sum(this.ends.map((walks, k) => walks * k)) / count;
            const deviation = Math.sqrt(sum(this.ends.map((walks, k) => walks * (k - mean) ** 2)) / (count - 1));
            const bandwidth = 1.06 * deviation * count ** -0.2;
            if (!(bandwidth > 0)) {
                return () => 0;
            }
            return (ups) => sum(this.ends.map((walks, k) => walks * Math.exp(-(((ups - k) / bandwidth) ** 2) / 2)))
                / (bandwidth * Math.sqrt(2 * Math.PI));
        }
    }

    class Figure {
        private simulation = new Simulation(36);

        private width = 0;
        private height = 0;
        private ratio = 1;

        private ink = '#000';
        private paper = '#fff';
        private red = '#d9001b';

        private inSight = false;
        private frame: number | null = null;
        private lastTime = 0;
        private readonly reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

        constructor(
            private readonly canvas: HTMLCanvasElement,
            private readonly context: CanvasRenderingContext2D,
        ) {
            new ResizeObserver(() => this.resize()).observe(canvas);
            new IntersectionObserver((entries) => {
                // The walks set out when half of the figure is in sight, and go on while any of it is.
                const { isIntersecting, intersectionRatio } = entries[entries.length - 1];
                this.inSight = isIntersecting && (intersectionRatio >= 0.5 || this.simulation.first.ups.length > 1);
                this.sync();
            }, { threshold: [0, 0.5] }).observe(canvas);
            new MutationObserver(() => this.redraw())
                .observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
            document.addEventListener('visibilitychange', () => this.sync());
            // Safari before 14 only supports the deprecated addListener.
            if (typeof this.reducedMotion.addEventListener === 'function') {
                this.reducedMotion.addEventListener('change', () => this.sync());
            } else {
                this.reducedMotion.addListener(() => this.sync());
            }
        }

        // --- Motion ---

        private readonly step = (now: number): void => {
            this.simulation.advance(Math.max(now - this.lastTime, 0) / 1000);
            this.lastTime = now;
            this.draw();
            this.frame = this.simulation.over ? null : window.requestAnimationFrame(this.step);
        };

        private sync(): void {
            if (this.reducedMotion.matches && !this.simulation.over) {
                this.simulation.advance(Infinity);
                this.draw();
            }
            const moves = this.inSight && !document.hidden && !this.simulation.over;
            if (moves && this.frame === null) {
                this.lastTime = performance.now();
                this.frame = window.requestAnimationFrame(this.step);
            } else if (!moves && this.frame !== null) {
                window.cancelAnimationFrame(this.frame);
                this.frame = null;
            }
        }

        // --- Geometry ---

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
            // On a phone, fewer steps leave room for each of them. Another number of steps needs another simulation.
            const steps = width < 640 ? 20 : 36;
            if (steps !== this.simulation.steps) {
                this.simulation = new Simulation(steps);
            }
            this.redraw();
            this.sync();
        }

        private x(step: number): number {
            return 6 + step * (this.width * WALKS_WIDTH - 6) / this.simulation.steps;
        }

        private y(step: number, ups: number): number {
            const unit = this.height / 2 / (DEVIATIONS * Math.sqrt(this.simulation.steps));
            return this.height / 2 - (2 * ups - step) * unit;
        }

        /** Where the bars and the curve begin. */
        private get base(): number {
            return this.x(this.simulation.steps) + 14;
        }

        /**
         * How long a bar is. With more steps there are more heights, and fewer walks end at each of them. The longest bar
         * usually takes about three quarters of the space in the end, whatever the number of steps.
         */
        private bar(walks: number): number {
            return (this.width - this.base) * walks / WALKS * Math.sqrt(this.simulation.steps) / 1.1;
        }

        /** How thick a step is that so many walks have taken. */
        private line(walks: number): number {
            return 0.3 + 6 * Math.sqrt(walks / WALKS);
        }

        /** Where a walk is now: on the step that it is taking, or at the start. */
        private place(walk: Walk): [number, number] {
            const progress = this.simulation.progress(walk);
            const i = Math.max(walk.ups.length - 2, 0);
            const from = this.y(i, walk.ups[i]);
            const to = this.y(i + 1, walk.ups[i + 1] ?? walk.ups[i]);
            return [this.x(progress), from + (progress - i) * (to - from)];
        }

        // --- Drawing ---

        private redraw(): void {
            const style = window.getComputedStyle(this.canvas);
            this.ink = style.color;
            this.red = style.accentColor && style.accentColor !== 'auto' ? style.accentColor : this.red;
            this.paper = window.getComputedStyle(document.body).backgroundColor;
            this.draw();
        }

        private draw(): void {
            this.context.setTransform(this.ratio, 0, 0, this.ratio, 0, 0);
            this.context.clearRect(0, 0, this.width, this.height);
            this.context.lineCap = 'round';
            this.context.lineJoin = 'round';
            this.drawSteps();
            this.drawEnds();
            this.drawWalks();
        }

        private drawSteps(): void {
            const { context, simulation } = this;
            context.strokeStyle = this.ink;
            simulation.taken.forEach((places, i) => places.forEach((directions, k) => directions.forEach((walks, up) => {
                if (walks) {
                    context.lineWidth = this.line(walks);
                    context.beginPath();
                    context.moveTo(this.x(i), this.y(i, k));
                    context.lineTo(this.x(i + 1), this.y(i + 1, k + up));
                    context.stroke();
                }
            })));
        }

        private drawEnds(): void {
            const { context, simulation, base } = this;
            const { steps, ends, first } = simulation;
            const thickness = Math.max(this.y(steps, 0) - this.y(steps, 1) - 3, 1);
            const bars = new Path2D();
            ends.forEach((walks, k) => {
                const bar = new Path2D();
                bar.rect(base, this.y(steps, k) - thickness / 2, this.bar(walks), thickness);
                context.fillStyle = k === first.ups[steps] ? this.red : this.ink;
                context.fill(bar);
                bars.addPath(bar);
            });

            const smoothed = simulation.smoothedEnds();
            const curve = new Path2D();
            for (let k = 0; k <= steps; k += 0.25) {
                curve.lineTo(base + this.bar(smoothed(k)), this.y(steps, k));
            }
            // The curve has the colour of the ink beside the bars, and that of the paper on them.
            context.lineWidth = 2;
            context.strokeStyle = this.ink;
            context.stroke(curve);
            context.save();
            context.clip(bars);
            context.strokeStyle = this.paper;
            context.stroke(curve);
            context.restore();

            // The line on which the bars stand.
            context.beginPath();
            context.moveTo(base, 0);
            context.lineTo(base, this.height);
            context.stroke();
        }

        private drawWalks(): void {
            const { context, simulation } = this;
            const { first, walks } = simulation;
            const trails = new Path2D();
            const dots = new Path2D();
            for (const walk of walks) {
                const i = walk.ups.length - 2;
                if (walk !== first && i >= 0) {
                    const [x, y] = this.place(walk);
                    trails.moveTo(this.x(i), this.y(i, walk.ups[i]));
                    trails.lineTo(x, y);
                    dots.moveTo(x, y);
                    dots.arc(x, y, 1.75, 0, 2 * Math.PI);
                }
            }
            context.strokeStyle = this.ink;
            context.fillStyle = this.ink;
            context.lineWidth = this.line(1);
            context.stroke(trails);
            context.fill(dots);

            const [x, y] = this.place(first);
            context.strokeStyle = this.red;
            context.fillStyle = this.red;
            context.lineWidth = 3.5;
            context.beginPath();
            for (let i = 0; i < simulation.progress(first); i += 1) {
                context.lineTo(this.x(i), this.y(i, first.ups[i]));
            }
            context.lineTo(x, y);
            context.stroke();
            context.beginPath();
            context.arc(x, y, 6, 0, 2 * Math.PI);
            context.fill();
        }
    }

    const canvas = document.getElementById('walks-canvas');
    const context = canvas instanceof HTMLCanvasElement ? canvas.getContext('2d') : null;
    if (canvas instanceof HTMLCanvasElement && context) {
        new Figure(canvas, context);
    } else {
        const figure = document.getElementById('walks');
        if (figure) {
            figure.hidden = true;
        }
    }
})();
