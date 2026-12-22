/**
 * Storage Service (Versioned State Manager)
 * Manages schema v2 state in offline-first storage, handles automatic legacy migration
 * from `kpop_randomizer_inventory`, enforces bounds/types, computes local-timezone daily streaks,
 * and emits reactive updates to subscribers.
 */

import { LocalStorageAdapter, DEFAULT_STORAGE_KEY } from './storageAdapter.js';
import { YOUTUBE_ID_REGEX, sanitizeCaseName, MAX_CUSTOM_SONGS } from './customCaseService.js';

export const SCHEMA_VERSION = 2;
export const STORAGE_KEY = DEFAULT_STORAGE_KEY;
export const LEGACY_INVENTORY_KEY = 'kpop_randomizer_inventory';
export const MAX_HISTORY = 100;
export const DEFAULT_BGM_VOLUME = 0.32;
export const VALID_RARITIES = ['GOLD', 'RED', 'PINK', 'PURPLE'];
export const VALID_GACHA_MODES = ['roulette', 'blindbag', 'tcgpack', 'tradeup'];
export const DEFAULT_GACHA_MODE = 'roulette';
const DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;

/**
 * Legacy rapviet IDs that were preserved directly in vietrap.json (1-indexed positions),
 * plus remapping for old rapviet entries that were V-Pop duplicates.
 */
const LEGACY_RAPVIET_MAP = {
  151: 'vietrap-001',
  152: 'vietrap-002',
  153: 'vietrap-003',
  154: 'vietrap-004',
  155: 'vietrap-005',
  156: 'vietrap-006',
  157: 'vietrap-007',
  158: 'vietrap-008',
  159: 'vietrap-009',
  160: 'vietrap-010',
  161: 'vietrap-011',
  162: 'vietrap-012',
  163: 'vietrap-013',
  164: 'vietrap-014',
  165: 'vietrap-015',
  166: 'vietrap-016',
  167: 'vietrap-017',
  168: 'vietrap-018',
  169: 'vietrap-019',
  170: 'vietrap-020',
  171: 'vietrap-021',
  172: 'vpop-050',
  173: 'vietrap-022',
  174: 'vpop-045',
  175: 'vpop-006',
  176: 'vpop-004',
  177: 'vietrap-023',
  178: 'vpop-043',
  179: 'vpop-041',
  180: 'vpop-042',
  181: 'vpop-040',
  182: 'vpop-004',
  183: 'vpop-006',
  184: 'vpop-011',
  185: 'vietrap-024',
  186: 'vietrap-021',
  187: 'vietrap-018',
  188: 'vietrap-019',
  189: 'vpop-037',
  190: 'vpop-002',
  191: 'vpop-039',
  192: 'vpop-023',
  193: 'vpop-022',
  194: 'vpop-027',
  195: 'vpop-026',
  196: 'vpop-028',
  197: 'vpop-034',
  198: 'vpop-036',
  199: 'vpop-035',
  200: 'vietrap-025'
};

/**
 * Format a Date as local YYYY-MM-DD (never UTC-shifted).
 * @param {Date} [date=new Date()]
 * @returns {string}
 */
