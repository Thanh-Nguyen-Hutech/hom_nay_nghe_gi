/**
 * Frontend Utilities
 * - XSS-safe HTML escaping
 * - Vietnamese accent-insensitive text normalization
 * - Duplicate artist/group filter (P0 fix)
 * - Rock-solid YouTube thumbnail loader with 120x90 gray placeholder detection & caching (P0 fix)
 * - Toast notifications, clipboard helper, relative time formatting
 */

import { getThumbnailUrl } from './services/dataService.js';
import { YOUTUBE_ID_REGEX } from './services/customCaseService.js';

export const RARITY_RANK = Object.freeze({
    GOLD: 4,
    RED: 3,
    PINK: 2,
    PURPLE: 1,
    BLUE: 0
});

export const FALLBACK_THUMB_SVG =
    'data:image/svg+xml;charset=UTF-8,' +
    encodeURIComponent(
        '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 320 180">' +
        '<defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1">' +
        '<stop offset="0%" stop-color="#131a26"/><stop offset="100%" stop-color="#0a0e16"/>' +
        '</linearGradient></defs>' +
        '<rect width="320" height="180" fill="url(#g)"/>' +
        '<circle cx="160" cy="90" r="30" fill="#1e293b" stroke="#38bdf8" stroke-opacity="0.4" stroke-width="2"/>' +
        '<polygon points="152,76 152,104 176,90" fill="#94a3b8"/>' +
        '</svg>'
    );

/** Cache of verified non-120x90 high-res thumbnail URLs keyed by youtubeId */
const verifiedThumbCache = new Map();

/** Track in-flight preloads to avoid duplicate network requests */
const preloadingIds = new Set();

/**
 * Escape HTML special characters to prevent XSS.
 * @param {unknown} str
 * @returns {string}
 */
