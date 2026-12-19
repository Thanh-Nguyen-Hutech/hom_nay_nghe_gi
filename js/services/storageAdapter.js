/**
 * Storage Adapter Layer
 * Defines the StorageAdapter contract and provides offline-first LocalStorageAdapter
 * with safe JSON parsing, corrupt data recovery, QuotaExceededError handling,
 * and automatic in-memory fallback.
 */

export const DEFAULT_STORAGE_KEY = 'hnng_state_v2';

/**
 * Base StorageAdapter interface / contract.
 * Any storage backend (localStorage, IndexedDB, Supabase, Firebase) implements these methods.
 */
export class StorageAdapter {
  /**
   * Load persisted state.
   * @returns {object|null}
   */
  load() {
    throw new Error('StorageAdapter.load() must be implemented by subclass.');
  }

  /**
   * Persist state.
   * @param {object} _state
   * @returns {{ ok: boolean, trimmed?: boolean, fallback?: boolean, error?: string }}
   */
  save(_state) {
    throw new Error('StorageAdapter.save() must be implemented by subclass.');
  }

  /**
   * Clear persisted state.
   * @returns {{ ok: boolean, error?: string }}
   */
  clear() {
    throw new Error('StorageAdapter.clear() must be implemented by subclass.');
  }

  /**
   * Human-readable adapter identifier.
   * @returns {string}
   */
  getName() {
    return 'base';
  }
}

/**
 * Simple in-memory fallback adapter (used when localStorage is unavailable or in tests).
 */
export class MemoryStorageAdapter extends StorageAdapter {
  constructor(initialState = null) {
    super();
    this._store = initialState ? JSON.stringify(initialState) : null;
  }

  load() {
    if (!this._store) return null;
    try {
      return JSON.parse(this._store);
    } catch {
      this._store = null;
      return null;
    }
  }

  save(state) {
    try {
      this._store = JSON.stringify(state);
      return { ok: true };
    } catch (error) {
      return { ok: false, error: error?.message || 'Memory serialize failed' };
    }
  }

  clear() {
    this._store = null;
    return { ok: true };
  }

  getName() {
    return 'memory';
  }
}

/**
 * Detect QuotaExceededError across Chromium, Firefox, and Safari.
 * @param {unknown} err
 * @returns {boolean}
 */
function isQuotaExceededError(err) {
  if (!err || typeof err !== 'object') return false;
  const e = /** @type {{ name?: string, code?: number }} */ (err);
  return (
    e.name === 'QuotaExceededError' ||
    e.name === 'NS_ERROR_DOM_QUOTA_REACHED' ||
    e.code === 22 ||
    e.code === 1014
  );
}

/**
 * Safely clone and trim spinHistory to free storage space during QuotaExceededError.
 * @param {object} state
 * @param {number} maxHistory
 * @returns {object}
 */
function cloneWithTrimmedHistory(state, maxHistory) {
  if (!state || typeof state !== 'object') return state;
  const copy = { ...state };
  if (Array.isArray(copy.spinHistory) && copy.spinHistory.length > maxHistory) {
    copy.spinHistory = copy.spinHistory.slice(0, maxHistory);
  }
  return copy;
}

/**
 * Safe browser localStorage adapter with automatic corrupt-data recovery,
 * QuotaExceededError retry (trimming old spinHistory), and in-memory fallback.
 */
export class LocalStorageAdapter extends StorageAdapter {
  /**
   * @param {string} [storageKey=DEFAULT_STORAGE_KEY]
   * @param {Storage|null} [storageEngine] Optional custom Storage instance (for unit tests)
   */
  constructor(storageKey = DEFAULT_STORAGE_KEY, storageEngine = undefined) {
    super();
    this.storageKey = storageKey;
    this._memoryFallback = new MemoryStorageAdapter();
    this._usingFallback = false;
    this._storage = this._resolveStorage(storageEngine);
  }

  _resolveStorage(customEngine) {
    if (customEngine !== undefined) {
      return customEngine;
    }
    try {
      if (typeof globalThis !== 'undefined' && globalThis.localStorage) {
        const probeKey = '__hnng_probe__';
        globalThis.localStorage.setItem(probeKey, '1');
        globalThis.localStorage.removeItem(probeKey);
        return globalThis.localStorage;
      }
    } catch {
      this._usingFallback = true;
    }
    return null;
  }

  /**
   * Read raw key safely from storage (used for legacy migration too).
   * @param {string} key
   * @returns {string|null}
   */
  getRawItem(key) {
    if (!this._storage) return null;
    try {
      return this._storage.getItem(key);
    } catch {
      return null;
    }
  }

  /**
   * Remove a specific key safely.
   * @param {string} key
   */
  removeRawItem(key) {
    if (!this._storage) return;
    try {
      this._storage.removeItem(key);
    } catch {
      // ignore storage errors
    }
  }

  load() {
    if (!this._storage) {
      return this._memoryFallback.load();
    }

    try {
      const raw = this._storage.getItem(this.storageKey);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
        // Recover from invalid shape
        this._storage.removeItem(this.storageKey);
        return null;
      }
      return parsed;
    } catch (error) {
      console.warn('[LocalStorageAdapter] Corrupt state detected; recovering with default state.', error);
      try {
        this._storage.removeItem(this.storageKey);
      } catch {
        // ignore cleanup failure
      }
      return null;
    }
  }

  save(state) {
    // Always keep memory mirror updated so reads stay consistent if quota fails
    this._memoryFallback.save(state);

    if (!this._storage) {
      this._usingFallback = true;
      return { ok: true, fallback: true };
    }

    try {
      this._storage.setItem(this.storageKey, JSON.stringify(state));
      this._usingFallback = false;
      return { ok: true };
    } catch (error) {
      if (isQuotaExceededError(error)) {
        const trimSteps = [50, 20, 5, 0];
        for (const limit of trimSteps) {
          try {
            const trimmedState = cloneWithTrimmedHistory(state, limit);
            this._storage.setItem(this.storageKey, JSON.stringify(trimmedState));
            this._memoryFallback.save(trimmedState);
            this._usingFallback = false;
            return { ok: true, trimmed: true };
          } catch (retryErr) {
            if (!isQuotaExceededError(retryErr)) {
              break;
            }
          }
        }
      }

      // Final graceful degradation: keep working in memory without throwing
      this._usingFallback = true;
      return {
        ok: false,
        fallback: true,
        error: error?.message || 'Unable to persist to localStorage'
      };
    }
  }

  clear() {
    this._memoryFallback.clear();
    if (!this._storage) {
      return { ok: true };
    }
    try {
      this._storage.removeItem(this.storageKey);
      return { ok: true };
    } catch (error) {
      return { ok: false, error: error?.message || 'Unable to clear localStorage' };
    }
  }

  getName() {
    return this._usingFallback ? 'localStorage(memory-fallback)' : 'localStorage';
  }
}
