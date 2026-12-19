/**
 * Inventory Controller (#inventory)
 * - Live accent-insensitive Vietnamese search & rarity filter pills
 * - Collapsible section persisted via StorageService + compact/expand-all grid viewport
 * - Clickable & keyboard-accessible song cards that open #resultModal in preview mode
 * - Collection unlocked checkmarks + mqdefault 16:9 thumbnails with shimmer cleanup
 */

import {
    bindThumbnail,
    getDisplayGroup,
    getRarityClass,
    normalizeText
} from './utils.js';

export class InventoryController {
    /**
     * @param {{
     *   onSelectSong?: (song: object) => void,
     *   onCollapseChange?: (collapsed: boolean) => void
     * }} [callbacks={}]
     */
    constructor({ onSelectSong, onCollapseChange } = {}) {
        this.onSelectSong = onSelectSong;
        this.onCollapseChange = onCollapseChange;

        this.headingEl = document.getElementById('inventoryHeading');
        this.countEl = document.getElementById('inventoryCount');
        this.toggleBtn = document.getElementById('toggleInventoryBtn');
        this.toggleLabelEl = document.getElementById('toggleInventoryLabel');
        this.bodyEl = document.getElementById('inventoryBody');

        this.searchInput = document.getElementById('inventorySearch');
        this.clearSearchBtn = document.getElementById('clearSearchBtn');
        this.rarityButtons = Array.from(document.querySelectorAll('.rarity-filter-btn'));

        this.gridWrapEl = document.getElementById('inventoryGridWrap');
        this.gridEl = document.getElementById('inventory');
        this.expandAllBtn = document.getElementById('expandAllInventoryBtn');

        this._songs = [];
        this._songById = new Map();
        this._unlockedSet = new Set();
        this._searchQuery = '';
        this._rarityFilter = 'ALL';
        this._isCollapsed = false;
        this._isExpanded = false;

        this._bindEvents();
    }

    _bindEvents() {
        // Collapsible inventory header toggle
        this.toggleBtn?.addEventListener('click', () => {
            this.setCollapsed(!this._isCollapsed, true);
        });

        // Search input
        this.searchInput?.addEventListener('input', () => {
            this._searchQuery = this.searchInput.value;
            this._updateClearSearchVisibility();
            this._renderGrid();
        });

        // Clear search button
        this.clearSearchBtn?.addEventListener('click', () => {
            this._searchQuery = '';
            if (this.searchInput) {
                this.searchInput.value = '';
                this.searchInput.focus();
            }
            this._updateClearSearchVisibility();
            this._renderGrid();
        });

        // Rarity filter pills
        this.rarityButtons.forEach((btn) => {
            btn.addEventListener('click', () => {
                const rarity = btn.dataset.rarity || 'ALL';
                this.setRarityFilter(rarity);
            });
        });

        // Expand / Collapse full scrollable grid
        this.expandAllBtn?.addEventListener('click', () => {
            this._isExpanded = !this._isExpanded;
            this._syncExpandAllButton();
        });

        // Event delegation for card click & keyboard activation
        this.gridEl?.addEventListener('click', (e) => {
            const resetBtn = e.target.closest('[data-action="reset-filters"]');
            if (resetBtn) {
                this.resetFilters();
                return;
            }

            const card = e.target.closest('.inventory-card');
            if (!card) return;
            const song = this._songById.get(card.dataset.songId);
            if (song) {
                this.onSelectSong?.(song);
            }
        });

        this.gridEl?.addEventListener('keydown', (e) => {
            if (e.key !== 'Enter' && e.key !== ' ') return;
            const card = e.target.closest('.inventory-card');
            if (!card) return;
            e.preventDefault();
            const song = this._songById.get(card.dataset.songId);
            if (song) {
                this.onSelectSong?.(song);
            }
        });
    }

