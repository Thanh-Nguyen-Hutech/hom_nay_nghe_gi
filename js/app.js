/**
 * Hôm Nay Nghe Gì? — Frontend Application Orchestrator
 * ES Modules (zero build step, GitHub Pages ready)
 */

import { dataService } from './services/dataService.js';
import { storageService } from './services/storageService.js';
import { PITY_THRESHOLD, rollBatch, rollSingle } from './services/randomEngine.js';
import {
    buildCustomCaseSongs,
    decodeCustomCaseFromUrlParam,
    fetchBatchYoutubeMetadata
} from './services/customCaseService.js';
import { bgmEngine } from './bgm.js';
import { soundEngine } from './sound.js';
import { ReelController } from './reel.js';
import { InventoryController } from './inventory.js';
import { ModalController } from './modals.js';
import { BlindBagController } from './modes/blindBag.js';
import { TcgPackController } from './modes/tcgPack.js';
import { TradeUpController } from './modes/tradeUp.js';
import { clearVfx } from './vfx.js';
import { RARITY_RANK, preloadThumbnails, showToast } from './utils.js';

const VALID_CASE_MODES = new Set(['kpop', 'vpop', 'vietrap', 'usuk', 'chill', 'focus', 'custom']);

class App {
    constructor() {
        this.currentMode = 'kpop';
        this.currentGachaMode = 'roulette';
        this.currentSongs = [];
        this.caseManifest = [];
        this.totalBuiltInSongs = 765;
        this._switchToken = 0;
        this._hasInitialModeRendered = false;

        // DOM references
        this.streakBadge = document.getElementById('streakBadge');
        this.openCollectionBtn = document.getElementById('openCollectionBtn');
        this.openCustomCaseBtn = document.getElementById('openCustomCaseBtn');
        this.liteModeBtn = document.getElementById('liteModeBtn');
        this.audioControls = document.getElementById('audioControls');
        this.bgmToggleBtn = document.getElementById('bgmToggleBtn');
        this.bgmVolumeSlider = document.getElementById('bgmVolumeSlider');
        this.sfxToggleBtn = document.getElementById('sfxToggleBtn');
        this.openAboutBtn = document.getElementById('openAboutBtn');

        this.modeButtons = Array.from(document.querySelectorAll('.mode-btn'));
        this.gachaModeButtons = Array.from(document.querySelectorAll('.gacha-mode-btn'));
        this.rouletteSection = document.getElementById('rouletteSection');
        this.blindBagSection = document.getElementById('blindBagSection');
        this.tcgPackSection = document.getElementById('tcgPackSection');
        this.tradeUpSection = document.getElementById('tradeUpSection');

        this.spinOneBtn = document.getElementById('spinOneBtn');
        this.spinFiveBtn = document.getElementById('spinFiveBtn');
        this.skipSpinBtn = document.getElementById('skipSpinBtn');

        this.pityBar = document.getElementById('pityBar');
        this.pityText = document.getElementById('pityText');
        this.pityFill = document.getElementById('pityFill');
        this.pityTrack = this.pityBar?.querySelector('.pity-track') || null;

        this.noDupToggle = document.getElementById('noDupToggle');
        this.noDupStatus = document.getElementById('noDupStatus');
        this.resetNoDupBtn = document.getElementById('resetNoDupBtn');

        // Sub-controllers
        this.reel = new ReelController();
        this.inventory = new InventoryController({
            onSelectSong: (song) => this._handlePreviewSong(song),
            onCollapseChange: (collapsed) => storageService.setInventoryCollapsed(collapsed)
        });
        this.modals = new ModalController({
            onSpinFiveAgain: () => this.handleSpinFive(),
            onStateRestored: () => this._handleStateRestored(),
            onCustomCaseSaved: () => this._handleCustomCaseSaved(),
            onCustomCaseReset: () => this._handleCustomCaseReset(),
            onResultOpen: (_song, { hasValidYt }) => {
                if (hasValidYt) {
                    bgmEngine.duck();
                }
            },
            onResultClose: () => {
                bgmEngine.unduck();
            }
        });
        this.blindBag = new BlindBagController({
            onOpenResult: (song, meta) => this.modals.openResultModal(song, meta),
            onSpinRecorded: () => this._onModeActivityRecorded()
        });
        this.tcgPack = new TcgPackController({
            onOpenResult: (song, meta) => this.modals.openResultModal(song, meta),
            onSpinRecorded: () => this._onModeActivityRecorded()
        });
        this.tradeUp = new TradeUpController({
            onOpenResult: (song, meta) => this.modals.openResultModal(song, meta),
            onTradeUpComplete: () => this._onModeActivityRecorded(),
            onGoOpenPack: () => this.switchGachaMode('tcgpack', { persist: true })
        });
    }

