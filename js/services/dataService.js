/**
 * Data Service
 * Loads & caches `data/cases.json` and normalized song catalogs (`data/*.json`) via fetch,
 * registers runtime custom cases, provides lookup helpers, safe YouTube thumbnail URLs
 * with fallback chain, and deep links to YouTube / Spotify / Zing MP3.
 */

import { YOUTUBE_ID_REGEX } from './customCaseService.js';

export const THUMBNAIL_QUALITIES = ['maxresdefault', 'sddefault', 'hqdefault', 'mqdefault', 'default'];

export const BUILTIN_CASE_IDS = Object.freeze(['kpop', 'vpop', 'vietrap', 'usuk', 'chill', 'focus']);

export const VIRTUAL_CASES = Object.freeze([]);

const FALLBACK_BUILTIN_META = Object.freeze({
  kpop: Object.freeze({ id: 'kpop', name: 'K-POP', shortName: 'K-POP', icon: '💖', accentColor: '#FF2E93', dataFile: 'kpop.json', isVirtual: false }),
  vpop: Object.freeze({ id: 'vpop', name: 'V-POP', shortName: 'V-POP', icon: '🌟', accentColor: '#F59E0B', dataFile: 'vpop.json', isVirtual: false }),
  vietrap: Object.freeze({ id: 'vietrap', name: 'RAP VIỆT', shortName: 'Rap Việt', icon: '🔥', accentColor: '#EF4444', dataFile: 'vietrap.json', isVirtual: false }),
  usuk: Object.freeze({ id: 'usuk', name: 'US-UK', shortName: 'US-UK', icon: '🎧', accentColor: '#3B82F6', dataFile: 'usuk.json', isVirtual: false }),
  chill: Object.freeze({ id: 'chill', name: 'CHILL & INDIE', shortName: 'Chill', icon: '🌙', accentColor: '#14B8A6', dataFile: 'chill.json', isVirtual: false }),
  focus: Object.freeze({ id: 'focus', name: 'FOCUS & STUDY', shortName: 'Focus', icon: '🎹', accentColor: '#8B5CF6', dataFile: 'focus.json', isVirtual: false })
});

/**
 * Virtual theme cases have been removed; always returns `false` (kept as safe export).
 * @param {string} _caseId
 * @returns {boolean}
 */
export function isVirtualCase(_caseId) {
  return false;
}

/**
 * Virtual theme cases have been removed; always returns `[]` (kept as safe export).
 * @returns {Array<never>}
 */
export function getVirtualCases() {
  return [];
}

/**
 * Build a YouTube thumbnail URL for a given video ID and quality tier.
 * Defaults to `hqdefault` (480x360) which exists for every YouTube video (avoiding
 * 120x90 gray placeholder returned by `maxresdefault` on older MVs).
 *
 * @param {string} youtubeId
 * @param {'maxresdefault'|'sddefault'|'hqdefault'|'mqdefault'|'default'} [quality='hqdefault']
 * @returns {string}
 */
export function getThumbnailUrl(youtubeId, quality = 'hqdefault') {
  if (typeof youtubeId !== 'string' || !YOUTUBE_ID_REGEX.test(youtubeId)) {
    return '';
  }
  const safeQuality = THUMBNAIL_QUALITIES.includes(quality) ? quality : 'hqdefault';
  return `https://i.ytimg.com/vi/${youtubeId}/${safeQuality}.jpg`;
}

/**
 * Return ordered thumbnail fallback URLs (highest to safest) for progressive loading.
 * @param {string} youtubeId
 * @returns {string[]}
 */
export function getThumbnailFallbackChain(youtubeId) {
  if (typeof youtubeId !== 'string' || !YOUTUBE_ID_REGEX.test(youtubeId)) {
    return [];
  }
  return [
    getThumbnailUrl(youtubeId, 'hqdefault'),
    getThumbnailUrl(youtubeId, 'mqdefault'),
    getThumbnailUrl(youtubeId, 'default')
  ];
}

