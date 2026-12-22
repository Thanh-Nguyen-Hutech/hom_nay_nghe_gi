/**
 * Case Opening Reel Controller (#reel)
 * - Synchronized tab re-rendering with instant transform/transition reset (P0 fix)
 * - Smooth CS:GO cubic-bezier spin animation with zero pre-spin freeze
 * - requestAnimationFrame center-pointer crossing detector for synced tick SFX
 * - Skip-to-winner support & responsive resize realignment
 */

import { storageService } from './services/storageService.js';
import { bindThumbnail, getDisplayGroup, getRarityClass } from './utils.js';

const SPIN_DURATION_MS = 5200;
const LITE_MODE_DURATION_MS = 2400;
const REDUCED_MOTION_DURATION_MS = 250;
const BEZIER_P1X = 0.08;
const BEZIER_P1Y = 0.92;
const BEZIER_P2X = 0.14;
const BEZIER_P2Y = 1.0;
const SPIN_EASING = `cubic-bezier(${BEZIER_P1X}, ${BEZIER_P1Y}, ${BEZIER_P2X}, ${BEZIER_P2Y})`;
const DECEL_START_RATIO = 0.68; // Final ~32% switches rail sheen & glow to high-tension gold
const TRACK_LENGTH = 60;
const WINNER_INDEX = 45;
const IDLE_CARD_COUNT = 14;

/**
 * Pure JS cubic-bezier solver matching CSS `cubic-bezier(0.08, 0.92, 0.14, 1)`
 * for zero-layout-thrash 60fps card-crossing detection inside requestAnimationFrame.
 */
const _cx = 3 * BEZIER_P1X;
const _bx = 3 * (BEZIER_P2X - BEZIER_P1X) - _cx;
const _ax = 1 - _cx - _bx;
const _cy = 3 * BEZIER_P1Y;
const _by = 3 * (BEZIER_P2Y - BEZIER_P1Y) - _cy;
const _ay = 1 - _cy - _by;

function sampleCurveX(u) {
    return ((_ax * u + _bx) * u + _cx) * u;
}

function sampleCurveY(u) {
    return ((_ay * u + _by) * u + _cy) * u;
}

function sampleCurveDerivativeX(u) {
    return (3 * _ax * u + 2 * _bx) * u + _cx;
}

function evaluateSpinEasing(t) {
    if (t <= 0) return 0;
    if (t >= 1) return 1;

    // Fast Newton-Raphson solve for parameter u where B_x(u) = t
    let u = t;
    for (let i = 0; i < 6; i += 1) {
        const err = sampleCurveX(u) - t;
        if (Math.abs(err) < 1e-6) {
            return sampleCurveY(u);
        }
        const d = sampleCurveDerivativeX(u);
        if (Math.abs(d) < 1e-6) break;
        u -= err / d;
        if (u < 0 || u > 1) break;
    }

    // Guaranteed-convergence bisection fallback
    let lo = 0;
    let hi = 1;
    u = t;
    for (let i = 0; i < 14; i += 1) {
        const x = sampleCurveX(u);
        if (Math.abs(x - t) < 1e-6) break;
        if (x < t) lo = u;
        else hi = u;
        u = (lo + hi) * 0.5;
    }

    return sampleCurveY(u);
}

export class ReelController {
    constructor() {
        this.caseContainer = document.getElementById('caseContainer');
        this.pointerEl = this.caseContainer?.querySelector('.pointer') || null;
        this.reelWindow = this.caseContainer?.querySelector('.reel-window') || null;
        this.reelEl = document.getElementById('reel');

        this._isSpinning = false;
        this._rafId = null;
        this._finishTimer = null;
        this._decelTimer = null;
        this._switchTimer = null;
        this._transitionEndHandler = null;
        this._activeSkipFn = null;

        this._landedIndex = null;
        this._landedJitterRatio = 0;
        this._lastKickTime = 0;

        this._onResize = this._handleResize.bind(this);
        window.addEventListener('resize', this._onResize, { passive: true });
    }

    isSpinning() {
        return this._isSpinning;
    }