export function getLocalDateString(date = new Date()) {
  const d = date instanceof Date && !Number.isNaN(date.getTime()) ? date : new Date();
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/**
 * Return yesterday's local YYYY-MM-DD relative to a given Date.
 * @param {Date} [date=new Date()]
 * @returns {string}
 */
export function getYesterdayDateString(date = new Date()) {
  const d = date instanceof Date && !Number.isNaN(date.getTime()) ? new Date(date.getTime()) : new Date();
  d.setDate(d.getDate() - 1);
  return getLocalDateString(d);
}

/**
 * Map a legacy integer song ID (1..250) from old `data/songs.js` to its v2 normalized string ID.
 * @param {number|string} legacyId
 * @returns {string|null}
 */
export function mapLegacySongId(legacyId) {
  const num = Number(legacyId);
  if (!Number.isInteger(num) || num < 1 || num > 250) return null;
  if (num <= 100) return `kpop-${String(num).padStart(3, '0')}`;
  if (num <= 150) return `vpop-${String(num - 100).padStart(3, '0')}`;
  if (num <= 200) return LEGACY_RAPVIET_MAP[num] || null;
  return `usuk-${String(num - 200).padStart(3, '0')}`;
}

/**
 * Create a clean default state object matching schema v2.
 */
export function createDefaultState() {
  return {
    version: SCHEMA_VERSION,
    pityCount: 0,
    collection: [],
    inventoryCounts: {},
    spinHistory: [],
    streak: {
      current: 0,
      best: 0,
      lastSpinDate: null
    },
    settings: {
      bgmEnabled: true,
      bgmVolume: DEFAULT_BGM_VOLUME,
      sfxEnabled: true,
      soundEnabled: true,
      noDuplicate: false,
      inventoryCollapsed: false,
      liteMode: false,
      gachaMode: DEFAULT_GACHA_MODE
    },
    noDupSeen: {},
    excludedIds: [],
    customCase: null
  };
}

function deepClone(value) {
  if (typeof structuredClone === 'function') {
    return structuredClone(value);
  }
  return JSON.parse(JSON.stringify(value));
}

function normalizeRarity(value) {
  const upper = typeof value === 'string' ? value.trim().toUpperCase() : '';
  return VALID_RARITIES.includes(upper) ? upper : 'PURPLE';
}

function normalizeGachaMode(value) {
  const lower = typeof value === 'string' ? value.trim().toLowerCase() : '';
  return VALID_GACHA_MODES.includes(lower) ? lower : DEFAULT_GACHA_MODE;
}

/**
 * Clamp BGM volume strictly to [0, 1] rounded to 2 decimal places.
 * @param {unknown} value
 * @param {number} [fallback=DEFAULT_BGM_VOLUME]
 * @returns {number}
 */
export function clampBgmVolume(value, fallback = DEFAULT_BGM_VOLUME) {
  if (value === null || value === undefined || value === '' || typeof value === 'boolean') {
    return fallback;
  }
  const num = Number(value);
  if (!Number.isFinite(num)) return fallback;
  const clamped = Math.max(0, Math.min(1, num));
  return Math.round(clamped * 100) / 100;
}

function sanitizeHistoryEntry(entry) {
  if (!entry || typeof entry !== 'object') return null;
  const songId = typeof entry.songId === 'string' && entry.songId.trim()
    ? entry.songId.trim().slice(0, 64)
    : null;
  if (!songId) return null;

  const youtubeId = typeof entry.youtubeId === 'string' && YOUTUBE_ID_REGEX.test(entry.youtubeId)
    ? entry.youtubeId
    : '';

  const sanitized = {
    songId,
    title: typeof entry.title === 'string' ? entry.title.slice(0, 150) : 'Unknown',
    artist: typeof entry.artist === 'string' ? entry.artist.slice(0, 120) : '',
    group: typeof entry.group === 'string' ? entry.group.slice(0, 120) : '',
    youtubeId,
    rarity: normalizeRarity(entry.rarity),
    caseId: typeof entry.caseId === 'string' && entry.caseId.trim() ? entry.caseId.trim().slice(0, 40) : 'kpop',
    spunAt: typeof entry.spunAt === 'string' && !Number.isNaN(Date.parse(entry.spunAt))
      ? entry.spunAt
      : new Date().toISOString(),
    isPity: Boolean(entry.isPity)
  };

  if (typeof entry.source === 'string' && entry.source.trim()) {
    sanitized.source = entry.source.trim().slice(0, 32);
  }

  return sanitized;
}

function sanitizeCustomCase(raw) {
  if (!raw || typeof raw !== 'object' || !Array.isArray(raw.songs)) return null;
  const songs = [];
  const seenYt = new Set();

  for (let i = 0; i < raw.songs.length && songs.length < MAX_CUSTOM_SONGS; i += 1) {
    const s = raw.songs[i];
    if (!s || typeof s !== 'object') continue;
    if (typeof s.youtubeId !== 'string' || !YOUTUBE_ID_REGEX.test(s.youtubeId)) continue;
    if (seenYt.has(s.youtubeId)) continue;
    seenYt.add(s.youtubeId);

    const num = String(songs.length + 1).padStart(3, '0');
    songs.push({
      id: typeof s.id === 'string' && s.id.trim() ? s.id.trim().slice(0, 64) : `custom-${num}`,
      legacyId: null,
      title: typeof s.title === 'string' && s.title.trim() ? s.title.trim().slice(0, 150) : `Track #${songs.length + 1}`,
      artist: typeof s.artist === 'string' && s.artist.trim() ? s.artist.trim().slice(0, 120) : 'YouTube',
      group: '',
      youtubeId: s.youtubeId,
      rarity: normalizeRarity(s.rarity),
      subgenre: typeof s.subgenre === 'string' ? s.subgenre.trim().slice(0, 80) : '',
      isBside: Boolean(s.isBside),
      spotifyUrl: typeof s.spotifyUrl === 'string' ? s.spotifyUrl.slice(0, 250) : ''
    });
  }

  if (songs.length === 0) return null;
  return {
    name: sanitizeCaseName(raw.name),
    songs
  };
}

/**
 * Sanitize and validate any candidate state object into a strict Schema v2 state.
 * @param {unknown} raw
 * @returns {ReturnType<typeof createDefaultState>}
 */
export function sanitizeState(raw) {
  const base = createDefaultState();
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return base;
  }

  // pityCount: integer clamped 0..9
  const rawPity = Number(raw.pityCount);
  base.pityCount = Number.isFinite(rawPity)
    ? Math.max(0, Math.min(9, Math.trunc(rawPity)))
    : 0;

  // collection: unique non-empty built-in song IDs
  if (Array.isArray(raw.collection)) {
    const seen = new Set();
    for (const item of raw.collection) {
      let id = null;
      if (typeof item === 'string' && item.trim() && !item.startsWith('custom-')) {
        id = item.trim().slice(0, 64);
      } else if (typeof item === 'number') {
        id = mapLegacySongId(item);
      }
      if (id && !seen.has(id)) {
        seen.add(id);
        base.collection.push(id);
      }
    }
  }

  // inventoryCounts: map of built-in songId -> owned copies count (>= 1)
  // Backward-compatible migration: if saved state has `collection` but NO `inventoryCounts`,
  // seed inventoryCounts[songId] = 1 for every unlocked song so returning users don't start empty.
  if (raw.inventoryCounts && typeof raw.inventoryCounts === 'object' && !Array.isArray(raw.inventoryCounts)) {
    for (const [rawId, rawCount] of Object.entries(raw.inventoryCounts)) {
      if (typeof rawId !== 'string') continue;
      const id = rawId.trim().slice(0, 64);
      if (!id || id.startsWith('custom-')) continue;
      const num = Number(rawCount);
      if (Number.isFinite(num) && Math.trunc(num) >= 1) {
        base.inventoryCounts[id] = Math.trunc(num);
      }
    }
  } else if (base.collection.length > 0) {
    for (const songId of base.collection) {
      base.inventoryCounts[songId] = 1;
    }
  }

  // spinHistory: newest first, capped at MAX_HISTORY
  if (Array.isArray(raw.spinHistory)) {
    for (const item of raw.spinHistory) {
      if (base.spinHistory.length >= MAX_HISTORY) break;
      const clean = sanitizeHistoryEntry(item);
      if (clean) base.spinHistory.push(clean);
    }
  }

  // streak
  if (raw.streak && typeof raw.streak === 'object') {
    const cur = Number(raw.streak.current);
    const best = Number(raw.streak.best);
    const safeCurrent = Number.isFinite(cur) ? Math.max(0, Math.trunc(cur)) : 0;
    const safeBest = Number.isFinite(best) ? Math.max(safeCurrent, Math.trunc(best)) : safeCurrent;
    const lastDate = typeof raw.streak.lastSpinDate === 'string' && DATE_REGEX.test(raw.streak.lastSpinDate)
      ? raw.streak.lastSpinDate
      : (typeof raw.streak.lastDate === 'string' && DATE_REGEX.test(raw.streak.lastDate)
        ? raw.streak.lastDate
        : null);

    base.streak = {
      current: safeCurrent,
      best: safeBest,
      lastSpinDate: lastDate
    };
  }

  // settings (backward-compatible migration from legacy `soundEnabled` -> `sfxEnabled`)
  if (raw.settings && typeof raw.settings === 'object' && !Array.isArray(raw.settings)) {
    const s = raw.settings;
    const sfxEnabled = s.sfxEnabled !== undefined
      ? Boolean(s.sfxEnabled)
      : (s.soundEnabled !== undefined ? Boolean(s.soundEnabled) : true);
    const bgmEnabled = s.bgmEnabled !== undefined ? Boolean(s.bgmEnabled) : true;
    const bgmVolume = clampBgmVolume(s.bgmVolume, DEFAULT_BGM_VOLUME);

    base.settings = {
      bgmEnabled,
      bgmVolume,
      sfxEnabled,
      soundEnabled: sfxEnabled,
      noDuplicate: Boolean(s.noDuplicate),
      inventoryCollapsed: Boolean(s.inventoryCollapsed),
      liteMode: Boolean(s.liteMode),
      gachaMode: normalizeGachaMode(s.gachaMode)
    };
  }

  // noDupSeen: map of caseId -> string[]
  if (raw.noDupSeen && typeof raw.noDupSeen === 'object' && !Array.isArray(raw.noDupSeen)) {
    for (const [caseId, list] of Object.entries(raw.noDupSeen)) {
      if (typeof caseId !== 'string' || !caseId.trim() || !Array.isArray(list)) continue;
      const cleanList = Array.from(
        new Set(list.filter((id) => typeof id === 'string' && id.trim()).map((id) => id.trim().slice(0, 64)))
      );
      base.noDupSeen[caseId.trim().slice(0, 40)] = cleanList;
    }
  }

  // excludedIds: unique string[]
  if (Array.isArray(raw.excludedIds)) {
    base.excludedIds = Array.from(
      new Set(raw.excludedIds.filter((id) => typeof id === 'string' && id.trim()).map((id) => id.trim().slice(0, 64)))
    );
  }

  // customCase
  base.customCase = sanitizeCustomCase(raw.customCase);

  return base;
}