    async init() {
        this._bindEvents();

        // Hydrate saved state, Lite Mode & independent audio settings (BGM + SFX)
        const state = storageService.getState();
        this._applyLiteMode(storageService.getLiteMode());

        const audioSettings = storageService.getAudioSettings();
        soundEngine.setEnabled(audioSettings.sfxEnabled);
        bgmEngine.init({
            enabled: audioSettings.bgmEnabled,
            volume: audioSettings.bgmVolume,
            onStateChange: () => this._updateAudioUI()
        });

        // Lightweight read-only QA / diagnostics hooks
        window.__HNNG_AUDIO__ = Object.freeze({
            getBgmState: () => bgmEngine.getState(),
            getSfxEnabled: () => soundEngine.isEnabled()
        });
        window.__HNNG_STATE__ = () => ({
            gachaMode: storageService.getGachaMode(),
            liteMode: storageService.getLiteMode(),
            ownedTotal: storageService.getTotalOwnedCopies(),
            pity: storageService.getPityCount()
        });

        this.inventory.setCollapsed(state.settings.inventoryCollapsed, false);

        if (state.customCase && Array.isArray(state.customCase.songs) && state.customCase.songs.length > 0) {
            dataService.registerCustomCase(state.customCase);
        }

        // Subscribe to storage updates to keep header/pity/badges always in sync
        storageService.subscribe(() => {
            this._refreshStatusUI();
        });

        // Check ?custom=... share URL param synchronously before async fetches
        const initialMode = this._processCustomUrlParam();
        this.currentMode = initialMode;

        // Activate saved Gacha Mode visibility immediately before awaiting network
        this.switchGachaMode(storageService.getGachaMode(), { persist: false, ensureSongs: false });
        this._refreshStatusUI();

        // Load case manifest
        try {
            this.caseManifest = await dataService.loadManifest();
        } catch {
            this.caseManifest = [];
        }

        // Activate initial case tab unless user already triggered a fast-click switch during fetch
        if (this._switchToken === 0) {
            await this.switchMode(initialMode, { silentCustomPrompt: true });
        }

        // Refresh header/pity/nodup UI
        this._refreshStatusUI();

        // Warm full built-in catalog in background for accurate total count & Trade-Up
        dataService
            .loadAllBuiltInSongs()
            .then(({ totalCount }) => {
                if (Number.isFinite(totalCount) && totalCount > 0) {
                    this.totalBuiltInSongs = totalCount;
                    this._updateHeaderUI();
                }
                if (this.currentGachaMode === 'tradeup') {
                    this.tradeUp.refresh();
                }
            })
            .catch(() => {});
    }

