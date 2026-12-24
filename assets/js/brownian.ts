/**
 * High-voltage electric lightning storm and charged Brownian particle simulation.
 *
 * Combines:
 *  1. Charged microscopic plasma particles undergoing 2D Wiener diffusion with
 *     Stokes-Einstein diffusivity scaling: dX_t = sqrt(2 * D(r)) * dW_t.
 *  2. Violent inter-particle dielectric breakdown arcs crackling between nearby
 *     ionised particles.
 *  3. Recursive fractal lightning bolts with jagged midpoint displacement,
 *     multi-layer plasma bloom and smoothly fading lightning.
 *
 * Compiled as a classic browser script so it runs directly on static hosts and
 * local file:// URLs without requiring a bundler.
 *
 * Rebuild command:
 *   npx tsc --noEmit --strict --target es2020 brownian.ts && npx esbuild brownian.ts --minify --target=es2020 --outfile=brownian.js
 */

interface StormConfig {
    /** Charged Brownian particle density per 100,000 square CSS pixels. */
    readonly densityPer100kPx: number;
    /** Minimum number of Brownian plasma particles on desktop viewports. */
    readonly minParticles: number;
    /** Maximum number of Brownian plasma particles on desktop viewports. */
    readonly maxParticles: number;
    /** Minimum number of Brownian plasma particles on compact/mobile viewports. */
    readonly compactMinParticles: number;
    /** Maximum number of Brownian plasma particles on compact/mobile viewports. */
    readonly compactMaxParticles: number;
    /** Base diffusion coefficient D_0 (px^2 / s) for a 1 px particle. */
    readonly baseDiffusivity: number;
    /** Number of recent points kept for each particle trail on desktop viewports. */
    readonly trailLength: number;
    /** Number of recent points kept for each particle trail on compact viewports. */
    readonly compactTrailLength: number;
    /** Warm-up diffusion steps on particle creation (desktop / compact). */
    readonly warmupSteps: number;
    readonly compactWarmupSteps: number;
    /** Maximum distance (CSS px) for violent inter-particle electrical arcing. */
    readonly arcDistance: number;
    /** Hard cap on inter-particle arcs per frame (desktop / compact). */
    readonly maxParticleArcs: number;
    readonly compactMaxParticleArcs: number;
    /** Minimum time (seconds) between major lightning bolts. */
    readonly minBoltInterval: number;
    /** Maximum time (seconds) between major lightning bolts. */
    readonly maxBoltInterval: number;
    /** Maximum concurrent lightning bolts (desktop / compact). */
    readonly maxConcurrentBolts: number;
    readonly compactMaxConcurrentBolts: number;
    /** Bolt fractal subdivision & branching complexity (desktop / compact). */
    readonly boltTrunkGenerations: number;
    readonly compactBoltTrunkGenerations: number;
    readonly boltMinBranches: number;
    readonly boltMaxBranches: number;
    readonly compactBoltMinBranches: number;
    readonly compactBoltMaxBranches: number;
    readonly boltBranchGenerations: number;
    readonly compactBoltBranchGenerations: number;
    readonly boltSubBranchGenerations: number;
    readonly compactBoltSubBranchGenerations: number;
    /** Minimum interval (ms) between rendered frames on compact viewports (~30 FPS). */
    readonly compactFrameIntervalMs: number;
    /** Maximum device pixel ratio for HiDPI rendering on desktop viewports. */
    readonly maxDevicePixelRatio: number;
    /** Maximum integration step (seconds) to avoid jumps after tab pauses. */
    readonly maxDeltaSeconds: number;
}

interface Point2D {
    readonly x: number;
    readonly y: number;
}

interface ElectricPalette {
    readonly corona: string;
    readonly plasma: string;
    readonly core: string;
    readonly hue: number;
}

interface BrownianParticle {
    x: number;
    y: number;
    readonly radius: number;
    readonly haloRadius: number;
    readonly haloDiameter: number;
    readonly alpha: number;
    readonly hue: number;
    readonly roundedHue: number;
    sprite: HTMLCanvasElement;
    readonly diffusivity: number;
    readonly trailWidth: number;
    trailStyles: readonly [string, string, string];
    readonly trailX: Float64Array;
    readonly trailY: Float64Array;
    readonly trailWrapped: Uint8Array;
    trailHead: number;
    trailCount: number;
}

interface BoltSegment {
    readonly points: readonly Point2D[];
    readonly width: number;
    readonly alphaScale: number;
}

interface LightningBolt {
    readonly segments: readonly BoltSegment[];
    readonly paletteIndex: number;
    readonly duration: number;
    age: number;
}

interface DischargeSpark {
    x: number;
    y: number;
    vx: number;
    vy: number;
    readonly radius: number;
    readonly hue: number;
    sprite: HTMLCanvasElement;
    readonly life: number;
    age: number;
}

