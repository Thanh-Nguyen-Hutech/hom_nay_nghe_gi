/**
 * Cohesive Modal Controller (5 Modals)
 * 1. #resultModal     — Single Spin & Preview (Embedded YouTube iframe + Quick Links)
 * 2. #spinFiveModal   — Spin x5 Batch Results + Temporary YouTube Playlist
 * 3. #collectionModal — Collection Stats, Spin History & Backup/Restore
 * 4. #customCaseModal — Custom Case Creator & ?custom=... Share URL
 * 5. #aboutModal      — About Project & Drop Rates
 */

import { dataService, getExternalLinks } from './services/dataService.js';
import { storageService } from './services/storageService.js';
import { exportBackup, importBackup } from './services/backupService.js';
import {
    YOUTUBE_ID_REGEX,
    buildCustomCaseSongs,
    buildShareUrl,
    extractYoutubeId,
    fetchBatchYoutubeMetadata,
    parseYoutubeLinks
} from './services/customCaseService.js';
import {
    FALLBACK_THUMB_SVG,
    bindThumbnail,
    copyToClipboard,
    formatRelativeTime,
    getDisplayGroup,
    getRarityClass,
    showToast
} from './utils.js';
import { triggerGoldReveal } from './vfx.js';

const RARITY_CLASSES = ['rarity-gold', 'rarity-red', 'rarity-pink', 'rarity-purple', 'rarity-blue'];

export class ModalController {
    /**
     * @param {{
     *   onSpinFiveAgain?: () => void,
     *   onStateRestored?: () => void,
     *   onCustomCaseSaved?: (customCase: { name: string, songs: Array<object> }) => void,
     *   onCustomCaseReset?: () => void,
     *   onResultOpen?: (song: object, meta: { hasValidYt: boolean, isPreview: boolean, isPity: boolean }) => void,
     *   onResultClose?: () => void
     * }} [callbacks={}]
     */
    constructor({
        onSpinFiveAgain,
        onStateRestored,
        onCustomCaseSaved,
        onCustomCaseReset,
        onResultOpen,
        onResultClose
    } = {}) {
        this.onSpinFiveAgain = onSpinFiveAgain;
        this.onStateRestored = onStateRestored;
        this.onCustomCaseSaved = onCustomCaseSaved;
        this.onCustomCaseReset = onCustomCaseReset;
        this.onResultOpen = onResultOpen;
        this.onResultClose = onResultClose;

        this._openStack = [];
        this._isResultOpen = false;
        this._currentPlaylistUrl = '';
        this._isSavingCustomCase = false;

        this._cacheElements();
        this._bindEvents();
    }