    _bindEvents() {
        // Header & Footer modal triggers
        this.openCollectionBtn?.addEventListener('click', () => {
            this.modals.openCollectionModal('stats');
        });

        this.openCustomCaseBtn?.addEventListener('click', () => {
            this.modals.openCustomCaseModal();
        });

        this.openAboutBtn?.addEventListener('click', () => {
            this.modals.openAboutModal();
        });

        // Lite Mode Toggle (Anti-Lag 60fps Mode)
        this.liteModeBtn?.addEventListener('click', () => {
            const enabled = storageService.toggleLiteMode();
            this._applyLiteMode(enabled);
            showToast(
                enabled ? '⚡ Đã bật Chế độ mượt (tắt hiệu ứng nặng)' : '✨ Đã tắt Chế độ mượt (bật lại đầy đủ hiệu ứng)',
                'info',
                2200
            );
        });

        // 4-Mode Gacha Switcher
        this.gachaModeButtons.forEach((btn) => {
            btn.addEventListener('click', () => {
                if (this.reel.isSpinning()) return;
                const gachaMode = btn.dataset.gachaMode;
                if (!gachaMode) return;
                this.switchGachaMode(gachaMode, { persist: true });
            });
        });

        // Independent Audio Controls: BGM Toggle, BGM Volume Slider, SFX Toggle
        this.bgmToggleBtn?.addEventListener('click', () => {
            const bgmState = bgmEngine.getState();
            if (bgmState.enabled && bgmState.awaitingGesture) {
                bgmEngine.unlock();
                this._updateAudioUI();
                showToast('🎵 Đã bật nhạc nền!', 'info', 1800);
                return;
            }

            const enabled = storageService.toggleBgm();
            bgmEngine.setEnabled(enabled);
            this._updateAudioUI();
            showToast(enabled ? '🎵 Đã bật nhạc nền' : '🔇 Đã tắt nhạc nền', 'info', 1800);
        });

        const handleVolumeChange = () => {
            if (!this.bgmVolumeSlider) return;
            const rawVal = Number(this.bgmVolumeSlider.value);
            const pct = Number.isFinite(rawVal) ? Math.max(0, Math.min(100, Math.round(rawVal))) : 32;
            const vol01 = pct / 100;
            this.bgmVolumeSlider.style.setProperty('--vol-pct', `${pct}%`);
            storageService.setBgmVolume(vol01);
            bgmEngine.setVolume(vol01);
        };
        this.bgmVolumeSlider?.addEventListener('input', handleVolumeChange);
        this.bgmVolumeSlider?.addEventListener('change', handleVolumeChange);

        this.sfxToggleBtn?.addEventListener('click', () => {
            const enabled = storageService.toggleSfx();
            soundEngine.setEnabled(enabled);
            if (enabled) {
                soundEngine.unlock();
                soundEngine.playTickSound(0.75);
            }
            this._updateAudioUI();
            showToast(enabled ? '🔊 Đã bật hiệu ứng (SFX)' : '🔇 Đã tắt hiệu ứng (SFX)', 'info', 1800);
        });

        // Case tabs
        this.modeButtons.forEach((btn) => {
            btn.addEventListener('click', () => {
                if (this.reel.isSpinning()) return;
                const mode = btn.dataset.mode;
                if (!mode) return;
                this.switchMode(mode);
            });
        });

        // Spin buttons
        this.spinOneBtn?.addEventListener('click', () => this.handleSpinOne());
        this.spinFiveBtn?.addEventListener('click', () => this.handleSpinFive());
        this.skipSpinBtn?.addEventListener('click', () => {
            soundEngine.stopSpinAudio();
            this.reel.skip();
        });

        // No-Duplicate controls
        this.noDupToggle?.addEventListener('change', () => {
            const enabled = Boolean(this.noDupToggle.checked);
            storageService.setNoDuplicate(enabled);
            showToast(
                enabled ? '✅ Đã bật chế độ Không trùng bài' : 'Đã tắt chế độ Không trùng bài',
                'info',
                2200
            );
        });

        this.resetNoDupBtn?.addEventListener('click', () => {
            storageService.resetNoDuplicate(this.currentMode);
            showToast('↺ Đã làm mới vòng Không trùng cho hòm hiện tại!', 'success', 2400);
        });
    }

