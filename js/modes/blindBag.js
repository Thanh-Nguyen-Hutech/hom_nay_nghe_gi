/**
 * Mode 2: Blind Bag Tear Controller (#blindBagSection)
 * - Interactive pointer-drag / touch-swipe foil pouch tearing with real-time rarity glow peek
 * - Quick Tear button with smooth rAF tear animation (instant in Lite Mode)
 * - Respects Pity, No-Duplicate, Excluded IDs, and Lite Mode
 */

import { dataService } from '../services/dataService.js';
import { storageService } from '../services/storageService.js';
import { rollSingle } from '../services/randomEngine.js';
import { soundEngine } from '../sound.js';
import { triggerGoldReveal } from '../vfx.js';
import { bindThumbnail, getDisplayGroup, getRarityClass, showToast } from '../utils.js';

const RARITY_CLASSES = ['rarity-gold', 'rarity-red', 'rarity-pink', 'rarity-purple', 'rarity-blue'];
const TEAR_COMPLETE_THRESHOLD = 0.85;
const TEAR_TICK_STEP = 0.12;
const QUICK_TEAR_DURATION_MS = 380;
const SNAP_BACK_DURATION_MS = 200;

export class BlindBagController {
    /**
     * @param {{
     *   onOpenResult?: (song: object, meta: { isPity?: boolean, isNew?: boolean, isPreview?: boolean, skipVfx?: boolean }) => void,
     *   onSpinRecorded?: () => void
     * }} [callbacks={}]
     */
    constructor({ onOpenResult, onSpinRecorded } = {}) {
        this.onOpenResult = onOpenResult;
        this.onSpinRecorded = onSpinRecorded;

        this.sectionEl = document.getElementById('blindBagSection');
        this.bagEl = document.getElementById('blindBag');
        this.topHalfEl = this.bagEl?.querySelector('.bag-top-half') || null;
        this.innerGlowEl = document.getElementById('bagInnerGlow');
        this.tearTrackEl = document.getElementById('bagTearTrack');
        this.tearHandleEl = document.getElementById('bagTearHandle');
        this.emblemEl = document.getElementById('bagEmblem');
        this.caseNameEl = document.getElementById('blindBagCaseName');
        this.revealCardEl = document.getElementById('bagRevealCard');
        this.helperTextEl = document.getElementById('bagHelperText');
        this.quickTearBtn = document.getElementById('quickTearBtn');
        this.newBagBtn = document.getElementById('newBagBtn');

        this._caseId = 'kpop';
        this._caseMeta = null;
        this._songs = [];

        this._isTorn = false;
        this._isDragging = false;
        this._isAnimating = false;
        this._activePointerId = null;
        this._activeTouchId = null;
        this._captureTarget = null;
        this._progress = 0;
        this._lastTickBucket = 0;
        this._rafId = null;

        this._pendingRoll = null;
        this._revealedResult = null;

        this._bindEvents();
    }