    /**
     * Build a single `.song-card` DOM node matching Designer's exact markup contract.
     * @param {object} song
     * @returns {HTMLDivElement}
     */
    _createCardElement(song) {
        const rarity = String(song?.rarity || 'PURPLE').toUpperCase();
        const card = document.createElement('div');
        card.className = `song-card ${getRarityClass(rarity)}`;

        const preview = document.createElement('div');
        preview.className = 'card-preview';

        const thumbWrap = document.createElement('div');
        thumbWrap.className = 'thumb-wrap is-loading';

        const img = document.createElement('img');
        img.alt = `${song?.title || 'Song'} - ${song?.artist || ''}`.trim();
        img.decoding = 'async';
        thumbWrap.appendChild(img);
        preview.appendChild(thumbWrap);
        card.appendChild(preview);

        bindThumbnail(img, thumbWrap, song?.youtubeId || '', 'hqdefault');

        const details = document.createElement('div');
        details.className = 'card-details';

        const displayGroup = getDisplayGroup(song);
        if (displayGroup) {
            const groupEl = document.createElement('div');
            groupEl.className = 'song-group';
            groupEl.textContent = displayGroup;
            details.appendChild(groupEl);
        }

        const titleEl = document.createElement('div');
        titleEl.className = 'song-title';
        titleEl.textContent = song?.title || 'Unknown';
        details.appendChild(titleEl);

        const footer = document.createElement('div');
        footer.className = 'card-footer';

        const artistEl = document.createElement('span');
        artistEl.className = 'song-artist';
        artistEl.textContent = song?.artist || '';

        const badgeEl = document.createElement('span');
        badgeEl.className = 'song-badge';
        badgeEl.textContent = rarity;

        footer.appendChild(artistEl);
        footer.appendChild(badgeEl);
        details.appendChild(footer);
        card.appendChild(details);

        return card;
    }

    /**
     * Measure actual rendered outer width of a `.song-card` (width + left/right margins).
     */
    _measureCardStep() {
        const firstCard = this.reelEl?.querySelector('.song-card');
        if (!firstCard) return 174;
        const style = window.getComputedStyle(firstCard);
        const marginLeft = parseFloat(style.marginLeft) || 0;
        const marginRight = parseFloat(style.marginRight) || 0;
        return firstCard.offsetWidth + marginLeft + marginRight;
    }

    /**
     * Compute translateX offset that aligns card at `index` under the center pointer.
     */
    _computeTargetOffset(index, jitterRatio = 0) {
        if (!this.reelWindow || !this.reelEl) return 0;
        const cards = this.reelEl.children;
        const targetCard = cards[index];
        const windowCenter = this.reelWindow.clientWidth / 2;

        if (targetCard) {
            const cardCenter = targetCard.offsetLeft + targetCard.offsetWidth / 2;
            const jitterPx = jitterRatio * targetCard.offsetWidth;
            return Math.max(0, cardCenter - windowCenter + jitterPx);
        }

        const step = this._measureCardStep();
        return Math.max(0, index * step + step / 2 - windowCenter);
    }

    /**
     * Cancel any in-flight spin timers, rAF loops, or transition listeners.
     */
    cancel() {
        if (this._rafId !== null) {
            cancelAnimationFrame(this._rafId);
            this._rafId = null;
        }
        if (this._finishTimer !== null) {
            clearTimeout(this._finishTimer);
            this._finishTimer = null;
        }
        if (this._decelTimer !== null) {
            clearTimeout(this._decelTimer);
            this._decelTimer = null;
        }
        if (this._transitionEndHandler && this.reelEl) {
            this.reelEl.removeEventListener('transitionend', this._transitionEndHandler);
            this._transitionEndHandler = null;
        }
        this._activeSkipFn = null;
        this._isSpinning = false;
        this.caseContainer?.classList.remove('is-spinning', 'is-decelerating');
        this.pointerEl?.classList.remove('is-tick');
    }

