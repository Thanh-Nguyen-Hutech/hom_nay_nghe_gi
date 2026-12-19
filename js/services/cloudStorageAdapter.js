/**
 * Cloud Storage Adapter Template (Supabase / Firebase)
 * Offline-first hybrid adapter implementing the exact same StorageAdapter interface.
 *
 * Disabled by default (`enabled: false`) so GitHub Pages works with zero backend config.
 * To enable cloud sync later, fill in credentials in `CLOUD_CONFIG` and set `enabled: true`
 * — zero FE code changes required.
 */

import { StorageAdapter, LocalStorageAdapter } from './storageAdapter.js';

export const CLOUD_CONFIG = {
  enabled: false,
  provider: 'supabase', // 'supabase' | 'firebase'
  supabase: {
    url: '',        // e.g. 'https://your-project-id.supabase.co'
    anonKey: '',    // Supabase public anon key
    table: 'users'  // Matches docs/database_schema.sql
  },
  firebase: {
    projectId: '',        // Firebase project ID
    apiKey: '',           // Firebase Web API key
    collection: 'users'   // Firestore collection name
  },
  userId: null,     // UUID / Auth UID
  authToken: null,  // Optional Bearer JWT for RLS / Firestore Auth
  timeoutMs: 5000
};

/**
 * Merge local and remote states deterministically (offline-first conflict resolution).
 * - Collection: union of both unlocked sets
 * - Streak: keep best max and most recent spin date
 * - Spin history: deduplicate by songId + spunAt, sort newest first, cap at 100
 * @param {object|null} localState
 * @param {object|null} remoteState
 * @returns {object|null}
 */
export function mergeStates(localState, remoteState) {
  if (!localState) return remoteState || null;
  if (!remoteState) return localState;

  const mergedCollection = Array.from(
    new Set([
      ...(Array.isArray(localState.collection) ? localState.collection : []),
      ...(Array.isArray(remoteState.collection) ? remoteState.collection : [])
    ])
  );

  const historyMap = new Map();
  const allHistory = [
    ...(Array.isArray(localState.spinHistory) ? localState.spinHistory : []),
    ...(Array.isArray(remoteState.spinHistory) ? remoteState.spinHistory : [])
  ];
  for (const item of allHistory) {
    if (!item || !item.songId) continue;
    const key = `${item.songId}|${item.spunAt || ''}`;
    if (!historyMap.has(key)) {
      historyMap.set(key, item);
    }
  }
  const mergedHistory = Array.from(historyMap.values())
    .sort((a, b) => String(b.spunAt || '').localeCompare(String(a.spunAt || '')))
    .slice(0, 100);

  const localDate = localState.streak?.lastSpinDate || '';
  const remoteDate = remoteState.streak?.lastSpinDate || '';
  const newerStreak = localDate >= remoteDate ? localState.streak : remoteState.streak;

  return {
    ...remoteState,
    ...localState,
    collection: mergedCollection,
    spinHistory: mergedHistory,
    streak: {
      current: newerStreak?.current || 0,
      best: Math.max(localState.streak?.best || 0, remoteState.streak?.best || 0),
      lastSpinDate: newerStreak?.lastSpinDate || null
    }
  };
}

/**
 * Toggleable CloudStorageAdapter wrapping a LocalStorageAdapter cache.
 */
export class CloudStorageAdapter extends StorageAdapter {
  /**
   * @param {Partial<typeof CLOUD_CONFIG>} [config={}]
   * @param {LocalStorageAdapter} [localAdapter]
   */
  constructor(config = {}, localAdapter = new LocalStorageAdapter()) {
    super();
    this.config = {
      ...CLOUD_CONFIG,
      ...config,
      supabase: { ...CLOUD_CONFIG.supabase, ...(config.supabase || {}) },
      firebase: { ...CLOUD_CONFIG.firebase, ...(config.firebase || {}) }
    };
    this.localAdapter = localAdapter;
  }

  /**
   * Check whether cloud sync is configured and enabled.
   * @returns {boolean}
   */
  isEnabled() {
    if (!this.config.enabled || !this.config.userId) return false;
    if (this.config.provider === 'supabase') {
      return Boolean(this.config.supabase.url && this.config.supabase.anonKey);
    }
    if (this.config.provider === 'firebase') {
      return Boolean(this.config.firebase.projectId && this.config.firebase.apiKey);
    }
    return false;
  }

  /**
   * Synchronous local read (instant UI boot); call `sync()` asynchronously for cloud merge.
   * @returns {object|null}
   */
  load() {
    return this.localAdapter.load();
  }

  /**
   * Persist immediately to localStorage, and fire-and-forget remote sync when enabled.
   * @param {object} state
   * @returns {{ ok: boolean, trimmed?: boolean, fallback?: boolean, synced?: boolean, error?: string }}
   */
  save(state) {
    const localResult = this.localAdapter.save(state);
    if (this.isEnabled()) {
      this._pushRemote(state).catch((err) => {
        console.warn('[CloudStorageAdapter] Background push failed (local copy preserved):', err?.message || err);
      });
    }
    return { ...localResult, synced: this.isEnabled() };
  }

  /**
   * Clear local state and remote record if enabled.
   * @returns {{ ok: boolean, error?: string }}
   */
  clear() {
    const localResult = this.localAdapter.clear();
    if (this.isEnabled()) {
      this._deleteRemote().catch((err) => {
        console.warn('[CloudStorageAdapter] Remote clear failed:', err?.message || err);
      });
    }
    return localResult;
  }