    _bindEvents() {
        const dragTargets = [this.tearHandleEl, this.tearTrackEl, this.topHalfEl].filter(Boolean);

        // Enforce touch-action: none on tear zones so mobile browsers never hijack horizontal tear swipes
        for (const target of dragTargets) {
            target.style.touchAction = 'none';
        }

        const startDragAtClientX = (clientX, { pointerId = null, touchId = null, captureTarget = null } = {}) => {
            if (!this._songs || this._songs.length === 0) {
                showToast('Hòm nhạc hiện đang trống. Hãy chọn hòm khác hoặc tạo hòm tự chọn!', 'warning');
                return;
            }

            soundEngine.unlock();
            if (!this._preparePendingRoll()) return;

            this._cancelAnimation();
            this._isDragging = true;
            this._activePointerId = pointerId;
            this._activeTouchId = touchId;
            this._captureTarget = captureTarget;
            this._lastTickBucket = 0;
            this.tearHandleEl?.classList.add('is-dragging');

            if (pointerId !== null && captureTarget && typeof captureTarget.setPointerCapture === 'function') {
                try {
                    captureTarget.setPointerCapture(pointerId);
                } catch {
                    // Ignore capture errors on synthetic events
                }
            }

            const p = this._computeProgressFromClientX(clientX);
            this._setProgress(p, true);
            if (p >= TEAR_COMPLETE_THRESHOLD) {
                this._releaseDrag();
                this._completeTear();
            }
        };

        const moveDragAtClientX = (clientX) => {
            const p = this._computeProgressFromClientX(clientX);
            this._setProgress(p, true);

            if (p >= TEAR_COMPLETE_THRESHOLD) {
                this._releaseDrag();
                this._completeTear();
            }
        };

        const endDrag = () => {
            this._releaseDrag();
            if (this._isTorn) return;
            if (this._progress >= TEAR_COMPLETE_THRESHOLD) {
                this._completeTear();
            } else {
                this._snapBack();
            }
        };

        // Pointer drag / touch swipe on handle, track & top foil strip
        const handlePointerDown = (e) => {
            if (this._isTorn || this._isAnimating || this._isDragging) return;
            if (e.button !== undefined && e.button !== 0 && e.pointerType === 'mouse') return;

            // Prevent #bagTearHandle -> #bagTearTrack bubbling from double-starting drag
            e.stopPropagation();
            e.preventDefault();

            startDragAtClientX(e.clientX, {
                pointerId: e.pointerId,
                captureTarget: e.currentTarget
            });
        };

        const handlePointerMove = (e) => {
            if (!this._isDragging || e.pointerId !== this._activePointerId || this._isTorn) return;
            e.preventDefault();
            moveDragAtClientX(e.clientX);
        };

        const handlePointerUpOrCancel = (e) => {
            if (!this._isDragging || e.pointerId !== this._activePointerId) return;
            endDrag();
        };

        const handleLostCapture = (e) => {
            if (!this._isDragging || e.pointerId !== this._activePointerId) return;
            endDrag();
        };

        for (const target of dragTargets) {
            target.addEventListener('pointerdown', handlePointerDown);
            target.addEventListener('lostpointercapture', handleLostCapture);
        }

        // Window-level move/up/cancel keeps swipe smooth even if finger drifts vertically off the 36px track
        window.addEventListener('pointermove', handlePointerMove, { passive: false });
        window.addEventListener('pointerup', handlePointerUpOrCancel);
        window.addEventListener('pointercancel', handlePointerUpOrCancel);

        // Mobile touch scroll-hijack guard (only prevents default while actively tearing!)
        window.addEventListener('touchmove', (e) => {
            if (!this._isDragging || this._isTorn) return;
            if (e.cancelable) {
                e.preventDefault();
            }
        }, { passive: false });

        // Legacy Touch Events fallback when PointerEvent is unavailable
        if (typeof window.PointerEvent === 'undefined') {
            for (const target of dragTargets) {
                target.addEventListener('touchstart', (e) => {
                    if (this._isTorn || this._isAnimating || this._isDragging) return;
                    const touch = e.changedTouches?.[0];
                    if (!touch) return;
                    e.stopPropagation();
                    if (e.cancelable) e.preventDefault();
                    startDragAtClientX(touch.clientX, { touchId: touch.identifier });
                }, { passive: false });
            }

            window.addEventListener('touchmove', (e) => {
                if (!this._isDragging || this._activeTouchId === null || this._isTorn) return;
                const touch = Array.from(e.changedTouches || []).find((t) => t.identifier === this._activeTouchId);
                if (!touch) return;
                if (e.cancelable) e.preventDefault();
                moveDragAtClientX(touch.clientX);
            }, { passive: false });

            const handleTouchEnd = (e) => {
                if (!this._isDragging || this._activeTouchId === null) return;
                const touch = Array.from(e.changedTouches || []).find((t) => t.identifier === this._activeTouchId);
                if (!touch) return;
                endDrag();
            };
            window.addEventListener('touchend', handleTouchEnd);
            window.addEventListener('touchcancel', handleTouchEnd);
        }

        // Keyboard accessibility on scissor handle
        this.tearHandleEl?.addEventListener('keydown', (e) => {
            if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                this.quickTear();
            }
        });

        // Quick Tear button
        this.quickTearBtn?.addEventListener('click', () => {
            this.quickTear();
        });

        // New Bag button
        this.newBagBtn?.addEventListener('click', () => {
            this.resetBag();
        });