/**
 * Generate external music platform links (YouTube, Spotify, Zing MP3) for a song.
 * @param {{ title?: string, artist?: string, youtubeId?: string, spotifyUrl?: string }} song
 * @returns {{ youtube: string, spotify: string, zingmp3: string }}
 */
export function getExternalLinks(song) {
  if (!song || typeof song !== 'object') {
    return { youtube: '', spotify: '', zingmp3: '' };
  }

  const youtube = typeof song.youtubeId === 'string' && YOUTUBE_ID_REGEX.test(song.youtubeId)
    ? `https://www.youtube.com/watch?v=${song.youtubeId}`
    : '';

  const query = encodeURIComponent(`${song.title || ''} ${song.artist || ''}`.trim());
  const spotify = typeof song.spotifyUrl === 'string' && song.spotifyUrl.trim().startsWith('http')
    ? song.spotifyUrl.trim()
    : (query ? `https://open.spotify.com/search/${query}` : 'https://open.spotify.com/');

  const zingmp3 = query
    ? `https://zingmp3.vn/tim-kiem/tat-ca?q=${query}`
    : 'https://zingmp3.vn/';

  return { youtube, spotify, zingmp3 };
}

/**
 * Normalize a song record so metadata fields (`subgenre`, `isBside`, `year`, `tags`,
 * and optional source `caseId`) are always present with strict types while preserving
 * every existing field untouched.
 *
 * @param {object} song
 * @param {string} [caseId]
 * @returns {object}
 */
export function normalizeSong(song, caseId = undefined) {
  if (!song || typeof song !== 'object') return song;

  // year: integer or null
  let year = null;
  if (song.year !== null && song.year !== undefined && song.year !== '' && typeof song.year !== 'boolean') {
    const parsedYear = Number(song.year);
    if (Number.isInteger(parsedYear) && parsedYear >= 1700 && parsedYear <= 2100) {
      year = parsedYear;
    }
  }

  // tags: trimmed, non-empty, deduplicated string[]
  const tags = [];
  if (Array.isArray(song.tags)) {
    const seenTags = new Set();
    for (const rawTag of song.tags) {
      if (typeof rawTag !== 'string') continue;
      const clean = rawTag.trim();
      if (clean && !seenTags.has(clean)) {
        seenTags.add(clean);
        tags.push(clean);
      }
    }
  }

  const resolvedCaseId = typeof caseId === 'string' && caseId.trim()
    ? caseId.trim()
    : (typeof song.caseId === 'string' && song.caseId.trim() ? song.caseId.trim() : undefined);

  const normalized = {
    ...song,
    subgenre: typeof song.subgenre === 'string' ? song.subgenre.trim() : '',
    isBside: Boolean(song.isBside),
    year,
    tags
  };

  if (resolvedCaseId) {
    normalized.caseId = resolvedCaseId;
  }

  return normalized;
}

/**
 * Return the distinct, sorted list of non-empty `subgenre` strings from a case's song list.
 * Enables FE to render subgenre filter chips cleanly per case.
 * @param {Array<{ subgenre?: string }>} songs
 * @returns {string[]}
 */
export function getCaseSubgenres(songs) {
  if (!Array.isArray(songs) || songs.length === 0) return [];
  const seen = new Set();
  for (const song of songs) {
    if (!song || typeof song.subgenre !== 'string') continue;
    const trimmed = song.subgenre.trim();
    if (trimmed) {
      seen.add(trimmed);
    }
  }
  return Array.from(seen).sort((a, b) => a.localeCompare(b, 'vi'));
}

/**
 * DataService class (supports configurable basePath and custom fetcher for unit tests).
 */
export class DataService {
  /**
   * @param {{ basePath?: string, fetcher?: typeof fetch }} [options={}]
   */
  constructor({ basePath = './data', fetcher = undefined } = {}) {
    this.basePath = basePath.replace(/\/$/, '');
    this._fetcher = fetcher;
    this._manifestCache = null;
    this._caseCache = new Map();
    this._allBuiltInCache = null;
    this._songIndex = new Map();
    this._legacyIndex = new Map();
    this._customCase = null;
  }

