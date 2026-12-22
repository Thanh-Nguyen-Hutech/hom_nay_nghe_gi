/**
 * Mode 3: TCG Booster Pack Controller (#tcgPackSection)
 * - Stage 1: Sealed metallic booster pack with click/keyboard open animation
 * - Stage 2: 5-card 3D flip spread (Slot 5 = Guaranteed 100% GOLD Hit Slot)
 * - Individual card flip with rarity SFX/VFX, Flip All staggered reveal,
 *   YouTube 5-song playlist deep-link + copy, and preview on already-flipped cards
 */

import { dataService } from '../services/dataService.js';
import { storageService } from '../services/storageService.js';
import { rollBoosterPack } from '../services/randomEngine.js';
import { soundEngine } from '../sound.js';
import { triggerGoldReveal } from '../vfx.js';
import { RARITY_RANK, bindThumbnail, copyToClipboard, getRarityClass, showToast } from '../utils.js';

const PACK_OPEN_DELAY_MS = 260;
const FLIP_STAGGER_MS = 110;

export class TcgPackController {
    /**
     * @param {{
     *   onOpenResult?: (song: object, meta: { isPity?: boolean, isNew?: boolean, isPreview?: boolean }) => void,
     *   onSpinRecorded?: () => void
     * }} [callbacks={}]
     */
    constructor({ onOpenResult, onSpinRecorded } = {}) {
        this.onOpenResult = onOpenResult;
        this.onSpinRecorded = onSpinRecorded;

        this.sectionEl = document.getElementById('tcgPackSection');
        this.sealedStageEl = document.getElementById('tcgSealedStage');
        this.packWrapperEl = document.getElementById('tcgPackWrapper');
        this.packIconEl = document.getElementById('tcgPackIcon');
        this.packCaseNameEl = document.getElementById('tcgPackCaseName');
        this.openPackBtn = document.getElementById('openTcgPackBtn');

        this.cardsStageEl = document.getElementById('tcgCardsStage');
        this.stageTitleEl = document.getElementById('tcgStageTitle');
        this.cardGridEl = document.getElementById('tcgCardGrid');
        this.flipAllBtn = document.getElementById('flipAllTcgBtn');
        this.playlistBtn = document.getElementById('tcgPlaylistBtn');
        this.copyPlaylistBtn = document.getElementById('tcgCopyPlaylistBtn');
        this.newPackBtn = document.getElementById('newTcgPackBtn');

        this._caseId = 'kpop';
        this._caseLabel = 'K-POP';
        this._songs = [];

        this._isOpening = false;
        this._lastOpenTs = 0;
        this._openTimer = null;
        this._flipTimers = [];

        this._currentCards = []; // Array<{ song, isPity, isGuaranteedSlot, isNew, flipped, el }>
        this._currentPlaylistUrl = '';

        this._bindEvents();
    }

    _bindEvents() {
        const triggerOpen = () => {
            this.openPack();
        };

        if (this.packWrapperEl) {
            this.packWrapperEl.style.touchAction = 'manipulation';
        }
        if (this.openPackBtn) {
            this.openPackBtn.style.touchAction = 'manipulation';
        }

        this.openPackBtn?.addEventListener('click', triggerOpen);
        this.packWrapperEl?.addEventListener('click', triggerOpen);
        this.packWrapperEl?.addEventListener('keydown', (e) => {
            if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                triggerOpen();
            }
        });

        this.flipAllBtn?.addEventListener('click', () => {
            this.flipAllRemaining();
        });

        this.copyPlaylistBtn?.addEventListener('click', async () => {
            if (!this._currentPlaylistUrl) {
                showToast('Không có link playlist hợp lệ để sao chép.', 'warning');
                return;
            }
            const ok = await copyToClipboard(this._currentPlaylistUrl);
            showToast(
                ok ? '📋 Đã sao chép link Playlist 5 bài YouTube!' : 'Không thể sao chép tự động.',
                ok ? 'success' : 'error'
            );
        });