/**
 * Migrate legacy `kpop_randomizer_inventory` JSON array into a v2 state object.
 * @param {string|null} rawLegacyJson
 * @returns {ReturnType<typeof createDefaultState>|null}
 */
export function migrateLegacyInventoryJson(rawLegacyJson) {
  if (!rawLegacyJson || typeof rawLegacyJson !== 'string') return null;

  let parsed;
  try {
    parsed = JSON.parse(rawLegacyJson);
  } catch {
    return null;
  }

  if (!Array.isArray(parsed) || parsed.length === 0) return null;

  const state = createDefaultState();
  const collectionSet = new Set();
  const history = [];

  // Legacy array appended newest at the end; reverse so newest is first
  const reversed = [...parsed].reverse();
  for (const item of reversed) {
    if (!item || typeof item !== 'object') continue;
    const mappedId = mapLegacySongId(item.id);
    if (!mappedId) continue;

    collectionSet.add(mappedId);
    state.inventoryCounts[mappedId] = (state.inventoryCounts[mappedId] || 0) + 1;

    if (history.length < MAX_HISTORY) {
      let youtubeId = '';
      if (typeof item.youtube === 'string') {
        const match = item.youtube.match(/(?:youtu\.be\/|[?&]v=|\/embed\/)([a-zA-Z0-9_-]{11})/);
        if (match) youtubeId = match[1];
      }
      const caseId = mappedId.split('-')[0];
      const artist = typeof item.artist === 'string' ? item.artist : '';
      const group = typeof item.group === 'string' && item.group.toLowerCase() !== artist.toLowerCase() && item.group !== 'RAP VIỆT'
        ? item.group
        : '';

      history.push({
        songId: mappedId,
        title: typeof item.title === 'string' ? item.title : 'Unknown',
        artist,
        group,
        youtubeId,
        rarity: normalizeRarity(item.rarity),
        caseId,
        spunAt: typeof item.obtainedAt === 'string' && !Number.isNaN(Date.parse(item.obtainedAt))
          ? item.obtainedAt
          : new Date().toISOString(),
        isPity: false
      });
    }
  }

  state.collection = Array.from(collectionSet);
  state.spinHistory = history;

  if (history.length > 0) {
    const latestDate = getLocalDateString(new Date(history[0].spunAt));
    state.streak = {
      current: 1,
      best: 1,
      lastSpinDate: latestDate
    };
  }

  return state;
}

