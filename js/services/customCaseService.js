/**
 * Custom Case Service
 * Parses YouTube URLs/IDs, builds normalized custom cases with deterministic balanced rarities,
 * fetches optional YouTube oEmbed metadata with safe timeout, encodes/decodes shareable
 * `?custom=...` URL query parameters, and generates YouTube watch_videos playlists.
 */

export const YOUTUBE_ID_REGEX = /^[a-zA-Z0-9_-]{11}$/;
export const MAX_CUSTOM_SONGS = 50;
export const MAX_CASE_NAME_LENGTH = 50;
export const DEFAULT_CUSTOM_CASE_NAME = 'Hòm Tự Tạo';

/* =========================================
   UTF-8 SAFE BASE64URL HELPERS
   Works identically in Browser & Node.js
========================================= */

function utf8ToBase64Url(str) {
  const bytes = new TextEncoder().encode(str);
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  const b64 = typeof btoa === 'function'
    ? btoa(binary)
    : Buffer.from(bytes).toString('base64');
  return b64.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function base64UrlToUtf8(b64url) {
  if (typeof b64url !== 'string' || !b64url) {
    throw new Error('Empty Base64URL input');
  }
  if (!/^[A-Za-z0-9_-]+$/.test(b64url)) {
    throw new Error('Invalid Base64URL characters');
  }
  let b64 = b64url.replace(/-/g, '+').replace(/_/g, '/');
  while (b64.length % 4 !== 0) {
    b64 += '=';
  }
  if (typeof atob === 'function') {
    const binary = atob(b64);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i += 1) {
      bytes[i] = binary.charCodeAt(i);
    }
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  }
  return Buffer.from(b64, 'base64').toString('utf8');
}

/**
 * Sanitize a custom case name (strip control characters, trim, enforce max length).
 * @param {unknown} name
 * @returns {string}
 */
export function sanitizeCaseName(name) {
  if (typeof name !== 'string') return DEFAULT_CUSTOM_CASE_NAME;
  const cleaned = name
    .replace(/[\u0000-\u001F\u007F]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, MAX_CASE_NAME_LENGTH);
  return cleaned || DEFAULT_CUSTOM_CASE_NAME;
}

/**
 * Extract a valid 11-character YouTube video ID from any common YouTube URL format or raw ID.
 * Supports:
 * - youtu.be/ID
 * - youtube.com/watch?v=ID
 * - m.youtube.com/watch?v=ID
 * - music.youtube.com/watch?v=ID
 * - youtube.com/shorts/ID
 * - youtube.com/embed/ID
 * - youtube.com/live/ID
 * - youtube.com/v/ID
 * - raw 11-char video ID
 *
 * @param {unknown} input
 * @returns {string|null}
 */
export function extractYoutubeId(input) {
  if (typeof input !== 'string') return null;
  const trimmed = input.trim();
  if (!trimmed) return null;

  // 1. Direct raw 11-character video ID
  if (YOUTUBE_ID_REGEX.test(trimmed)) {
    return trimmed;
  }

  // 2. Parse as URL (prepend https:// if user omitted protocol)
  let urlCandidate = trimmed;
  if (!/^https?:\/\//i.test(urlCandidate)) {
    // Only prepend if it looks like a YouTube domain
    if (/^(www\.|m\.|music\.)?(youtube\.com|youtu\.be|youtube-nocookie\.com)\//i.test(urlCandidate)) {
      urlCandidate = `https://${urlCandidate}`;
    } else {
      return null;
    }
  }

  let parsed;
  try {
    parsed = new URL(urlCandidate);
  } catch {
    return null;
  }

  const host = parsed.hostname.toLowerCase().replace(/^www\./, '');
  let id = null;

  if (host === 'youtu.be') {
    const seg = parsed.pathname.split('/').filter(Boolean)[0];
    id = seg || null;
  } else if (
    host === 'youtube.com' ||
    host === 'm.youtube.com' ||
    host === 'music.youtube.com' ||
    host === 'youtube-nocookie.com'
  ) {
    // Query param ?v=ID (including /watch?v=ID or /attribution_link)
    const vParam = parsed.searchParams.get('v');
    if (vParam) {
      id = vParam;
    } else {
      // Path segments: /shorts/ID, /embed/ID, /live/ID, /v/ID
      const segments = parsed.pathname.split('/').filter(Boolean);
      if (
        segments.length >= 2 &&
        ['shorts', 'embed', 'live', 'v'].includes(segments[0].toLowerCase())
      ) {
        id = segments[1];
      }
    }
  }

  if (id && YOUTUBE_ID_REGEX.test(id)) {
    return id;
  }
  return null;
}

