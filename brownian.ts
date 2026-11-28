/**
 * High-voltage electric lightning storm and charged Brownian particle simulation.
 *
 * Combines:
 *  1. Charged microscopic plasma particles undergoing 2D Wiener diffusion with
 *     Stokes-Einstein diffusivity scaling: dX_t = sqrt(2 * D(r)) * dW_t.
 *  2. Violent inter-particle dielectric breakdown arcs crackling between nearby
 *     ionised particles.
 *  3. Recursive fractal lightning bolts with jagged midpoint displacement,
 *     multi-layer plasma bloom (ultraviolet, electric magenta, searing cyan and
 *     white-hot core), realistic double-strike flicker and sheet-lightning cloud
 *     flashes.
 *
 * Compiled as a classic browser script so it runs directly on static hosts and
 * local file:// URLs without requiring a bundler.
 */

interface StormConfig {
    /** Charged Brownian particle density per 100,000 square CSS pixels. */
    readonly densityPer100kPx: number;
    /** Minimum number of Brownian plasma particles. */
    readonly minParticles: number;
    /** Maximum number of Brownian plasma particles. */
    readonly maxParticles: number;
    /** Base diffusion coefficient D_0 (px^2 / s) for a 1 px particle. */
    readonly baseDiffusivity: number;
    /** Number of recent points kept for each Brownian particle trail. */
    readonly trailLength: number;
    /** Warm-up diffusion steps on particle creation. */
    readonly warmupSteps: number;
    /** Maximum distance (CSS px) for violent inter-particle electrical arcing. */
    readonly arcDistance: number;
    /** Hard cap on inter-particle arcs per frame for steady 60 FPS performance. */
    readonly maxParticleArcs: number;
    /** Minimum time (seconds) between major lightning bolts. */
    readonly minBoltInterval: number;
    /** Maximum time (seconds) between major lightning bolts. */
    readonly maxBoltInterval: number;
    /** Maximum concurrent lightning bolts. */
    readonly maxConcurrentBolts: number;
    /** Maximum device pixel ratio for HiDPI rendering. */
    readonly maxDevicePixelRatio: number;
    /** Maximum integration step (seconds) to avoid jumps after tab pauses. */
    readonly maxDeltaSeconds: number;
}

interface Point2D {
    readonly x: number;
    readonly y: number;
}

interface TrailPoint extends Point2D {
    readonly wrapped: boolean;
}

interface ElectricPalette {
    readonly corona: string;
    readonly plasma: string;
    readonly core: string;
    readonly flashHue: number;
}

interface BrownianParticle {
    x: number;
    y: number;
    readonly radius: number;
    readonly alpha: number;
    readonly hue: number;
    readonly diffusivity: number;
    readonly trail: TrailPoint[];
}

interface BoltSegment {
    readonly points: readonly Point2D[];
    readonly width: number;
    readonly alphaScale: number;
}

interface LightningBolt {
    readonly segments: readonly BoltSegment[];
    readonly palette: ElectricPalette;
    readonly flashOrigin: Point2D;
    readonly duration: number;
    readonly restrikeAt: number;
    age: number;
}

interface DischargeSpark {
    x: number;
    y: number;
    vx: number;
    vy: number;
    readonly radius: number;
    readonly hue: number;
    readonly life: number;
    age: number;
}