/**
 * Update streak state for a spin occurring at `now`.
 * @param {{ current: number, best: number, lastSpinDate: string|null }} streak
 * @param {Date} [now=new Date()]
 */
function advanceStreak(streak, now = new Date()) {
  const today = getLocalDateString(now);
  const yesterday = getYesterdayDateString(now);

  if (streak.lastSpinDate === today) {
    const current = Math.max(1, streak.current);
    return {
      current,
      best: Math.max(streak.best, current),
      lastSpinDate: today
    };
  }

  if (streak.lastSpinDate === yesterday) {
    const next = streak.current + 1;
    return {
      current: next,
      best: Math.max(streak.best, next),
      lastSpinDate: today
    };
  }

  return {
    current: 1,
    best: Math.max(streak.best, 1),
    lastSpinDate: today
  };
}

/**
 * Main StorageService managing all persistent user state.
 */
export class StorageService {
  /**
   * @param {import('./storageAdapter.js').StorageAdapter} [adapter]
   */
  constructor(adapter = new LocalStorageAdapter(STORAGE_KEY)) {
    this.adapter = adapter;
    this._listeners = new Set();
    this._state = this._initializeState();
  }

  _initializeState() {
    const loaded = this.adapter.load();
    if (loaded) {
      const sanitized = sanitizeState(loaded);
      const needsSettingsMigration = !loaded.settings
        || loaded.settings.bgmEnabled === undefined
        || loaded.settings.bgmVolume === undefined
        || loaded.settings.sfxEnabled === undefined
        || loaded.settings.liteMode === undefined
        || loaded.settings.gachaMode === undefined;
      const needsInventoryMigration = !loaded.inventoryCounts
        || typeof loaded.inventoryCounts !== 'object'
        || Array.isArray(loaded.inventoryCounts);
      // Persist upgraded schema or newly migrated fields
      if (loaded.version !== SCHEMA_VERSION || needsSettingsMigration || needsInventoryMigration) {
        this.adapter.save(sanitized);
      }
      return sanitized;
    }

    // Attempt one-time migration from legacy `kpop_randomizer_inventory`
    if (typeof this.adapter.getRawItem === 'function') {
      const legacyRaw = this.adapter.getRawItem(LEGACY_INVENTORY_KEY);
      if (legacyRaw) {
        const migrated = migrateLegacyInventoryJson(legacyRaw);
        if (migrated) {
          this.adapter.save(migrated);
          return migrated;
        }
      }
    }

    const fresh = createDefaultState();
    this.adapter.save(fresh);
    return fresh;
  }