  async _fetchJson(relativePath) {
    const fetchFn = this._fetcher || globalThis.fetch;
    if (typeof fetchFn !== 'function') {
      throw new Error('fetch API is not available in this environment.');
    }
    const cleanRel = relativePath.replace(/^\.?\//, '').replace(/^data\//, '');
    const url = `${this.basePath}/${cleanRel}`;
    const res = await fetchFn(url);
    if (!res.ok) {
      throw new Error(`Failed to fetch ${url} (HTTP ${res.status})`);
    }
    return res.json();
  }

  _indexSongs(songs, caseId) {
    for (const song of songs) {
      if (!song || !song.id) continue;
      const entry = { ...song, caseId };
      this._songIndex.set(song.id, entry);
      if (Number.isInteger(song.legacyId)) {
        this._legacyIndex.set(song.legacyId, entry);
      }
    }
  }

  /**
   * Load and cache `data/cases.json` manifest.
   * @returns {Promise<Array<{ id: string, name: string, shortName: string, icon: string, description: string, dataFile: string, accentColor: string }>>}
   */
  async loadManifest() {
    if (this._manifestCache) {
      return this._manifestCache;
    }
    const data = await this._fetchJson('cases.json');
    const cases = Array.isArray(data) ? data : (Array.isArray(data?.cases) ? data.cases : []);
    this._manifestCache = cases;
    return cases;
  }

  /**
   * Register a runtime custom case so `loadCaseSongs('custom')` serves it seamlessly.
   * @param {{ name: string, songs: Array<object> }|null} customCase
   */
  registerCustomCase(customCase) {
    this._customCase = customCase && Array.isArray(customCase.songs)
      ? {
          name: customCase.name,
          songs: customCase.songs
            .filter((s) => s && typeof s === 'object')
            .map((s) => normalizeSong(s, 'custom'))
        }
      : null;
  }

  getCustomCase() {
    return this._customCase;
  }

  /**
   * Load and cache songs for a specific caseId:
   * - 6 real built-in cases (`kpop`, `vpop`, `vietrap`, `usuk`, `chill`, `focus`)
   * - Custom case (`custom`)
   *
   * @param {string} caseId
   * @returns {Promise<Array<object>>}
   */
  async loadCaseSongs(caseId) {
    if (caseId === 'custom') {
      return this._customCase?.songs ? [...this._customCase.songs] : [];
    }

    if (this._caseCache.has(caseId)) {
      return this._caseCache.get(caseId);
    }

    const manifest = await this.loadManifest();
    const caseMeta = manifest.find((c) => c.id === caseId);
    const fileName = caseMeta?.dataFile || `${caseId}.json`;

    const raw = await this._fetchJson(fileName);
    const songs = Array.isArray(raw)
      ? raw.filter((s) => s && typeof s === 'object').map((s) => normalizeSong(s, caseId))
      : [];

    this._caseCache.set(caseId, songs);
    this._indexSongs(songs, caseId);
    return songs;
  }

  /**
   * Load all 6 real built-in cases in parallel and cache the unified catalog.
   * Virtual theme cases are explicitly excluded so songs are never double-counted.
   * @returns {Promise<{ byCase: Record<string, Array<object>>, all: Array<object>, totalCount: number }>}
   */
  async loadAllBuiltInSongs() {
    if (this._allBuiltInCache) {
      return this._allBuiltInCache;
    }

    const manifest = await this.loadManifest();
    const realCases = manifest.filter((c) => c && c.id && !c.isVirtual && !isVirtualCase(c.id));
    const entries = await Promise.all(
      realCases.map(async (c) => [c.id, await this.loadCaseSongs(c.id)])
    );

    const byCase = {};
    const all = [];
    for (const [caseId, songs] of entries) {
      byCase[caseId] = songs;
      for (const song of songs) {
        all.push(song.caseId ? song : { ...song, caseId });
      }
    }

    this._allBuiltInCache = {
      byCase,
      all,
      totalCount: all.length
    };
    return this._allBuiltInCache;
  }

  /**
   * Return the total number of songs across the 6 real built-in cases (never counting virtual cases).
   * @returns {Promise<number>}
   */
  async getTotalBuiltInSongCount() {
    const { totalCount } = await this.loadAllBuiltInSongs();
    return totalCount;
  }

  /**
   * Return metadata map keyed by caseId for all 6 real built-in cases.
   * Safe to call synchronously (uses loaded manifest when available, with built-in fallbacks).
   * @returns {Record<string, { id: string, name: string, shortName: string, icon: string, description?: string, accentColor: string, isVirtual: false, dataFile?: string }>}
   */
  getCaseMetadataMap() {
    const map = {};
    if (Array.isArray(this._manifestCache) && this._manifestCache.length > 0) {
      for (const c of this._manifestCache) {
        if (!c || !c.id || c.isVirtual) continue;
        map[c.id] = { ...c, isVirtual: false };
      }
    } else {
      for (const [id, meta] of Object.entries(FALLBACK_BUILTIN_META)) {
        map[id] = { ...meta };
      }
    }

    return map;
  }

  /**
   * Resolve the original real source caseId (`kpop`, `vpop`, `vietrap`, `usuk`, `chill`, `focus`, or `custom`)
   * for any songId. Uses loaded song index first, then falls back cleanly to ID prefix matching.
   * @param {string} songId
   * @returns {string|null}
   */
  getSongCaseId(songId) {
    if (typeof songId !== 'string' || !songId.trim()) return null;
    const id = songId.trim();

    if (this._songIndex.has(id)) {
      return this._songIndex.get(id).caseId || null;
    }

    if (this._customCase?.songs?.some((s) => s.id === id)) {
      return 'custom';
    }

    if (id.startsWith('custom-')) {
      return 'custom';
    }

    const dashIdx = id.indexOf('-');
    if (dashIdx > 0) {
      const prefix = id.slice(0, dashIdx);
      if (BUILTIN_CASE_IDS.includes(prefix)) {
        return prefix;
      }
    }

    return null;
  }

  /**
   * Look up a song by normalized string ID from loaded cache (or custom case).
   * @param {string} songId
   * @returns {object|null}
   */
  findSongById(songId) {
    if (!songId) return null;
    if (this._songIndex.has(songId)) {
      return this._songIndex.get(songId);
    }
    if (this._customCase?.songs) {
      const found = this._customCase.songs.find((s) => s.id === songId);
      if (found) return { ...found, caseId: 'custom' };
    }
    return null;
  }

  /**
   * Look up a song by legacy numeric ID (from old `songs.js`).
   * @param {number} legacyId
   * @returns {object|null}
   */
  findSongByLegacyId(legacyId) {
    return this._legacyIndex.get(Number(legacyId)) || null;
  }

  /**
   * Clear in-memory caches (useful for testing).
   */
  clearCache() {
    this._manifestCache = null;
    this._caseCache.clear();
    this._allBuiltInCache = null;
    this._songIndex.clear();
    this._legacyIndex.clear();
  }

  isVirtualCase(caseId) {
    return isVirtualCase(caseId);
  }

  getVirtualCases() {
    return getVirtualCases();
  }

  getThumbnailUrl(youtubeId, quality = 'hqdefault') {
    return getThumbnailUrl(youtubeId, quality);
  }

  getThumbnailFallbackChain(youtubeId) {
    return getThumbnailFallbackChain(youtubeId);
  }

  getExternalLinks(song) {
    return getExternalLinks(song);
  }

  normalizeSong(song, caseId = undefined) {
    return normalizeSong(song, caseId);
  }

  getCaseSubgenres(songs) {
    return getCaseSubgenres(songs);
  }
}

export const dataService = new DataService();
export default dataService;