    /**
     * Load a new case's songs and render inventory.
     * @param {Array<object>} songs
     * @param {{ caseName?: string, unlockedIds?: string[] }} [options={}]
     */
    setSongs(songs, { caseName, unlockedIds } = {}) {
        this._songs = Array.isArray(songs) ? songs : [];
        this._songById.clear();
        for (const song of this._songs) {
            if (song?.id) {
                this._songById.set(song.id, song);
            }
        }

        if (Array.isArray(unlockedIds)) {
            this._unlockedSet = new Set(unlockedIds);
        }

        if (this.headingEl) {
            this.headingEl.textContent = caseName
                ? `Vật phẩm trong hòm — ${caseName}`
                : 'Vật phẩm trong hòm';
        }

        // Reset scroll & expand state on case switch for tidy layout
        this._isExpanded = false;
        if (this.gridWrapEl) {
            this.gridWrapEl.scrollTop = 0;
        }

        this._renderGrid();
    }

    /**
     * Update unlocked collection badges without rebuilding search/filter state.
     * @param {string[]} unlockedIds
     */
    setUnlockedIds(unlockedIds) {
        this._unlockedSet = new Set(Array.isArray(unlockedIds) ? unlockedIds : []);
        if (!this.gridEl) return;

        const cards = this.gridEl.querySelectorAll('.inventory-card');
        cards.forEach((card) => {
            const id = card.dataset.songId;
            const isUnlocked = Boolean(id && this._unlockedSet.has(id));
            const existingBadge = card.querySelector('.unlocked-badge');
            if (isUnlocked && !existingBadge) {
                const preview = card.querySelector('.card-preview');
                if (preview) {
                    const badge = document.createElement('span');
                    badge.className = 'unlocked-badge';
                    badge.title = 'Đã mở khóa trong bộ sưu tập';
                    badge.textContent = '✓';
                    preview.appendChild(badge);
                }
            } else if (!isUnlocked && existingBadge) {
                existingBadge.remove();
            }
        });
    }

    setCollapsed(collapsed, notify = false) {
        this._isCollapsed = Boolean(collapsed);
        this.bodyEl?.classList.toggle('is-collapsed', this._isCollapsed);
        this.toggleBtn?.setAttribute('aria-expanded', String(!this._isCollapsed));
        if (this.toggleLabelEl) {
            this.toggleLabelEl.textContent = this._isCollapsed ? 'Mở rộng' : 'Thu gọn';
        }
        if (notify) {
            this.onCollapseChange?.(this._isCollapsed);
        }
    }

    setRarityFilter(rarity) {
        this._rarityFilter = String(rarity || 'ALL').toUpperCase();
        this.rarityButtons.forEach((btn) => {
            const isActive = (btn.dataset.rarity || 'ALL').toUpperCase() === this._rarityFilter;
            btn.classList.toggle('active', isActive);
            btn.setAttribute('aria-pressed', String(isActive));
        });
        this._renderGrid();
    }

    resetFilters() {
        this._searchQuery = '';
        if (this.searchInput) {
            this.searchInput.value = '';
        }
        this._updateClearSearchVisibility();
        this.setRarityFilter('ALL');
    }

    _updateClearSearchVisibility() {
        this.clearSearchBtn?.classList.toggle('hidden', !this._searchQuery.trim());
    }

    _getFilteredSongs() {
        const query = normalizeText(this._searchQuery);
        return this._songs.filter((song) => {
            if (!song) return false;

            if (this._rarityFilter !== 'ALL') {
                const songRarity = String(song.rarity || 'PURPLE').toUpperCase();
                if (songRarity !== this._rarityFilter) return false;
            }

            if (query) {
                const haystack = normalizeText(
                    `${song.title || ''} ${song.artist || ''} ${song.group || ''}`
                );
                if (!haystack.includes(query)) return false;
            }

            return true;
        });
    }

    _syncExpandAllButton(filteredCount) {
        if (!this.expandAllBtn || !this.gridWrapEl) return;
        const count = typeof filteredCount === 'number' ? filteredCount : this._getFilteredSongs().length;

        if (count <= 10) {
            this.expandAllBtn.classList.add('hidden');
            this.gridWrapEl.classList.remove('is-expanded');
            return;
        }

        this.expandAllBtn.classList.remove('hidden');
        this.gridWrapEl.classList.toggle('is-expanded', this._isExpanded);
        this.expandAllBtn.textContent = this._isExpanded
            ? 'Thu gọn danh sách'
            : `Mở rộng toàn bộ (${count} bài)`;
    }