    _cacheElements() {
        // 1. Result Modal
        this.resultModal = document.getElementById('resultModal');
        this.closeModalBtn = document.getElementById('closeModalBtn');
        this.acceptModalBtn = document.getElementById('acceptModalBtn');
        this.modalRarity = document.getElementById('modalRarity');
        this.badgePity = document.getElementById('badgePity');
        this.badgeNew = document.getElementById('badgeNew');
        this.badgePreview = document.getElementById('badgePreview');
        this.modalPlayer = document.getElementById('modalPlayer');
        this.modalImage = document.getElementById('modalImage');
        this.modalTitle = document.getElementById('modalTitle');
        this.modalSubtitle = document.getElementById('modalSubtitle');
        this.modalYoutubeBtn = document.getElementById('modalYoutubeBtn');
        this.modalSpotifyBtn = document.getElementById('modalSpotifyBtn');
        this.modalZingBtn = document.getElementById('modalZingBtn');

        // 2. Spin x5 Modal
        this.spinFiveModal = document.getElementById('spinFiveModal');
        this.closeSpinFiveBtn = document.getElementById('closeSpinFiveBtn');
        this.spinFiveBadges = document.getElementById('spinFiveBadges');
        this.spinFiveGrid = document.getElementById('spinFiveGrid');
        this.openPlaylistBtn = document.getElementById('openPlaylistBtn');
        this.copyPlaylistBtn = document.getElementById('copyPlaylistBtn');
        this.spinFiveAgainBtn = document.getElementById('spinFiveAgainBtn');

        // 3. Collection & History Modal
        this.collectionModal = document.getElementById('collectionModal');
        this.closeCollectionBtn = document.getElementById('closeCollectionBtn');
        this.collectionTabBtns = Array.from(
            this.collectionModal?.querySelectorAll('.modal-tab-btn') || []
        );
        this.tabPanelStats = document.getElementById('tabPanelStats');
        this.tabPanelHistory = document.getElementById('tabPanelHistory');
        this.tabPanelBackup = document.getElementById('tabPanelBackup');

        this.collectionProgressText = document.getElementById('collectionProgressText');
        this.collectionProgressFill = document.getElementById('collectionProgressFill');
        this.statCurrentStreak = document.getElementById('statCurrentStreak');
        this.statBestStreak = document.getElementById('statBestStreak');
        this.statPityCount = document.getElementById('statPityCount');
        this.statTotalSpins = document.getElementById('statTotalSpins');
        this.caseBreakdownList = document.getElementById('caseBreakdownList');

        this.historyCountText = document.getElementById('historyCountText');
        this.clearHistoryBtn = document.getElementById('clearHistoryBtn');
        this.historyList = document.getElementById('historyList');

        this.exportCodeInput = document.getElementById('exportCodeInput');
        this.generateBackupBtn = document.getElementById('generateBackupBtn');
        this.copyBackupBtn = document.getElementById('copyBackupBtn');
        this.importCodeInput = document.getElementById('importCodeInput');
        this.restoreBackupBtn = document.getElementById('restoreBackupBtn');
        this.backupStatusMsg = document.getElementById('backupStatusMsg');

        // 4. Custom Case Modal
        this.customCaseModal = document.getElementById('customCaseModal');
        this.closeCustomCaseBtn = document.getElementById('closeCustomCaseBtn');
        this.customCaseNameInput = document.getElementById('customCaseNameInput');
        this.customCaseLinksInput = document.getElementById('customCaseLinksInput');
        this.customCaseStatusMsg = document.getElementById('customCaseStatusMsg');
        this.saveCustomCaseBtn = document.getElementById('saveCustomCaseBtn');
        this.shareCustomCaseBtn = document.getElementById('shareCustomCaseBtn');
        this.resetCustomCaseBtn = document.getElementById('resetCustomCaseBtn');
        this.customShareBox = document.getElementById('customShareBox');
        this.customShareUrlInput = document.getElementById('customShareUrlInput');
        this.copyCustomShareBtn = document.getElementById('copyCustomShareBtn');

        // 5. About Modal
        this.aboutModal = document.getElementById('aboutModal');
        this.closeAboutBtn = document.getElementById('closeAboutBtn');
    }

    _bindEvents() {
        // Global Escape closes topmost modal
        document.addEventListener('keydown', (e) => {
            if (e.key !== 'Escape' || this._openStack.length === 0) return;
            const topId = this._openStack[this._openStack.length - 1];
            this.closeById(topId);
        });

        // Backdrop clicks close respective modal
        const overlays = [
            { el: this.resultModal, close: () => this.closeResultModal() },
            { el: this.spinFiveModal, close: () => this.closeSpinFiveModal() },
            { el: this.collectionModal, close: () => this.closeCollectionModal() },
            { el: this.customCaseModal, close: () => this.closeCustomCaseModal() },
            { el: this.aboutModal, close: () => this.closeAboutModal() }
        ];
        overlays.forEach(({ el, close }) => {
            el?.addEventListener('click', (e) => {
                if (e.target === el) close();
            });
        });

        // Result modal buttons
        this.closeModalBtn?.addEventListener('click', () => this.closeResultModal());
        this.acceptModalBtn?.addEventListener('click', () => this.closeResultModal());

        // Spin x5 modal buttons
        this.closeSpinFiveBtn?.addEventListener('click', () => this.closeSpinFiveModal());
        this.copyPlaylistBtn?.addEventListener('click', async () => {
            if (!this._currentPlaylistUrl) {
                showToast('Không có link playlist hợp lệ để sao chép.', 'warning');
                return;
            }
            const ok = await copyToClipboard(this._currentPlaylistUrl);
            showToast(
                ok ? '📋 Đã sao chép link Playlist YouTube!' : 'Không thể sao chép tự động.',
                ok ? 'success' : 'error'
            );
        });
        this.spinFiveAgainBtn?.addEventListener('click', () => {
            this.closeSpinFiveModal();
            this.onSpinFiveAgain?.();
        });

        // Collection modal buttons & tabs
        this.closeCollectionBtn?.addEventListener('click', () => this.closeCollectionModal());
        this.collectionTabBtns.forEach((btn) => {
            btn.addEventListener('click', () => {
                this._switchCollectionTab(btn.dataset.tab || 'stats');
            });
        });

        this.clearHistoryBtn?.addEventListener('click', () => {
            const count = storageService.getState().spinHistory.length;
            if (count === 0) {
                showToast('Lịch sử quay hiện đang trống.', 'info');
                return;
            }
            if (!window.confirm('Bạn có chắc muốn xóa toàn bộ lịch sử quay? (Bộ sưu tập vẫn được giữ nguyên)')) {
                return;
            }
            storageService.clearHistory();
            this._renderCollectionStats();
            this._renderHistoryList();
            showToast('🗑 Đã xóa toàn bộ lịch sử quay.', 'info');
        });

        this.generateBackupBtn?.addEventListener('click', () => {
            const code = exportBackup(storageService.getState());
            if (this.exportCodeInput) {
                this.exportCodeInput.value = code;
                this.exportCodeInput.select();
            }
            showToast('⚙ Đã tạo mã sao lưu thành công!', 'success');
        });

        this.copyBackupBtn?.addEventListener('click', async () => {
            let code = this.exportCodeInput?.value.trim() || '';
            if (!code) {
                code = exportBackup(storageService.getState());
                if (this.exportCodeInput) this.exportCodeInput.value = code;
            }
            const ok = await copyToClipboard(code);
            showToast(
                ok ? '📋 Đã sao chép mã sao lưu!' : 'Không thể sao chép tự động. Hãy chọn và copy thủ công.',
                ok ? 'success' : 'warning'
            );
        });

        this.restoreBackupBtn?.addEventListener('click', () => {
            this._handleRestoreBackup();
        });

        // Custom Case modal buttons
        this.closeCustomCaseBtn?.addEventListener('click', () => this.closeCustomCaseModal());
        this.saveCustomCaseBtn?.addEventListener('click', () => this._handleSaveCustomCase());
        this.shareCustomCaseBtn?.addEventListener('click', () => this._handleShareCustomCase());
        this.resetCustomCaseBtn?.addEventListener('click', () => this._handleResetCustomCase());
        this.copyCustomShareBtn?.addEventListener('click', async () => {
            const url = this.customShareUrlInput?.value.trim() || '';
            if (!url) return;
            const ok = await copyToClipboard(url);
            showToast(
                ok ? '📋 Đã sao chép link chia sẻ hòm nhạc!' : 'Không thể sao chép tự động.',
                ok ? 'success' : 'warning'
            );
        });

        // About modal buttons
        this.closeAboutBtn?.addEventListener('click', () => this.closeAboutModal());
    }

