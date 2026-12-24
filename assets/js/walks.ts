/**
 * The figure at the top of the homepage: random walks, and the law that their ends follow.
 *
 * Every walk starts at the left and takes the same number of steps, each up or down with equal chance.
 *  - The lines are the steps that walks have taken. A line is thicker where more of them passed.
 *  - The bars at the right count where the walks ended.
 *  - The curve over the bars is what the binomial distribution predicts.
 *  - The red line is the latest walk, and the red bar is where it ended.
 *
 * The picture is complete without motion. With motion, one walk after another crosses it and is added to the count.
 * The speed control belongs to this figure. Reduced motion, a hidden tab and a figure out of sight all stop it.
 *
 * Compiled as a classic browser script, so that it also runs from file:// URLs. After a change, run:
 *   npx tsc --noEmit --strict --target es2022 walks.ts && npx esbuild walks.ts --minify --target=es2022 --outfile=walks.js
 */

(() => {
    const SPEEDS = [
        { label: 'Paused', key: 'speed.paused', factor: 0 },
        { label: 'Slow', key: 'speed.slow', factor: 0.35 },
        { label: 'Medium', key: 'speed.medium', factor: 1 },
        { label: 'Fast', key: 'speed.fast', factor: 2.5 },
        { label: 'Extremely fast', key: 'speed.extreme', factor: 6 },
    ] as const;
    const DEFAULT_SPEED = 2;
    const SPEED_STORAGE_KEY = 'homepage-animation-speed';

    /** Walks that are already counted when the page opens. */
    const FIRST_WALKS = 800;
    /** At medium speed: steps in a second, and how long a finished walk stays in sight, in steps. */
    const STEPS_PER_SECOND = 9;
    const REST = 8;
    /** Share of the width that the walks take. The bars get the rest. */
    const WALKS_WIDTH = 0.8;
    /** Half of the height, in standard deviations of the end. Hardly any walk goes further. */
    const DEVIATIONS = 4;

    /** A walk is the list of its heights: how many of its steps went up, after 0, 1, 2, … steps. */
    type Walk = number[];

    const translate = (key: string, fallback: string): string =>
        (window as Window & { siteI18n?: { t(key: string): string } }).siteI18n?.t(key) ?? fallback;

    function savedSpeed(): number {
        try {
            const saved = window.localStorage.getItem(SPEED_STORAGE_KEY);
            const index = Number(saved);
            if (saved !== null && Number.isInteger(index) && index >= 0 && index < SPEEDS.length) {
                return index;
            }
        } catch {
            // Storage can be unavailable in private or restricted browsing modes.
        }
        return DEFAULT_SPEED;
    }

    function saveSpeed(index: number): void {
        try {
            window.localStorage.setItem(SPEED_STORAGE_KEY, String(index));
        } catch {
            // Keep the selected speed for the current page.
        }
    }

    function randomWalk(steps: number): Walk {
        const walk = [0];
        for (let i = 0; i < steps; i += 1) {
            walk.push(walk[i] + (Math.random() < 0.5 ? 1 : 0));
        }
        return walk;
    }

    /** The chance of k steps up out of n, for every k. */
    function binomial(n: number): number[] {
        const chances = [2 ** -n];
        for (let k = 1; k <= n; k += 1) {
            chances.push(chances[k - 1] * (n - k + 1) / k);
        }
        return chances;
    }

    class WalksFigure {
        private steps = 0;
        private count = 0;
        /** passed[i][k] = [down, up]: the walks that had k steps up after i steps, by their next step. */
        private passed: [number, number][][] = [];
        private ends: number[] = [];
        private chances: number[] = [];

        /** The red walk, and how many of its steps are drawn. */
        private walk: Walk = [];
        private drawn = 0;
        private counted = false;

        private width = 0;
        private height = 0;
        private ratio = 1;
        /** Everything but the red walk. It changes only when a walk ends. */
        private readonly backdrop = document.createElement('canvas');

        private ink = '#000';
        private paper = '#fff';
        private red = '#d9001b';

        private speed = savedSpeed();
        private inSight = true;
        private frame: number | null = null;
        private lastTime = 0;
        private readonly reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

        constructor(
            private readonly canvas: HTMLCanvasElement,
            private readonly context: CanvasRenderingContext2D,
            private readonly slider: HTMLInputElement | null,
            private readonly speedName: HTMLElement | null,
        ) {
            this.resize();
            this.syncSpeed();

            new ResizeObserver(() => this.resize()).observe(canvas);
            new IntersectionObserver((entries) => {
                this.inSight = entries[entries.length - 1].isIntersecting;
                this.syncMotion();
            }).observe(canvas);
            new MutationObserver(() => this.redraw())
                .observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
            document.addEventListener('visibilitychange', () => this.syncMotion());
            document.addEventListener('sitelanguagechange', () => this.syncSpeed());
            slider?.addEventListener('input', () => {
                this.speed = Math.min(Math.max(Math.round(slider.valueAsNumber), 0), SPEEDS.length - 1);
                saveSpeed(this.speed);
                this.syncSpeed();
            });
            // Safari before 14 only supports the deprecated addListener.
            if (typeof this.reducedMotion.addEventListener === 'function') {
                this.reducedMotion.addEventListener('change', () => this.syncSpeed());
            } else {
                this.reducedMotion.addListener(() => this.syncSpeed());
            }
        }

        // --- Counting ---

        private restart(steps: number): void {
            this.steps = steps;
            this.count = 0;
            this.passed = Array.from({ length: steps }, (_, i) =>
                Array.from({ length: i + 1 }, (): [number, number] => [0, 0]));
            this.ends = new Array(steps + 1).fill(0);
            this.chances = binomial(steps);
            for (let i = 0; i < FIRST_WALKS; i += 1) {
                this.walk = randomWalk(steps);
                this.add(this.walk);
            }
            // The last of them is the red one of the first picture.
            this.drawn = steps;
            this.counted = true;
        }

        private add(walk: Walk): void {
            for (let i = 0; i < this.steps; i += 1) {
                this.passed[i][walk[i]][walk[i + 1] - walk[i]] += 1;
            }
            this.ends[walk[this.steps]] += 1;
            this.count += 1;
        }

        // --- Geometry ---

        private x(step: number): number {
            return 6 + step * (this.width * WALKS_WIDTH - 6) / this.steps;
        }

        private y(step: number, ups: number): number {
            const unit = this.height / 2 / (DEVIATIONS * Math.sqrt(this.steps));
            return this.height / 2 - (2 * ups - step) * unit;
        }

        /** The length of a bar for a share of all walks. The longest predicted bar leaves room for a longer count. */
        private bar(share: number): number {
            const longest = this.chances[Math.floor(this.steps / 2)];
            return share / longest * this.width * (1 - WALKS_WIDTH) * 0.72;
        }

        private resize(): void {
            const width = this.canvas.clientWidth;
            const height = this.canvas.clientHeight;
            const ratio = Math.min(window.devicePixelRatio || 1, 3);
            if (!width || !height || (width === this.width && height === this.height && ratio === this.ratio && this.count)) {
                return;
            }
            this.width = width;
            this.height = height;
            this.ratio = ratio;
            for (const canvas of [this.canvas, this.backdrop]) {
                canvas.width = Math.round(width * ratio);
                canvas.height = Math.round(height * ratio);
            }
            const steps = width < 640 ? 20 : 36;
            if (steps !== this.steps) {
                this.restart(steps);
            }
            this.redraw();
        }

        // --- Drawing ---

        private redraw(): void {
            const style = window.getComputedStyle(this.canvas);
            this.ink = style.color;
            this.red = style.accentColor && style.accentColor !== 'auto' ? style.accentColor : this.red;
            this.paper = window.getComputedStyle(document.body).backgroundColor;
            this.drawBackdrop();
            this.draw();
        }

        private drawBackdrop(): void {
            const context = this.backdrop.getContext('2d');
            if (!context) {
                return;
            }
            context.setTransform(this.ratio, 0, 0, this.ratio, 0, 0);
            context.clearRect(0, 0, this.width, this.height);
            context.strokeStyle = this.ink;
            context.fillStyle = this.ink;
            context.lineCap = 'round';

            for (let i = 0; i < this.steps; i += 1) {
                for (let k = 0; k <= i; k += 1) {
                    for (const up of [0, 1]) {
                        const walks = this.passed[i][k][up];
                        if (walks) {
                            context.lineWidth = 0.3 + 6 * Math.sqrt(walks / this.count);
                            context.beginPath();
                            context.moveTo(this.x(i), this.y(i, k));
                            context.lineTo(this.x(i + 1), this.y(i + 1, k + up));
                            context.stroke();
                        }
                    }
                }
            }

            const left = this.x(this.steps) + 14;
            const thickness = Math.max(this.y(this.steps, 0) - this.y(this.steps, 1) - 3, 1);
            const bars = new Path2D();
            for (let k = 0; k <= this.steps; k += 1) {
                bars.rect(left, this.y(this.steps, k) - thickness / 2, this.bar(this.ends[k] / this.count), thickness);
            }
            const curve = new Path2D();
            for (let k = 0; k <= this.steps; k += 1) {
                curve.lineTo(left + this.bar(this.chances[k]), this.y(this.steps, k));
            }
            // The curve is black beside the bars and white on them.
            context.lineWidth = 2;
            context.lineJoin = 'round';
            context.stroke(curve);
            context.fill(bars);
            context.save();
            context.clip(bars);
            context.strokeStyle = this.paper;
            context.stroke(curve);
            context.restore();
        }

        private draw(): void {
            const context = this.context;
            context.setTransform(1, 0, 0, 1, 0, 0);
            context.clearRect(0, 0, this.canvas.width, this.canvas.height);
            context.drawImage(this.backdrop, 0, 0);
            context.setTransform(this.ratio, 0, 0, this.ratio, 0, 0);

            const whole = Math.min(Math.floor(this.drawn), this.steps);
            const part = Math.min(this.drawn, this.steps) - whole;
            context.strokeStyle = this.red;
            context.fillStyle = this.red;
            context.lineWidth = 3.5;
            context.lineJoin = 'round';
            context.beginPath();
            for (let i = 0; i <= whole; i += 1) {
                context.lineTo(this.x(i), this.y(i, this.walk[i]));
            }
            let x = this.x(whole);
            let y = this.y(whole, this.walk[whole]);
            if (part > 0) {
                x += part * (this.x(whole + 1) - x);
                y += part * (this.y(whole + 1, this.walk[whole + 1]) - y);
                context.lineTo(x, y);
            }
            context.stroke();
            context.beginPath();
            context.arc(x, y, 6, 0, 2 * Math.PI);
            context.fill();

            if (this.counted) {
                const end = this.walk[this.steps];
                const thickness = Math.max(this.y(this.steps, 0) - this.y(this.steps, 1) - 3, 1);
                context.fillRect(this.x(this.steps) + 14, this.y(this.steps, end) - thickness / 2,
                    this.bar(this.ends[end] / this.count), thickness);
            }
        }

        // --- Motion ---

        private readonly step = (time: number): void => {
            this.frame = window.requestAnimationFrame(this.step);
            // A tab that comes back after a while goes on where it stopped.
            const seconds = Math.min((time - this.lastTime) / 1000, 0.1);
            this.lastTime = time;
            this.drawn += seconds * STEPS_PER_SECOND * SPEEDS[this.speed].factor;

            if (this.drawn >= this.steps + REST) {
                this.walk = randomWalk(this.steps);
                this.drawn = 0;
                this.counted = false;
            } else if (this.drawn >= this.steps && !this.counted) {
                this.add(this.walk);
                this.counted = true;
                this.drawBackdrop();
            }
            this.draw();
        };

        private syncMotion(): void {
            const moves = this.inSight && !document.hidden && !this.reducedMotion.matches && SPEEDS[this.speed].factor > 0;
            if (moves && this.frame === null) {
                this.lastTime = performance.now();
                this.frame = window.requestAnimationFrame(this.step);
            } else if (!moves && this.frame !== null) {
                window.cancelAnimationFrame(this.frame);
                this.frame = null;
            }
        }

        private syncSpeed(): void {
            const reduced = this.reducedMotion.matches;
            const speed = SPEEDS[this.speed];
            const name = reduced
                ? translate('speed.reduced', 'Paused (reduced motion)')
                : translate(speed.key, speed.label);
            if (this.slider) {
                this.slider.disabled = reduced;
                this.slider.value = String(reduced ? 0 : this.speed);
                this.slider.setAttribute('aria-valuetext', name);
            }
            if (this.speedName) {
                this.speedName.textContent = name;
            }
            this.syncMotion();
        }
    }

    const figure = document.getElementById('walks');
    const canvas = document.getElementById('walks-canvas');
    const context = canvas instanceof HTMLCanvasElement ? canvas.getContext('2d') : null;
    if (!(canvas instanceof HTMLCanvasElement) || !context) {
        if (figure) {
            figure.hidden = true;
        }
        return;
    }

    const slider = document.getElementById('animation-speed-slider');
    new WalksFigure(
        canvas,
        context,
        slider instanceof HTMLInputElement ? slider : null,
        document.getElementById('animation-speed-value'),
    );
    document.getElementById('animation-speed')?.classList.remove('is-pending');
})();
