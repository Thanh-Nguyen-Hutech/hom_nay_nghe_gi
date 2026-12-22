/**
 * Global Rarity VFX & 60fps Gold Confetti Engine
 * - Fullscreen radial gold shockwave flash on #goldFlashOverlay
 * - 60fps HTML5 Canvas metallic gold confetti + sparkle particle burst on #confettiCanvas
 * - Strictly respects `prefers-reduced-motion: reduce` and halts rAF completely when idle (zero idle CPU)
 */

const GOLD_PALETTE = [
    '#ffd700', // Metallic Gold
    '#fef08a', // Light Champagne
    '#f59e0b', // Rich Amber
    '#fde047', // Bright Gold
    '#fffbeb', // Warm White Glint
    '#fbbf24', // Golden Yellow
    '#ffffff'  // Sparkle White
];

const FLASH_DURATION_MS = 900;

let _rafId = null;
let _flashTimer = null;
let _particles = [];
let _lastFrameTime = 0;
let _resizeBound = false;

function isLiteModeActive() {
    return (
        typeof document !== 'undefined' &&
        document.documentElement.classList.contains('lite-mode')
    );
}

function prefersReducedMotion() {
    return (
        typeof window !== 'undefined' &&
        typeof window.matchMedia === 'function' &&
        window.matchMedia('(prefers-reduced-motion: reduce)').matches
    );
}

function getCanvasAndContext() {
    if (typeof document === 'undefined') return null;
    const canvas = document.getElementById('confettiCanvas');
    if (!canvas || typeof canvas.getContext !== 'function') return null;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;
    return { canvas, ctx };
}