    _pushModal(modalEl) {
        if (!modalEl) return;
        const id = modalEl.id;
        this._openStack = this._openStack.filter((x) => x !== id);
        this._openStack.push(id);

        // Stack z-index cleanly so #resultModal can open above #spinFiveModal / #collectionModal
        modalEl.style.zIndex = String(1000 + this._openStack.length * 10);
        modalEl.classList.remove('hidden');
        // Force reflow so opacity transition plays smoothly
        void modalEl.offsetWidth;
        modalEl.classList.add('show');
        document.body.style.overflow = 'hidden';
    }

    _popModal(modalEl) {
        if (!modalEl) return;
        const id = modalEl.id;
        this._openStack = this._openStack.filter((x) => x !== id);
        modalEl.classList.remove('show');
        modalEl.classList.add('hidden');
        modalEl.style.zIndex = '';

        if (this._openStack.length === 0) {
            document.body.style.overflow = '';
        }
    }

    closeById(id) {
        switch (id) {
            case 'resultModal':
                this.closeResultModal();
                break;
            case 'spinFiveModal':
                this.closeSpinFiveModal();
                break;
            case 'collectionModal':
                this.closeCollectionModal();
                break;
            case 'customCaseModal':
                this.closeCustomCaseModal();
                break;
            case 'aboutModal':
                this.closeAboutModal();
                break;
            default:
                break;
        }
    }

    /* ======================================================================
       1. RESULT MODAL (#resultModal)
       ====================================================================== */

