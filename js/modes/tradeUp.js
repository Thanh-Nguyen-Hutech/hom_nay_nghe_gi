/**
 * Mode 4: CS2 Trade-Up Contract Controller (#tradeUpSection)
 * - Trade 5 same-rarity owned built-in songs (PURPLE->PINK, PINK->RED, RED->GOLD)
 * - Live CS2 source-case probability breakdown (partial on 1..4 slots, exact via computeTradeUpOdds on 5/5)
 * - Atomic inventory consumption & unlock persistence via storageService.recordTradeUp()
 */

import { dataService } from '../services/dataService.js';
import { storageService } from '../services/storageService.js';
import {
    TRADEUP_NEXT_RARITY,
    TRADEUP_REQUIRED_COUNT,
    computeTradeUpOdds,
    executeTradeUp
} from '../services/randomEngine.js';
import { soundEngine } from '../sound.js';
import { triggerGoldReveal } from '../vfx.js';
import { bindThumbnail, getRarityClass, showToast } from '../utils.js';

const TARGET_RARITY_CLASSES = ['rarity-pink', 'rarity-red', 'rarity-gold'];

export class TradeUpController {
    /**
     * @param {{
     *   onOpenResult?: (song: object, meta: { isPity?: boolean, isNew?: boolean, isPreview?: boolean, skipVfx?: boolean }) => void,
     *   onTradeUpComplete?: () => void,
     *   onGoOpenPack?: () => void
     * }} [callbacks={}]
     */
    constructor({ onOpenResult, onTradeUpComplete, onGoOpenPack } = {}) {
        this.onOpenResult = onOpenResult;
        this.onTradeUpComplete = onTradeUpComplete;
        this.onGoOpenPack = onGoOpenPack;

        this.sectionEl = document.getElementById('tradeUpSection');
        this.ownedSummaryEl = document.getElementById('tradeUpOwnedSummary');
        this.tierBtns = Array.from(document.querySelectorAll('.tradeup-tier-btn'));
        this.ownedGridEl = document.getElementById('tradeUpOwnedGrid');
        this.emptyStateEl = document.getElementById('tradeUpEmptyState');
        this.emptyTitleEl = document.getElementById('tradeUpEmptyTitle');
        this.emptyDescEl = document.getElementById('tradeUpEmptyDesc');
        this.goOpenBtn = document.getElementById('tradeUpGoOpenBtn');

        this.slotCountEl = document.getElementById('tradeUpSlotCount');
        this.slotsGridEl = document.getElementById('tradeUpSlotsGrid');
        this.targetBadgeEl = document.getElementById('tradeUpTargetBadge');
        this.oddsBarEl = document.getElementById('tradeUpOddsBar');
        this.oddsRowsEl = document.getElementById('tradeUpOddsRows');
        this.signInputEl = document.getElementById('tradeUpSignInput');
        this.stampEl = document.getElementById('tradeUpStamp');
        this.executeBtn = document.getElementById('executeTradeUpBtn');
        this.clearBtn = document.getElementById('clearTradeUpBtn');

        this._selectedTier = 'PURPLE';
        this._slots = []; // Array<object> up to 5 song objects
        this._allSongsByCase = {};
        this._songById = new Map();
        this._catalogLoaded = false;
        this._loadingPromise = null;

        this._bindEvents();
        this._renderSlots();
        this._renderOdds();
    }

    _bindEvents() {
        this.tierBtns.forEach((btn) => {
            btn.addEventListener('click', () => {
                const tier = (btn.dataset.tier || 'PURPLE').toUpperCase();
                if (!TRADEUP_NEXT_RARITY[tier]) return;
                this.setTier(tier);
            });
        });

        this.clearBtn?.addEventListener('click', () => {
            if (this._slots.length === 0) return;
            this._slots = [];
            this._renderAll();
        });

        this.executeBtn?.addEventListener('click', () => {
            this._handleExecute();
        });

        this.goOpenBtn?.addEventListener('click', () => {
            this.onGoOpenPack?.();
        });
    }