    /**
     * Parse `?custom=...` query parameter if present on initial page load.
     * Never throws; displays a friendly warning toast on malformed URL and falls back to `kpop`.
     * @returns {string} initial mode ID
     */
    _processCustomUrlParam() {
        try {
            const params = new URLSearchParams(window.location.search);
            if (!params.has('custom')) {
                return 'kpop';
            }

            const rawParam = params.get('custom');
            const decoded = decodeCustomCaseFromUrlParam(rawParam);

            if (!decoded.ok) {
                showToast(`⚠️ ${decoded.error} Đã chuyển về hòm K-POP.`, 'warning', 4500);
                return 'kpop';
            }

            const saved = storageService.saveCustomCase(decoded.customCase);
            dataService.registerCustomCase(saved);
            showToast(
                `✨ Đã tải hòm chia sẻ "${saved.name}" (${saved.songs.length} bài)!`,
                'success',
                4000
            );

            // Background oEmbed enrichment for shared links (which encode IDs compactly)
            this._enrichCustomCaseInBackground(saved);
            return 'custom';
        } catch {
            showToast('⚠️ Đường dẫn hòm chia sẻ không hợp lệ. Đã chuyển về hòm K-POP.', 'warning', 4500);
            return 'kpop';
        }
    }

    async _enrichCustomCaseInBackground(customCase) {
        if (!customCase || !Array.isArray(customCase.songs) || customCase.songs.length === 0) return;
        const ids = customCase.songs.map((s) => s.youtubeId).filter(Boolean);
        if (ids.length === 0) return;

        try {
            const metadataMap = await fetchBatchYoutubeMetadata(ids, { concurrency: 5, timeoutMs: 2500 });
            if (Object.keys(metadataMap).length === 0) return;

            const enriched = buildCustomCaseSongs(customCase.name, ids, metadataMap);
            const saved = storageService.saveCustomCase(enriched);
            dataService.registerCustomCase(saved);

            if (this.currentMode === 'custom') {
                this.currentSongs = saved.songs;
                const state = storageService.getState();
                this.inventory.setSongs(saved.songs, {
                    caseName: saved.name,
                    unlockedIds: state.collection,
                    ownedCounts: state.inventoryCounts
                });
                if (!this.reel.isSpinning()) {
                    this.reel.renderIdleReel(saved.songs);
                }
                this.blindBag.resetForCase('custom', { name: saved.name, icon: '✨', accentColor: '#d32ce6' }, saved.songs);
                this.tcgPack.resetForCase('custom', { name: saved.name, icon: '✨', accentColor: '#d32ce6' }, saved.songs);
            }
        } catch {
            // Non-fatal background enrichment
        }
    }

    _applyLiteMode(enabled) {
        const isLite = Boolean(enabled);
        document.documentElement.classList.toggle('lite-mode', isLite);
        if (isLite) {
            clearVfx();
        }
        if (this.liteModeBtn) {
            this.liteModeBtn.classList.toggle('is-active', isLite);
            this.liteModeBtn.setAttribute('aria-pressed', String(isLite));
            this.liteModeBtn.title = isLite
                ? 'Chế độ mượt: Đang bật (nhấn để bật lại hiệu ứng đầy đủ)'
                : 'Chế độ mượt (tắt hiệu ứng nặng)';
        }
    }

    /**
     * Switch active Gacha Arena mode (`roulette`, `blindbag`, `tcgpack`, `tradeup`).
     * @param {'roulette'|'blindbag'|'tcgpack'|'tradeup'} gachaMode
     * @param {{ persist?: boolean, ensureSongs?: boolean }} [options={}]
     */
    async switchGachaMode(gachaMode, { persist = true, ensureSongs = true } = {}) {
        if (this.reel.isSpinning()) return;

        const resolved = persist
            ? storageService.setGachaMode(gachaMode)
            : (gachaMode || 'roulette');
        this.currentGachaMode = resolved;

        this.gachaModeButtons.forEach((btn) => {
            const isActive = btn.dataset.gachaMode === resolved;
            btn.classList.toggle('active', isActive);
            btn.setAttribute('aria-selected', String(isActive));
        });

        this.rouletteSection?.classList.toggle('hidden', resolved !== 'roulette');
        this.blindBagSection?.classList.toggle('hidden', resolved !== 'blindbag');
        this.tcgPackSection?.classList.toggle('hidden', resolved !== 'tcgpack');
        this.tradeUpSection?.classList.toggle('hidden', resolved !== 'tradeup');

        if (resolved === 'tradeup') {
            this.tradeUp.refresh();
            return;
        }

        if (resolved === 'blindbag' || resolved === 'tcgpack') {
            if (ensureSongs && this.currentSongs.length === 0) {
                await this.switchMode(this.currentMode, { silentCustomPrompt: true });
                return;
            }
            if (resolved === 'blindbag') {
                this.blindBag.resetForCase(this.currentMode, this._getCaseMeta(this.currentMode), this.currentSongs);
            } else {
                this.tcgPack.resetForCase(this.currentMode, this._getCaseMeta(this.currentMode), this.currentSongs);
            }
        }
    }