    /**
     * Open #resultModal for a spin result or card preview.
     * @param {object} song
     * @param {{ isPity?: boolean, isNew?: boolean, isPreview?: boolean, skipVfx?: boolean }} [options={}]
     */
    openResultModal(song, { isPity = false, isNew = false, isPreview = false, skipVfx = false } = {}) {
        if (!this.resultModal || !song) return;

        const rarity = String(song.rarity || 'PURPLE').toUpperCase();
        this.resultModal.classList.remove(...RARITY_CLASSES);
        this.resultModal.classList.add(getRarityClass(rarity));

        if (this.modalRarity) {
            this.modalRarity.textContent = rarity;
        }
        this.badgePity?.classList.toggle('hidden', !isPity);
        this.badgeNew?.classList.toggle('hidden', !isNew || isPreview);
        this.badgePreview?.classList.toggle('hidden', !isPreview);

        if (this.modalTitle) {
            this.modalTitle.textContent = song.title || 'Unknown';
        }

        const artist = typeof song.artist === 'string' ? song.artist.trim() : '';
        const group = getDisplayGroup(song);
        if (this.modalSubtitle) {
            this.modalSubtitle.textContent = group
                ? (artist ? `${artist} • ${group}` : group)
                : (artist || 'YouTube');
        }

        // Embed YouTube iframe or show fallback image
        const hasValidYt = typeof song.youtubeId === 'string' && YOUTUBE_ID_REGEX.test(song.youtubeId);
        if (this.modalPlayer && this.modalImage) {
            if (hasValidYt) {
                this.modalImage.classList.add('hidden');
                this.modalPlayer.classList.remove('hidden');
                this.modalPlayer.title = `${song.title || 'YouTube'} - ${artist || 'Music'}`;
                this.modalPlayer.src = `https://www.youtube.com/embed/${song.youtubeId}?rel=0&enablejsapi=1`;
            } else {
                this.modalPlayer.src = 'about:blank';
                this.modalPlayer.classList.add('hidden');
                this.modalImage.classList.remove('hidden');
                this.modalImage.src = FALLBACK_THUMB_SVG;
                this.modalImage.alt = song.title || 'Song artwork';
            }
        }

        // Quick external links (always real target URLs)
        const links = getExternalLinks(song);
        if (this.modalYoutubeBtn) {
            this.modalYoutubeBtn.href = links.youtube || 'https://www.youtube.com';
        }
        if (this.modalSpotifyBtn) {
            this.modalSpotifyBtn.href = links.spotify || 'https://open.spotify.com';
        }
        if (this.modalZingBtn) {
            this.modalZingBtn.href = links.zingmp3 || 'https://zingmp3.vn';
        }

        if (this.acceptModalBtn) {
            this.acceptModalBtn.textContent = isPreview ? 'ĐÓNG XEM TRƯỚC' : 'XÁC NHẬN';
        }

        this._isResultOpen = true;
        this._pushModal(this.resultModal);

        // Smart Audio Ducking hook when #resultModal opens with YouTube player
        this.onResultOpen?.(song, { hasValidYt, isPreview, isPity });

        // Global GOLD reveal VFX (radial shockwave + 60fps confetti) on real GOLD spin wins
        if (!isPreview && !skipVfx && (rarity === 'GOLD' || isPity)) {
            triggerGoldReveal();
        }
    }

    /**
     * Close #resultModal and reliably stop YouTube iframe playback immediately.
     */
    closeResultModal() {
        const wasOpen = this._isResultOpen;
        this._isResultOpen = false;
        if (this.modalPlayer) {
            this.modalPlayer.src = 'about:blank';
            this.modalPlayer.removeAttribute('src');
        }
        this._popModal(this.resultModal);

        if (wasOpen) {
            this.onResultClose?.();
        }
    }

    /* ======================================================================
       2. SPIN x5 MODAL (#spinFiveModal)
       ====================================================================== */