  _commit() {
    const result = this.adapter.save(this._state);
    const snapshot = this.getState();
    for (const listener of this._listeners) {
      try {
        listener(snapshot);
      } catch (err) {
        console.error('[StorageService] Listener error:', err);
      }
    }
    return result;
  }

  /**
   * Return a safe deep clone of current state.
   */
  getState() {
    return deepClone(this._state);
  }

  /**
   * Subscribe to state changes. Returns an unsubscribe function.
   * @param {(state: ReturnType<typeof createDefaultState>) => void} listener
   * @returns {() => void}
   */
  subscribe(listener) {
    if (typeof listener !== 'function') return () => {};
    this._listeners.add(listener);
    return () => {
      this._listeners.delete(listener);
    };
  }

  /**
   * Record a single spin result, updating pityCount, collection, spinHistory, streak, and optionally noDupSeen.
   * @param {object} song
   * @param {string} caseId
   * @param {boolean} [isPity=false]
   * @param {{ nextPityCount?: number, nextSeenIds?: string[], now?: Date }} [options={}]
   */
  recordSpin(song, caseId, isPity = false, options = {}) {
    if (!song || !song.id) return this.getState();

    const now = options.now instanceof Date ? options.now : new Date();
    const rarity = normalizeRarity(song.rarity);

    // Pity count update
    if (typeof options.nextPityCount === 'number') {
      this._state.pityCount = Math.max(0, Math.min(9, Math.trunc(options.nextPityCount)));
    } else if (isPity || rarity === 'GOLD') {
      this._state.pityCount = 0;
    } else {
      this._state.pityCount = Math.min(9, this._state.pityCount + 1);
    }

    // Unlock in collection & increment owned copy count if built-in song (not custom)
    const isCustom = caseId === 'custom' || String(song.id).startsWith('custom-');
    if (!isCustom) {
      this._state.inventoryCounts[song.id] = (this._state.inventoryCounts[song.id] || 0) + 1;
      if (!this._state.collection.includes(song.id)) {
        this._state.collection.push(song.id);
      }
    }

    // Prepend to spinHistory (newest first, capped at MAX_HISTORY)
    const historyEntry = sanitizeHistoryEntry({
      songId: song.id,
      title: song.title,
      artist: song.artist,
      group: song.group || '',
      youtubeId: song.youtubeId || '',
      rarity,
      caseId: caseId || 'kpop',
      spunAt: now.toISOString(),
      isPity: Boolean(isPity),
      ...(typeof options.source === 'string' && options.source.trim() ? { source: options.source.trim() } : {})
    });
    if (historyEntry) {
      this._state.spinHistory = [historyEntry, ...this._state.spinHistory].slice(0, MAX_HISTORY);
    }

    // Update daily streak
    this._state.streak = advanceStreak(this._state.streak, now);

    // Update no-duplicate seen list if provided
    if (Array.isArray(options.nextSeenIds) && caseId) {
      this._state.noDupSeen[caseId] = Array.from(new Set(options.nextSeenIds));
    }

    this._commit();
    return this.getState();
  }