/**
 * Parse raw multiline/comma-separated text into deduplicated valid YouTube IDs (capped at 50).
 * @param {string} rawText
 * @returns {{ validIds: string[], invalidLines: string[], duplicateCount: number, truncatedCount: number }}
 */
export function parseYoutubeLinks(rawText) {
  if (typeof rawText !== 'string' || !rawText.trim()) {
    return { validIds: [], invalidLines: [], duplicateCount: 0, truncatedCount: 0 };
  }

  // Split by newlines or commas
  const tokens = rawText
    .split(/[\r\n,]+/)
    .map((line) => line.trim())
    .filter(Boolean);

  const seen = new Set();
  const validIds = [];
  const invalidLines = [];
  let duplicateCount = 0;
  let truncatedCount = 0;

  for (const token of tokens) {
    // Try full token first; if it has surrounding text/spaces, also inspect whitespace tokens
    let id = extractYoutubeId(token);
    if (!id && /\s/.test(token)) {
      const parts = token.split(/\s+/);
      for (const part of parts) {
        const candidate = extractYoutubeId(part);
        if (candidate) {
          id = candidate;
          break;
        }
      }
    }

    if (!id) {
      invalidLines.push(token);
      continue;
    }

    if (seen.has(id)) {
      duplicateCount += 1;
      continue;
    }

    seen.add(id);
    if (validIds.length < MAX_CUSTOM_SONGS) {
      validIds.push(id);
    } else {
      truncatedCount += 1;
    }
  }

  return { validIds, invalidLines, duplicateCount, truncatedCount };
}

/**
 * Compute deterministic balanced rarity tiers for N custom songs.
 * Always guarantees at least 1 GOLD song.
 * @param {number} total
 * @returns {Array<'GOLD'|'RED'|'PINK'|'PURPLE'>}
 */
export function assignDeterministicRarities(total) {
  if (total <= 0) return [];
  if (total === 1) return ['GOLD'];
  if (total === 2) return ['GOLD', 'RED'];
  if (total === 3) return ['GOLD', 'RED', 'PINK'];

  const goldCount = Math.max(1, Math.round(total * 0.16));
  const redCount = Math.max(1, Math.round(total * 0.25));
  const pinkCount = Math.max(1, Math.round(total * 0.29));
  const purpleCount = Math.max(1, total - goldCount - redCount - pinkCount);

  // Adjust if rounding pushed sum above total
  const counts = { GOLD: goldCount, RED: redCount, PINK: pinkCount, PURPLE: purpleCount };
  while (counts.GOLD + counts.RED + counts.PINK + counts.PURPLE > total) {
    if (counts.PURPLE > 1) counts.PURPLE -= 1;
    else if (counts.PINK > 1) counts.PINK -= 1;
    else if (counts.RED > 1) counts.RED -= 1;
    else break;
  }
  while (counts.GOLD + counts.RED + counts.PINK + counts.PURPLE < total) {
    counts.PURPLE += 1;
  }

  // Interleave deterministically so index 0 is GOLD and tiers are spread nicely
  const result = [];
  const tiers = ['GOLD', 'RED', 'PINK', 'PURPLE'];
  const remaining = { ...counts };
  while (result.length < total) {
    for (const tier of tiers) {
      if (remaining[tier] > 0) {
        result.push(tier);
        remaining[tier] -= 1;
      }
    }
  }
  return result;
}

/**
 * Build normalized Song objects for a custom case.
 * @param {string} name
 * @param {string[]} ids
 * @param {Record<string, { title?: string, author_name?: string, artist?: string }>} [metadataMap={}]
 * @returns {{ name: string, songs: Array<object> }}
 */