(() => {
    const DEFAULT_CONFIG: StormConfig = {
        densityPer100kPx: 8.5,
        minParticles: 60,
        maxParticles: 135,
        baseDiffusivity: 1150,
        trailLength: 26,
        warmupSteps: 18,
        arcDistance: 128,
        maxParticleArcs: 34,
        minBoltInterval: 0.35,
        maxBoltInterval: 1.35,
        maxConcurrentBolts: 4,
        maxDevicePixelRatio: 2,
        maxDeltaSeconds: 0.05,
    };

    /** Violent high-voltage colour palettes for lightning discharges. */
    const BOLT_PALETTES: readonly ElectricPalette[] = [
        // Ultraviolet plasma -> electric cyan -> white-hot core
        {
            corona: 'rgba(154, 24, 255, ',
            plasma: 'rgba(54, 232, 255, ',
            core: 'rgba(242, 252, 255, ',
            flashHue: 272,
        },
        // Searing electric magenta -> ultraviolet -> blinding white
        {
            corona: 'rgba(255, 22, 185, ',
            plasma: 'rgba(182, 84, 255, ',
            core: 'rgba(255, 240, 255, ',
            flashHue: 298,
        },
        // High-voltage cobalt -> neon cyan -> arc white
        {
            corona: 'rgba(20, 92, 255, ',
            plasma: 'rgba(0, 242, 255, ',
            core: 'rgba(235, 255, 255, ',
            flashHue: 205,
        },
        // Arc violet -> electric blue -> stark white
        {
            corona: 'rgba(116, 16, 255, ',
            plasma: 'rgba(92, 178, 255, ',
            core: 'rgba(246, 250, 255, ',
            flashHue: 254,
        },
    ];

    /**
     * Generates a pair of independent standard normal variates N(0, 1)
     * via the Box-Muller transform.
     */
    function sampleStandardNormalPair(): readonly [number, number] {
        let u1 = 0;
        while (u1 <= Number.EPSILON) {
            u1 = Math.random();
        }
        const u2 = Math.random();
        const magnitude = Math.sqrt(-2.0 * Math.log(u1));
        const angle = 2.0 * Math.PI * u2;
        return [magnitude * Math.cos(angle), magnitude * Math.sin(angle)] as const;
    }

    function randomRange(min: number, max: number): number {
        return min + Math.random() * (max - min);
    }

    /**
     * Picks an intense electric hue across cyan, cobalt, violet and magenta.
     */
    function pickElectricHue(): number {
        const roll = Math.random();
        if (roll < 0.42) {
            return randomRange(184, 206);
        }
        if (roll < 0.78) {
            return randomRange(260, 288);
        }
        return randomRange(296, 322);
    }

    /**
     * Recursively subdivides a line segment with perpendicular midpoint
     * displacement to produce a jagged dielectric breakdown path.
     */
    function buildJaggedPath(
        start: Point2D,
        end: Point2D,
        generations: number,
        jitterRatio: number,
    ): Point2D[] {
        let points: Point2D[] = [start, end];
        const dxTotal = end.x - start.x;
        const dyTotal = end.y - start.y;
        let maxOffset = Math.hypot(dxTotal, dyTotal) * jitterRatio;

        for (let gen = 0; gen < generations; gen++) {
            const next: Point2D[] = [start];
            for (let i = 0; i < points.length - 1; i++) {
                const a = points[i];
                const b = points[i + 1];
                if (!a || !b) {
                    continue;
                }
                const mx = (a.x + b.x) * 0.5;
                const my = (a.y + b.y) * 0.5;
                const segDx = b.x - a.x;
                const segDy = b.y - a.y;
                const segLen = Math.hypot(segDx, segDy) || 1;
                const nx = -segDy / segLen;
                const ny = segDx / segLen;
                const offset = (Math.random() - 0.5) * 2 * maxOffset;
                next.push({ x: mx + nx * offset, y: my + ny * offset });
                next.push(b);
            }
            points = next;
            maxOffset *= 0.54;
        }

        return points;
    }

    class ElectricStormBackground {
        private readonly canvas: HTMLCanvasElement;
        private readonly ctx: CanvasRenderingContext2D;
        private readonly config: StormConfig;
        private readonly toggle: HTMLButtonElement;
        private readonly reducedMotionQuery: MediaQueryList;

        private particles: BrownianParticle[] = [];
        private bolts: LightningBolt[] = [];
        private sparks: DischargeSpark[] = [];
        private width = 0;
        private height = 0;
        private rafId: number | null = null;
        private lastTimestamp: number | null = null;
        private resizeTimer: number | null = null;
        private nextBoltCountdown = 0.25;
        private sheetFlashIntensity = 0;
        private sheetFlashHue = 272;
        private isDestroyed = false;
        private isPlaying = false;

        public constructor(
            canvas: HTMLCanvasElement,
            context: CanvasRenderingContext2D,
            toggle: HTMLButtonElement,
            partialConfig: Partial<StormConfig> = {},
        ) {
            this.canvas = canvas;
            this.ctx = context;
            this.toggle = toggle;
            this.config = { ...DEFAULT_CONFIG, ...partialConfig };
            this.reducedMotionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');

            this.handleResize();
            this.spawnStaticStormSnapshot();
            this.renderFrame();
            this.bindEvents();
            this.toggle.hidden = false;
        }

        private start(): void {
            if (this.isDestroyed || this.rafId !== null || document.hidden || !this.isPlaying) {
                return;
            }
            this.lastTimestamp = null;
            this.rafId = window.requestAnimationFrame(this.tick);
        }

        private stop(): void {
            if (this.rafId !== null) {
                window.cancelAnimationFrame(this.rafId);
                this.rafId = null;
            }
            this.lastTimestamp = null;
        }

        public destroy(): void {
            if (this.isDestroyed) {
                return;
            }
            this.isDestroyed = true;
            this.stop();

            if (this.resizeTimer !== null) {
                window.clearTimeout(this.resizeTimer);
                this.resizeTimer = null;
            }

            this.toggle.hidden = true;
            this.toggle.removeEventListener('click', this.onToggle);
            window.removeEventListener('resize', this.onWindowResize);
            document.removeEventListener('visibilitychange', this.onVisibilityChange);
            this.reducedMotionQuery.removeEventListener('change', this.onReducedMotionChange);
        }

        private bindEvents(): void {
            this.toggle.addEventListener('click', this.onToggle);
            window.addEventListener('resize', this.onWindowResize, { passive: true });
            document.addEventListener('visibilitychange', this.onVisibilityChange);
            this.reducedMotionQuery.addEventListener('change', this.onReducedMotionChange);
        }

        private readonly onWindowResize = (): void => {
            if (this.resizeTimer !== null) {
                window.clearTimeout(this.resizeTimer);
            }
            this.resizeTimer = window.setTimeout(() => {
                this.resizeTimer = null;
                this.handleResize();
                if (!this.isPlaying) {
                    this.spawnStaticStormSnapshot();
                    this.renderFrame();
                }
            }, 120);
        };

        private readonly onVisibilityChange = (): void => {
            if (document.hidden) {
                this.stop();
            } else {
                this.start();
            }
        };

        private readonly onToggle = (): void => {
            if (this.isPlaying) {
                this.pauseAnimation();
                return;
            }

            this.isPlaying = true;
            this.toggle.textContent = 'Pause background animation';
            this.bolts = [];
            this.sheetFlashIntensity = 0;
            this.nextBoltCountdown = 0.25;
            this.start();
        };

        private readonly onReducedMotionChange = (event: MediaQueryListEvent): void => {
            if (event.matches && this.isPlaying) {
                this.pauseAnimation();
            }
        };

        private pauseAnimation(): void {
            this.isPlaying = false;
            this.toggle.textContent = 'Play background animation';
            this.stop();
            this.spawnStaticStormSnapshot();
            this.renderFrame();
        }

        private handleResize(): void {
            const dpr = Math.min(window.devicePixelRatio || 1, this.config.maxDevicePixelRatio);
            this.width = this.canvas.clientWidth;
            this.height = this.canvas.clientHeight;

            this.canvas.width = Math.max(1, Math.floor(this.width * dpr));
            this.canvas.height = Math.max(1, Math.floor(this.height * dpr));
            this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

            const targetCount = this.computeTargetParticleCount();
            this.syncParticleCount(targetCount);
        }

        private computeTargetParticleCount(): number {
            const area = this.width * this.height;
            const scaled = Math.round((area / 100_000) * this.config.densityPer100kPx);
            return Math.min(this.config.maxParticles, Math.max(this.config.minParticles, scaled));
        }

        private syncParticleCount(targetCount: number): void {
            for (const p of this.particles) {
                if (p.x > this.width) {
                    p.x = Math.random() * this.width;
                    p.trail.length = 0;
                }
                if (p.y > this.height) {
                    p.y = Math.random() * this.height;
                    p.trail.length = 0;
                }
            }

            while (this.particles.length < targetCount) {
                this.particles.push(this.createParticle());
            }
            if (this.particles.length > targetCount) {
                this.particles.length = targetCount;
            }
        }

        private createParticle(): BrownianParticle {
            const radius = 1.6 + Math.random() * 2.4;
            const diffusivity = this.config.baseDiffusivity / radius;
            const x = Math.random() * this.width;
            const y = Math.random() * this.height;

            const particle: BrownianParticle = {
                x,
                y,
                radius,
                alpha: 0.55 + Math.random() * 0.4,
                hue: pickElectricHue(),
                diffusivity,
                trail: [{ x, y, wrapped: false }],
            };

            const warmupDt = 1 / 60;
            for (let i = 0; i < this.config.warmupSteps; i++) {
                this.advanceParticle(particle, warmupDt);
            }

            return particle;
        }

        private spawnStaticStormSnapshot(): void {
            this.bolts = [];
            this.sparks = [];
            this.sheetFlashIntensity = 0.14;
            this.sheetFlashHue = 272;
            const leftBolt = this.createBolt(this.width * 0.12, 0, this.width * 0.06, this.height * 0.82);
            leftBolt.age = leftBolt.duration * 0.25;
            const rightBolt = this.createBolt(this.width * 0.88, 0, this.width * 0.94, this.height * 0.86);
            rightBolt.age = rightBolt.duration * 0.35;
            this.bolts.push(leftBolt, rightBolt);
        }

        private createBolt(startX: number, startY: number, endX: number, endY: number): LightningBolt {
            const palette =
                BOLT_PALETTES[Math.floor(Math.random() * BOLT_PALETTES.length)] ?? BOLT_PALETTES[0]!;
            const trunk = buildJaggedPath(
                { x: startX, y: startY },
                { x: endX, y: endY },
                6,
                0.24,
            );

            const segments: BoltSegment[] = [
                {
                    points: trunk,
                    width: randomRange(2.2, 3.6),
                    alphaScale: 1.0,
                },
            ];

            const branchCount = Math.floor(randomRange(3, 7));
            for (let b = 0; b < branchCount; b++) {
                const idx = Math.floor(randomRange(trunk.length * 0.14, trunk.length * 0.82));
                const origin = trunk[idx];
                const nextPt = trunk[Math.min(idx + 2, trunk.length - 1)];
                if (!origin || !nextPt) {
                    continue;
                }

                const baseAngle = Math.atan2(nextPt.y - origin.y, nextPt.x - origin.x);
                const sign = Math.random() < 0.5 ? -1 : 1;
                const branchAngle = baseAngle + sign * randomRange(0.32, 0.95);
                const branchLength = Math.hypot(endX - startX, endY - startY) * randomRange(0.22, 0.48);

                const branchEnd: Point2D = {
                    x: origin.x + Math.cos(branchAngle) * branchLength,
                    y: origin.y + Math.sin(branchAngle) * branchLength,
                };
                const branchPoints = buildJaggedPath(origin, branchEnd, 5, 0.26);
                segments.push({
                    points: branchPoints,
                    width: randomRange(1.0, 1.8),
                    alphaScale: 0.82,
                });

                if (Math.random() < 0.55 && branchPoints.length > 6) {
                    const subIdx = Math.floor(branchPoints.length * randomRange(0.3, 0.7));
                    const subOrigin = branchPoints[subIdx];
                    if (subOrigin) {
                        const subAngle = branchAngle + (Math.random() < 0.5 ? -1 : 1) * randomRange(0.3, 0.85);
                        const subLen = branchLength * randomRange(0.35, 0.6);
                        const subEnd: Point2D = {
                            x: subOrigin.x + Math.cos(subAngle) * subLen,
                            y: subOrigin.y + Math.sin(subAngle) * subLen,
                        };
                        segments.push({
                            points: buildJaggedPath(subOrigin, subEnd, 4, 0.28),
                            width: 0.8,
                            alphaScale: 0.62,
                        });
                    }
                }
            }

            const duration = randomRange(0.34, 0.62);
            return {
                segments,
                palette,
                flashOrigin: { x: startX, y: Math.max(startY, this.height * 0.14) },
                duration,
                restrikeAt: duration * randomRange(0.28, 0.44),
                age: 0,
            };
        }

        private spawnLightningBolt(): void {
            if (this.bolts.length >= this.config.maxConcurrentBolts) {
                return;
            }

            const mode = Math.random();
            let startX: number;
            let startY: number;
            let endX: number;
            let endY: number;

            if (mode < 0.36) {
                startX = randomRange(this.width * 0.02, this.width * 0.28);
                startY = -10;
                endX = startX + randomRange(-this.width * 0.12, this.width * 0.18);
                endY = randomRange(this.height * 0.62, this.height * 1.04);
            } else if (mode < 0.72) {
                startX = randomRange(this.width * 0.72, this.width * 0.98);
                startY = -10;
                endX = startX + randomRange(-this.width * 0.18, this.width * 0.12);
                endY = randomRange(this.height * 0.62, this.height * 1.04);
            } else if (mode < 0.88) {
                const leftToRight = Math.random() < 0.5;
                startX = leftToRight ? -10 : this.width + 10;
                endX = leftToRight ? this.width + 10 : -10;
                startY = randomRange(this.height * 0.04, this.height * 0.32);
                endY = randomRange(this.height * 0.06, this.height * 0.44);
            } else {
                startX = randomRange(this.width * 0.1, this.width * 0.9);
                startY = -10;
                endX = randomRange(this.width * 0.05, this.width * 0.95);
                endY = this.height + 10;
            }

            const bolt = this.createBolt(startX, startY, endX, endY);
            this.bolts.push(bolt);

            this.sheetFlashIntensity = Math.min(0.42, this.sheetFlashIntensity + randomRange(0.2, 0.34));
            this.sheetFlashHue = bolt.palette.flashHue;

            const trunk = bolt.segments[0];
            if (trunk) {
                const sparkCount = Math.min(140 - this.sparks.length, Math.floor(randomRange(10, 20)));
                for (let s = 0; s < sparkCount; s++) {
                    const pt = trunk.points[Math.floor(Math.random() * trunk.points.length)];
                    if (!pt) {
                        continue;
                    }
                    const angle = Math.random() * Math.PI * 2;
                    const speed = randomRange(45, 220);
                    this.sparks.push({
                        x: pt.x,
                        y: pt.y,
                        vx: Math.cos(angle) * speed,
                        vy: Math.sin(angle) * speed,
                        radius: randomRange(1.0, 2.4),
                        hue: bolt.palette.flashHue + randomRange(-22, 22),
                        life: randomRange(0.25, 0.65),
                        age: 0,
                    });
                }
            }
        }

        private readonly tick = (timestamp: number): void => {
            if (this.isDestroyed) {
                return;
            }

            if (this.lastTimestamp !== null) {
                const rawDt = (timestamp - this.lastTimestamp) / 1000;
                const dt = Math.min(Math.max(rawDt, 0.001), this.config.maxDeltaSeconds);
                this.stepSimulation(dt);
            }
            this.lastTimestamp = timestamp;

            this.renderFrame();
            this.rafId = window.requestAnimationFrame(this.tick);
        };

        private stepSimulation(dt: number): void {
            for (const p of this.particles) {
                this.advanceParticle(p, dt);
            }

            this.nextBoltCountdown -= dt;
            if (this.nextBoltCountdown <= 0) {
                this.spawnLightningBolt();
                if (Math.random() < 0.32) {
                    this.spawnLightningBolt();
                }
                this.nextBoltCountdown = randomRange(
                    this.config.minBoltInterval,
                    this.config.maxBoltInterval,
                );
            }

            for (let i = this.bolts.length - 1; i >= 0; i--) {
                const bolt = this.bolts[i];
                if (!bolt) {
                    continue;
                }
                bolt.age += dt;
                if (bolt.age >= bolt.duration) {
                    this.bolts.splice(i, 1);
                }
            }

            this.sheetFlashIntensity *= Math.exp(-7.5 * dt);
            if (this.sheetFlashIntensity < 0.004) {
                this.sheetFlashIntensity = 0;
            }

            const drag = Math.exp(-3.4 * dt);
            for (let i = this.sparks.length - 1; i >= 0; i--) {
                const spark = this.sparks[i];
                if (!spark) {
                    continue;
                }
                spark.age += dt;
                if (spark.age >= spark.life) {
                    this.sparks.splice(i, 1);
                    continue;
                }
                const [zx, zy] = sampleStandardNormalPair();
                spark.vx *= drag;
                spark.vy *= drag;
                spark.x += spark.vx * dt + Math.sqrt(1800 * dt) * zx;
                spark.y += spark.vy * dt + Math.sqrt(1800 * dt) * zy;
            }
        }

        private advanceParticle(p: BrownianParticle, dt: number): void {
            const [zx, zy] = sampleStandardNormalPair();
            const stepStd = Math.sqrt(2 * p.diffusivity * dt);

            p.x += stepStd * zx;
            p.y += stepStd * zy;

            const margin = 16;
            let wrapped = false;

            if (p.x < -margin) {
                p.x = this.width + margin;
                wrapped = true;
            } else if (p.x > this.width + margin) {
                p.x = -margin;
                wrapped = true;
            }

            if (p.y < -margin) {
                p.y = this.height + margin;
                wrapped = true;
            } else if (p.y > this.height + margin) {
                p.y = -margin;
                wrapped = true;
            }

            p.trail.push({ x: p.x, y: p.y, wrapped });
            if (p.trail.length > this.config.trailLength) {
                p.trail.shift();
            }
        }

        private computeBoltIntensity(bolt: LightningBolt): number {
            const t = bolt.age / bolt.duration;
            if (t >= 1) {
                return 0;
            }
            const primary = Math.exp(-5.2 * t);
            const restrikeDelta = (bolt.age - bolt.restrikeAt) / (bolt.duration * 0.14);
            const restrike = 0.85 * Math.exp(-restrikeDelta * restrikeDelta);
            const crackle = 0.84 + 0.16 * Math.sin(bolt.age * 95);
            return Math.min(1, (primary + restrike) * crackle * (1 - t * 0.35));
        }

        private strokePolyline(points: readonly Point2D[]): void {
            const first = points[0];
            if (!first || points.length < 2) {
                return;
            }
            const ctx = this.ctx;
            ctx.beginPath();
            ctx.moveTo(first.x, first.y);
            for (let i = 1; i < points.length; i++) {
                const pt = points[i];
                if (pt) {
                    ctx.lineTo(pt.x, pt.y);
                }
            }
            ctx.stroke();
        }

        private renderSheetFlash(): void {
            if (this.sheetFlashIntensity <= 0.004) {
                return;
            }
            const ctx = this.ctx;
            const alpha = this.sheetFlashIntensity;

            ctx.fillStyle = `hsla(${this.sheetFlashHue}, 95%, 56%, ${(alpha * 0.24).toFixed(3)})`;
            ctx.fillRect(0, 0, this.width, this.height);

            for (const bolt of this.bolts) {
                const intensity = this.computeBoltIntensity(bolt);
                if (intensity <= 0.05) {
                    continue;
                }
                const radius = Math.max(this.width, this.height) * 0.48;
                const grad = ctx.createRadialGradient(
                    bolt.flashOrigin.x,
                    bolt.flashOrigin.y,
                    0,
                    bolt.flashOrigin.x,
                    bolt.flashOrigin.y,
                    radius,
                );
                grad.addColorStop(
                    0,
                    `hsla(${bolt.palette.flashHue}, 100%, 72%, ${(intensity * 0.32).toFixed(3)})`,
                );
                grad.addColorStop(
                    0.45,
                    `hsla(${bolt.palette.flashHue - 24}, 100%, 54%, ${(intensity * 0.14).toFixed(3)})`,
                );
                grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
                ctx.fillStyle = grad;
                ctx.fillRect(0, 0, this.width, this.height);
            }
        }

        private renderParticlesAndArcs(): void {
            const ctx = this.ctx;

            for (const p of this.particles) {
                const len = p.trail.length;
                if (len > 1) {
                    ctx.lineCap = 'round';
                    ctx.lineJoin = 'round';
                    ctx.lineWidth = Math.max(0.9, p.radius * 0.42);

                    for (let i = 1; i < len; i++) {
                        const prev = p.trail[i - 1];
                        const curr = p.trail[i];
                        if (!prev || !curr || curr.wrapped) {
                            continue;
                        }
                        const progress = i / len;
                        ctx.strokeStyle = `hsla(${p.hue}, 100%, 66%, ${(p.alpha * 0.42 * progress).toFixed(3)})`;
                        ctx.beginPath();
                        ctx.moveTo(prev.x, prev.y);
                        ctx.lineTo(curr.x, curr.y);
                        ctx.stroke();
                    }
                }

                const haloRadius = p.radius * 4.2;
                const grad = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, haloRadius);
                grad.addColorStop(0, `hsla(${p.hue}, 100%, 74%, ${(p.alpha * 0.55).toFixed(3)})`);
                grad.addColorStop(1, `hsla(${p.hue}, 100%, 55%, 0)`);

                ctx.fillStyle = grad;
                ctx.beginPath();
                ctx.arc(p.x, p.y, haloRadius, 0, Math.PI * 2);
                ctx.fill();

                ctx.fillStyle = `hsla(${p.hue}, 100%, 92%, ${p.alpha.toFixed(3)})`;
                ctx.beginPath();
                ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
                ctx.fill();
            }

            const maxDistSq = this.config.arcDistance * this.config.arcDistance;
            let arcsDrawn = 0;
            ctx.lineCap = 'round';
            ctx.lineJoin = 'round';

            for (let i = 0; i < this.particles.length && arcsDrawn < this.config.maxParticleArcs; i++) {
                const a = this.particles[i];
                if (!a) {
                    continue;
                }
                for (let j = i + 1; j < this.particles.length && arcsDrawn < this.config.maxParticleArcs; j++) {
                    const b = this.particles[j];
                    if (!b) {
                        continue;
                    }
                    const dx = b.x - a.x;
                    const dy = b.y - a.y;
                    const distSq = dx * dx + dy * dy;
                    if (distSq > maxDistSq || distSq < 16) {
                        continue;
                    }

                    const proximity = 1 - Math.sqrt(distSq) / this.config.arcDistance;
                    const arcPath = buildJaggedPath(a, b, 2, 0.22);
                    const avgHue = (a.hue + b.hue) * 0.5;

                    ctx.lineWidth = 3.2 * proximity + 1.0;
                    ctx.strokeStyle = `hsla(${avgHue}, 100%, 62%, ${(proximity * 0.36).toFixed(3)})`;
                    this.strokePolyline(arcPath);

                    ctx.lineWidth = 1.0 * proximity + 0.45;
                    ctx.strokeStyle = `hsla(${avgHue - 18}, 100%, 90%, ${(proximity * 0.85).toFixed(3)})`;
                    this.strokePolyline(arcPath);

                    arcsDrawn++;
                }
            }
        }

        private renderLightningBolts(): void {
            const ctx = this.ctx;
            ctx.lineCap = 'round';
            ctx.lineJoin = 'round';

            for (const bolt of this.bolts) {
                const intensity = this.computeBoltIntensity(bolt);
                if (intensity <= 0.02) {
                    continue;
                }

                for (const seg of bolt.segments) {
                    const alpha = intensity * seg.alphaScale;

                    ctx.lineWidth = seg.width * 7.5;
                    ctx.strokeStyle = `${bolt.palette.corona}${(alpha * 0.18).toFixed(3)})`;
                    this.strokePolyline(seg.points);

                    ctx.lineWidth = seg.width * 3.1;
                    ctx.strokeStyle = `${bolt.palette.plasma}${(alpha * 0.56).toFixed(3)})`;
                    this.strokePolyline(seg.points);

                    ctx.lineWidth = Math.max(0.8, seg.width * 0.95);
                    ctx.strokeStyle = `${bolt.palette.core}${Math.min(1, alpha * 1.15).toFixed(3)})`;
                    this.strokePolyline(seg.points);
                }
            }
        }

        private renderSparks(): void {
            const ctx = this.ctx;
            for (const spark of this.sparks) {
                const remaining = 1 - spark.age / spark.life;
                const radius = spark.radius * (0.4 + 0.6 * remaining);

                ctx.fillStyle = `hsla(${spark.hue}, 100%, 84%, ${(remaining * 0.92).toFixed(3)})`;
                ctx.beginPath();
                ctx.arc(spark.x, spark.y, radius, 0, Math.PI * 2);
                ctx.fill();
            }
        }

        private renderFrame(): void {
            const ctx = this.ctx;
            ctx.clearRect(0, 0, this.width, this.height);

            ctx.save();
            ctx.globalCompositeOperation = 'lighter';

            this.renderSheetFlash();
            this.renderParticlesAndArcs();
            this.renderLightningBolts();
            this.renderSparks();

            ctx.restore();
        }
    }

    function initElectricStormBackground(
        canvasId = 'brownian-canvas',
        config?: Partial<StormConfig>,
    ): ElectricStormBackground | null {
        const element = document.getElementById(canvasId);
        const toggle = document.getElementById('storm-toggle');
        if (!(element instanceof HTMLCanvasElement) || !(toggle instanceof HTMLButtonElement)) {
            return null;
        }
        const context = element.getContext('2d', { alpha: true });
        return context ? new ElectricStormBackground(element, context, toggle, config) : null;
    }

    const scheduleStormInit = (): void => {
        if (typeof window.requestIdleCallback === 'function') {
            window.requestIdleCallback(() => initElectricStormBackground(), { timeout: 500 });
        } else {
            globalThis.setTimeout(() => initElectricStormBackground(), 300);
        }
    };

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', scheduleStormInit, { once: true });
    } else {
        scheduleStormInit();
    }
})();