    async _ensureCatalog() {
        if (this._catalogLoaded) return;
        if (!this._loadingPromise) {
            this._loadingPromise = dataService
                .loadAllBuiltInSongs()
                .then(({ byCase, all }) => {
                    this._allSongsByCase = byCase || {};
                    this._songById.clear();
                    for (const song of all || []) {
                        if (song?.id) {
                            this._songById.set(song.id, song);
                        }
                    }
                    this._catalogLoaded = true;
                })
                .catch((err) => {
                    console.error('[TradeUpController] Failed to load built-in catalog:', err);
                })
                .finally(() => {
                    this._loadingPromise = null;
                });
        }
        await this._loadingPromise;
    }

    /**
     * Refresh Trade-Up inventory & contract state from StorageService + DataService.
     */
    async refresh() {
        await this._ensureCatalog();
        this._pruneInvalidSlots();
        this._renderAll();
    }

    setTier(tier) {
        const upper = String(tier || 'PURPLE').toUpperCase();
        if (!TRADEUP_NEXT_RARITY[upper]) return;
        if (this._selectedTier === upper) return;

        this._selectedTier = upper;
        this._slots = [];

        this.tierBtns.forEach((btn) => {
            const isActive = (btn.dataset.tier || '').toUpperCase() === upper;
            btn.classList.toggle('active', isActive);
            btn.setAttribute('aria-selected', String(isActive));
        });

        this._renderAll();
    }

    /**
     * Remove any selected slot entries if user's owned copies dropped (e.g. after backup restore).
     */
    _pruneInvalidSlots() {
        const ownedMap = storageService.getOwnedInventoryMap();
        const usedCounts = new Map();
        const validSlots = [];

        for (const song of this._slots) {
            if (!song?.id) continue;
            if (String(song.rarity || '').toUpperCase() !== this._selectedTier) continue;
            const totalOwned = ownedMap[song.id] || 0;
            const alreadyUsed = usedCounts.get(song.id) || 0;
            if (alreadyUsed < totalOwned) {
                usedCounts.set(song.id, alreadyUsed + 1);
                validSlots.push(song);
            }
        }

        this._slots = validSlots.slice(0, TRADEUP_REQUIRED_COUNT);
    }

    _getUsedCountMap() {
        const used = new Map();
        for (const song of this._slots) {
            if (!song?.id) continue;
            used.set(song.id, (used.get(song.id) || 0) + 1);
        }
        return used;
    }

    _addSongToSlot(song) {
        if (!song?.id) return;
        if (this._slots.length >= TRADEUP_REQUIRED_COUNT) {
            showToast('Đã đủ 5/5 thẻ! Hãy bấm KÝ & ĐỔI THẺ hoặc gỡ bớt 1 thẻ.', 'info', 2200);
            return;
        }

        const ownedCount = storageService.getOwnedCount(song.id);
        const usedCount = this._getUsedCountMap().get(song.id) || 0;
        if (usedCount >= ownedCount) return;

        soundEngine.unlock();
        soundEngine.playTickSound(0.25 + (this._slots.length / TRADEUP_REQUIRED_COUNT) * 0.65);

        this._slots.push(song);
        this._renderAll();
    }

    _removeSlotAt(index) {
        if (index < 0 || index >= this._slots.length) return;
        this._slots.splice(index, 1);
        soundEngine.playTickSound(0.2);
        this._renderAll();
    }

    _getCaseShortLabel(caseId) {
        const metaMap = dataService.getCaseMetadataMap();
        const meta = metaMap[caseId];
        return meta?.shortName || meta?.name || String(caseId || '').toUpperCase();
    }

    _renderAll() {
        this._renderOwnedGrid();
        this._renderSlots();
        this._renderOdds();
    }