export function escapeHtml(str) {
    return String(str ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

/**
 * Normalize Vietnamese/Latin text for accent-insensitive search.
 * @param {unknown} str
 * @returns {string}
 */
export function normalizeText(str) {
    return String(str ?? '')
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/đ/g, 'd')
        .replace(/Đ/g, 'D')
        .toLowerCase()
        .trim();
}

/**
 * Return secondary group label ONLY if non-empty and distinct from artist (case-insensitive).
 * Eliminates duplicate artist lines (e.g. US-UK solo artists).
 * @param {{ artist?: string, group?: string }} song
 * @returns {string}
 */
export function getDisplayGroup(song) {
    if (!song || typeof song !== 'object') return '';
    const group = typeof song.group === 'string' ? song.group.trim() : '';
    if (!group) return '';
    const artist = typeof song.artist === 'string' ? song.artist.trim() : '';
    if (artist && group.toLowerCase() === artist.toLowerCase()) {
        return '';
    }
    return group;
}

/**
 * Return normalized CSS rarity class (`rarity-gold`, `rarity-red`, `rarity-pink`, `rarity-purple`).
 * @param {unknown} rarity
 * @returns {string}
 */
export function getRarityClass(rarity) {
    const upper = typeof rarity === 'string' ? rarity.trim().toUpperCase() : 'PURPLE';
    switch (upper) {
        case 'GOLD':
            return 'rarity-gold';
        case 'RED':
            return 'rarity-red';
        case 'PINK':
            return 'rarity-pink';
        case 'BLUE':
            return 'rarity-blue';
        default:
            return 'rarity-purple';
    }
}

/**
 * Build deduplicated thumbnail fallback URL chain for a YouTube video ID.
 * @param {string} youtubeId
 * @param {'maxresdefault'|'hqdefault'|'mqdefault'} preferredQuality
 * @returns {string[]}
 */
function buildThumbChain(youtubeId, preferredQuality) {
    if (typeof youtubeId !== 'string' || !YOUTUBE_ID_REGEX.test(youtubeId)) {
        return [FALLBACK_THUMB_SVG];
    }

    const candidates = [];
    if (preferredQuality === 'mqdefault') {
        candidates.push(
            getThumbnailUrl(youtubeId, 'mqdefault'),
            getThumbnailUrl(youtubeId, 'hqdefault')
        );
    } else if (preferredQuality === 'maxresdefault') {
        if (verifiedThumbCache.has(youtubeId)) {
            candidates.push(verifiedThumbCache.get(youtubeId));
        } else {
            candidates.push(getThumbnailUrl(youtubeId, 'maxresdefault'));
        }
        candidates.push(
            getThumbnailUrl(youtubeId, 'hqdefault'),
            getThumbnailUrl(youtubeId, 'mqdefault')
        );
    } else {
        candidates.push(
            getThumbnailUrl(youtubeId, preferredQuality || 'hqdefault'),
            getThumbnailUrl(youtubeId, 'mqdefault')
        );
    }

    candidates.push(FALLBACK_THUMB_SVG);
    return Array.from(new Set(candidates.filter(Boolean)));
}

/**
 * Bind a YouTube thumbnail to an <img> element with automatic 120x90 gray placeholder
 * detection, multi-tier fallback, caching, and shimmer skeleton cleanup.
 *
 * @param {HTMLImageElement} imgEl
 * @param {HTMLElement|null} thumbWrapEl
 * @param {string} youtubeId
 * @param {'maxresdefault'|'hqdefault'|'mqdefault'} [preferredQuality='hqdefault']
 */
export function bindThumbnail(imgEl, thumbWrapEl, youtubeId, preferredQuality = 'hqdefault') {
    if (!imgEl) return;

    const chain = buildThumbChain(youtubeId, preferredQuality);
    let idx = 0;

    if (thumbWrapEl) {
        thumbWrapEl.classList.add('is-loading');
        thumbWrapEl.classList.remove('is-loaded');
    }
    imgEl.classList.remove('is-loaded');

    const finishLoaded = (loadedUrl) => {
        if (
            preferredQuality === 'maxresdefault' &&
            loadedUrl !== FALLBACK_THUMB_SVG &&
            typeof youtubeId === 'string' &&
            YOUTUBE_ID_REGEX.test(youtubeId)
        ) {
            verifiedThumbCache.set(youtubeId, loadedUrl);
        }
        imgEl.classList.add('is-loaded');
        if (thumbWrapEl) {
            thumbWrapEl.classList.remove('is-loading');
            thumbWrapEl.classList.add('is-loaded');
        }
    };

    const tryNext = () => {
        idx += 1;
        if (idx < chain.length) {
            imgEl.src = chain[idx];
        } else {
            imgEl.onload = null;
            imgEl.onerror = null;
            imgEl.src = FALLBACK_THUMB_SVG;
            finishLoaded(FALLBACK_THUMB_SVG);
        }
    };

    imgEl.onload = () => {
        const currentUrl = chain[idx] || imgEl.src;
        // Detect YouTube's 120x90 gray placeholder returned for missing maxresdefault.jpg
        const isYoutubePlaceholder =
            currentUrl !== FALLBACK_THUMB_SVG &&
            imgEl.naturalWidth === 120 &&
            imgEl.naturalHeight === 90;

        if (isYoutubePlaceholder || imgEl.naturalWidth === 0) {
            tryNext();
            return;
        }

        imgEl.onload = null;
        imgEl.onerror = null;
        finishLoaded(currentUrl);
    };

    imgEl.onerror = () => {
        tryNext();
    };

    imgEl.src = chain[0];

    // Handle synchronous browser cache hits safely
    if (imgEl.complete && imgEl.naturalWidth > 0 && imgEl.onload) {
        imgEl.onload(new Event('load'));
    }
}

/**
 * Preload high-res reel thumbnails for a case's songs and populate verifiedThumbCache
 * so #reel cards render smoothly without 120x90 placeholders or black flashes.
 *
 * @param {Array<{ youtubeId?: string }>} songs
 * @param {number} [limit=24]
 */
export function preloadThumbnails(songs, limit = 24) {
    if (!Array.isArray(songs) || songs.length === 0) return;

    let scheduled = 0;
    for (const song of songs) {
        if (scheduled >= limit) break;
        const id = song?.youtubeId;
        if (typeof id !== 'string' || !YOUTUBE_ID_REGEX.test(id)) continue;
        if (verifiedThumbCache.has(id) || preloadingIds.has(id)) continue;

        preloadingIds.add(id);
        scheduled += 1;

        const hqUrl = getThumbnailUrl(id, 'hqdefault');
        const mqUrl = getThumbnailUrl(id, 'mqdefault');
        const probe = new Image();
        probe.decoding = 'async';

        probe.onload = () => {
            preloadingIds.delete(id);
            if (probe.naturalWidth === 120 && probe.naturalHeight === 90) {
                verifiedThumbCache.set(id, mqUrl);
                const warm = new Image();
                warm.decoding = 'async';
                warm.src = mqUrl;
            } else if (probe.naturalWidth > 0) {
                verifiedThumbCache.set(id, hqUrl);
            }
        };

        probe.onerror = () => {
            preloadingIds.delete(id);
            verifiedThumbCache.set(id, mqUrl);
        };

        probe.src = hqUrl;
    }
}

/**
 * Display a non-blocking toast notification.
 * @param {string} message
 * @param {'info'|'success'|'warning'|'error'} [type='info']
 * @param {number} [duration=3400]
 */
export function showToast(message, type = 'info', duration = 3400) {
    const container = document.getElementById('toastContainer');
    if (!container || !message) return;

    const toast = document.createElement('div');
    toast.className = `toast toast-${type}`;
    toast.setAttribute('role', 'status');
    toast.textContent = message;

    // Limit concurrent visible toasts to 4
    while (container.children.length >= 4) {
        container.firstElementChild?.remove();
    }

    container.appendChild(toast);

    const dismiss = () => {
        if (!toast.isConnected) return;
        toast.classList.add('is-leaving');
        setTimeout(() => {
            toast.remove();
        }, 220);
    };

    const timer = setTimeout(dismiss, duration);
    toast.addEventListener('click', () => {
        clearTimeout(timer);
        dismiss();
    });
}

/**
 * Copy text to clipboard with graceful fallback for non-HTTPS contexts.
 * @param {string} text
 * @returns {Promise<boolean>}
 */
export async function copyToClipboard(text) {
    if (typeof text !== 'string' || !text) return false;

    try {
        if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
            await navigator.clipboard.writeText(text);
            return true;
        }
    } catch {
        // Fallback below
    }

    try {
        const ta = document.createElement('textarea');
        ta.value = text;
        ta.setAttribute('readonly', '');
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        ta.style.pointerEvents = 'none';
        document.body.appendChild(ta);
        ta.select();
        const ok = document.execCommand('copy');
        ta.remove();
        return ok;
    } catch {
        return false;
    }
}

/**
 * Format an ISO timestamp into concise Vietnamese relative time.
 * @param {string} isoStr
 * @returns {string}
 */
export function formatRelativeTime(isoStr) {
    const ts = Date.parse(isoStr);
    if (Number.isNaN(ts)) return '';

    const diffSec = Math.max(0, Math.floor((Date.now() - ts) / 1000));
    if (diffSec < 45) return 'Vừa xong';
    if (diffSec < 3600) return `${Math.floor(diffSec / 60)} phút trước`;
    if (diffSec < 86400) return `${Math.floor(diffSec / 3600)} giờ trước`;

    const d = new Date(ts);
    const dd = String(d.getDate()).padStart(2, '0');
    const mm = String(d.getMonth() + 1).padStart(2, '0');
    const hh = String(d.getHours()).padStart(2, '0');
    const min = String(d.getMinutes()).padStart(2, '0');
    return `${dd}/${mm} ${hh}:${min}`;
}