        // Revealed card click / keyboard opens #resultModal
        const openRevealedSong = () => {
            if (!this._isTorn || !this._revealedResult?.song) return;
            this.onOpenResult?.(this._revealedResult.song, {
                isPity: Boolean(this._revealedResult.isPity),
                isNew: Boolean(this._revealedResult.isNew),
                isPreview: false,
                skipVfx: true
            });
        };

        this.revealCardEl?.addEventListener('click', openRevealedSong);
        this.revealCardEl?.addEventListener('keydown', (e) => {
            if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                openRevealedSong();
            }
        });
    }

    _releaseDrag(target = this._captureTarget) {
        if (target && this._activePointerId !== null && typeof target.releasePointerCapture === 'function') {
            try {
                if (target.hasPointerCapture?.(this._activePointerId)) {
                    target.releasePointerCapture(this._activePointerId);
                }
            } catch {
                // Non-fatal
            }
        }
        this._isDragging = false;
        this._activePointerId = null;
        this._activeTouchId = null;
        this._captureTarget = null;
        this.tearHandleEl?.classList.remove('is-dragging');
    }

    _cancelAnimation() {
        if (this._rafId !== null) {
            cancelAnimationFrame(this._rafId);
            this._rafId = null;
        }
        this._isAnimating = false;
    }

    _computeProgressFromClientX(clientX) {
        if (!this.tearTrackEl) return 0;
        const rect = this.tearTrackEl.getBoundingClientRect();
        const handleSize = 44;
        const usableWidth = Math.max(1, rect.width - handleSize);
        const raw = (clientX - rect.left - handleSize / 2) / usableWidth;
        return Math.max(0, Math.min(1, raw));
    }

    _setProgress(value, playTicks = false) {
        const clamped = Math.max(0, Math.min(1, Number(value) || 0));
        this._progress = clamped;
        if (this.bagEl) {
            this.bagEl.style.setProperty('--tear-progress', clamped.toFixed(4));
        }

        if (playTicks && clamped > 0.04) {
            const bucket = Math.floor(clamped / TEAR_TICK_STEP);
            if (bucket !== this._lastTickBucket) {
                this._lastTickBucket = bucket;
                soundEngine.playTickSound(clamped);
            }
        }
    }

    /**
     * Pre-roll a candidate song at drag/tear start (without mutating persistent state)
     * so the internal rarity glow beam peeks out authentically as the user tears.
     */
    _preparePendingRoll() {
        if (this._pendingRoll?.song) return true;
        if (!Array.isArray(this._songs) || this._songs.length === 0) return false;

        const state = storageService.getState();
        const seenIds = state.noDupSeen[this._caseId] || [];
        const roll = rollSingle({
            songs: this._songs,
            pityCount: state.pityCount,
            noDuplicate: state.settings.noDuplicate,
            seenIds,
            excludedIds: state.excludedIds
        });

        if (!roll.song) return false;

        this._pendingRoll = roll;
        const rarity = String(roll.song.rarity || 'PURPLE').toUpperCase();
        if (this.innerGlowEl) {
            this.innerGlowEl.classList.remove(...RARITY_CLASSES);
            this.innerGlowEl.classList.add(getRarityClass(rarity));
        }
        return true;
    }

    _snapBack() {
        // Reset unused pre-roll without touching storage!
        this._pendingRoll = null;
        this.innerGlowEl?.classList.remove(...RARITY_CLASSES);

        const startProgress = this._progress;
        if (startProgress <= 0.001 || storageService.getLiteMode()) {
            this._setProgress(0, false);
            this._lastTickBucket = 0;
            return;
        }

        this._cancelAnimation();
        this._isAnimating = true;
        const startTime = performance.now();

        const step = (now) => {
            const t = Math.min(1, (now - startTime) / SNAP_BACK_DURATION_MS);
            const eased = 1 - Math.pow(1 - t, 3);
            this._setProgress(startProgress * (1 - eased), false);
            if (t < 1) {
                this._rafId = requestAnimationFrame(step);
            } else {
                this._rafId = null;
                this._isAnimating = false;
                this._lastTickBucket = 0;
            }
        };

        this._rafId = requestAnimationFrame(step);
    }

    quickTear() {
        if (this._isTorn || this._isAnimating) return;
        if (this._isDragging) {
            this._releaseDrag();
        }
        if (!Array.isArray(this._songs) || this._songs.length === 0) {
            showToast('Hòm nhạc hiện đang trống. Hãy chọn hòm khác hoặc tạo hòm tự chọn!', 'warning');
            return;
        }

        soundEngine.unlock();
        if (!this._preparePendingRoll()) return;

        const lite = storageService.getLiteMode()
            || (typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches);

        if (lite) {
            this._setProgress(1, false);
            this._completeTear();
            return;
        }

        this._cancelAnimation();
        this._isAnimating = true;
        this._lastTickBucket = 0;
        const startProgress = this._progress;
        const startTime = performance.now();

        const step = (now) => {
            const t = Math.min(1, (now - startTime) / QUICK_TEAR_DURATION_MS);
            const eased = 1 - Math.pow(1 - t, 2.2);
            const p = startProgress + (1 - startProgress) * eased;
            this._setProgress(p, true);

            if (t < 1) {
                this._rafId = requestAnimationFrame(step);
            } else {
                this._rafId = null;
                this._isAnimating = false;
                this._completeTear();
            }
        };

        this._rafId = requestAnimationFrame(step);
    }

    _completeTear() {
        if (this._isTorn) return;
        this._cancelAnimation();

        const roll = this._pendingRoll;
        if (!roll || !roll.song) {
            this._setProgress(0, false);
            return;
        }

        this._isTorn = true;
        this._pendingRoll = null;
        this._setProgress(1, false);

        const song = roll.song;
        const rarity = String(song.rarity || 'PURPLE').toUpperCase();
        const stateBefore = storageService.getState();
        const isBuiltIn = this._caseId !== 'custom' && !String(song.id).startsWith('custom-');
        const isNewlyUnlocked = isBuiltIn && !stateBefore.collection.includes(song.id);

        storageService.recordSpin(song, this._caseId, roll.isPity, {
            nextPityCount: roll.nextPityCount,
            nextSeenIds: roll.nextSeenIds,
            source: 'blindbag'
        });

        if (roll.cycleReset) {
            showToast('🔄 Bạn đã quay hết vòng Không trùng! Danh sách đã tự động làm mới.', 'info');
        }

        this._revealedResult = {
            song,
            isPity: Boolean(roll.isPity),
            isNew: isNewlyUnlocked
        };

        this._renderRevealCard(song, { isPity: roll.isPity, isNew: isNewlyUnlocked });

        if (this.innerGlowEl) {
            this.innerGlowEl.classList.remove(...RARITY_CLASSES);
            this.innerGlowEl.classList.add(getRarityClass(rarity));
        }

        this.bagEl?.classList.add('is-torn');
        this.quickTearBtn?.classList.add('hidden');
        this.newBagBtn?.classList.remove('hidden');

        if (this.helperTextEl) {
            this.helperTextEl.textContent = '🎉 Đã xé túi! Nhấn vào thẻ để nghe thử trên YouTube hoặc mở túi mới.';
        }

        soundEngine.playWinSound(rarity, roll.isPity);
        if (rarity === 'GOLD' || roll.isPity) {
            triggerGoldReveal();
        }

        this.onSpinRecorded?.();
    }

    _renderRevealCard(song, { isPity = false, isNew = false } = {}) {
        if (!this.revealCardEl || !song) return;

        const rarity = String(song.rarity || 'PURPLE').toUpperCase();
        this.revealCardEl.classList.remove(...RARITY_CLASSES);
        this.revealCardEl.classList.add(getRarityClass(rarity), 'is-visible');
        this.revealCardEl.innerHTML = '';

        const preview = document.createElement('div');
        preview.className = 'card-preview';

        const thumbWrap = document.createElement('div');
        thumbWrap.className = 'thumb-wrap is-loading';

        const img = document.createElement('img');
        img.alt = `${song.title || 'Song'} - ${song.artist || ''}`.trim();
        img.decoding = 'async';

        const playOverlay = document.createElement('div');
        playOverlay.className = 'card-play-overlay';
        const playIcon = document.createElement('span');
        playIcon.className = 'card-play-icon';
        playIcon.setAttribute('aria-hidden', 'true');
        playIcon.textContent = '▶';
        playOverlay.appendChild(playIcon);

        thumbWrap.appendChild(img);
        thumbWrap.appendChild(playOverlay);
        preview.appendChild(thumbWrap);

        if (isNew) {
            const newBadge = document.createElement('span');
            newBadge.className = 'tcg-new-badge';
            newBadge.textContent = '✨ MỚI';
            preview.appendChild(newBadge);
        }

        bindThumbnail(img, thumbWrap, song.youtubeId || '', 'mqdefault');
        this.revealCardEl.appendChild(preview);

        const details = document.createElement('div');
        details.className = 'card-details';

        const displayGroup = getDisplayGroup(song);
        if (displayGroup) {
            const groupEl = document.createElement('div');
            groupEl.className = 'card-group';
            groupEl.textContent = displayGroup;
            details.appendChild(groupEl);
        }

        const titleEl = document.createElement('h4');
        titleEl.className = 'card-title';
        titleEl.textContent = song.title || 'Unknown';
        titleEl.title = song.title || '';
        details.appendChild(titleEl);

        const footer = document.createElement('div');
        footer.className = 'card-footer';

        const artistEl = document.createElement('span');
        artistEl.className = 'card-artist';
        artistEl.textContent = song.artist || 'YouTube';
        artistEl.title = song.artist || '';

        const badgeEl = document.createElement('span');
        badgeEl.className = 'card-badge';
        badgeEl.textContent = isPity ? '★ PITY GOLD' : rarity;

        footer.appendChild(artistEl);
        footer.appendChild(badgeEl);
        details.appendChild(footer);

        const ctaEl = document.createElement('div');
        ctaEl.className = 'bag-reveal-cta';
        ctaEl.textContent = '▶ Nhấn vào thẻ để phát trên YouTube';
        details.appendChild(ctaEl);

        this.revealCardEl.appendChild(details);
    }

    resetBag() {
        this._cancelAnimation();
        this._releaseDrag();
        this._isTorn = false;
        this._pendingRoll = null;
        this._revealedResult = null;
        this._lastTickBucket = 0;

        this.bagEl?.classList.remove('is-torn');
        this._setProgress(0, false);

        this.innerGlowEl?.classList.remove(...RARITY_CLASSES);
        if (this.revealCardEl) {
            this.revealCardEl.classList.remove(...RARITY_CLASSES, 'is-visible');
            this.revealCardEl.innerHTML = '';
        }

        this.quickTearBtn?.classList.remove('hidden');
        this.newBagBtn?.classList.add('hidden');
        if (this.helperTextEl) {
            this.helperTextEl.textContent = '✂️ Kéo nút kéo sang phải để xé túi mù hoặc bấm Xé Nhanh!';
        }
    }

    /**
     * Sync pouch branding & pool to the active case and reset back to sealed state.
     * @param {string} caseId
     * @param {object|null} caseMeta
     * @param {Array<object>} songs
     */
    resetForCase(caseId, caseMeta, songs) {
        this._caseId = caseId || 'kpop';
        this._songs = Array.isArray(songs) ? songs : [];

        const metaMap = dataService.getCaseMetadataMap();
        const resolvedMeta = caseMeta || metaMap[this._caseId] || null;
        this._caseMeta = resolvedMeta;

        const accent = this._caseId === 'custom'
            ? '#d32ce6'
            : (resolvedMeta?.accentColor || '#38bdf8');
        const label = this._caseId === 'custom'
            ? (caseMeta?.name || dataService.getCustomCase()?.name || 'HÒM TỰ TẠO')
            : (resolvedMeta?.name || this._caseId.toUpperCase());
        const icon = this._caseId === 'custom'
            ? '✨'
            : (resolvedMeta?.icon || '🎁');

        if (this.bagEl) {
            this.bagEl.style.setProperty('--bag-accent', accent);
        }
        if (this.caseNameEl) {
            this.caseNameEl.textContent = label;
        }
        if (this.emblemEl) {
            this.emblemEl.textContent = icon;
        }

        this.resetBag();
    }
}

export default BlindBagController;