  /**
   * Record a batch of spin results (e.g. x5 Roll) in a single atomic commit.
   * @param {Array<{ song: object, isPity?: boolean }>} results
   * @param {string} caseId
   * @param {{ finalPityCount?: number, finalSeenIds?: string[], now?: Date }} [options={}]
   */
  recordSpinBatch(results, caseId, options = {}) {
    if (!Array.isArray(results) || results.length === 0) return this.getState();

    const now = options.now instanceof Date ? options.now : new Date();
    const isCustomCase = caseId === 'custom';
    const newEntries = [];

    for (let i = 0; i < results.length; i += 1) {
      const item = results[i];
      const song = item?.song || item;
      if (!song || !song.id) continue;

      const isPity = Boolean(item?.isPity);
      const rarity = normalizeRarity(song.rarity);

      if (typeof options.finalPityCount !== 'number') {
        if (isPity || rarity === 'GOLD') {
          this._state.pityCount = 0;
        } else {
          this._state.pityCount = Math.min(9, this._state.pityCount + 1);
        }
      }

      const isCustomSong = isCustomCase || String(song.id).startsWith('custom-');
      if (!isCustomSong) {
        this._state.inventoryCounts[song.id] = (this._state.inventoryCounts[song.id] || 0) + 1;
        if (!this._state.collection.includes(song.id)) {
          this._state.collection.push(song.id);
        }
      }

      const entryTime = new Date(now.getTime() + i);
      const entry = sanitizeHistoryEntry({
        songId: song.id,
        title: song.title,
        artist: song.artist,
        group: song.group || '',
        youtubeId: song.youtubeId || '',
        rarity,
        caseId: caseId || 'kpop',
        spunAt: entryTime.toISOString(),
        isPity,
        ...(typeof options.source === 'string' && options.source.trim() ? { source: options.source.trim() } : {})
      });
      if (entry) newEntries.push(entry);
    }

    if (typeof options.finalPityCount === 'number') {
      this._state.pityCount = Math.max(0, Math.min(9, Math.trunc(options.finalPityCount)));
    }

    // Reverse batch so last rolled is newest at top of spinHistory
    if (newEntries.length > 0) {
      this._state.spinHistory = [...newEntries.reverse(), ...this._state.spinHistory].slice(0, MAX_HISTORY);
      this._state.streak = advanceStreak(this._state.streak, now);
    }

    if (Array.isArray(options.finalSeenIds) && caseId) {
      this._state.noDupSeen[caseId] = Array.from(new Set(options.finalSeenIds));
    }

    this._commit();
    return this.getState();
  }

  /**
   * Persist a CS2 Trade-Up Contract atomically:
   * - Validates all 5 consumedIds have sufficient owned copies (handling duplicate IDs).
   * - Decrements consumed inventoryCounts (deletes key when count reaches 0).
   * - NEVER removes consumed IDs from `collection` (preserves "ever unlocked" progress).
   * - Increments outputSong owned count by +1, unlocks it in `collection`, logs to `spinHistory`
   *   with `source: 'tradeup'`, and advances the daily streak.
   *
   * @param {{ consumedIds: string[], outputSong: object, outputCaseId?: string, now?: Date }} params
   * @returns {{ ok: true, isNewUnlock: boolean, state: ReturnType<typeof createDefaultState> } | { ok: false, error: string }}
   */
  recordTradeUp({ consumedIds, outputSong, outputCaseId, now } = {}) {
    if (!Array.isArray(consumedIds) || consumedIds.length !== 5) {
      return { ok: false, error: 'Trade-Up Contract yêu cầu đúng 5 bài hát đầu vào.' };
    }
    if (!outputSong || typeof outputSong !== 'object' || typeof outputSong.id !== 'string' || !outputSong.id.trim()) {
      return { ok: false, error: 'Bài hát kết quả Trade-Up không hợp lệ.' };
    }

    // Aggregate required copy counts per ID (properly handles duplicates inside consumedIds)
    const requiredCounts = new Map();
    for (const rawId of consumedIds) {
      if (typeof rawId !== 'string' || !rawId.trim() || rawId.trim().startsWith('custom-')) {
        return { ok: false, error: 'ID bài hát đầu vào không hợp lệ cho Trade-Up.' };
      }
      const id = rawId.trim();
      requiredCounts.set(id, (requiredCounts.get(id) || 0) + 1);
    }

    for (const [id, needed] of requiredCounts.entries()) {
      const owned = this._state.inventoryCounts[id] || 0;
      if (owned < needed) {
        return {
          ok: false,
          error: `Không đủ bản sao của bài hát "${id}" (cần ${needed}, hiện có ${owned}).`
        };
      }
    }

    // Decrement consumed copies (delete key at 0); NEVER remove from `collection`
    for (const [id, needed] of requiredCounts.entries()) {
      const remaining = (this._state.inventoryCounts[id] || 0) - needed;
      if (remaining > 0) {
        this._state.inventoryCounts[id] = remaining;
      } else {
        delete this._state.inventoryCounts[id];
      }
    }

    const date = now instanceof Date && !Number.isNaN(now.getTime()) ? now : new Date();
    const outId = outputSong.id.trim();
    const resolvedCaseId = outputCaseId || outputSong.caseId || 'kpop';
    const isCustomOutput = resolvedCaseId === 'custom' || outId.startsWith('custom-');
    const isNewUnlock = !isCustomOutput && !this._state.collection.includes(outId);

    if (!isCustomOutput) {
      this._state.inventoryCounts[outId] = (this._state.inventoryCounts[outId] || 0) + 1;
      if (isNewUnlock) {
        this._state.collection.push(outId);
      }
    }

    const historyEntry = sanitizeHistoryEntry({
      songId: outId,
      title: outputSong.title,
      artist: outputSong.artist,
      group: outputSong.group || '',
      youtubeId: outputSong.youtubeId || '',
      rarity: normalizeRarity(outputSong.rarity),
      caseId: resolvedCaseId,
      spunAt: date.toISOString(),
      isPity: false,
      source: 'tradeup'
    });
    if (historyEntry) {
      this._state.spinHistory = [historyEntry, ...this._state.spinHistory].slice(0, MAX_HISTORY);
    }

    this._state.streak = advanceStreak(this._state.streak, date);
    this._commit();

    return {
      ok: true,
      isNewUnlock,
      state: this.getState()
    };
  }