    _renderOwnedGrid() {
        if (!this.ownedGridEl) return;

        const ownedMap = storageService.getOwnedInventoryMap();
        const usedMap = this._getUsedCountMap();
        const tier = this._selectedTier;
        const targetTier = TRADEUP_NEXT_RARITY[tier] || 'PINK';

        const ownedEntries = [];
        let totalCopiesInTier = 0;

        for (const [songId, count] of Object.entries(ownedMap)) {
            if (!Number.isFinite(count) || count <= 0) continue;
            const song = this._songById.get(songId);
            if (!song) continue;
            if (String(song.rarity || '').toUpperCase() !== tier) continue;

            const used = usedMap.get(songId) || 0;
            const remaining = Math.max(0, count - used);
            totalCopiesInTier += count;
            ownedEntries.push({ song, owned: count, used, remaining });
        }

        // Sort: songs with higher remaining copies first, then by caseId & title
        ownedEntries.sort((a, b) => {
            if (b.remaining !== a.remaining) return b.remaining - a.remaining;
            const caseCmp = String(a.song.caseId || '').localeCompare(String(b.song.caseId || ''));
            if (caseCmp !== 0) return caseCmp;
            return String(a.song.title || '').localeCompare(String(b.song.title || ''), 'vi');
        });

        if (this.ownedSummaryEl) {
            this.ownedSummaryEl.textContent = `${totalCopiesInTier} thẻ ${tier} khả dụng`;
        }

        this.ownedGridEl.innerHTML = '';

        if (ownedEntries.length > 0) {
            this.ownedGridEl.classList.remove('hidden');
            const frag = document.createDocumentFragment();
            const slotsFull = this._slots.length >= TRADEUP_REQUIRED_COUNT;

            for (const entry of ownedEntries) {
                const { song, used, remaining } = entry;
                const caseId = song.caseId || dataService.getSongCaseId(song.id) || 'kpop';
                const isDisabled = remaining <= 0 || slotsFull;

                const btn = document.createElement('button');
                btn.type = 'button';
                btn.className = `tradeup-item ${getRarityClass(tier)}${used > 0 ? ' is-selected' : ''}${isDisabled ? ' is-disabled' : ''}`;
                btn.disabled = isDisabled;
                btn.setAttribute(
                    'aria-label',
                    `Chọn ${song.title} (${this._getCaseShortLabel(caseId)}), còn x${remaining}`
                );

                const thumbWrap = document.createElement('div');
                thumbWrap.className = 'tradeup-item-thumb-wrap';

                const img = document.createElement('img');
                img.className = 'tradeup-item-thumb';
                img.alt = song.title || 'Song';
                img.loading = 'lazy';
                img.decoding = 'async';
                bindThumbnail(img, null, song.youtubeId || '', 'mqdefault');

                const caseTag = document.createElement('span');
                caseTag.className = 'tradeup-case-tag';
                caseTag.textContent = this._getCaseShortLabel(caseId);

                const copyBadge = document.createElement('span');
                copyBadge.className = 'tradeup-copy-badge';
                copyBadge.textContent = `x${remaining}`;

                thumbWrap.appendChild(img);
                thumbWrap.appendChild(caseTag);
                thumbWrap.appendChild(copyBadge);

                const info = document.createElement('div');
                info.className = 'tradeup-item-info';

                const titleEl = document.createElement('div');
                titleEl.className = 'tradeup-item-title';
                titleEl.textContent = song.title || 'Unknown';
                titleEl.title = song.title || '';

                const artistEl = document.createElement('div');
                artistEl.className = 'tradeup-item-artist';
                artistEl.textContent = song.artist || '';
                artistEl.title = song.artist || '';

                info.appendChild(titleEl);
                info.appendChild(artistEl);

                btn.appendChild(thumbWrap);
                btn.appendChild(info);

                btn.addEventListener('click', () => {
                    this._addSongToSlot(song);
                });

                frag.appendChild(btn);
            }

            this.ownedGridEl.appendChild(frag);
        } else {
            this.ownedGridEl.classList.add('hidden');
        }

        // Show helpful empty/insufficient state when user has fewer than 5 total copies in selected tier
        if (this.emptyStateEl) {
            const insufficient = totalCopiesInTier < TRADEUP_REQUIRED_COUNT;
            this.emptyStateEl.classList.toggle('hidden', !insufficient);
            if (insufficient) {
                const needed = TRADEUP_REQUIRED_COUNT - totalCopiesInTier;
                if (this.emptyTitleEl) {
                    this.emptyTitleEl.textContent = totalCopiesInTier === 0
                        ? `Chưa có thẻ bậc ${tier} nào`
                        : `Đang có ${totalCopiesInTier}/${TRADEUP_REQUIRED_COUNT} thẻ ${tier} (cần thêm ${needed} thẻ)`;
                }
                if (this.emptyDescEl) {
                    this.emptyDescEl.textContent =
                        `Mở thêm hòm ở chế độ Quay Hòm, Xé Túi Mù hoặc Xé Gói TCG để thu thập đủ 5 thẻ ${tier} và nâng bậc lên ${targetTier}!`;
                }
            }
        }
    }