    /**
     * Open #spinFiveModal displaying 5 spun songs + YouTube watch_videos playlist.
     * @param {{
     *   results: Array<{ song: object, isPity?: boolean }>,
     *   playlistUrl: string,
     *   newlyUnlockedIds?: Set<string>
     * }} payload
     */
    openSpinFiveModal({ results = [], playlistUrl = '', newlyUnlockedIds = new Set() } = {}) {
        if (!this.spinFiveModal) return;

        this._currentPlaylistUrl = playlistUrl || '';

        if (this.openPlaylistBtn) {
            this.openPlaylistBtn.href = playlistUrl || 'https://www.youtube.com';
            this.openPlaylistBtn.classList.toggle('hidden', !playlistUrl);
        }

        // Summary pills
        if (this.spinFiveBadges) {
            this.spinFiveBadges.innerHTML = '';
            const counts = { GOLD: 0, RED: 0, PINK: 0, PURPLE: 0 };
            let hasPity = false;
            for (const item of results) {
                const r = String(item?.song?.rarity || 'PURPLE').toUpperCase();
                if (counts[r] !== undefined) counts[r] += 1;
                if (item?.isPity) hasPity = true;
            }

            const labels = [
                { key: 'GOLD', icon: '⭐' },
                { key: 'RED', icon: '🔴' },
                { key: 'PINK', icon: '🩷' },
                { key: 'PURPLE', icon: '🟣' }
            ];
            for (const { key, icon } of labels) {
                if (counts[key] > 0) {
                    const pill = document.createElement('span');
                    pill.className = 'summary-pill';
                    pill.textContent = `${icon} ${counts[key]} ${key}`;
                    this.spinFiveBadges.appendChild(pill);
                }
            }

            if (hasPity) {
                const pityPill = document.createElement('span');
                pityPill.className = 'badge-pity';
                pityPill.textContent = '⭐ PITY KÍCH HOẠT';
                this.spinFiveBadges.appendChild(pityPill);
            }

            if (newlyUnlockedIds.size > 0) {
                const newPill = document.createElement('span');
                newPill.className = 'badge-new';
                newPill.textContent = `✨ +${newlyUnlockedIds.size} bài mới`;
                this.spinFiveBadges.appendChild(newPill);
            }
        }

        // 5 clickable cards
        if (this.spinFiveGrid) {
            this.spinFiveGrid.innerHTML = '';
            const frag = document.createDocumentFragment();

            results.forEach((item) => {
                const song = item?.song;
                if (!song) return;
                const rarity = String(song.rarity || 'PURPLE').toUpperCase();

                const card = document.createElement('div');
                card.className = `spin5-card ${getRarityClass(rarity)}`;
                card.tabIndex = 0;
                card.setAttribute('role', 'button');
                card.setAttribute('aria-label', `Nghe thử ${song.title || ''} - ${song.artist || ''}`.trim());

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
                card.appendChild(preview);

                bindThumbnail(img, thumbWrap, song.youtubeId || '', 'mqdefault');

                const details = document.createElement('div');
                details.className = 'card-details';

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
                badgeEl.textContent = item.isPity ? '★ GOLD' : rarity;

                footer.appendChild(artistEl);
                footer.appendChild(badgeEl);
                details.appendChild(footer);
                card.appendChild(details);

                const openPreview = () => {
                    this.openResultModal(song, {
                        isPity: Boolean(item.isPity),
                        isNew: Boolean(song.id && newlyUnlockedIds.has(song.id)),
                        isPreview: true
                    });
                };

                card.addEventListener('click', openPreview);
                card.addEventListener('keydown', (e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        openPreview();
                    }
                });

                frag.appendChild(card);
            });

            this.spinFiveGrid.appendChild(frag);
        }

        this._pushModal(this.spinFiveModal);