  /**
   * Return number of currently owned copies of a song (for Trade-Up & x2/x3 badges).
   * @param {string} songId
   * @returns {number}
   */
  getOwnedCount(songId) {
    if (typeof songId !== 'string' || !songId.trim()) return 0;
    return this._state.inventoryCounts[songId.trim()] || 0;
  }

  /**
   * Return a shallow copy of the songId -> owned copies map.
   * @returns {Record<string, number>}
   */
  getOwnedInventoryMap() {
    return { ...this._state.inventoryCounts };
  }

  /**
   * Return the sum of all owned copies across all built-in songs.
   * @returns {number}
   */
  getTotalOwnedCopies() {
    let total = 0;
    for (const count of Object.values(this._state.inventoryCounts)) {
      if (Number.isFinite(count) && count > 0) {
        total += count;
      }
    }
    return total;
  }

  getPityCount() {
    return this._state.pityCount;
  }

  /**
   * Compute display-accurate streak for UI (returns `current: 0` if last spin was before yesterday).
   * @param {Date} [now=new Date()]
   */
  getDisplayStreak(now = new Date()) {
    const today = getLocalDateString(now);
    const yesterday = getYesterdayDateString(now);
    const { current, best, lastSpinDate } = this._state.streak;
    const isAlive = lastSpinDate === today || lastSpinDate === yesterday;
    return {
      current: isAlive ? current : 0,
      best,
      lastSpinDate,
      isActiveToday: lastSpinDate === today
    };
  }

  /**
   * Toggle background music (BGM) enabled state.
   * @returns {boolean}
   */
  toggleBgm() {
    this._state.settings.bgmEnabled = !this._state.settings.bgmEnabled;
    this._commit();
    return this._state.settings.bgmEnabled;
  }

  /**
   * Explicitly set background music (BGM) enabled state.
   * @param {boolean} enabled
   * @returns {boolean}
   */
  setBgmEnabled(enabled) {
    this._state.settings.bgmEnabled = Boolean(enabled);
    this._commit();
    return this._state.settings.bgmEnabled;
  }

  /**
   * Set BGM volume, clamped to [0, 1] and rounded to 2 decimal places.
   * @param {number} volume
   * @returns {number}
   */
  setBgmVolume(volume) {
    this._state.settings.bgmVolume = clampBgmVolume(volume, this._state.settings.bgmVolume);
    this._commit();
    return this._state.settings.bgmVolume;
  }

  /**
   * Toggle sound effects (SFX) enabled state (keeps legacy `soundEnabled` synced).
   * @returns {boolean}
   */
  toggleSfx() {
    const next = !this._state.settings.sfxEnabled;
    this._state.settings.sfxEnabled = next;
    this._state.settings.soundEnabled = next;
    this._commit();
    return next;
  }

  /**
   * Explicitly set sound effects (SFX) enabled state (keeps legacy `soundEnabled` synced).
   * @param {boolean} enabled
   * @returns {boolean}
   */
  setSfxEnabled(enabled) {
    const next = Boolean(enabled);
    this._state.settings.sfxEnabled = next;
    this._state.settings.soundEnabled = next;
    this._commit();
    return next;
  }

  /**
   * Return current audio preferences snapshot.
   * @returns {{ bgmEnabled: boolean, bgmVolume: number, sfxEnabled: boolean }}
   */
  getAudioSettings() {
    return {
      bgmEnabled: this._state.settings.bgmEnabled,
      bgmVolume: this._state.settings.bgmVolume,
      sfxEnabled: this._state.settings.sfxEnabled
    };
  }

