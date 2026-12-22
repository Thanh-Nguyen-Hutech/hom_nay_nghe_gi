/**
 * Backup Service
 * Exports and imports user state as portable, UTF-8-safe, URL-safe Base64 backup codes
 * prefixed with `HNNG2:`. Strictly validates schema, sanitizes types/bounds, preserves
 * BGM + SFX audio settings (`bgmEnabled`, `bgmVolume`, `sfxEnabled`), `inventoryCounts`,
 * `settings.liteMode`, `settings.gachaMode`, supports legacy `soundEnabled` and v1 -> v2
 * migration (including auto-seeding `inventoryCounts` from `collection`), and never mutates
 * existing state on failure.
 */

import { SCHEMA_VERSION, sanitizeState } from './storageService.js';

export const BACKUP_PREFIX = 'HNNG2:';
const LEGACY_BACKUP_PREFIX = 'HNNG1:';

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
    throw new Error('Empty payload');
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
 * Export state into a compact `HNNG2:<base64url>` backup string.
 * @param {object} state
 * @returns {string}
 */
export function exportBackup(state) {
  const cleanState = sanitizeState(state);
  cleanState.version = SCHEMA_VERSION;
  const json = JSON.stringify(cleanState);
  return `${BACKUP_PREFIX}${utf8ToBase64Url(json)}`;
}

/**
 * Validate, decode, migrate (if needed), and sanitize a backup string.
 * Never throws and never mutates existing application state on failure.
 *
 * @param {unknown} code
 * @returns {{ ok: true, state: object } | { ok: false, error: string }}
 */
export function importBackup(code) {
  if (typeof code !== 'string') {
    return { ok: false, error: 'Mã sao lưu phải là chuỗi ký tự.' };
  }

  const trimmed = code.trim().replace(/\s+/g, '');
  if (!trimmed) {
    return { ok: false, error: 'Vui lòng nhập mã sao lưu.' };
  }

  let payloadPart = '';
  let expectedPrefixVersion = 2;

  if (trimmed.startsWith(BACKUP_PREFIX)) {
    payloadPart = trimmed.slice(BACKUP_PREFIX.length);
    expectedPrefixVersion = 2;
  } else if (trimmed.startsWith(LEGACY_BACKUP_PREFIX)) {
    payloadPart = trimmed.slice(LEGACY_BACKUP_PREFIX.length);
    expectedPrefixVersion = 1;
  } else {
    return { ok: false, error: `Mã sao lưu không đúng định dạng (cần bắt đầu bằng "${BACKUP_PREFIX}").` };
  }

  if (!payloadPart) {
    return { ok: false, error: 'Nội dung mã sao lưu bị trống.' };
  }

  let parsed;
  try {
    const jsonStr = base64UrlToUtf8(payloadPart);
    parsed = JSON.parse(jsonStr);
  } catch {
    return { ok: false, error: 'Không thể giải mã sao lưu. Vui lòng kiểm tra lại mã đã sao chép.' };
  }

  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return { ok: false, error: 'Cấu trúc dữ liệu sao lưu không hợp lệ.' };
  }

  // Validate schema version
  const version = parsed.version !== undefined ? Number(parsed.version) : expectedPrefixVersion;
  if (!Number.isInteger(version) || version < 1 || version > SCHEMA_VERSION) {
    return {
      ok: false,
      error: `Phiên bản sao lưu (${String(parsed.version)}) không được hỗ trợ.`
    };
  }

  // Verify at least one recognized state field exists so random JSON objects like `{}` don't silently wipe data
  const knownKeys = ['pityCount', 'collection', 'inventoryCounts', 'spinHistory', 'streak', 'settings', 'noDupSeen', 'excludedIds', 'customCase'];
  const hasKnownKey = knownKeys.some((k) => Object.prototype.hasOwnProperty.call(parsed, k));
  if (!hasKnownKey) {
    return { ok: false, error: 'Mã sao lưu không chứa dữ liệu người dùng hợp lệ.' };
  }

  // Validate basic field types before sanitizing
  if (parsed.collection !== undefined && !Array.isArray(parsed.collection)) {
    return { ok: false, error: 'Trường collection trong mã sao lưu bị hỏng.' };
  }
  if (
    parsed.inventoryCounts !== undefined
    && (!parsed.inventoryCounts || typeof parsed.inventoryCounts !== 'object' || Array.isArray(parsed.inventoryCounts))
  ) {
    return { ok: false, error: 'Trường inventoryCounts trong mã sao lưu bị hỏng.' };
  }
  if (parsed.spinHistory !== undefined && !Array.isArray(parsed.spinHistory)) {
    return { ok: false, error: 'Trường spinHistory trong mã sao lưu bị hỏng.' };
  }
  if (parsed.excludedIds !== undefined && !Array.isArray(parsed.excludedIds)) {
    return { ok: false, error: 'Trường excludedIds trong mã sao lưu bị hỏng.' };
  }
  if (parsed.pityCount !== undefined && (typeof parsed.pityCount !== 'number' || Number.isNaN(parsed.pityCount))) {
    return { ok: false, error: 'Trường pityCount trong mã sao lưu không hợp lệ.' };
  }
  if (parsed.settings !== undefined && (!parsed.settings || typeof parsed.settings !== 'object' || Array.isArray(parsed.settings))) {
    return { ok: false, error: 'Trường settings trong mã sao lưu bị hỏng.' };
  }

  // Sanitize & migrate cleanly to SCHEMA_VERSION = 2 (including legacy soundEnabled -> sfxEnabled,
  // bgm defaults, liteMode/gachaMode defaults, and collection -> inventoryCounts seeding)
  const migratedState = sanitizeState(parsed);
  migratedState.version = SCHEMA_VERSION;

  return { ok: true, state: migratedState };
}