        const hitGold = results.some(
            (item) => Boolean(item?.isPity) || String(item?.song?.rarity || '').toUpperCase() === 'GOLD'
        );
        if (hitGold) {
            triggerGoldReveal();
        }
    }

    closeSpinFiveModal() {
        this._popModal(this.spinFiveModal);
    }

    /* ======================================================================
       3. COLLECTION & HISTORY MODAL (#collectionModal)
       ====================================================================== */

    async openCollectionModal(initialTab = 'stats') {
        if (!this.collectionModal) return;

        this._switchCollectionTab(initialTab);
        this._setStatusMessage(this.backupStatusMsg, '', null);
        this._pushModal(this.collectionModal);

        await this._renderCollectionStats();
        this._renderHistoryList();
    }

    closeCollectionModal() {
        this._popModal(this.collectionModal);
    }

    _switchCollectionTab(tabName) {
        this.collectionTabBtns.forEach((btn) => {
            const isActive = btn.dataset.tab === tabName;
            btn.classList.toggle('active', isActive);
            btn.setAttribute('aria-selected', String(isActive));
        });

        this.tabPanelStats?.classList.toggle('active', tabName === 'stats');
        this.tabPanelHistory?.classList.toggle('active', tabName === 'history');
        this.tabPanelBackup?.classList.toggle('active', tabName === 'backup');

        if (tabName === 'stats') {
            this._renderCollectionStats();
        } else if (tabName === 'history') {
            this._renderHistoryList();
        }
    }

    async _renderCollectionStats() {
        const state = storageService.getState();
        const streak = storageService.getDisplayStreak();

        let manifest = [];
        let catalog = { byCase: {}, totalCount: 298 };
        try {
            manifest = await dataService.loadManifest();
            catalog = await dataService.loadAllBuiltInSongs();
        } catch {
            // Keep safe defaults
        }

        const totalBuiltIn = Math.max(1, catalog.totalCount || 298);
        const unlockedSet = new Set(state.collection);
        const unlockedCount = Math.min(unlockedSet.size, totalBuiltIn);
        const pct = Math.round((unlockedCount / totalBuiltIn) * 100);

        if (this.collectionProgressText) {
            this.collectionProgressText.textContent = `${unlockedCount} / ${totalBuiltIn} (${pct}%)`;
        }
        if (this.collectionProgressFill) {
            this.collectionProgressFill.style.width = `${pct}%`;
        }
        if (this.statCurrentStreak) {
            this.statCurrentStreak.textContent = `🔥 ${streak.current}`;
        }
        if (this.statBestStreak) {
            this.statBestStreak.textContent = `🏅 ${streak.best}`;
        }
        if (this.statPityCount) {
            this.statPityCount.textContent = `${state.pityCount}/10`;
        }
        if (this.statTotalSpins) {
            this.statTotalSpins.textContent = String(state.spinHistory.length);
        }

        if (this.caseBreakdownList) {
            this.caseBreakdownList.innerHTML = '';
            const frag = document.createDocumentFragment();

            manifest.forEach((caseMeta) => {
                const songs = catalog.byCase[caseMeta.id] || [];
                const total = songs.length;
                const unlocked = songs.filter((s) => unlockedSet.has(s.id)).length;
                const ratio = total > 0 ? Math.round((unlocked / total) * 100) : 0;

                const row = document.createElement('div');
                row.className = 'case-stat-row';

                const label = document.createElement('span');
                label.textContent = `${caseMeta.icon || '🎵'} ${caseMeta.shortName || caseMeta.name}`;

                const bar = document.createElement('div');
                bar.className = 'case-stat-bar';
                const fill = document.createElement('div');
                fill.className = 'case-stat-fill';
                fill.style.width = `${ratio}%`;
                if (caseMeta.accentColor) {
                    fill.style.background = caseMeta.accentColor;
                }
                bar.appendChild(fill);

                const count = document.createElement('span');
                count.className = 'case-stat-count';
                count.textContent = `${unlocked} / ${total}`;

                row.appendChild(label);
                row.appendChild(bar);
                row.appendChild(count);
                frag.appendChild(row);
            });

            this.caseBreakdownList.appendChild(frag);
        }
    }

    _renderHistoryList() {
        const state = storageService.getState();
        const history = state.spinHistory || [];

        if (this.historyCountText) {
            this.historyCountText.textContent = `${history.length} lượt quay gần nhất`;
        }

        if (!this.historyList) return;
        this.historyList.innerHTML = '';

        if (history.length === 0) {
            const empty = document.createElement('div');
            empty.className = 'history-empty';
            empty.textContent = 'Chưa có lịch sử quay nào. Hãy thử mở hòm nhạc ngay!';
            this.historyList.appendChild(empty);
            return;
        }

        const frag = document.createDocumentFragment();
        history.forEach((entry) => {
            const rarity = String(entry.rarity || 'PURPLE').toUpperCase();
            const row = document.createElement('div');
            row.className = `history-item ${getRarityClass(rarity)}`;
            row.tabIndex = 0;
            row.setAttribute('role', 'button');
            row.setAttribute('aria-label', `Nghe lại ${entry.title} - ${entry.artist}`);

            const img = document.createElement('img');
            img.className = 'history-thumb';
            img.alt = entry.title || 'Song';
            img.loading = 'lazy';
            img.decoding = 'async';
            bindThumbnail(img, null, entry.youtubeId || '', 'mqdefault');

            const info = document.createElement('div');
            info.className = 'history-info';

            const titleEl = document.createElement('div');
            titleEl.className = 'history-title';
            titleEl.textContent = entry.title || 'Unknown';

            const metaEl = document.createElement('div');
            metaEl.className = 'history-meta';
            const group = getDisplayGroup(entry);
            const parts = [entry.artist || 'YouTube'];
            if (group) parts.push(group);
            if (entry.caseId) parts.push(String(entry.caseId).toUpperCase());
            metaEl.textContent = parts.join(' • ');

            info.appendChild(titleEl);
            info.appendChild(metaEl);

            const right = document.createElement('div');
            right.className = 'history-right';

            const badge = document.createElement('span');
            badge.className = 'card-badge';
            badge.textContent = entry.isPity ? '★ GOLD' : rarity;

            const timeEl = document.createElement('span');
            timeEl.className = 'history-time';
            timeEl.textContent = formatRelativeTime(entry.spunAt);

            right.appendChild(badge);
            right.appendChild(timeEl);

            row.appendChild(img);
            row.appendChild(info);
            row.appendChild(right);

            const previewSong = () => {
                const catalogSong = dataService.findSongById(entry.songId);
                const songObj = catalogSong || {
                    id: entry.songId,
                    title: entry.title,
                    artist: entry.artist,
                    group: entry.group || '',
                    youtubeId: entry.youtubeId,
                    rarity
                };
                this.openResultModal(songObj, {
                    isPity: Boolean(entry.isPity),
                    isPreview: true
                });
            };

            row.addEventListener('click', previewSong);
            row.addEventListener('keydown', (e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    previewSong();
                }
            });

            frag.appendChild(row);
        });

        this.historyList.appendChild(frag);
    }

    _handleRestoreBackup() {
        const rawCode = this.importCodeInput?.value || '';
        const res = importBackup(rawCode);

        if (!res.ok) {
            this._setStatusMessage(this.backupStatusMsg, `❌ ${res.error}`, 'error');
            return;
        }

        storageService.replaceState(res.state);
        if (this.importCodeInput) {
            this.importCodeInput.value = '';
        }
        this._setStatusMessage(
            this.backupStatusMsg,
            `✅ Khôi phục thành công! (${res.state.collection.length} bài trong bộ sưu tập, ${res.state.spinHistory.length} lượt lịch sử)`,
            'success'
        );
        this._renderCollectionStats();
        this._renderHistoryList();
        this.onStateRestored?.();
        showToast('✅ Đã khôi phục dữ liệu từ mã sao lưu!', 'success');
    }

    /* ======================================================================
       4. CUSTOM CASE MODAL (#customCaseModal)
       ====================================================================== */

    openCustomCaseModal() {
        if (!this.customCaseModal) return;

        const existing = dataService.getCustomCase() || storageService.getCustomCase();
        if (existing && Array.isArray(existing.songs) && existing.songs.length > 0) {
            if (this.customCaseNameInput) {
                this.customCaseNameInput.value = existing.name || '';
            }
            if (this.customCaseLinksInput) {
                this.customCaseLinksInput.value = existing.songs
                    .map((s) => {
                        const isGeneric = /^Track #\d+$/.test(s.title || '');
                        const url = `https://youtu.be/${s.youtubeId}`;
                        return !isGeneric && s.title ? `${s.title} | ${url}` : url;
                    })
                    .join('\n');
            }
        }

        this._setStatusMessage(this.customCaseStatusMsg, '', null);
        this.customShareBox?.classList.add('hidden');
        this._pushModal(this.customCaseModal);
    }

    closeCustomCaseModal() {
        this._popModal(this.customCaseModal);
    }

    /**
     * Parse textarea lines supporting both `<YouTube URL or ID>` and `<Custom Title> | <YouTube URL or ID>`.
     */
    _parseCustomLines(rawText) {
        const customTitles = {};
        const urlLines = [];

        const lines = String(rawText || '')
            .split(/[\r\n]+/)
            .map((line) => line.trim())
            .filter(Boolean);

        for (const line of lines) {
            const pipeIdx = line.lastIndexOf('|');
            if (pipeIdx > 0) {
                const left = line.slice(0, pipeIdx).trim();
                const right = line.slice(pipeIdx + 1).trim();
                const id = extractYoutubeId(right);
                if (id) {
                    if (left) {
                        customTitles[id] = { title: left.slice(0, 120) };
                    }
                    urlLines.push(id);
                    continue;
                }
            }
            urlLines.push(line);
        }

        const parsed = parseYoutubeLinks(urlLines.join('\n'));
        return { ...parsed, customTitles };
    }

    async _handleSaveCustomCase() {
        if (this._isSavingCustomCase) return;

        const nameInput = this.customCaseNameInput?.value.trim() || '';
        const rawText = this.customCaseLinksInput?.value || '';
        const parsed = this._parseCustomLines(rawText);

        if (parsed.validIds.length === 0) {
            this._setStatusMessage(
                this.customCaseStatusMsg,
                '❌ Không tìm thấy link hoặc YouTube ID hợp lệ nào. Vui lòng kiểm tra lại!',
                'error'
            );
            return;
        }

        this._isSavingCustomCase = true;
        const originalBtnText = this.saveCustomCaseBtn?.textContent || '💾 Lưu & Mở Hòm';
        if (this.saveCustomCaseBtn) {
            this.saveCustomCaseBtn.disabled = true;
            this.saveCustomCaseBtn.textContent = '⏳ Đang tải thông tin bài hát...';
        }

        try {
            // Fetch YouTube oEmbed metadata only for videos without custom titles
            const untitledIds = parsed.validIds.filter((id) => !parsed.customTitles[id]);
            const oembedMap = untitledIds.length > 0
                ? await fetchBatchYoutubeMetadata(untitledIds, { concurrency: 5, timeoutMs: 2500 })
                : {};

            const mergedMetadata = { ...oembedMap };
            for (const [id, custom] of Object.entries(parsed.customTitles)) {
                mergedMetadata[id] = {
                    ...(oembedMap[id] || {}),
                    title: custom.title
                };
            }

            const customCase = buildCustomCaseSongs(nameInput, parsed.validIds, mergedMetadata);
            const saved = storageService.saveCustomCase(customCase);
            dataService.registerCustomCase(saved);

            const warnings = [];
            if (parsed.invalidLines.length > 0) {
                warnings.push(`bỏ qua ${parsed.invalidLines.length} dòng lỗi`);
            }
            if (parsed.duplicateCount > 0) {
                warnings.push(`lọc ${parsed.duplicateCount} link trùng`);
            }
            if (parsed.truncatedCount > 0) {
                warnings.push(`giới hạn tối đa 50 bài`);
            }
            const note = warnings.length > 0 ? ` (${warnings.join(', ')})` : '';

            this._setStatusMessage(
                this.customCaseStatusMsg,
                `✅ Đã lưu hòm "${saved.name}" với ${saved.songs.length} bài hát${note}!`,
                'success'
            );

            this.onCustomCaseSaved?.(saved);
            this.closeCustomCaseModal();
            showToast(`✨ Đã mở hòm "${saved.name}" (${saved.songs.length} bài)!`, 'success');
        } finally {
            this._isSavingCustomCase = false;
            if (this.saveCustomCaseBtn) {
                this.saveCustomCaseBtn.disabled = false;
                this.saveCustomCaseBtn.textContent = originalBtnText;
            }
        }
    }

    async _handleShareCustomCase() {
        const nameInput = this.customCaseNameInput?.value.trim() || '';
        const rawText = this.customCaseLinksInput?.value || '';
        const parsed = this._parseCustomLines(rawText);

        let targetCase = null;
        if (parsed.validIds.length > 0) {
            targetCase = buildCustomCaseSongs(nameInput, parsed.validIds, parsed.customTitles);
        } else {
            targetCase = dataService.getCustomCase() || storageService.getCustomCase();
        }

        if (!targetCase || !targetCase.songs || targetCase.songs.length === 0) {
            this._setStatusMessage(
                this.customCaseStatusMsg,
                '❌ Vui lòng nhập ít nhất 1 link YouTube hợp lệ trước khi tạo link chia sẻ.',
                'error'
            );
            return;
        }

        try {
            const shareUrl = buildShareUrl(targetCase);
            if (this.customShareUrlInput) {
                this.customShareUrlInput.value = shareUrl;
            }
            this.customShareBox?.classList.remove('hidden');

            const ok = await copyToClipboard(shareUrl);
            this._setStatusMessage(
                this.customCaseStatusMsg,
                ok
                    ? '🔗 Đã tạo và sao chép link chia sẻ hòm nhạc!'
                    : '🔗 Đã tạo link chia sẻ! Bạn có thể nhấn Sao chép bên dưới.',
                'success'
            );
            if (ok) {
                showToast('🔗 Đã sao chép link chia sẻ hòm nhạc!', 'success');
            }
        } catch {
            this._setStatusMessage(
                this.customCaseStatusMsg,
                '❌ Không thể tạo đường dẫn chia sẻ cho hòm nhạc này.',
                'error'
            );
        }
    }

    _handleResetCustomCase() {
        storageService.saveCustomCase(null);
        dataService.registerCustomCase(null);

        if (this.customCaseNameInput) this.customCaseNameInput.value = '';
        if (this.customCaseLinksInput) this.customCaseLinksInput.value = '';
        this.customShareBox?.classList.add('hidden');
        this._setStatusMessage(this.customCaseStatusMsg, '🗑 Đã xóa hòm tự tạo.', 'success');

        this.onCustomCaseReset?.();
        showToast('🗑 Đã xóa hòm nhạc tự tạo.', 'info');
    }

    /* ======================================================================
       5. ABOUT MODAL (#aboutModal)
       ====================================================================== */

    openAboutModal() {
        if (!this.aboutModal) return;
        this._pushModal(this.aboutModal);
    }

    closeAboutModal() {
        this._popModal(this.aboutModal);
    }

    /* ======================================================================
       HELPER
       ====================================================================== */

    _setStatusMessage(el, text, variant) {
        if (!el) return;
        el.textContent = text || '';
        el.classList.remove('is-success', 'is-error', 'is-valid');
        if (variant === 'success') el.classList.add('is-success');
        if (variant === 'error') el.classList.add('is-error');
    }
}

export default ModalController;