    _renderSlots() {
        if (this.slotCountEl) {
            this.slotCountEl.textContent = `${this._slots.length} / ${TRADEUP_REQUIRED_COUNT} thẻ`;
        }

        if (!this.slotsGridEl) return;
        this.slotsGridEl.innerHTML = '';

        const frag = document.createDocumentFragment();
        const tier = this._selectedTier;

        for (let i = 0; i < TRADEUP_REQUIRED_COUNT; i += 1) {
            const song = this._slots[i] || null;
            const slotBtn = document.createElement('button');
            slotBtn.type = 'button';

            if (song) {
                slotBtn.className = `tradeup-slot is-filled ${getRarityClass(tier)}`;
                slotBtn.setAttribute('aria-label', `Gỡ ${song.title} khỏi ô số ${i + 1}`);
                slotBtn.title = `${song.title} — Nhấn để gỡ khỏi hợp đồng`;

                const img = document.createElement('img');
                img.className = 'tradeup-slot-thumb';
                img.alt = song.title || 'Song';
                img.decoding = 'async';
                bindThumbnail(img, null, song.youtubeId || '', 'mqdefault');

                const name = document.createElement('span');
                name.className = 'tradeup-slot-name';
                name.textContent = song.title || 'Song';

                const removeOverlay = document.createElement('span');
                removeOverlay.className = 'tradeup-slot-remove';
                removeOverlay.setAttribute('aria-hidden', 'true');
                removeOverlay.textContent = '×';

                slotBtn.appendChild(img);
                slotBtn.appendChild(name);
                slotBtn.appendChild(removeOverlay);

                slotBtn.addEventListener('click', () => {
                    this._removeSlotAt(i);
                });
            } else {
                slotBtn.className = 'tradeup-slot';
                slotBtn.disabled = true;
                slotBtn.setAttribute('aria-label', `Ô nguyên liệu trống số ${i + 1}`);
                slotBtn.textContent = `#${i + 1}`;
            }

            frag.appendChild(slotBtn);
        }

        this.slotsGridEl.appendChild(frag);
    }

    /**
     * Compute partial odds for 1..4 slots or exact official odds via computeTradeUpOdds for 5/5 slots.
     */
    _computeDisplayOdds() {
        const targetRarity = TRADEUP_NEXT_RARITY[this._selectedTier] || 'PINK';

        if (this._slots.length === 0) {
            return { isComplete: false, valid: false, targetRarity, breakdown: [] };
        }

        if (this._slots.length === TRADEUP_REQUIRED_COUNT) {
            const exact = computeTradeUpOdds({
                inputSongs: this._slots,
                allSongsByCase: this._allSongsByCase
            });
            return {
                isComplete: true,
                valid: exact.valid,
                error: exact.error,
                targetRarity: exact.targetRarity || targetRarity,
                breakdown: exact.valid ? exact.breakdown : []
            };
        }

        // Live partial preview for 1..4 selected slots
        const counts = new Map();
        for (const song of this._slots) {
            const caseId = song.caseId || dataService.getSongCaseId(song.id) || 'kpop';
            counts.set(caseId, (counts.get(caseId) || 0) + 1);
        }

        const eligible = [];
        let totalSlots = 0;
        for (const [caseId, count] of counts.entries()) {
            const pool = this._allSongsByCase[caseId] || [];
            const targetPool = pool.filter(
                (s) => s && String(s.rarity || '').toUpperCase() === targetRarity
            );
            if (targetPool.length > 0) {
                eligible.push({ caseId, count, poolCount: targetPool.length });
                totalSlots += count;
            }
        }

        const breakdown = eligible
            .map((entry) => ({
                caseId: entry.caseId,
                count: entry.count,
                percent: totalSlots > 0 ? Math.round((entry.count / totalSlots) * 10000) / 100 : 0,
                poolCount: entry.poolCount
            }))
            .sort((a, b) => (b.count - a.count) || a.caseId.localeCompare(b.caseId));

        return {
            isComplete: false,
            valid: false,
            targetRarity,
            breakdown
        };
    }