    _getCaseMeta(mode) {
        if (mode === 'custom') {
            const custom = dataService.getCustomCase() || storageService.getCustomCase();
            return {
                id: 'custom',
                name: custom?.name || 'Hòm Tự Tạo',
                shortName: custom?.name || 'Custom',
                icon: '✨',
                accentColor: '#d32ce6'
            };
        }
        const metaMap = dataService.getCaseMetadataMap();
        return metaMap[mode] || this.caseManifest.find((c) => c.id === mode) || null;
    }

    /**
     * Switch active case tab, preload thumbnails, and synchronously re-render #reel, modes & #inventory.
     * @param {string} mode
     * @param {{ silentCustomPrompt?: boolean }} [options={}]
     */
    async switchMode(mode, { silentCustomPrompt = false } = {}) {
        if (this.reel.isSpinning()) return;

        const targetMode = VALID_CASE_MODES.has(mode) ? mode : 'kpop';

        // If user selects Custom tab when no custom case exists yet, open Custom Case Creator
        if (targetMode === 'custom') {
            const custom = dataService.getCustomCase() || storageService.getCustomCase();
            if (!custom || !Array.isArray(custom.songs) || custom.songs.length === 0) {
                if (!silentCustomPrompt) {
                    showToast('✨ Hãy thêm link YouTube để tạo hòm nhạc tự chọn!', 'info');
                    this.modals.openCustomCaseModal();
                }
                return;
            }
            dataService.registerCustomCase(custom);
        }

        const token = ++this._switchToken;
        this.currentMode = targetMode;

        // Immediately reflect active tab state
        this.modeButtons.forEach((btn) => {
            const isActive = btn.dataset.mode === targetMode;
            btn.classList.toggle('active', isActive);
            btn.setAttribute('aria-selected', String(isActive));
        });

        let songs = [];
        try {
            songs = await dataService.loadCaseSongs(targetMode);
        } catch {
            if (token !== this._switchToken) return;
            showToast('❌ Không thể tải dữ liệu hòm nhạc. Vui lòng thử lại!', 'error');
            songs = [];
        }

        // Ignore stale async response if user clicked another tab rapidly
        if (token !== this._switchToken) return;

        this.currentSongs = Array.isArray(songs) ? songs : [];
        const caseMeta = this._getCaseMeta(targetMode);

        // P0: Preload reel thumbnails & synchronously reset/re-render #reel + BlindBag + TCG Pack for the new case
        preloadThumbnails(this.currentSongs, 24);
        this.reel.renderIdleReel(this.currentSongs);
        this.blindBag.resetForCase(targetMode, caseMeta, this.currentSongs);
        this.tcgPack.resetForCase(targetMode, caseMeta, this.currentSongs);

        // Render inventory with clean filter state + owned counts
        const state = storageService.getState();
        this.inventory.resetFilters();
        this.inventory.setSongs(this.currentSongs, {
            caseName: this._getCaseDisplayName(targetMode),
            unlockedIds: state.collection,
            ownedCounts: state.inventoryCounts
        });

        if (this._hasInitialModeRendered) {
            this.reel.triggerSwitchTransition();
            this.inventory.triggerSwitchTransition();
        } else {
            this._hasInitialModeRendered = true;
        }

        this._updateNoDupUI();
    }