(() => {
    const SPEED_SETTINGS = [
        { label: 'Paused', key: 'speed.paused', multiplier: 0 },
        { label: 'Slow', key: 'speed.slow', multiplier: 0.35 },
        { label: 'Medium', key: 'speed.medium', multiplier: 1 },
        { label: 'Fast', key: 'speed.fast', multiplier: 2.5 },
        { label: 'Extremely fast', key: 'speed.extreme', multiplier: 6 },
    ] as const;

    // Translated through the site language switcher (i18n.js). Falls back to English.
    const translate = (key: string, fallback: string): string =>
        (window as Window & { siteI18n?: { t(key: string): string } }).siteI18n?.t(key) ?? fallback;

    const ANIMATION_SPEED_STORAGE_KEY = 'homepage-animation-speed';
    const DEFAULT_SPEED_INDEX = 2;

    const DEFAULT_CONFIG: StormConfig = {
        densityPer100kPx: 8.5,
        minParticles: 60,
        maxParticles: 135,
        compactMinParticles: 20,
        compactMaxParticles: 34,
        baseDiffusivity: 1150,
        trailLength: 22,
        compactTrailLength: 10,
        warmupSteps: 10,
        compactWarmupSteps: 4,
        arcDistance: 128,
        maxParticleArcs: 34,
        compactMaxParticleArcs: 10,
        minBoltInterval: 1.4,
        maxBoltInterval: 2.5,
        maxConcurrentBolts: 4,
        compactMaxConcurrentBolts: 2,
        boltTrunkGenerations: 6,
        compactBoltTrunkGenerations: 4,
        boltMinBranches: 3,
        boltMaxBranches: 6,
        compactBoltMinBranches: 1,
        compactBoltMaxBranches: 2,
        boltBranchGenerations: 5,
        compactBoltBranchGenerations: 3,
        boltSubBranchGenerations: 4,
        compactBoltSubBranchGenerations: 0,
        compactFrameIntervalMs: 31,
        maxDevicePixelRatio: 2,
        maxDeltaSeconds: 0.05,
    };

    /** Quantised hue palette range for pre-rendered halo+core sprite caching. */
    const HUE_MIN = 184;
    const HUE_MAX = 324;
    const HUE_BUCKET_COUNT = 12;
    const PARTICLE_SPRITE_LOGICAL = 36;
    const PARTICLE_SPRITE_SCALE = 2;
    const SPARK_SPRITE_SIZE = 16;

    /** Violent high-voltage colour palettes for dark-mode lightning discharges. */
    const BOLT_PALETTES_DARK: readonly ElectricPalette[] = [
        // Ultraviolet plasma -> electric cyan -> white-hot core
        {
            corona: 'rgba(154, 24, 255, ',
            plasma: 'rgba(54, 232, 255, ',
            core: 'rgba(242, 252, 255, ',
            hue: 272,
        },
        // Searing electric magenta -> ultraviolet -> blinding white
        {
            corona: 'rgba(255, 22, 185, ',
            plasma: 'rgba(182, 84, 255, ',
            core: 'rgba(255, 240, 255, ',
            hue: 298,
        },
        // High-voltage cobalt -> neon cyan -> arc white
        {
            corona: 'rgba(20, 92, 255, ',
            plasma: 'rgba(0, 242, 255, ',
            core: 'rgba(235, 255, 255, ',
            hue: 205,
        },
        // Arc violet -> electric blue -> stark white
        {
            corona: 'rgba(116, 16, 255, ',
            plasma: 'rgba(92, 178, 255, ',
            core: 'rgba(246, 250, 255, ',
            hue: 254,
        },
    ];

    /** High-contrast saturated electric palettes rendered natively on light backgrounds. */
    const BOLT_PALETTES_LIGHT: readonly ElectricPalette[] = [
        // Deep ultraviolet -> vivid cyan-teal -> dark electric indigo core
        {
            corona: 'rgba(108, 18, 214, ',
            plasma: 'rgba(8, 130, 184, ',
            core: 'rgba(18, 32, 92, ',
            hue: 272,
        },
        // Deep magenta -> vivid violet -> dark plum core
        {
            corona: 'rgba(188, 14, 132, ',
            plasma: 'rgba(122, 34, 210, ',
            core: 'rgba(64, 12, 78, ',
            hue: 298,
        },
        // Deep cobalt -> rich cyan-blue -> midnight navy core
        {
            corona: 'rgba(16, 64, 204, ',
            plasma: 'rgba(0, 128, 178, ',
            core: 'rgba(10, 38, 112, ',
            hue: 205,
        },
        // Deep indigo -> royal blue -> dark slate-indigo core
        {
            corona: 'rgba(82, 16, 198, ',
            plasma: 'rgba(42, 108, 214, ',
            core: 'rgba(16, 26, 84, ',
            hue: 254,
        },
    ];

    const darkParticleSprites: (HTMLCanvasElement | undefined)[] = new Array(HUE_BUCKET_COUNT);
    const lightParticleSprites: (HTMLCanvasElement | undefined)[] = new Array(HUE_BUCKET_COUNT);
    const darkSparkSprites: (HTMLCanvasElement | undefined)[] = new Array(HUE_BUCKET_COUNT);
    const lightSparkSprites: (HTMLCanvasElement | undefined)[] = new Array(HUE_BUCKET_COUNT);

    function isDocumentLightTheme(): boolean {
        return document.documentElement.dataset.theme === 'light';
    }

    function clampHueBucket(hue: number): number {
        const clamped = Math.min(HUE_MAX, Math.max(HUE_MIN, hue));
        const normalized = (clamped - HUE_MIN) / (HUE_MAX - HUE_MIN);
        return Math.min(HUE_BUCKET_COUNT - 1, Math.round(normalized * (HUE_BUCKET_COUNT - 1)));
    }

    function bucketToHue(bucket: number): number {
        return Math.round(HUE_MIN + (bucket / (HUE_BUCKET_COUNT - 1)) * (HUE_MAX - HUE_MIN));
    }

    function getParticleSprite(hue: number, lightTheme: boolean): HTMLCanvasElement {
        const bucket = clampHueBucket(hue);
        const cache = lightTheme ? lightParticleSprites : darkParticleSprites;
        const cached = cache[bucket];
        if (cached) {
            return cached;
        }

        const pxSize = PARTICLE_SPRITE_LOGICAL * PARTICLE_SPRITE_SCALE;
        const sprite = document.createElement('canvas');
        sprite.width = pxSize;
        sprite.height = pxSize;
        const sctx = sprite.getContext('2d');
        if (sctx) {
            const center = pxSize * 0.5;
            const bucketHue = bucketToHue(bucket);
            const grad = sctx.createRadialGradient(center, center, 0, center, center, center);
            if (lightTheme) {
                grad.addColorStop(0, `hsla(${bucketHue}, 95%, 42%, 0.48)`);
                grad.addColorStop(1, `hsla(${bucketHue}, 90%, 38%, 0)`);
            } else {
                grad.addColorStop(0, `hsla(${bucketHue}, 100%, 74%, 0.55)`);
                grad.addColorStop(1, `hsla(${bucketHue}, 100%, 55%, 0)`);
            }
            sctx.fillStyle = grad;
            sctx.beginPath();
            sctx.arc(center, center, center, 0, Math.PI * 2);
            sctx.fill();

            sctx.fillStyle = lightTheme
                ? `hsla(${bucketHue}, 95%, 28%, 0.95)`
                : `hsla(${bucketHue}, 100%, 92%, 1)`;
            sctx.beginPath();
            sctx.arc(center, center, center / 4.2, 0, Math.PI * 2);
            sctx.fill();
        }

        cache[bucket] = sprite;
        return sprite;
    }

    function getSparkSprite(hue: number, lightTheme: boolean): HTMLCanvasElement {
        const bucket = clampHueBucket(hue);
        const cache = lightTheme ? lightSparkSprites : darkSparkSprites;
        const cached = cache[bucket];
        if (cached) {
            return cached;
        }

        const sprite = document.createElement('canvas');
        sprite.width = SPARK_SPRITE_SIZE;
        sprite.height = SPARK_SPRITE_SIZE;
        const sctx = sprite.getContext('2d');
        if (sctx) {
            const center = SPARK_SPRITE_SIZE * 0.5;
            const bucketHue = bucketToHue(bucket);
            sctx.fillStyle = lightTheme
                ? `hsla(${bucketHue}, 95%, 36%, 0.95)`
                : `hsla(${bucketHue}, 100%, 84%, 1)`;
            sctx.beginPath();
            sctx.arc(center, center, center - 1, 0, Math.PI * 2);
            sctx.fill();
        }

        cache[bucket] = sprite;
        return sprite;
    }

    function buildTrailStyles(
        roundedHue: number,
        alpha: number,
        lightTheme: boolean,
    ): readonly [string, string, string] {
        if (lightTheme) {
            return [
                `hsla(${roundedHue}, 92%, 38%, ${(alpha * 0.16).toFixed(3)})`,
                `hsla(${roundedHue}, 92%, 38%, ${(alpha * 0.30).toFixed(3)})`,
                `hsla(${roundedHue}, 92%, 38%, ${(alpha * 0.46).toFixed(3)})`,
            ];
        }
        return [
            `hsla(${roundedHue}, 100%, 66%, ${(alpha * 0.14).toFixed(3)})`,
            `hsla(${roundedHue}, 100%, 66%, ${(alpha * 0.28).toFixed(3)})`,
            `hsla(${roundedHue}, 100%, 66%, ${(alpha * 0.42).toFixed(3)})`,
        ];
    }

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

    /** Reads the site-wide animation speed preference, tolerating denied storage. */
    function storedSpeedIndex(input: HTMLInputElement | null): number {
        try {
            const saved = window.localStorage.getItem(ANIMATION_SPEED_STORAGE_KEY);
            if (saved !== null) {
                const parsed = Number(saved);
                if (Number.isInteger(parsed) && parsed >= 0 && parsed < SPEED_SETTINGS.length) {
                    return parsed;
                }
            }
        } catch {
            // Storage can be unavailable in private or restricted browsing modes.
        }

        const fallback = input ? Number(input.defaultValue) : DEFAULT_SPEED_INDEX;
        return Number.isInteger(fallback) && fallback >= 0 && fallback < SPEED_SETTINGS.length
            ? fallback
            : DEFAULT_SPEED_INDEX;
    }

    /** Persists the animation speed without breaking pages where storage is denied. */
    function persistSpeedIndex(index: number): void {
        try {
            window.localStorage.setItem(ANIMATION_SPEED_STORAGE_KEY, String(index));
        } catch {
            // Keep the selected speed for the current page.
        }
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
        private readonly reducedMotionQuery: MediaQueryList;
        private readonly speedInput: HTMLInputElement | null;
        private readonly speedValue: HTMLElement | null;
        private speedIndex: number;

        private particles: BrownianParticle[] = [];
        private bolts: LightningBolt[] = [];
        private sparks: DischargeSpark[] = [];
        private readonly arcScratchX = new Float64Array(5);
        private readonly arcScratchY = new Float64Array(5);
        private width = 0;
        private height = 0;
        private isCompact = false;
        private isLightTheme: boolean;
        private targetParticleCount = 0;
        private activeTrailLength: number;
        private activeWarmupSteps: number;
        private activeMaxParticleArcs: number;
        private activeMaxConcurrentBolts: number;
        private rafId: number | null = null;
        private lastTimestamp: number | null = null;
        private resizeTimer: number | null = null;
        private staticFillTimer: number | null = null;
        private nextBoltCountdown = 1.4;
        private isDestroyed = false;
        private readonly themeObserver: MutationObserver;

        public constructor(
            canvas: HTMLCanvasElement,
            context: CanvasRenderingContext2D,
            speedInput: HTMLInputElement | null,
            speedValue: HTMLElement | null,
            partialConfig: Partial<StormConfig> = {},
        ) {
            this.canvas = canvas;
            this.ctx = context;
            this.speedInput = speedInput;
            this.speedValue = speedValue;
            this.speedIndex = storedSpeedIndex(speedInput);
            this.config = { ...DEFAULT_CONFIG, ...partialConfig };
            this.isLightTheme = isDocumentLightTheme();
            this.activeTrailLength = this.config.trailLength;
            this.activeWarmupSteps = this.config.warmupSteps;
            this.activeMaxParticleArcs = this.config.maxParticleArcs;
            this.activeMaxConcurrentBolts = this.config.maxConcurrentBolts;
            this.reducedMotionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
            this.themeObserver = new MutationObserver(this.onThemeMutate);

            this.handleResize(true);
            this.spawnStaticStormSnapshot();
            this.renderFrame();
            this.bindEvents();
            this.syncPlayback();
            if (this.rafId === null && this.particles.length < this.targetParticleCount) {
                this.scheduleStaticParticleTopUp();
            }
        }

        private start(): void {
            if (this.isDestroyed || this.rafId !== null) {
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
            if (this.staticFillTimer !== null) {
                window.clearTimeout(this.staticFillTimer);
                this.staticFillTimer = null;
            }

            this.themeObserver.disconnect();
            window.removeEventListener('resize', this.onWindowResize);
            document.removeEventListener('visibilitychange', this.syncPlayback);
            if (typeof this.reducedMotionQuery.removeEventListener === 'function') {
                this.reducedMotionQuery.removeEventListener('change', this.syncPlayback);
            } else {
                this.reducedMotionQuery.removeListener(this.syncPlayback);
            }
            document.removeEventListener('sitelanguagechange', this.syncPlayback);
            this.speedInput?.removeEventListener('input', this.onSpeedChange);
            if (this.speedInput) {
                this.speedInput.disabled = true;
            }
        }

        private bindEvents(): void {
            this.themeObserver.observe(document.documentElement, {
                attributes: true,
                attributeFilter: ['data-theme'],
            });
            window.addEventListener('resize', this.onWindowResize, { passive: true });
            document.addEventListener('visibilitychange', this.syncPlayback);
            // Safari before 14 only supports the deprecated addListener API.
            if (typeof this.reducedMotionQuery.addEventListener === 'function') {
                this.reducedMotionQuery.addEventListener('change', this.syncPlayback);
            } else {
                this.reducedMotionQuery.addListener(this.syncPlayback);
            }
            document.addEventListener('sitelanguagechange', this.syncPlayback);
            this.speedInput?.addEventListener('input', this.onSpeedChange);
        }

        private readonly onThemeMutate = (): void => {
            const nextLight = isDocumentLightTheme();
            if (nextLight === this.isLightTheme) {
                return;
            }
            this.isLightTheme = nextLight;
            for (const p of this.particles) {
                p.sprite = getParticleSprite(p.hue, nextLight);
                p.trailStyles = buildTrailStyles(p.roundedHue, p.alpha, nextLight);
            }
            for (const s of this.sparks) {
                s.sprite = getSparkSprite(s.hue, nextLight);
            }
            if (this.rafId === null) {
                this.renderFrame();
            }
        };

        private readonly onWindowResize = (): void => {
            if (this.resizeTimer !== null) {
                window.clearTimeout(this.resizeTimer);
            }
            this.resizeTimer = window.setTimeout(() => {
                this.resizeTimer = null;
                this.handleResize(false);
                if (this.rafId === null) {
                    this.renderFrame();
                }
            }, 120);
        };

        private readonly onSpeedChange = (): void => {
            if (!this.speedInput) {
                return;
            }
            const nextIndex = this.speedInput.valueAsNumber;
            if (!Number.isInteger(nextIndex) || nextIndex < 0 || nextIndex >= SPEED_SETTINGS.length) {
                return;
            }
            this.speedIndex = nextIndex;
            persistSpeedIndex(nextIndex);
            this.syncPlayback();
        };

        private readonly syncPlayback = (): void => {
            const reducedMotion = this.reducedMotionQuery.matches;
            const setting = SPEED_SETTINGS[this.speedIndex] ?? SPEED_SETTINGS[DEFAULT_SPEED_INDEX];
            const label = reducedMotion
                ? translate('speed.reduced', 'Paused (reduced motion)')
                : translate(setting.key, setting.label);
            if (this.speedInput) {
                this.speedInput.disabled = reducedMotion;
                this.speedInput.value = String(reducedMotion ? 0 : this.speedIndex);
                this.speedInput.setAttribute('aria-valuetext', label);
            }
            if (this.speedValue) {
                this.speedValue.textContent = label;
            }

            if (document.hidden || reducedMotion || setting.multiplier === 0) {
                this.stop();
            } else {
                this.start();
            }
        };

        private handleResize(isInitial = false): void {
            this.width = this.canvas.clientWidth;
            this.height = this.canvas.clientHeight;
            this.isCompact = this.width <= 640 || Math.min(this.width, this.height) < 600;

            // Cap compact/mobile DPR at 1 to keep background canvas commits fast on throttled CPUs.
            const dpr = this.isCompact
                ? 1
                : Math.min(window.devicePixelRatio || 1, this.config.maxDevicePixelRatio);

            this.activeTrailLength = this.isCompact
                ? this.config.compactTrailLength
                : this.config.trailLength;
            this.activeWarmupSteps = this.isCompact
                ? this.config.compactWarmupSteps
                : this.config.warmupSteps;
            this.activeMaxParticleArcs = this.isCompact
                ? this.config.compactMaxParticleArcs
                : this.config.maxParticleArcs;
            this.activeMaxConcurrentBolts = this.isCompact
                ? this.config.compactMaxConcurrentBolts
                : this.config.maxConcurrentBolts;

            this.canvas.width = Math.max(1, Math.floor(this.width * dpr));
            this.canvas.height = Math.max(1, Math.floor(this.height * dpr));
            this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

            this.targetParticleCount = this.computeTargetParticleCount();
            const initialLimit = isInitial
                ? Math.min(this.targetParticleCount, this.isCompact ? 6 : 18)
                : this.targetParticleCount;
            this.syncParticleCount(initialLimit);
        }

        private scheduleStaticParticleTopUp(): void {
            if (this.isDestroyed || this.staticFillTimer !== null ||
                this.particles.length >= this.targetParticleCount) {
                return;
            }
            this.staticFillTimer = window.setTimeout(() => {
                this.staticFillTimer = null;
                if (this.isDestroyed) {
                    return;
                }
                const batch = this.isCompact ? 4 : 8;
                const nextLimit = Math.min(this.targetParticleCount, this.particles.length + batch);
                this.syncParticleCount(nextLimit);
                if (this.rafId === null) {
                    this.renderFrame();
                }
                if (this.particles.length < this.targetParticleCount && this.rafId === null) {
                    this.scheduleStaticParticleTopUp();
                }
            }, 24);
        }

        private computeTargetParticleCount(): number {
            const area = this.width * this.height;
            const scaled = Math.round((area / 100_000) * this.config.densityPer100kPx);
            const minP = this.isCompact ? this.config.compactMinParticles : this.config.minParticles;
            const maxP = this.isCompact ? this.config.compactMaxParticles : this.config.maxParticles;
            return Math.min(maxP, Math.max(minP, scaled));
        }

        private syncParticleCount(targetCount: number): void {
            for (const p of this.particles) {
                if (p.x > this.width || p.y > this.height) {
                    p.x = Math.random() * this.width;
                    p.y = Math.random() * this.height;
                    p.trailHead = 0;
                    p.trailCount = 1;
                    p.trailX[0] = p.x;
                    p.trailY[0] = p.y;
                    p.trailWrapped[0] = 0;
                } else if (p.trailCount > this.activeTrailLength) {
                    p.trailCount = this.activeTrailLength;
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
            const haloRadius = radius * 4.2;
            const diffusivity = this.config.baseDiffusivity / radius;
            const x = Math.random() * this.width;
            const y = Math.random() * this.height;
            const alpha = 0.55 + Math.random() * 0.4;
            const hue = pickElectricHue();
            const capacity = Math.max(this.config.trailLength, this.config.compactTrailLength);
            const trailX = new Float64Array(capacity);
            const trailY = new Float64Array(capacity);
            const trailWrapped = new Uint8Array(capacity);
            trailX[0] = x;
            trailY[0] = y;

            const roundedHue = Math.round(hue);
            const particle: BrownianParticle = {
                x,
                y,
                radius,
                haloRadius,
                haloDiameter: haloRadius * 2,
                alpha,
                hue,
                roundedHue,
                sprite: getParticleSprite(hue, this.isLightTheme),
                diffusivity,
                trailWidth: Math.max(0.9, radius * 0.42),
                trailStyles: buildTrailStyles(roundedHue, alpha, this.isLightTheme),
                trailX,
                trailY,
                trailWrapped,
                trailHead: 0,
                trailCount: 1,
            };

            const warmupDt = 1 / 60;
            for (let i = 0; i < this.activeWarmupSteps; i++) {
                this.advanceParticle(particle, warmupDt);
            }

            return particle;
        }

        private spawnStaticStormSnapshot(): void {
            this.bolts = [];
            this.sparks = [];
            const leftBolt = this.createBolt(this.width * 0.12, 0, this.width * 0.06, this.height * 0.82);
            leftBolt.age = leftBolt.duration * 0.25;
            this.bolts.push(leftBolt);
            if (!this.isCompact) {
                const rightBolt = this.createBolt(this.width * 0.88, 0, this.width * 0.94, this.height * 0.86);
                rightBolt.age = rightBolt.duration * 0.35;
                this.bolts.push(rightBolt);
            }
        }

        private createBolt(startX: number, startY: number, endX: number, endY: number): LightningBolt {
            const paletteIndex = Math.floor(Math.random() * BOLT_PALETTES_DARK.length);
            const trunkGens = this.isCompact
                ? this.config.compactBoltTrunkGenerations
                : this.config.boltTrunkGenerations;
            const branchGens = this.isCompact
                ? this.config.compactBoltBranchGenerations
                : this.config.boltBranchGenerations;
            const subBranchGens = this.isCompact
                ? this.config.compactBoltSubBranchGenerations
                : this.config.boltSubBranchGenerations;
            const minBranches = this.isCompact
                ? this.config.compactBoltMinBranches
                : this.config.boltMinBranches;
            const maxBranches = this.isCompact
                ? this.config.compactBoltMaxBranches
                : this.config.boltMaxBranches;

            const trunk = buildJaggedPath(
                { x: startX, y: startY },
                { x: endX, y: endY },
                trunkGens,
                0.24,
            );

            const segments: BoltSegment[] = [
                {
                    points: trunk,
                    width: randomRange(2.2, 3.6),
                    alphaScale: 1.0,
                },
            ];

            const branchCount = Math.floor(randomRange(minBranches, maxBranches + 1));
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
                const branchPoints = buildJaggedPath(origin, branchEnd, branchGens, 0.26);
                segments.push({
                    points: branchPoints,
                    width: randomRange(1.0, 1.8),
                    alphaScale: 0.82,
                });

                if (subBranchGens > 0 && Math.random() < 0.55 && branchPoints.length > 6) {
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
                            points: buildJaggedPath(subOrigin, subEnd, subBranchGens, 0.28),
                            width: 0.8,
                            alphaScale: 0.62,
                        });
                    }
                }
            }

            return {
                segments,
                paletteIndex,
                duration: randomRange(0.75, 1.15),
                age: 0,
            };
        }

        private spawnLightningBolt(): void {
            if (this.bolts.length >= this.activeMaxConcurrentBolts) {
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

            const trunk = bolt.segments[0];
            if (trunk) {
                const palette = BOLT_PALETTES_DARK[bolt.paletteIndex] ?? BOLT_PALETTES_DARK[0]!;
                const sparkCap = this.isCompact ? 32 : 140;
                const minSparks = this.isCompact ? 5 : 10;
                const maxSparks = this.isCompact ? 10 : 20;
                const sparkCount = Math.min(
                    sparkCap - this.sparks.length,
                    Math.floor(randomRange(minSparks, maxSparks)),
                );
                for (let s = 0; s < sparkCount; s++) {
                    const pt = trunk.points[Math.floor(Math.random() * trunk.points.length)];
                    if (!pt) {
                        continue;
                    }
                    const angle = Math.random() * Math.PI * 2;
                    const speed = randomRange(45, 220);
                    const hue = palette.hue + randomRange(-22, 22);
                    this.sparks.push({
                        x: pt.x,
                        y: pt.y,
                        vx: Math.cos(angle) * speed,
                        vy: Math.sin(angle) * speed,
                        radius: randomRange(1.0, 2.4),
                        hue,
                        sprite: getSparkSprite(hue, this.isLightTheme),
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

            if (this.isCompact && this.lastTimestamp !== null &&
                timestamp - this.lastTimestamp < this.config.compactFrameIntervalMs) {
                this.rafId = window.requestAnimationFrame(this.tick);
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

        private stepSimulation(elapsed: number): void {
            if (this.particles.length < this.targetParticleCount) {
                const batch = this.isCompact ? 3 : 8;
                const limit = Math.min(this.targetParticleCount, this.particles.length + batch);
                while (this.particles.length < limit) {
                    this.particles.push(this.createParticle());
                }
            }

            const speed = (SPEED_SETTINGS[this.speedIndex] ?? SPEED_SETTINGS[2]).multiplier;
            const particleDelta = elapsed * speed;
            for (const p of this.particles) {
                this.advanceParticle(p, particleDelta);
            }

            // Keep lightning and sparks at their original pace or slower.
            const dt = elapsed * Math.min(speed, 1);
            this.nextBoltCountdown -= dt;
            if (this.nextBoltCountdown <= 0) {
                this.spawnLightningBolt();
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

            const drag = Math.exp(-3.4 * dt);
            const sparkJitter = Math.sqrt(1800 * dt);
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
                spark.x += spark.vx * dt + sparkJitter * zx;
                spark.y += spark.vy * dt + sparkJitter * zy;
            }
        }

        private advanceParticle(p: BrownianParticle, dt: number): void {
            const [zx, zy] = sampleStandardNormalPair();
            const stepStd = Math.sqrt(2 * p.diffusivity * dt);

            p.x += stepStd * zx;
            p.y += stepStd * zy;

            const margin = 16;
            let wrapped = 0;

            if (p.x < -margin) {
                p.x = this.width + margin;
                wrapped = 1;
            } else if (p.x > this.width + margin) {
                p.x = -margin;
                wrapped = 1;
            }

            if (p.y < -margin) {
                p.y = this.height + margin;
                wrapped = 1;
            } else if (p.y > this.height + margin) {
                p.y = -margin;
                wrapped = 1;
            }

            const capacity = p.trailX.length;
            const nextHead = (p.trailHead + 1) % capacity;
            p.trailHead = nextHead;
            p.trailX[nextHead] = p.x;
            p.trailY[nextHead] = p.y;
            p.trailWrapped[nextHead] = wrapped;
            if (p.trailCount < this.activeTrailLength) {
                p.trailCount++;
            }
        }

        private computeBoltIntensity(bolt: LightningBolt): number {
            const t = bolt.age / bolt.duration;
            if (t >= 1) {
                return 0;
            }
            return 0.65 * Math.sin(Math.PI * t);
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

        /**
         * Fills the 5-point scratch polyline for a 2-generation jagged arc without
         * allocating intermediate Point2D objects or arrays each frame.
         */
        private populateTwoGenArc(ax: number, ay: number, bx: number, by: number): void {
            const dx = bx - ax;
            const dy = by - ay;
            const len = Math.hypot(dx, dy) || 1;
            const nx = -dy / len;
            const ny = dx / len;
            const offset1 = (Math.random() - 0.5) * 2 * len * 0.22;
            const mx = (ax + bx) * 0.5 + nx * offset1;
            const my = (ay + by) * 0.5 + ny * offset1;

            const d1x = mx - ax;
            const d1y = my - ay;
            const len1 = Math.hypot(d1x, d1y) || 1;
            const off2a = (Math.random() - 0.5) * 2 * len * 0.1188;
            const p1x = (ax + mx) * 0.5 + (-d1y / len1) * off2a;
            const p1y = (ay + my) * 0.5 + (d1x / len1) * off2a;

            const d2x = bx - mx;
            const d2y = by - my;
            const len2 = Math.hypot(d2x, d2y) || 1;
            const off2b = (Math.random() - 0.5) * 2 * len * 0.1188;
            const p3x = (mx + bx) * 0.5 + (-d2y / len2) * off2b;
            const p3y = (my + by) * 0.5 + (d2x / len2) * off2b;

            this.arcScratchX[0] = ax;
            this.arcScratchY[0] = ay;
            this.arcScratchX[1] = p1x;
            this.arcScratchY[1] = p1y;
            this.arcScratchX[2] = mx;
            this.arcScratchY[2] = my;
            this.arcScratchX[3] = p3x;
            this.arcScratchY[3] = p3y;
            this.arcScratchX[4] = bx;
            this.arcScratchY[4] = by;
        }

        private strokeArcScratch(): void {
            const ctx = this.ctx;
            const xs = this.arcScratchX;
            const ys = this.arcScratchY;
            ctx.beginPath();
            ctx.moveTo(xs[0]!, ys[0]!);
            ctx.lineTo(xs[1]!, ys[1]!);
            ctx.lineTo(xs[2]!, ys[2]!);
            ctx.lineTo(xs[3]!, ys[3]!);
            ctx.lineTo(xs[4]!, ys[4]!);
            ctx.stroke();
        }

        private renderParticleTrail(p: BrownianParticle): void {
            const count = p.trailCount;
            if (count <= 1) {
                return;
            }
            const ctx = this.ctx;
            const capacity = p.trailX.length;
            const oldestIdx = (p.trailHead - count + 1 + capacity) % capacity;

            ctx.lineWidth = p.trailWidth;
            const segCount = count - 1;
            const b1 = Math.max(1, Math.floor(segCount / 3));
            const b2 = Math.max(b1 + 1, Math.floor((segCount * 2) / 3));
            const bounds: readonly [number, number, number] = [b1, b2, segCount];

            let startSeg = 0;
            for (let pass = 0; pass < 3; pass++) {
                const endSeg = bounds[pass]!;
                if (startSeg >= endSeg) {
                    continue;
                }
                ctx.strokeStyle = p.trailStyles[pass]!;
                ctx.beginPath();
                let penDown = false;
                for (let s = startSeg; s < endSeg; s++) {
                    const i0 = (oldestIdx + s) % capacity;
                    const i1 = (oldestIdx + s + 1) % capacity;
                    if (p.trailWrapped[i1]) {
                        penDown = false;
                        continue;
                    }
                    if (!penDown) {
                        ctx.moveTo(p.trailX[i0]!, p.trailY[i0]!);
                        penDown = true;
                    }
                    ctx.lineTo(p.trailX[i1]!, p.trailY[i1]!);
                }
                ctx.stroke();
                startSeg = endSeg;
            }
        }

        private renderParticlesAndArcs(): void {
            const ctx = this.ctx;
            ctx.lineCap = 'round';
            ctx.lineJoin = 'round';

            for (const p of this.particles) {
                this.renderParticleTrail(p);
            }

            for (const p of this.particles) {
                ctx.globalAlpha = p.alpha;
                ctx.drawImage(
                    p.sprite,
                    p.x - p.haloRadius,
                    p.y - p.haloRadius,
                    p.haloDiameter,
                    p.haloDiameter,
                );
            }
            ctx.globalAlpha = 1;

            const arcDist = this.config.arcDistance;
            const maxDistSq = arcDist * arcDist;
            let arcsDrawn = 0;

            for (let i = 0; i < this.particles.length && arcsDrawn < this.activeMaxParticleArcs; i++) {
                const a = this.particles[i];
                if (!a) {
                    continue;
                }
                for (let j = i + 1; j < this.particles.length && arcsDrawn < this.activeMaxParticleArcs; j++) {
                    const b = this.particles[j];
                    if (!b) {
                        continue;
                    }
                    const dx = b.x - a.x;
                    if (dx > arcDist || dx < -arcDist) {
                        continue;
                    }
                    const dy = b.y - a.y;
                    if (dy > arcDist || dy < -arcDist) {
                        continue;
                    }
                    const distSq = dx * dx + dy * dy;
                    if (distSq > maxDistSq || distSq < 16) {
                        continue;
                    }

                    const proximity = 1 - Math.sqrt(distSq) / arcDist;
                    this.populateTwoGenArc(a.x, a.y, b.x, b.y);
                    const avgHue = Math.round((a.hue + b.hue) * 0.5);

                    ctx.lineWidth = 3.2 * proximity + 1.0;
                    ctx.strokeStyle = this.isLightTheme
                        ? `hsla(${avgHue}, 92%, 44%, ${(proximity * 0.32).toFixed(3)})`
                        : `hsla(${avgHue}, 100%, 62%, ${(proximity * 0.36).toFixed(3)})`;
                    this.strokeArcScratch();

                    ctx.lineWidth = 1.0 * proximity + 0.45;
                    ctx.strokeStyle = this.isLightTheme
                        ? `hsla(${avgHue - 18}, 95%, 28%, ${(proximity * 0.82).toFixed(3)})`
                        : `hsla(${avgHue - 18}, 100%, 90%, ${(proximity * 0.85).toFixed(3)})`;
                    this.strokeArcScratch();

                    arcsDrawn++;
                }
            }
        }

        private renderLightningBolts(): void {
            const ctx = this.ctx;
            ctx.lineCap = 'round';
            ctx.lineJoin = 'round';
            const palettes = this.isLightTheme ? BOLT_PALETTES_LIGHT : BOLT_PALETTES_DARK;

            for (const bolt of this.bolts) {
                const intensity = this.computeBoltIntensity(bolt);
                if (intensity <= 0.02) {
                    continue;
                }
                const palette = palettes[bolt.paletteIndex] ?? palettes[0]!;

                for (const seg of bolt.segments) {
                    const alpha = intensity * seg.alphaScale;

                    ctx.lineWidth = seg.width * 7.5;
                    ctx.strokeStyle = `${palette.corona}${(alpha * 0.18).toFixed(3)})`;
                    this.strokePolyline(seg.points);

                    ctx.lineWidth = seg.width * 3.1;
                    ctx.strokeStyle = `${palette.plasma}${(alpha * 0.56).toFixed(3)})`;
                    this.strokePolyline(seg.points);

                    ctx.lineWidth = Math.max(0.8, seg.width * 0.95);
                    ctx.strokeStyle = `${palette.core}${Math.min(1, alpha * 1.15).toFixed(3)})`;
                    this.strokePolyline(seg.points);
                }
            }
        }

        private renderSparks(): void {
            const ctx = this.ctx;
            for (const spark of this.sparks) {
                const remaining = 1 - spark.age / spark.life;
                const radius = spark.radius * (0.4 + 0.6 * remaining);
                const diameter = radius * 2;
                ctx.globalAlpha = remaining * 0.92;
                ctx.drawImage(spark.sprite, spark.x - radius, spark.y - radius, diameter, diameter);
            }
            ctx.globalAlpha = 1;
        }

        private renderFrame(): void {
            const ctx = this.ctx;
            ctx.clearRect(0, 0, this.width, this.height);

            ctx.save();
            ctx.globalCompositeOperation = this.isLightTheme ? 'source-over' : 'lighter';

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
        if (!(element instanceof HTMLCanvasElement)) {
            return null;
        }

        // The speed control only exists on the homepage. Every other page still
        // gets the background, using the saved preference or the default speed.
        const speedControl = document.getElementById('animation-speed');
        const speedInput = document.getElementById('animation-speed-slider');
        const speedValue = document.getElementById('animation-speed-value');
        const context = element.getContext('2d', { alpha: true });
        if (!context) {
            // No canvas means no animation: disable the slider and reveal the control.
            if (speedInput instanceof HTMLInputElement) {
                speedInput.disabled = true;
            }
            speedControl?.classList.remove('is-pending');
            return null;
        }

        const background = new ElectricStormBackground(
            element,
            context,
            speedInput instanceof HTMLInputElement ? speedInput : null,
            speedValue instanceof HTMLElement ? speedValue : null,
            config,
        );
        speedControl?.classList.remove('is-pending');
        return background;
    }

    const scheduleStormInit = (): void => {
        const startInit = (): void => {
            if (typeof window.requestIdleCallback === 'function') {
                window.requestIdleCallback(() => initElectricStormBackground(), { timeout: 1000 });
            } else {
                globalThis.setTimeout(() => initElectricStormBackground(), 150);
            }
        };
        globalThis.setTimeout(startInit, 120);
    };

    if (document.readyState === 'complete') {
        scheduleStormInit();
    } else {
        window.addEventListener('load', scheduleStormInit, { once: true });
    }
})();