    /**
     * Trigger smooth fade/slide transition on #reel when switching genre tabs.
     */
    triggerSwitchTransition() {
        if (!this.reelEl) return;
        if (this._switchTimer !== null) {
            clearTimeout(this._switchTimer);
            this._switchTimer = null;
        }
        this.reelEl.classList.remove('is-switching');
        void this.reelEl.offsetWidth;
        this.reelEl.classList.add('is-switching');
        this._switchTimer = setTimeout(() => {
            this._switchTimer = null;
            this.reelEl?.classList.remove('is-switching');
        }, 320);
    }

    _kickPointer() {
        if (!this.pointerEl) return;
        const now = performance.now();
        if (now - this._lastKickTime < 95) return;
        this._lastKickTime = now;
        this.pointerEl.classList.remove('is-tick');
        void this.pointerEl.offsetWidth;
        this.pointerEl.classList.add('is-tick');
    }

    /**
     * Immediately jump the active spin to its winner card and fire onComplete.
     */
    skip() {
        if (typeof this._activeSkipFn === 'function') {
            this._activeSkipFn();
        }
    }

    /**
     * Synchronously reset and render idle showcase cards for the selected case.
     * Fixes P0 stale `#reel` state when switching tabs.
     *
     * @param {Array<object>} songs
     */
    renderIdleReel(songs) {
        if (!this.reelEl) return;

        this.cancel();
        this._landedIndex = null;
        this._landedJitterRatio = 0;
        this._lastKickTime = 0;

        this.reelEl.style.transition = 'none';
        this.reelEl.style.transform = 'translateX(0px)';
        this.reelEl.innerHTML = '';

        if (!Array.isArray(songs) || songs.length === 0) {
            return;
        }

        // Build a diverse preview strip from the current case's songs
        const pool = [...songs];
        const frag = document.createDocumentFragment();
        const count = Math.max(IDLE_CARD_COUNT, Math.min(18, pool.length));

        for (let i = 0; i < count; i += 1) {
            const song = pool[i % pool.length];
            frag.appendChild(this._createCardElement(song));
        }

        this.reelEl.appendChild(frag);
        // Force layout reflow so transform reset is committed cleanly before next spin
        void this.reelEl.offsetWidth;
    }