    _getCaseDisplayName(mode) {
        if (mode === 'custom') {
            const custom = dataService.getCustomCase() || storageService.getCustomCase();
            return custom?.name || 'Hòm Tự Tạo';
        }
        const meta = this._getCaseMeta(mode);
        return meta?.name || mode.toUpperCase();
    }

    /* ======================================================================
       SPIN HANDLERS (x1 & x5)
       ====================================================================== */

    _setSpinningControlsState(spinning) {
        if (this.spinOneBtn) this.spinOneBtn.disabled = spinning;
        if (this.spinFiveBtn) this.spinFiveBtn.disabled = spinning;
        this.modeButtons.forEach((btn) => {
            btn.disabled = spinning;
        });
        this.gachaModeButtons.forEach((btn) => {
            btn.disabled = spinning;
        });
        this.skipSpinBtn?.classList.toggle('hidden', !spinning);
    }

    handleSpinOne() {
        if (this.reel.isSpinning()) return;
        if (!this.currentSongs || this.currentSongs.length === 0) {
            showToast('Hòm nhạc hiện đang trống. Hãy chọn hòm khác hoặc tạo hòm tự chọn!', 'warning');
            return;
        }

        soundEngine.unlock();

        const state = storageService.getState();
        const seenIds = state.noDupSeen[this.currentMode] || [];
        const roll = rollSingle({
            songs: this.currentSongs,
            pityCount: state.pityCount,
            noDuplicate: state.settings.noDuplicate,
            seenIds,
            excludedIds: state.excludedIds
        });

        if (!roll.song) return;

        const isBuiltIn = this.currentMode !== 'custom' && !String(roll.song.id).startsWith('custom-');
        const isNewlyUnlocked = isBuiltIn && !state.collection.includes(roll.song.id);

        this._setSpinningControlsState(true);

        this.reel.spinToWinner(this.currentSongs, roll.song, {
            onTick: (progress) => soundEngine.playTickSound(progress),
            onComplete: () => {
                this._setSpinningControlsState(false);

                storageService.recordSpin(roll.song, this.currentMode, roll.isPity, {
                    nextPityCount: roll.nextPityCount,
                    nextSeenIds: roll.nextSeenIds,
                    source: 'roulette'
                });

                soundEngine.playWinSound(roll.song.rarity, roll.isPity);

                if (roll.cycleReset) {
                    showToast('🔄 Bạn đã quay hết vòng Không trùng! Danh sách đã tự động làm mới.', 'info');
                }

                this.modals.openResultModal(roll.song, {
                    isPity: roll.isPity,
                    isNew: isNewlyUnlocked,
                    isPreview: false
                });
            }
        });
    }

    handleSpinFive() {
        if (this.reel.isSpinning()) return;
        if (!this.currentSongs || this.currentSongs.length === 0) {
            showToast('Hòm nhạc hiện đang trống. Hãy chọn hòm khác hoặc tạo hòm tự chọn!', 'warning');
            return;
        }

        soundEngine.unlock();

        const state = storageService.getState();
        const seenIds = state.noDupSeen[this.currentMode] || [];
        const batch = rollBatch({
            count: 5,
            songs: this.currentSongs,
            pityCount: state.pityCount,
            noDuplicate: state.settings.noDuplicate,
            seenIds,
            excludedIds: state.excludedIds
        });

        if (!batch.results || batch.results.length === 0) return;

        // Pick highest-rarity song (preferring GOLD / Pity) as showcase card for #reel
        const bestItem = batch.results.reduce((best, curr) => {
            if (!best) return curr;
            const bestRank = (best.isPity ? 10 : 0) + (RARITY_RANK[String(best.song?.rarity).toUpperCase()] || 0);
            const currRank = (curr.isPity ? 10 : 0) + (RARITY_RANK[String(curr.song?.rarity).toUpperCase()] || 0);
            return currRank > bestRank ? curr : best;
        }, batch.results[0]);

        // Determine newly unlocked built-in songs before recording
        const existingCollection = new Set(state.collection);
        const newlyUnlockedIds = new Set();
        for (const item of batch.results) {
            const id = item?.song?.id;
            const isBuiltIn = this.currentMode !== 'custom' && id && !String(id).startsWith('custom-');
            if (isBuiltIn && !existingCollection.has(id)) {
                newlyUnlockedIds.add(id);
            }
        }

        this._setSpinningControlsState(true);

        this.reel.spinToWinner(this.currentSongs, bestItem.song, {
            onTick: (progress) => soundEngine.playTickSound(progress),
            onComplete: () => {
                this._setSpinningControlsState(false);

                storageService.recordSpinBatch(batch.results, this.currentMode, {
                    finalPityCount: batch.finalPityCount,
                    finalSeenIds: batch.finalSeenIds,
                    source: 'roulette5'
                });

                soundEngine.playWinSound(bestItem.song.rarity, bestItem.isPity);

                if (batch.cycleReset) {
                    showToast('🔄 Bạn đã quay hết vòng Không trùng! Danh sách đã tự động làm mới.', 'info');
                }

                this.modals.openSpinFiveModal({
                    results: batch.results,
                    playlistUrl: batch.playlistUrl,
                    newlyUnlockedIds
                });
            }
        });
    }