    _createInventoryCard(song) {
        const rarity = String(song.rarity || 'PURPLE').toUpperCase();
        const card = document.createElement('div');
        card.className = `inventory-card ${getRarityClass(rarity)}`;
        card.tabIndex = 0;
        card.setAttribute('role', 'button');
        card.setAttribute('aria-label', `Nghe thử ${song.title || ''} - ${song.artist || ''}`.trim());
        card.dataset.songId = song.id || '';

        const preview = document.createElement('div');
        preview.className = 'card-preview';

        const thumbWrap = document.createElement('div');
        thumbWrap.className = 'thumb-wrap is-loading';

        const img = document.createElement('img');
        img.alt = `${song.title || 'Song'} - ${song.artist || ''}`.trim();
        img.loading = 'lazy';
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

        // Unlocked badge
        if (song.id && this._unlockedSet.has(song.id)) {
            const badge = document.createElement('span');
            badge.className = 'unlocked-badge';
            badge.title = 'Đã mở khóa trong bộ sưu tập';
            badge.textContent = '✓';
            preview.appendChild(badge);
        }

        card.appendChild(preview);

        // Fast 16:9 mqdefault thumbnail with fallback & shimmer cleanup
        bindThumbnail(img, thumbWrap, song.youtubeId || '', 'mqdefault');

        const details = document.createElement('div');
        details.className = 'card-details';

        // Only render .card-group when distinct from artist (fixes US-UK duplicate lines)
        const displayGroup = getDisplayGroup(song);
        if (displayGroup) {
            const groupEl = document.createElement('div');
            groupEl.className = 'card-group';
            groupEl.textContent = displayGroup;
            details.appendChild(groupEl);
        }

        const titleEl = document.createElement('h3');
        titleEl.className = 'card-title';
        titleEl.textContent = song.title || 'Unknown';
        titleEl.title = song.title || '';
        details.appendChild(titleEl);

        const footer = document.createElement('div');
        footer.className = 'card-footer';

        const artistEl = document.createElement('span');
        artistEl.className = 'card-artist';
        artistEl.textContent = song.artist || '';
        artistEl.title = song.artist || '';

        const badgeEl = document.createElement('span');
        badgeEl.className = 'card-badge';
        badgeEl.textContent = rarity;

        footer.appendChild(artistEl);
        footer.appendChild(badgeEl);
        details.appendChild(footer);
        card.appendChild(details);

        return card;
    }

    _renderGrid() {
        if (!this.gridEl) return;

        const filtered = this._getFilteredSongs();
        const total = this._songs.length;

        if (this.countEl) {
            this.countEl.textContent =
                filtered.length === total
                    ? `${total} bài hát`
                    : `${filtered.length} / ${total} bài hát`;
        }

        this.gridEl.innerHTML = '';

        if (filtered.length === 0) {
            const empty = document.createElement('div');
            empty.className = 'inventory-empty';

            const msg = document.createElement('p');
            msg.style.margin = '0 0 12px';
            msg.textContent =
                total === 0
                    ? 'Hòm nhạc này chưa có bài hát nào. Hãy tạo hòm tự chọn để bắt đầu!'
                    : 'Không tìm thấy bài hát phù hợp với từ khóa hoặc bộ lọc độ hiếm.';
            empty.appendChild(msg);

            if (total > 0) {
                const resetBtn = document.createElement('button');
                resetBtn.type = 'button';
                resetBtn.className = 'btn-secondary';
                resetBtn.dataset.action = 'reset-filters';
                resetBtn.textContent = '↺ Đặt lại bộ lọc';
                empty.appendChild(resetBtn);
            }

            this.gridEl.appendChild(empty);
            this._syncExpandAllButton(0);
            return;
        }

        const frag = document.createDocumentFragment();
        for (const song of filtered) {
            frag.appendChild(this._createInventoryCard(song));
        }
        this.gridEl.appendChild(frag);

        this._syncExpandAllButton(filtered.length);
    }
}

export default InventoryController;