  /**
   * Backward-compatible alias for `toggleSfx()`.
   * @returns {boolean}
   */
  toggleSound() {
    return this.toggleSfx();
  }

  /**
   * Backward-compatible alias for `setSfxEnabled(enabled)`.
   * @param {boolean} enabled
   * @returns {boolean}
   */
  setSoundEnabled(enabled) {
    return this.setSfxEnabled(enabled);
  }

  toggleNoDuplicate() {
    this._state.settings.noDuplicate = !this._state.settings.noDuplicate;
    this._commit();
    return this._state.settings.noDuplicate;
  }

  setNoDuplicate(enabled) {
    this._state.settings.noDuplicate = Boolean(enabled);
    this._commit();
    return this._state.settings.noDuplicate;
  }

  toggleInventoryCollapsed() {
    this._state.settings.inventoryCollapsed = !this._state.settings.inventoryCollapsed;
    this._commit();
    return this._state.settings.inventoryCollapsed;
  }

  setInventoryCollapsed(collapsed) {
    this._state.settings.inventoryCollapsed = Boolean(collapsed);
    this._commit();
    return this._state.settings.inventoryCollapsed;
  }

  /**
   * Toggle Lite Mode (reduced VFX/animations for low-end devices).
   * @returns {boolean}
   */
  toggleLiteMode() {
    this._state.settings.liteMode = !this._state.settings.liteMode;
    this._commit();
    return this._state.settings.liteMode;
  }

  /**
   * Explicitly set Lite Mode preference.
   * @param {boolean} enabled
   * @returns {boolean}
   */
  setLiteMode(enabled) {
    this._state.settings.liteMode = Boolean(enabled);
    this._commit();
    return this._state.settings.liteMode;
  }

  /**
   * Return current Lite Mode boolean.
   * @returns {boolean}
   */
  getLiteMode() {
    return Boolean(this._state.settings.liteMode);
  }

  /**
   * Set active gacha mode (`roulette`, `blindbag`, `tcgpack`, `tradeup`).
   * @param {'roulette'|'blindbag'|'tcgpack'|'tradeup'} mode
   * @returns {'roulette'|'blindbag'|'tcgpack'|'tradeup'}
   */
  setGachaMode(mode) {
    this._state.settings.gachaMode = normalizeGachaMode(mode);
    this._commit();
    return this._state.settings.gachaMode;
  }

  /**
   * Return current active gacha mode.
   * @returns {'roulette'|'blindbag'|'tcgpack'|'tradeup'}
   */
  getGachaMode() {
    return this._state.settings.gachaMode || DEFAULT_GACHA_MODE;
  }

  /**
   * Reset No-Duplicate cycle for a specific caseId, or for all cases if omitted.
   * @param {string} [caseId]
   */
  resetNoDuplicate(caseId) {
    if (caseId) {
      this._state.noDupSeen[caseId] = [];
    } else {
      this._state.noDupSeen = {};
    }
    this._commit();
  }

  setNoDupSeen(caseId, seenIds) {
    if (!caseId) return;
    this._state.noDupSeen[caseId] = Array.isArray(seenIds) ? Array.from(new Set(seenIds)) : [];
    this._commit();
  }

  /**
   * Toggle whether a song ID is excluded from spinning. Returns new excluded boolean.
   * @param {string} songId
   * @returns {boolean}
   */
  toggleExcluded(songId) {
    if (typeof songId !== 'string' || !songId.trim()) return false;
    const idx = this._state.excludedIds.indexOf(songId);
    let nowExcluded;
    if (idx >= 0) {
      this._state.excludedIds.splice(idx, 1);
      nowExcluded = false;
    } else {
      this._state.excludedIds.push(songId);
      nowExcluded = true;
    }
    this._commit();
    return nowExcluded;
  }

  isExcluded(songId) {
    return this._state.excludedIds.includes(songId);
  }

  clearExcluded() {
    this._state.excludedIds = [];
    this._commit();
  }

  clearHistory() {
    this._state.spinHistory = [];
    this._commit();
  }

  saveCustomCase(customCase) {
    this._state.customCase = sanitizeCustomCase(customCase);
    this._commit();
    return this.getCustomCase();
  }

  getCustomCase() {
    return this._state.customCase ? deepClone(this._state.customCase) : null;
  }

  /**
   * Atomically replace full state with a validated state (e.g. from backup import).
   * @param {object} newState
   */
  replaceState(newState) {
    this._state = sanitizeState(newState);
    this._commit();
    return this.getState();
  }

  /**
   * Reset all progress back to factory defaults.
   */
  resetAll() {
    this._state = createDefaultState();
    this._commit();
    return this.getState();
  }
}

export const storageService = new StorageService();
export default storageService;