    /* ======================================================================
       CALLBACKS & REACTIVE UI UPDATES
       ====================================================================== */

    _handlePreviewSong(song) {
        if (!song) return;
        // Preview mode: opens #resultModal without mutating History, Collection, Pity, or Streak
        this.modals.openResultModal(song, { isPreview: true });
    }

    _onModeActivityRecorded() {
        this._refreshStatusUI();
        if (this.currentGachaMode === 'tradeup') {
            this.tradeUp.refresh();
        }
    }

    _handleStateRestored() {
        const state = storageService.getState();
        this._applyLiteMode(storageService.getLiteMode());

        const audioSettings = storageService.getAudioSettings();
        soundEngine.setEnabled(audioSettings.sfxEnabled);
        bgmEngine.setVolume(audioSettings.bgmVolume);
        bgmEngine.setEnabled(audioSettings.bgmEnabled);
        this.inventory.setCollapsed(state.settings.inventoryCollapsed, false);

        if (state.customCase && state.customCase.songs?.length > 0) {
            dataService.registerCustomCase(state.customCase);
        } else {
            dataService.registerCustomCase(null);
            if (this.currentMode === 'custom') {
                this.switchMode('kpop');
            }
        }

        this.switchGachaMode(storageService.getGachaMode(), { persist: false });
        this._refreshStatusUI();
        this.tradeUp.refresh();
    }

    _handleCustomCaseSaved() {
        this.switchMode('custom');
    }

    _handleCustomCaseReset() {
        if (this.currentMode === 'custom') {
            this.switchMode('kpop');
        }
    }

    _refreshStatusUI() {
        this._updateHeaderUI();
        this._updateAudioUI();
        this._updatePityUI();
        this._updateNoDupUI();

        const state = storageService.getState();
        this.inventory.setUnlockedIds(state.collection, state.inventoryCounts);
    }

    _updateHeaderUI() {
        const state = storageService.getState();
        const streak = storageService.getDisplayStreak();

        if (this.streakBadge) {
            this.streakBadge.textContent = `🔥 ${streak.current} ngày`;
            this.streakBadge.classList.toggle('is-hot', streak.current >= 3);
            this.streakBadge.title = `Streak hiện tại: ${streak.current} ngày • Cao nhất: ${streak.best} ngày`;
        }

        if (this.openCollectionBtn) {
            this.openCollectionBtn.textContent = `🏆 Bộ sưu tập (${state.collection.length}/${this.totalBuiltInSongs})`;
        }
    }