        this.newPackBtn?.addEventListener('click', () => {
            this.resetToSealed();
        });
    }

    _clearTimers() {
        if (this._openTimer !== null) {
            clearTimeout(this._openTimer);
            this._openTimer = null;
        }
        for (const id of this._flipTimers) {
            clearTimeout(id);
        }
        this._flipTimers = [];
    }

    _isLiteOrReducedMotion() {
        return storageService.getLiteMode()
            || (typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
    }

    openPack() {
        if (this._isOpening) return;
        if (this.sealedStageEl && this.sealedStageEl.classList.contains('hidden')) return;
        const now = Date.now();
        if (now - this._lastOpenTs < 350) return;

        if (!Array.isArray(this._songs) || this._songs.length === 0) {
            showToast('Hòm nhạc hiện đang trống. Hãy chọn hòm khác hoặc tạo hòm tự chọn!', 'warning');
            return;
        }
        this._lastOpenTs = now;

        soundEngine.unlock();
        const stateBefore = storageService.getState();
        const seenIds = stateBefore.noDupSeen[this._caseId] || [];

        const pack = rollBoosterPack({
            songs: this._songs,
            pityCount: stateBefore.pityCount,
            noDuplicate: stateBefore.settings.noDuplicate,
            seenIds,
            excludedIds: stateBefore.excludedIds
        });

        if (!pack.results || pack.results.length === 0) {
            showToast('Không thể mở gói thẻ lúc này. Vui lòng thử lại!', 'error');
            return;
        }

        // Determine newly unlocked built-in songs prior to committing batch
        const existingCollection = new Set(stateBefore.collection);
        const newlyUnlockedIds = new Set();
        for (const item of pack.results) {
            const id = item?.song?.id;
            const isBuiltIn = this._caseId !== 'custom' && id && !String(id).startsWith('custom-');
            if (isBuiltIn && !existingCollection.has(id)) {
                newlyUnlockedIds.add(id);
            }
        }

        // Persist all 5 cards atomically
        storageService.recordSpinBatch(pack.results, this._caseId, {
            finalPityCount: pack.finalPityCount,
            finalSeenIds: pack.finalSeenIds,
            source: 'tcgpack'
        });

        if (pack.cycleReset) {
            showToast('🔄 Bạn đã quay hết vòng Không trùng! Danh sách đã tự động làm mới.', 'info');
        }

        this.onSpinRecorded?.();

        this._currentPlaylistUrl = pack.playlistUrl || '';
        this._isOpening = true;
        if (this.openPackBtn) this.openPackBtn.disabled = true;

        soundEngine.playTickSound(0.95);

        const enterCardsStage = () => {
            this._isOpening = false;
            this._openTimer = null;
            this.packWrapperEl?.classList.remove('is-opening');
            if (this.openPackBtn) this.openPackBtn.disabled = false;

            this._renderCardsStage(pack.results, pack.playlistUrl, newlyUnlockedIds);
            this.sealedStageEl?.classList.add('hidden');
            this.cardsStageEl?.classList.remove('hidden');
        };

        if (this._isLiteOrReducedMotion()) {
            enterCardsStage();
        } else {
            this.packWrapperEl?.classList.add('is-opening');
            this._openTimer = setTimeout(enterCardsStage, PACK_OPEN_DELAY_MS);
        }
    }

    _renderCardsStage(results, playlistUrl, newlyUnlockedIds) {
        this._clearTimers();
        this._currentCards = [];

        if (this.stageTitleEl) {
            this.stageTitleEl.textContent = `🃏 ${this._caseLabel} Booster (${results.length} thẻ)`;
        }

        if (this.playlistBtn) {
            this.playlistBtn.href = playlistUrl || 'https://www.youtube.com';
            this.playlistBtn.classList.toggle('hidden', !playlistUrl);
        }

        if (this.flipAllBtn) {
            this.flipAllBtn.disabled = false;
            this.flipAllBtn.textContent = '✨ Lật tất cả';
        }

        if (!this.cardGridEl) return;
        this.cardGridEl.innerHTML = '';

        const frag = document.createDocumentFragment();
        const lastIdx = results.length - 1;

        results.forEach((item, index) => {
            const song = item?.song;
            if (!song) return;

            const rarity = String(song.rarity || 'PURPLE').toUpperCase();
            const isLastSlot = Boolean(item.isGuaranteedSlot) || index === lastIdx;
            const isNew = Boolean(song.id && newlyUnlockedIds.has(song.id));

            const cardEl = document.createElement('div');
            cardEl.className = `tcg-card ${getRarityClass(rarity)}${isLastSlot ? ' is-last-slot' : ''}`;
            cardEl.tabIndex = 0;
            cardEl.setAttribute('role', 'button');
            cardEl.setAttribute(
                'aria-label',
                isLastSlot ? `Lật thẻ số ${index + 1} — GOLD HIT SLOT` : `Lật thẻ số ${index + 1}`
            );

            if (isLastSlot) {
                const hitBadge = document.createElement('span');
                hitBadge.className = 'tcg-hit-slot-badge';
                hitBadge.textContent = '★ GOLD HIT';
                cardEl.appendChild(hitBadge);
            }

            const inner = document.createElement('div');
            inner.className = 'tcg-card-inner';

            // Back face
            const back = document.createElement('div');
            back.className = 'tcg-card-back';

            const slotNum = document.createElement('span');
            slotNum.className = 'tcg-slot-num';
            slotNum.textContent = isLastSlot ? `★ #${index + 1} / ${results.length}` : `#${index + 1} / ${results.length}`;

            const emblem = document.createElement('div');
            emblem.className = 'tcg-back-emblem';
            emblem.setAttribute('aria-hidden', 'true');
            const emblemIcon = document.createElement('span');
            emblemIcon.textContent = isLastSlot ? '★' : '🃏';
            emblem.appendChild(emblemIcon);

            const backBrand = document.createElement('span');
            backBrand.className = 'tcg-back-brand';
            backBrand.textContent = 'NHẤN ĐỂ LẬT';

            back.appendChild(slotNum);
            back.appendChild(emblem);
            if (isLastSlot) {
                const goldSlotLabel = document.createElement('span');
                goldSlotLabel.className = 'tcg-gold-slot-label';
                goldSlotLabel.textContent = '★ GOLD HIT SLOT ★';
                back.appendChild(goldSlotLabel);
            }
            back.appendChild(backBrand);

            // Front face
            const front = document.createElement('div');
            front.className = 'tcg-card-front';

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
            front.appendChild(preview);

            const details = document.createElement('div');
            details.className = 'card-details';

            const titleEl = document.createElement('h4');
            titleEl.className = 'tcg-song-title';
            titleEl.textContent = song.title || 'Unknown';
            titleEl.title = song.title || '';
            details.appendChild(titleEl);

            const artistEl = document.createElement('div');
            artistEl.className = 'tcg-song-artist';
            artistEl.textContent = song.artist || 'YouTube';
            artistEl.title = song.artist || '';
            details.appendChild(artistEl);

            const footer = document.createElement('div');
            footer.className = 'tcg-card-footer';

            const subEl = document.createElement('span');
            subEl.className = 'tcg-song-subgenre';
            subEl.textContent = typeof song.subgenre === 'string' ? song.subgenre.trim() : '';

            const badgeEl = document.createElement('span');
            badgeEl.className = 'tcg-rarity-badge';
            badgeEl.textContent = (item.isPity || (isLastSlot && rarity === 'GOLD')) ? '★ GOLD' : rarity;

            footer.appendChild(subEl);
            footer.appendChild(badgeEl);
            details.appendChild(footer);
            front.appendChild(details);

            inner.appendChild(back);
            inner.appendChild(front);
            cardEl.appendChild(inner);

            const cardEntry = {
                song,
                rarity,
                isPity: Boolean(item.isPity),
                isGuaranteedSlot: isLastSlot,
                isNew,
                flipped: false,
                el: cardEl
            };
            this._currentCards.push(cardEntry);

            const handleActivate = () => {
                this._handleCardActivate(cardEntry);
            };

            cardEl.addEventListener('click', handleActivate);
            cardEl.addEventListener('keydown', (e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    handleActivate();
                }
            });

            frag.appendChild(cardEl);
        });

        this.cardGridEl.appendChild(frag);
    }

    _handleCardActivate(entry) {
        if (!entry) return;

        if (!entry.flipped) {
            this._flipSingleCard(entry, { playAudio: true, triggerVfx: true });
            this._syncFlipAllButton();
        } else {
            // Already flipped -> open #resultModal in preview mode for immediate playback
            this.onOpenResult?.(entry.song, {
                isPity: entry.isPity,
                isNew: entry.isNew,
                isPreview: true
            });
        }
    }

    _flipSingleCard(entry, { playAudio = true, triggerVfx = true } = {}) {
        if (!entry || entry.flipped) return;
        entry.flipped = true;
        entry.el?.classList.add('is-flipped');
        entry.el?.setAttribute(
            'aria-label',
            `Nghe thử ${entry.song.title || ''} - ${entry.song.artist || ''}`.trim()
        );

        const isGoldCard = entry.rarity === 'GOLD' || entry.isPity || entry.isGuaranteedSlot;

        if (playAudio) {
            soundEngine.unlock();
            soundEngine.playWinSound(isGoldCard ? 'GOLD' : entry.rarity, entry.isPity);
        }

        if (triggerVfx && isGoldCard) {
            triggerGoldReveal();
        }
    }

    flipAllRemaining() {
        const unflipped = this._currentCards.filter((c) => !c.flipped);
        if (unflipped.length === 0) {
            this._syncFlipAllButton();
            return;
        }

        soundEngine.unlock();
        const lite = this._isLiteOrReducedMotion();
        const stagger = lite ? 0 : FLIP_STAGGER_MS;

        // Pick best rarity among newly flipped cards for celebratory chime & single GOLD burst
        const bestEntry = unflipped.reduce((best, curr) => {
            if (!best) return curr;
            const bestRank = (best.isPity ? 10 : 0) + (RARITY_RANK[best.rarity] || 0);
            const currRank = (curr.isPity ? 10 : 0) + (RARITY_RANK[curr.rarity] || 0);
            return currRank > bestRank ? curr : best;
        }, unflipped[0]);

        const anyGold = unflipped.some((c) => c.rarity === 'GOLD' || c.isPity || c.isGuaranteedSlot);

        if (this.flipAllBtn) {
            this.flipAllBtn.disabled = true;
        }

        if (stagger === 0) {
            for (const entry of unflipped) {
                this._flipSingleCard(entry, { playAudio: false, triggerVfx: false });
            }
            if (bestEntry) {
                soundEngine.playWinSound(anyGold ? 'GOLD' : bestEntry.rarity, bestEntry.isPity);
            }
            if (anyGold) {
                triggerGoldReveal();
            }
            this._syncFlipAllButton();
            return;
        }

        unflipped.forEach((entry, i) => {
            const timerId = setTimeout(() => {
                this._flipSingleCard(entry, { playAudio: false, triggerVfx: false });
                if (i < unflipped.length - 1) {
                    soundEngine.playTickSound(0.4 + (i / Math.max(1, unflipped.length)) * 0.5);
                } else {
                    if (bestEntry) {
                        soundEngine.playWinSound(anyGold ? 'GOLD' : bestEntry.rarity, bestEntry.isPity);
                    }
                    if (anyGold) {
                        triggerGoldReveal();
                    }
                    this._syncFlipAllButton();
                }
            }, i * stagger);
            this._flipTimers.push(timerId);
        });
    }

    _syncFlipAllButton() {
        if (!this.flipAllBtn) return;
        const remaining = this._currentCards.filter((c) => !c.flipped).length;
        if (remaining === 0) {
            this.flipAllBtn.disabled = true;
            this.flipAllBtn.textContent = '✓ Đã lật hết 5 thẻ';
        } else {
            this.flipAllBtn.disabled = false;
            this.flipAllBtn.textContent = `✨ Lật tất cả (còn ${remaining})`;
        }
    }

    resetToSealed() {
        this._clearTimers();
        this._isOpening = false;
        this._lastOpenTs = 0;
        this._currentCards = [];
        this._currentPlaylistUrl = '';

        this.packWrapperEl?.classList.remove('is-opening');
        if (this.openPackBtn) this.openPackBtn.disabled = false;
        if (this.cardGridEl) this.cardGridEl.innerHTML = '';

        this.cardsStageEl?.classList.add('hidden');
        this.sealedStageEl?.classList.remove('hidden');
    }

    /**
     * Sync booster pack branding & pool to the active case and reset back to Stage 1.
     * @param {string} caseId
     * @param {object|null} caseMeta
     * @param {Array<object>} songs
     */
    resetForCase(caseId, caseMeta, songs) {
        this._caseId = caseId || 'kpop';
        this._songs = Array.isArray(songs) ? songs : [];

        const metaMap = dataService.getCaseMetadataMap();
        const resolvedMeta = caseMeta || metaMap[this._caseId] || null;

        const shortName = this._caseId === 'custom'
            ? (caseMeta?.name || dataService.getCustomCase()?.name || 'CUSTOM')
            : (resolvedMeta?.shortName || resolvedMeta?.name || this._caseId.toUpperCase());
        const accent = this._caseId === 'custom'
            ? '#d32ce6'
            : (resolvedMeta?.accentColor || '#ffd700');
        const icon = this._caseId === 'custom'
            ? '✨'
            : (resolvedMeta?.icon || '🃏');

        this._caseLabel = shortName;

        if (this.packWrapperEl) {
            this.packWrapperEl.style.setProperty('--pack-accent', accent);
        }
        if (this.packCaseNameEl) {
            this.packCaseNameEl.textContent = `${shortName} PACK`;
        }
        if (this.packIconEl) {
            this.packIconEl.textContent = icon;
        }

        this.resetToSealed();
    }
}

export default TcgPackController;