function resizeCanvas(canvas, ctx) {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const width = window.innerWidth;
    const height = window.innerHeight;
    const targetW = Math.max(1, Math.floor(width * dpr));
    const targetH = Math.max(1, Math.floor(height * dpr));

    if (canvas.width !== targetW || canvas.height !== targetH) {
        canvas.width = targetW;
        canvas.height = targetH;
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    return { width, height };
}

function createBurstParticles(width, height) {
    const spawned = [];

    const addParticle = ({ x, y, angle, speed, isSparkle }) => {
        const life = isSparkle ? (1.1 + Math.random() * 0.9) : (1.9 + Math.random() * 1.25);
        spawned.push({
            x,
            y,
            vx: Math.cos(angle) * speed,
            vy: Math.sin(angle) * speed,
            gravity: isSparkle ? (190 + Math.random() * 120) : (320 + Math.random() * 170),
            drag: isSparkle ? 0.96 : 0.982,
            w: isSparkle ? (3 + Math.random() * 3.5) : (6 + Math.random() * 6),
            h: isSparkle ? (3 + Math.random() * 3.5) : (3.5 + Math.random() * 4.5),
            color: GOLD_PALETTE[Math.floor(Math.random() * GOLD_PALETTE.length)],
            rotation: Math.random() * Math.PI * 2,
            rotationSpeed: (Math.random() - 0.5) * 11,
            tilt: Math.random() * Math.PI * 2,
            tiltSpeed: 5 + Math.random() * 7,
            swayPhase: Math.random() * Math.PI * 2,
            swayAmp: isSparkle ? 8 : (22 + Math.random() * 26),
            isSparkle,
            age: 0,
            life
        });
    };

    // 1. Center radial jackpot burst (~60 particles)
    const cx = width * 0.5;
    const cy = height * 0.44;
    for (let i = 0; i < 60; i += 1) {
        const angle = (Math.PI * 2 * i) / 60 + (Math.random() - 0.5) * 0.25;
        const speed = 220 + Math.random() * 540;
        addParticle({
            x: cx + (Math.random() - 0.5) * 28,
            y: cy + (Math.random() - 0.5) * 24,
            angle,
            speed,
            isSparkle: i % 4 === 0
        });
    }

    // 2. Top-left celebratory cannon (~18 particles)
    for (let i = 0; i < 18; i += 1) {
        const angle = (Math.PI * 0.14) + Math.random() * (Math.PI * 0.3);
        const speed = 340 + Math.random() * 460;
        addParticle({
            x: width * 0.06,
            y: height * 0.08,
            angle,
            speed,
            isSparkle: i % 5 === 0
        });
    }

    // 3. Top-right celebratory cannon (~18 particles)
    for (let i = 0; i < 18; i += 1) {
        const angle = (Math.PI * 0.56) + Math.random() * (Math.PI * 0.3);
        const speed = 340 + Math.random() * 460;
        addParticle({
            x: width * 0.94,
            y: height * 0.08,
            angle,
            speed,
            isSparkle: i % 5 === 0
        });
    }

    return spawned;
}

function drawSparkle(ctx, size) {
    const outer = size;
    const inner = size * 0.34;
    ctx.beginPath();
    for (let i = 0; i < 8; i += 1) {
        const r = i % 2 === 0 ? outer : inner;
        const a = (Math.PI * i) / 4;
        const px = Math.cos(a) * r;
        const py = Math.sin(a) * r;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();
}

function handleResize() {
    if (_particles.length === 0) return;
    const pair = getCanvasAndContext();
    if (pair) {
        resizeCanvas(pair.canvas, pair.ctx);
    }
}

function ensureResizeBinding() {
    if (_resizeBound || typeof window === 'undefined') return;
    _resizeBound = true;
    window.addEventListener('resize', handleResize, { passive: true });
}

function stepAnimation(now) {
    const pair = getCanvasAndContext();
    if (!pair) {
        _particles = [];
        _rafId = null;
        return;
    }

    const { canvas, ctx } = pair;
    const width = window.innerWidth;
    const height = window.innerHeight;
    const dt = Math.min(0.05, Math.max(0.001, (now - _lastFrameTime) / 1000));
    _lastFrameTime = now;

    ctx.clearRect(0, 0, width, height);

    const alive = [];
    for (let i = 0; i < _particles.length; i += 1) {
        const p = _particles[i];
        p.age += dt;
        if (p.age >= p.life) continue;

        const dragFactor = Math.pow(p.drag, dt * 60);
        p.vx *= dragFactor;
        p.vy = p.vy * dragFactor + p.gravity * dt;

        p.swayPhase += dt * 4.5;
        p.x += (p.vx + Math.sin(p.swayPhase) * p.swayAmp) * dt;
        p.y += p.vy * dt;

        // Cull once far below viewport
        if (p.y > height + 40) continue;

        p.rotation += p.rotationSpeed * dt;
        p.tilt += p.tiltSpeed * dt;

        const lifeRatio = p.age / p.life;
        const alpha = lifeRatio < 0.72 ? 1 : Math.max(0, 1 - (lifeRatio - 0.72) / 0.28);

        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rotation);
        ctx.fillStyle = p.color;

        if (p.isSparkle) {
            const twinkle = 0.65 + 0.35 * Math.abs(Math.sin(p.tilt));
            ctx.scale(twinkle, twinkle);
            drawSparkle(ctx, p.w);
        } else {
            // 3D ribbon tumble via vertical cosine foreshortening
            const scaleY = Math.max(0.18, Math.abs(Math.cos(p.tilt)));
            ctx.scale(1, scaleY);
            ctx.fillRect(-p.w * 0.5, -p.h * 0.5, p.w, p.h);
        }

        ctx.restore();
        alive.push(p);
    }

    _particles = alive;

    if (_particles.length > 0) {
        _rafId = requestAnimationFrame(stepAnimation);
    } else {
        ctx.clearRect(0, 0, width, height);
        _rafId = null;
    }
}

/**
 * Trigger fullscreen GOLD shockwave radial flash + 60fps metallic gold confetti burst.
 * Automatically skipped when `prefers-reduced-motion: reduce` or Lite Mode is active.
 */
export function triggerGoldReveal() {
    if (prefersReducedMotion() || isLiteModeActive()) return;

    // 1. Trigger radial gold shockwave flash on #goldFlashOverlay
    const overlay = typeof document !== 'undefined' ? document.getElementById('goldFlashOverlay') : null;
    if (overlay) {
        if (_flashTimer !== null) {
            clearTimeout(_flashTimer);
            _flashTimer = null;
        }
        overlay.classList.remove('is-active');
        void overlay.offsetWidth;
        overlay.classList.add('is-active');

        _flashTimer = setTimeout(() => {
            _flashTimer = null;
            overlay.classList.remove('is-active');
        }, FLASH_DURATION_MS);
    }

    // 2. Launch 60fps Canvas gold confetti burst on #confettiCanvas
    const pair = getCanvasAndContext();
    if (!pair) return;

    ensureResizeBinding();
    const { width, height } = resizeCanvas(pair.canvas, pair.ctx);
    const fresh = createBurstParticles(width, height);
    // Cap total active particles if triggered rapidly back-to-back
    _particles = [..._particles.slice(-80), ...fresh];

    if (_rafId === null) {
        _lastFrameTime = performance.now();
        _rafId = requestAnimationFrame(stepAnimation);
    }
}

/**
 * Immediately stop any active VFX animation and clear #confettiCanvas + #goldFlashOverlay.
 */
export function clearVfx() {
    if (_rafId !== null) {
        cancelAnimationFrame(_rafId);
        _rafId = null;
    }
    if (_flashTimer !== null) {
        clearTimeout(_flashTimer);
        _flashTimer = null;
    }
    _particles = [];

    const overlay = typeof document !== 'undefined' ? document.getElementById('goldFlashOverlay') : null;
    overlay?.classList.remove('is-active');

    const pair = getCanvasAndContext();
    if (pair) {
        pair.ctx.clearRect(0, 0, window.innerWidth, window.innerHeight);
    }
}

export default {
    triggerGoldReveal,
    clearVfx
};