    _updateAudioUI() {
        const { bgmEnabled, bgmVolume, sfxEnabled } = storageService.getAudioSettings();
        const bgmState = bgmEngine.getState();
        const isAwaiting = bgmEnabled && bgmState.awaitingGesture;

        this.audioControls?.classList.toggle('is-bgm-muted', !bgmEnabled);

        if (this.bgmToggleBtn) {
            this.bgmToggleBtn.textContent = bgmEnabled ? '🎵' : '🔇';
            this.bgmToggleBtn.classList.toggle('is-active', bgmEnabled && !isAwaiting);
            this.bgmToggleBtn.classList.toggle('is-muted', !bgmEnabled);
            this.bgmToggleBtn.classList.toggle('is-awaiting-gesture', isAwaiting);
            this.bgmToggleBtn.setAttribute('aria-pressed', String(bgmEnabled));

            if (!bgmEnabled) {
                this.bgmToggleBtn.title = 'Nhạc nền: Tắt';
            } else if (isAwaiting) {
                this.bgmToggleBtn.title = 'Nhấn bất kỳ đâu để bật nhạc nền';
            } else if (bgmState.isDucked) {
                this.bgmToggleBtn.title = 'Nhạc nền: Tạm ẩn khi đang phát video';
            } else {
                this.bgmToggleBtn.title = 'Nhạc nền: Bật';
            }
        }

        if (this.bgmVolumeSlider) {
            const pct = Math.max(0, Math.min(100, Math.round(bgmVolume * 100)));
            if (String(this.bgmVolumeSlider.value) !== String(pct)) {
                this.bgmVolumeSlider.value = String(pct);
            }
            this.bgmVolumeSlider.style.setProperty('--vol-pct', `${pct}%`);
            this.bgmVolumeSlider.setAttribute('aria-valuetext', `${pct}%`);
            this.bgmVolumeSlider.title = `Âm lượng nhạc nền: ${pct}%`;
        }

        if (this.sfxToggleBtn) {
            this.sfxToggleBtn.textContent = sfxEnabled ? '🔊' : '🔇';
            this.sfxToggleBtn.classList.toggle('is-active', sfxEnabled);
            this.sfxToggleBtn.classList.toggle('is-muted', !sfxEnabled);
            this.sfxToggleBtn.setAttribute('aria-pressed', String(sfxEnabled));
            this.sfxToggleBtn.title = sfxEnabled ? 'Hiệu ứng (SFX): Bật' : 'Hiệu ứng (SFX): Tắt';
        }
    }

    _updatePityUI() {
        const pityCount = storageService.getPityCount();
        const isGuaranteed = pityCount >= PITY_THRESHOLD;
        const pct = Math.min(100, (pityCount / 10) * 100);

        if (this.pityBar) {
            this.pityBar.classList.toggle('is-guaranteed', isGuaranteed);
        }
        if (this.pityText) {
            this.pityText.textContent = isGuaranteed
                ? `⭐ Bảo hiểm GOLD: ${pityCount}/10 — Lượt tới CHẮC CHẮN GOLD!`
                : `⭐ Bảo hiểm GOLD: ${pityCount}/10`;
        }
        if (this.pityFill) {
            this.pityFill.style.width = `${pct}%`;
        }
        if (this.pityTrack) {
            this.pityTrack.setAttribute('aria-valuenow', String(pityCount));
        }
    }

    _updateNoDupUI() {
        const state = storageService.getState();
        const enabled = state.settings.noDuplicate;

        if (this.noDupToggle) {
            this.noDupToggle.checked = enabled;
        }

        this.noDupStatus?.classList.toggle('hidden', !enabled);
        this.resetNoDupBtn?.classList.toggle('hidden', !enabled);

        if (enabled && this.noDupStatus) {
            const total = this.currentSongs.length;
            const seenSet = new Set(state.noDupSeen[this.currentMode] || []);
            const seenInCase = this.currentSongs.filter((s) => seenSet.has(s.id)).length;
            const remaining = Math.max(0, total - seenInCase);
            this.noDupStatus.textContent = `Còn ${remaining}/${total}`;
        }
    }
}

const bootApp = () => {
    if (window.__HNNG_APP_BOOTED__) return;
    window.__HNNG_APP_BOOTED__ = true;
    const app = new App();
    app.init().catch((err) => {
        console.error('[App] Initialization error:', err);
    });
};
if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', bootApp, { once: true });
} else {
    bootApp();
}