  /**
   * Async two-way sync between local cache and configured cloud provider.
   * @returns {Promise<{ ok: boolean, state: object|null, source: string, error?: string }>}
   */
  async sync() {
    const localState = this.localAdapter.load();
    if (!this.isEnabled()) {
      return { ok: true, state: localState, source: 'local-only' };
    }

    try {
      const remoteState = await this._pullRemote();
      const merged = mergeStates(localState, remoteState);
      if (merged) {
        this.localAdapter.save(merged);
        await this._pushRemote(merged);
      }
      return { ok: true, state: merged, source: `cloud:${this.config.provider}` };
    } catch (error) {
      return {
        ok: false,
        state: localState,
        source: 'local-fallback',
        error: error?.message || 'Cloud sync failed'
      };
    }
  }

  getName() {
    return this.isEnabled()
      ? `cloud:${this.config.provider}`
      : `cloud:disabled(${this.localAdapter.getName()})`;
  }

  async _fetchWithTimeout(url, options = {}) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.config.timeoutMs || 5000);
    try {
      return await fetch(url, { ...options, signal: controller.signal });
    } finally {
      clearTimeout(timer);
    }
  }

  async _pullRemote() {
    if (this.config.provider === 'supabase') {
      const { url, anonKey, table } = this.config.supabase;
      const endpoint = `${url.replace(/\/$/, '')}/rest/v1/${table}?id=eq.${encodeURIComponent(this.config.userId)}&select=state_snapshot`;
      const headers = {
        apikey: anonKey,
        Authorization: `Bearer ${this.config.authToken || anonKey}`
      };
      const res = await this._fetchWithTimeout(endpoint, { headers });
      if (!res.ok) throw new Error(`Supabase pull HTTP ${res.status}`);
      const rows = await res.json();
      return Array.isArray(rows) && rows[0]?.state_snapshot ? rows[0].state_snapshot : null;
    }

    if (this.config.provider === 'firebase') {
      const { projectId, apiKey, collection } = this.config.firebase;
      const endpoint = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(projectId)}/databases/(default)/documents/${encodeURIComponent(collection)}/${encodeURIComponent(this.config.userId)}?key=${encodeURIComponent(apiKey)}`;
      const headers = this.config.authToken
        ? { Authorization: `Bearer ${this.config.authToken}` }
        : {};
      const res = await this._fetchWithTimeout(endpoint, { headers });
      if (res.status === 404) return null;
      if (!res.ok) throw new Error(`Firebase pull HTTP ${res.status}`);
      const doc = await res.json();
      const rawJson = doc?.fields?.stateSnapshot?.stringValue;
      return rawJson ? JSON.parse(rawJson) : null;
    }

    return null;
  }

  async _pushRemote(state) {
    if (this.config.provider === 'supabase') {
      const { url, anonKey, table } = this.config.supabase;
      const endpoint = `${url.replace(/\/$/, '')}/rest/v1/${table}`;
      const headers = {
        apikey: anonKey,
        Authorization: `Bearer ${this.config.authToken || anonKey}`,
        'Content-Type': 'application/json',
        Prefer: 'resolution=merge-duplicates'
      };
      const payload = {
        id: this.config.userId,
        pity_count: state.pityCount ?? 0,
        streak_current: state.streak?.current ?? 0,
        streak_best: state.streak?.best ?? 0,
        last_spin_date: state.streak?.lastSpinDate ?? null,
        settings: state.settings ?? {},
        state_snapshot: state,
        updated_at: new Date().toISOString()
      };
      const res = await this._fetchWithTimeout(endpoint, {
        method: 'POST',
        headers,
        body: JSON.stringify(payload)
      });
      if (!res.ok) throw new Error(`Supabase push HTTP ${res.status}`);
      return;
    }

    if (this.config.provider === 'firebase') {
      const { projectId, apiKey, collection } = this.config.firebase;
      const endpoint = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(projectId)}/databases/(default)/documents/${encodeURIComponent(collection)}/${encodeURIComponent(this.config.userId)}?key=${encodeURIComponent(apiKey)}`;
      const headers = {
        'Content-Type': 'application/json',
        ...(this.config.authToken ? { Authorization: `Bearer ${this.config.authToken}` } : {})
      };
      const body = {
        fields: {
          stateSnapshot: { stringValue: JSON.stringify(state) },
          updatedAt: { timestampValue: new Date().toISOString() }
        }
      };
      const res = await this._fetchWithTimeout(endpoint, {
        method: 'PATCH',
        headers,
        body: JSON.stringify(body)
      });
      if (!res.ok) throw new Error(`Firebase push HTTP ${res.status}`);
    }
  }

  async _deleteRemote() {
    if (this.config.provider === 'supabase') {
      const { url, anonKey, table } = this.config.supabase;
      const endpoint = `${url.replace(/\/$/, '')}/rest/v1/${table}?id=eq.${encodeURIComponent(this.config.userId)}`;
      await this._fetchWithTimeout(endpoint, {
        method: 'DELETE',
        headers: {
          apikey: anonKey,
          Authorization: `Bearer ${this.config.authToken || anonKey}`
        }
      });
    } else if (this.config.provider === 'firebase') {
      const { projectId, apiKey, collection } = this.config.firebase;
      const endpoint = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(projectId)}/databases/(default)/documents/${encodeURIComponent(collection)}/${encodeURIComponent(this.config.userId)}?key=${encodeURIComponent(apiKey)}`;
      await this._fetchWithTimeout(endpoint, {
        method: 'DELETE',
        headers: this.config.authToken ? { Authorization: `Bearer ${this.config.authToken}` } : {}
      });
    }
  }
}