    /**
     * Spin the reel smoothly to land on `winnerSong`.
     *
     * @param {Array<object>} songs
     * @param {object} winnerSong
     * @param {{ onTick?: () => void, onComplete?: () => void }} [callbacks={}]
     */
    spinToWinner(songs, winnerSong, { onTick, onComplete } = {}) {
        if (!this.reelEl || !this.reelWindow || !winnerSong || !Array.isArray(songs) || songs.length === 0) {
            onComplete?.();
            return;
        }

        this.cancel();
        this._isSpinning = true;
        this._landedIndex = null;
        this.caseContainer?.classList.add('is-spinning');

        // Reset track immediately
        this.reelEl.style.transition = 'none';
        this.reelEl.style.transform = 'translateX(0px)';
        this.reelEl.innerHTML = '';

        const frag = document.createDocumentFragment();
        for (let i = 0; i < TRACK_LENGTH; i += 1) {
            const cardSong = i === WINNER_INDEX
                ? winnerSong
                : songs[Math.floor(Math.random() * songs.length)];
            frag.appendChild(this._createCardElement(cardSong));
        }
        this.reelEl.appendChild(frag);

        // Commit initial layout before computing geometry & launching transition
        void this.reelEl.offsetWidth;

        // Subtle organic jitter within ±22% of winner card width (always clearly inside winner)
        const jitterRatio = (Math.random() * 0.44) - 0.22;
        const targetOffset = this._computeTargetOffset(WINNER_INDEX, jitterRatio);
        const cardStep = this._measureCardStep();
        const windowCenter = this.reelWindow.clientWidth / 2;

        const prefersReducedMotion =
            typeof window.matchMedia === 'function' &&
            window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        const isLiteMode = storageService.getLiteMode();
        const durationMs = prefersReducedMotion
            ? REDUCED_MOTION_DURATION_MS
            : (isLiteMode ? LITE_MODE_DURATION_MS : SPIN_DURATION_MS);

        let finished = false;
        let lastCardIndex = -1;
        let spinStartTime = 0;
        let decelApplied = false;

        const finalize = (wasSkipped = false) => {
            if (finished) return;
            finished = true;

            if (this._rafId !== null) {
                cancelAnimationFrame(this._rafId);
                this._rafId = null;
            }
            if (this._finishTimer !== null) {
                clearTimeout(this._finishTimer);
                this._finishTimer = null;
            }
            if (this._decelTimer !== null) {
                clearTimeout(this._decelTimer);
                this._decelTimer = null;
            }
            if (this._transitionEndHandler && this.reelEl) {
                this.reelEl.removeEventListener('transitionend', this._transitionEndHandler);
                this._transitionEndHandler = null;
            }

            if (wasSkipped && this.reelEl) {
                this.reelEl.style.transition = 'none';
                this.reelEl.style.transform = `translateX(-${targetOffset}px)`;
                void this.reelEl.offsetWidth;
            }

            this._isSpinning = false;
            this._activeSkipFn = null;
            this._landedIndex = WINNER_INDEX;
            this._landedJitterRatio = jitterRatio;
            this.caseContainer?.classList.remove('is-spinning', 'is-decelerating');
            this.pointerEl?.classList.remove('is-tick');

            const winnerCard = this.reelEl?.children[WINNER_INDEX];
            if (winnerCard) {
                winnerCard.classList.add('is-winner');
            }

            onComplete?.();
        };

        this._activeSkipFn = () => finalize(true);

        // Track card crossings mathematically via cubic-bezier solver (ZERO getComputedStyle / layout thrash!)
        const _startTickLoop = (now) => {
            if (finished || !this.reelEl) return;

            const elapsed = Math.max(0, (now || performance.now()) - spinStartTime);
            const progress = Math.min(1, elapsed / Math.max(1, durationMs));

            if (!prefersReducedMotion && !isLiteMode && !decelApplied && progress >= DECEL_START_RATIO) {
                decelApplied = true;
                this.caseContainer?.classList.add('is-decelerating');
            }

            const easedProgress = evaluateSpinEasing(progress);
            const tx = easedProgress * targetOffset;
            const pointerPosInReel = tx + windowCenter;
            const currentIdx = Math.floor(pointerPosInReel / Math.max(1, cardStep));

            if (currentIdx !== lastCardIndex && currentIdx >= 0) {
                if (lastCardIndex !== -1) {
                    onTick?.(progress);
                    if (!prefersReducedMotion && !isLiteMode) {
                        this._kickPointer();
                    }
                }
                lastCardIndex = currentIdx;
            }

            if (!finished && progress < 1) {
                this._rafId = requestAnimationFrame(_startTickLoop);
            } else {
                this._rafId = null;
            }
        };

        this._transitionEndHandler = (e) => {
            if (e.target === this.reelEl && e.propertyName === 'transform') {
                finalize(false);
            }
        };
        this.reelEl.addEventListener('transitionend', this._transitionEndHandler);

        // Launch spin animation on next paint frame (zero dead freeze!)
        requestAnimationFrame(() => {
            if (finished || !this.reelEl) return;
            spinStartTime = performance.now();
            this._lastKickTime = 0;
            this.reelEl.style.transition = `transform ${durationMs}ms ${SPIN_EASING}`;
            this.reelEl.style.transform = `translateX(-${targetOffset}px)`;

            if (!prefersReducedMotion && !isLiteMode) {
                this._decelTimer = setTimeout(() => {
                    this._decelTimer = null;
                    if (!finished && this._isSpinning && !decelApplied) {
                        decelApplied = true;
                        this.caseContainer?.classList.add('is-decelerating');
                    }
                }, Math.round(durationMs * DECEL_START_RATIO));
            }

            this._rafId = requestAnimationFrame(_startTickLoop);
        });

        // Fallback safety timer in case tab was backgrounded and transitionend didn't fire
        this._finishTimer = setTimeout(() => {
            finalize(false);
        }, durationMs + 220);
    }

    _handleResize() {
        if (this._isSpinning || this._landedIndex === null || !this.reelEl) return;
        const offset = this._computeTargetOffset(this._landedIndex, this._landedJitterRatio);
        this.reelEl.style.transition = 'none';
        this.reelEl.style.transform = `translateX(-${offset}px)`;
    }
}

export default ReelController;