export function buildCustomCaseSongs(name, ids, metadataMap = {}) {
  const safeName = sanitizeCaseName(name);
  const cleanIds = [];
  const seen = new Set();

  if (Array.isArray(ids)) {
    for (const raw of ids) {
      const id = extractYoutubeId(raw);
      if (id && !seen.has(id) && cleanIds.length < MAX_CUSTOM_SONGS) {
        seen.add(id);
        cleanIds.push(id);
      }
    }
  }

  const rarities = assignDeterministicRarities(cleanIds.length);
  const songs = cleanIds.map((youtubeId, index) => {
    const meta = metadataMap?.[youtubeId] || {};
    const num = String(index + 1).padStart(3, '0');
    const title = typeof meta.title === 'string' && meta.title.trim()
      ? meta.title.trim().slice(0, 120)
      : `Track #${index + 1}`;
    const artist = typeof meta.artist === 'string' && meta.artist.trim()
      ? meta.artist.trim().slice(0, 80)
      : (typeof meta.author_name === 'string' && meta.author_name.trim()
        ? meta.author_name.trim().slice(0, 80)
        : 'YouTube');

    return {
      id: `custom-${num}`,
      legacyId: null,
      title,
      artist,
      group: '',
      youtubeId,
      rarity: rarities[index],
      spotifyUrl: ''
    };
  });

  return {
    name: safeName,
    songs
  };
}

/**
 * Fetch YouTube video title & channel via official YouTube oEmbed endpoint.
 * Never throws; returns null silently on timeout, network error, or invalid ID.
 * @param {string} videoId
 * @param {number} [timeoutMs=2500]
 * @returns {Promise<{ title: string, author_name: string, thumbnail_url: string }|null>}
 */
export async function fetchYoutubeMetadata(videoId, timeoutMs = 2500) {
  const id = extractYoutubeId(videoId);
  if (!id || typeof fetch !== 'function') return null;

  const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timer = controller ? setTimeout(() => controller.abort(), timeoutMs) : null;

  try {
    const endpoint = `https://www.youtube.com/oembed?url=${encodeURIComponent(`https://www.youtube.com/watch?v=${id}`)}&format=json`;
    const res = await fetch(endpoint, {
      signal: controller?.signal
    });
    if (!res.ok) return null;
    const data = await res.json();
    if (!data || typeof data.title !== 'string') return null;
    return {
      title: data.title,
      author_name: typeof data.author_name === 'string' ? data.author_name : 'YouTube',
      thumbnail_url: typeof data.thumbnail_url === 'string' ? data.thumbnail_url : ''
    };
  } catch {
    return null;
  } finally {
    if (timer) clearTimeout(timer);
  }
}

/**
 * Batch-fetch YouTube metadata with bounded concurrency.
 * @param {string[]} videoIds
 * @param {{ concurrency?: number, timeoutMs?: number }} [options={}]
 * @returns {Promise<Record<string, { title: string, author_name: string, thumbnail_url: string }>>}
 */
export async function fetchBatchYoutubeMetadata(videoIds, { concurrency = 5, timeoutMs = 2500 } = {}) {
  const result = {};
  if (!Array.isArray(videoIds) || videoIds.length === 0) return result;

  const queue = videoIds.filter((id) => YOUTUBE_ID_REGEX.test(id));
  let cursor = 0;

  async function worker() {
    while (cursor < queue.length) {
      const idx = cursor;
      cursor += 1;
      const id = queue[idx];
      const meta = await fetchYoutubeMetadata(id, timeoutMs);
      if (meta) {
        result[id] = meta;
      }
    }
  }

  const workers = Array.from({ length: Math.min(concurrency, queue.length) }, () => worker());
  await Promise.all(workers);
  return result;
}

/**
 * Encode a custom case into a compact URL-safe Base64 string for `?custom=...`.
 * Payload shape: { n: name, i: [ytId1, ytId2, ...] }.
 * @param {{ name?: string, songs?: Array<{ youtubeId?: string }>, ids?: string[] }} customCase
 * @returns {string}
 */
export function encodeCustomCaseToUrlParam(customCase) {
  if (!customCase || typeof customCase !== 'object') {
    throw new Error('Invalid customCase payload');
  }

  const name = sanitizeCaseName(customCase.name);
  const rawIds = Array.isArray(customCase.songs)
    ? customCase.songs.map((s) => s?.youtubeId)
    : (Array.isArray(customCase.ids) ? customCase.ids : []);

  const validIds = [];
  const seen = new Set();
  for (const raw of rawIds) {
    const id = extractYoutubeId(raw);
    if (id && !seen.has(id) && validIds.length < MAX_CUSTOM_SONGS) {
      seen.add(id);
      validIds.push(id);
    }
  }

  if (validIds.length === 0) {
    throw new Error('Custom case must contain at least 1 valid YouTube video ID');
  }

  return utf8ToBase64Url(JSON.stringify({ n: name, i: validIds }));
}