    _renderOdds() {
        const targetRarity = TRADEUP_NEXT_RARITY[this._selectedTier] || 'PINK';

        if (this.targetBadgeEl) {
            this.targetBadgeEl.classList.remove(...TARGET_RARITY_CLASSES);
            this.targetBadgeEl.classList.add(getRarityClass(targetRarity));
            this.targetBadgeEl.textContent = `→ ${targetRarity}`;
        }

        const odds = this._computeDisplayOdds();
        const isReady = odds.isComplete && odds.valid;

        this.stampEl?.classList.toggle('is-ready', isReady);
        if (this.executeBtn) {
            this.executeBtn.disabled = !isReady;
        }
        if (this.clearBtn) {
            this.clearBtn.disabled = this._slots.length === 0;
        }

        if (this.oddsBarEl) {
            this.oddsBarEl.innerHTML = '';
            for (const entry of odds.breakdown) {
                const seg = document.createElement('div');
                seg.className = 'tradeup-odds-segment';
                seg.dataset.genre = entry.caseId;
                seg.style.width = `${entry.percent}%`;
                seg.title = `${this._getCaseShortLabel(entry.caseId)}: ${entry.percent}%`;
                this.oddsBarEl.appendChild(seg);
            }
        }

        if (this.oddsRowsEl) {
            this.oddsRowsEl.innerHTML = '';
            if (odds.breakdown.length === 0) {
                const empty = document.createElement('div');
                empty.className = 'tradeup-odds-empty';
                empty.textContent = odds.error
                    ? odds.error
                    : 'Chọn thẻ từ kho bên trái để xem tỉ lệ đầu ra theo từng hòm';
                this.oddsRowsEl.appendChild(empty);
            } else {
                const denom = this._slots.length;
                const frag = document.createDocumentFragment();
                for (const entry of odds.breakdown) {
                    const row = document.createElement('div');
                    row.className = 'tradeup-odds-row';

                    const label = document.createElement('span');
                    label.className = 'tradeup-odds-label';

                    const dot = document.createElement('span');
                    dot.className = 'tradeup-genre-dot';
                    dot.dataset.genre = entry.caseId;

                    const text = document.createElement('span');
                    text.textContent = this._getCaseShortLabel(entry.caseId);

                    label.appendChild(dot);
                    label.appendChild(text);

                    const pctEl = document.createElement('span');
                    pctEl.className = 'tradeup-odds-pct';
                    const pctStr = Number.isInteger(entry.percent)
                        ? `${entry.percent}%`
                        : `${entry.percent.toFixed(1)}%`;
                    pctEl.textContent = `${pctStr} (${entry.count}/${denom})`;

                    row.appendChild(label);
                    row.appendChild(pctEl);
                    frag.appendChild(row);
                }
                this.oddsRowsEl.appendChild(frag);
            }
        }
    }

    _handleExecute() {
        if (this._slots.length !== TRADEUP_REQUIRED_COUNT) return;

        soundEngine.unlock();

        const inputSongs = [...this._slots];
        const result = executeTradeUp({
            inputSongs,
            allSongsByCase: this._allSongsByCase
        });

        if (!result.ok || !result.song) {
            showToast(`❌ ${result.error || 'Không thể thực hiện Trade-Up Contract.'}`, 'error');
            return;
        }

        const consumedIds = inputSongs.map((s) => s.id);
        const persisted = storageService.recordTradeUp({
            consumedIds,
            outputSong: result.song,
            outputCaseId: result.outputCaseId
        });

        if (!persisted.ok) {
            showToast(`❌ ${persisted.error || 'Không đủ nguyên liệu để ký hợp đồng.'}`, 'error');
            this._pruneInvalidSlots();
            this._renderAll();
            return;
        }

        const outRarity = String(result.song.rarity || result.targetRarity || 'PINK').toUpperCase();
        soundEngine.playWinSound(outRarity, false);
        if (outRarity === 'GOLD') {
            triggerGoldReveal();
        }

        // Clear slots and refresh Trade-Up inventory immediately
        this._slots = [];
        this._renderAll();
        this.onTradeUpComplete?.();

        const signer = this.signInputEl?.value.trim();
        const toastPrefix = signer ? `⚖️ ${signer} đã Trade-Up thành công` : '⚖️ Trade-Up thành công';
        showToast(`${toastPrefix}: ${result.song.title} (${outRarity})!`, 'success', 3600);

        // Open #resultModal to celebrate & play the crafted song
        this.onOpenResult?.(result.song, {
            isPity: false,
            isNew: Boolean(persisted.isNewUnlock),
            isPreview: false,
            skipVfx: true
        });
    }
}

export default TradeUpController;