/**
 * Decode a `?custom=...` URL query parameter safely.
 * Supports compact Base64URL JSON (`{ n, i }`) AND fallback comma-separated YouTube IDs.
 * Never throws on malformed input!
 *
 * @param {unknown} paramStr
 * @returns {{ ok: true, customCase: { name: string, songs: Array<object> } } | { ok: false, error: string }}
 */
export function decodeCustomCaseFromUrlParam(paramStr) {
  if (typeof paramStr !== 'string' || !paramStr.trim()) {
    return { ok: false, error: 'Tham số custom trống.' };
  }

  const trimmed = paramStr.trim();

  // Fallback 1: direct comma-separated 11-char IDs (e.g., ?custom=id1,id2,id3)
  if (trimmed.includes(',') || YOUTUBE_ID_REGEX.test(trimmed)) {
    const parts = trimmed.split(',').map((p) => p.trim()).filter(Boolean);
    if (parts.length > 0 && parts.every((p) => YOUTUBE_ID_REGEX.test(p))) {
      const customCase = buildCustomCaseSongs(DEFAULT_CUSTOM_CASE_NAME, parts);
      return { ok: true, customCase };
    }
  }

  // Primary format: Base64URL encoded JSON { n: string, i: string[] }
  try {
    const jsonStr = base64UrlToUtf8(trimmed);
    const payload = JSON.parse(jsonStr);

    if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
      return { ok: false, error: 'Dữ liệu hòm nhạc không hợp lệ.' };
    }

    const rawIds = Array.isArray(payload.i)
      ? payload.i
      : (Array.isArray(payload.ids) ? payload.ids : null);

    if (!rawIds || rawIds.length === 0) {
      return { ok: false, error: 'Hòm nhạc chia sẻ không có bài hát nào.' };
    }

    const validIds = [];
    const seen = new Set();
    for (const item of rawIds) {
      if (typeof item !== 'string' || !YOUTUBE_ID_REGEX.test(item)) {
        return { ok: false, error: 'Phát hiện YouTube ID không hợp lệ trong đường dẫn chia sẻ.' };
      }
      if (!seen.has(item) && validIds.length < MAX_CUSTOM_SONGS) {
        seen.add(item);
        validIds.push(item);
      }
    }

    if (validIds.length === 0) {
      return { ok: false, error: 'Không tìm thấy YouTube ID hợp lệ.' };
    }

    const safeName = sanitizeCaseName(payload.n ?? payload.name);
    const customCase = buildCustomCaseSongs(safeName, validIds);
    return { ok: true, customCase };
  } catch {
    return { ok: false, error: 'Đường dẫn hòm nhạc bị lỗi hoặc không đúng định dạng.' };
  }
}

/**
 * Build a complete shareable URL containing `?custom=...`.
 * @param {object} customCase
 * @param {string} [baseUrl] Defaults to current browser location without query/hash
 * @returns {string}
 */
export function buildShareUrl(customCase, baseUrl) {
  const encoded = encodeCustomCaseToUrlParam(customCase);
  const fallbackBase = typeof window !== 'undefined' && window.location
    ? `${window.location.origin}${window.location.pathname}`
    : 'https://example.com/';

  const url = new URL(baseUrl || fallbackBase);
  url.searchParams.set('custom', encoded);
  return url.toString();
}

/**
 * Build a temporary YouTube queue playlist URL for a list of songs (e.g. x5 spin results).
 * @param {Array<{ youtubeId?: string }|string>} songs
 * @returns {string}
 */
export function buildYoutubePlaylistUrl(songs) {
  if (!Array.isArray(songs) || songs.length === 0) return '';
  const seen = new Set();
  const ids = [];

  for (const item of songs) {
    const raw = typeof item === 'string' ? item : item?.youtubeId;
    const id = extractYoutubeId(raw);
    if (id && !seen.has(id) && ids.length < MAX_CUSTOM_SONGS) {
      seen.add(id);
      ids.push(id);
    }
  }

  if (ids.length === 0) return '';
  return `https://www.youtube.com/watch_videos?video_ids=${ids.join(',')}`;
}
