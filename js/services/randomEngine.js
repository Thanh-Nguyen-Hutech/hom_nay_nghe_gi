/**
 * Random Engine (4-Tier Weighted Gacha + Pity System + No-Duplicate + x5 Batch)
 * Pure, deterministic-testable module with injectable RNG (`rng = Math.random`).
 */

import { buildYoutubePlaylistUrl } from './customCaseService.js';

export const RARITY_WEIGHTS = Object.freeze({
  GOLD: 10,
  RED: 20,
  PINK: 30,
  PURPLE: 40
});

export const RARITY_ORDER = Object.freeze(['GOLD', 'RED', 'PINK', 'PURPLE']);
export const PITY_THRESHOLD = 9; // 0..8 normal rolls -> at pityCount >= 9, next roll (10th) guarantees GOLD

function pickRandom(items, rng) {
  if (!items || items.length === 0) return null;
  const idx = Math.min(items.length - 1, Math.floor(rng() * items.length));
  return items[idx];
}

function groupByRarity(songs) {
  const buckets = { GOLD: [], RED: [], PINK: [], PURPLE: [] };
  for (const song of songs) {
    const r = typeof song?.rarity === 'string' ? song.rarity.toUpperCase() : 'PURPLE';
    if (buckets[r]) {
      buckets[r].push(song);
    } else {
      buckets.PURPLE.push(song);
    }
  }
  return buckets;
}

/**
 * Pick a song from `pool` using normalized weights over non-empty rarity tiers.
 * @param {Array<object>} pool
 * @param {() => number} rng
 */
function pickWeightedFromPool(pool, rng) {
  const buckets = groupByRarity(pool);
  const availableTiers = RARITY_ORDER.filter((tier) => buckets[tier].length > 0);
  if (availableTiers.length === 0) {
    return pickRandom(pool, rng);
  }

  const totalWeight = availableTiers.reduce((sum, tier) => sum + RARITY_WEIGHTS[tier], 0);
  let roll = rng() * totalWeight;

  for (const tier of availableTiers) {
    roll -= RARITY_WEIGHTS[tier];
    if (roll <= 0) {
      return pickRandom(buckets[tier], rng);
    }
  }

  const fallbackTier = availableTiers[availableTiers.length - 1];
  return pickRandom(buckets[fallbackTier], rng);
}

/**
 * Roll a single song with 4-tier rarity weights, Pity guarantee at pityCount >= 9,
 * user exclusions, and optional No-Duplicate cycle tracking.
 *
 * @param {{
 *   songs: Array<object>,
 *   pityCount?: number,
 *   noDuplicate?: boolean,
 *   seenIds?: string[],
 *   excludedIds?: string[],
 *   rng?: () => number
 * }} params
 * @returns {{
 *   song: object|null,
 *   isPity: boolean,
 *   nextPityCount: number,
 *   cycleReset: boolean,
 *   nextSeenIds: string[]
 * }}
 */
export function rollSingle({
  songs = [],
  pityCount = 0,
  noDuplicate = false,
  seenIds = [],
  excludedIds = [],
  rng = Math.random
} = {}) {
  if (!Array.isArray(songs) || songs.length === 0) {
    return {
      song: null,
      isPity: false,
      nextPityCount: pityCount,
      cycleReset: false,
      nextSeenIds: Array.isArray(seenIds) ? [...seenIds] : []
    };
  }

  const excludedSet = new Set(Array.isArray(excludedIds) ? excludedIds : []);
  let activePool = songs.filter((s) => s && !excludedSet.has(s.id));

  // Graceful fallback if user excluded every single song in the case
  if (activePool.length === 0) {
    activePool = [...songs];
  }

  let nextSeenSet = new Set(Array.isArray(seenIds) ? seenIds : []);
  let cycleReset = false;
  let candidatePool = activePool;

  if (noDuplicate) {
    const unseen = activePool.filter((s) => !nextSeenSet.has(s.id));
    if (unseen.length > 0) {
      candidatePool = unseen;
    } else {
      // Exhausted all songs in cycle -> reset cycle cleanly
      cycleReset = true;
      nextSeenSet = new Set();
      candidatePool = activePool;
    }
  }

  const safePity = Number.isFinite(pityCount) ? Math.max(0, Math.trunc(pityCount)) : 0;
  const triggerPity = safePity >= PITY_THRESHOLD;
  let chosen = null;
  let isPity = false;

  if (triggerPity) {
    const candidateGolds = candidatePool.filter((s) => String(s.rarity).toUpperCase() === 'GOLD');
    if (candidateGolds.length > 0) {
      chosen = pickRandom(candidateGolds, rng);
      isPity = true;
    } else {
      // Handle No-Duplicate GOLD exhaustion gracefully so Pity NEVER gets skipped!
      const activeGolds = activePool.filter((s) => String(s.rarity).toUpperCase() === 'GOLD');
      if (activeGolds.length > 0) {
        chosen = pickRandom(activeGolds, rng);
        isPity = true;
      } else {
        // Edge case: pool has zero GOLD songs (e.g. malformed custom data) -> pick highest available tier
        const buckets = groupByRarity(candidatePool);
        for (const tier of RARITY_ORDER) {
          if (buckets[tier].length > 0) {
            chosen = pickRandom(buckets[tier], rng);
            isPity = true;
            break;
          }
        }
      }
    }
  }

  if (!chosen) {
    chosen = pickWeightedFromPool(candidatePool, rng);
  }

  const chosenRarity = String(chosen?.rarity || 'PURPLE').toUpperCase();
  const nextPityCount = (isPity || chosenRarity === 'GOLD')
    ? 0
    : Math.min(PITY_THRESHOLD, safePity + 1);

  if (noDuplicate && chosen?.id) {
    nextSeenSet.add(chosen.id);
  }

  return {
    song: chosen,
    isPity,
    nextPityCount,
    cycleReset,
    nextSeenIds: Array.from(nextSeenSet)
  };
}

/**
 * Roll a batch of `count` songs (default 5 for x5 Spin), updating Pity sequentially,
 * preventing intra-batch duplicates whenever `activePool.length >= count`,
 * and returning a ready-to-play YouTube `watch_videos` playlist URL.
 *
 * @param {{
 *   count?: number,
 *   songs: Array<object>,
 *   pityCount?: number,
 *   noDuplicate?: boolean,
 *   seenIds?: string[],
 *   excludedIds?: string[],
 *   rng?: () => number
 * }} params
 * @returns {{
 *   results: Array<{ song: object, isPity: boolean, pityAfter: number }>,
 *   finalPityCount: number,
 *   cycleReset: boolean,
 *   finalSeenIds: string[],
 *   playlistUrl: string
 * }}
 */
export function rollBatch({
  count = 5,
  songs = [],
  pityCount = 0,
  noDuplicate = false,
  seenIds = [],
  excludedIds = [],
  rng = Math.random
} = {}) {
  const safeCount = Math.max(1, Math.trunc(count || 5));
  if (!Array.isArray(songs) || songs.length === 0) {
    return {
      results: [],
      finalPityCount: pityCount,
      cycleReset: false,
      finalSeenIds: Array.isArray(seenIds) ? [...seenIds] : [],
      playlistUrl: ''
    };
  }

  const excludedSet = new Set(Array.isArray(excludedIds) ? excludedIds : []);
  let activePool = songs.filter((s) => s && !excludedSet.has(s.id));
  if (activePool.length === 0) {
    activePool = [...songs];
  }

  const canAvoidBatchDups = activePool.length >= safeCount;
  const pickedInBatch = new Set();

  let currentPity = Number.isFinite(pityCount) ? Math.max(0, Math.trunc(pityCount)) : 0;
  let currentSeen = Array.isArray(seenIds) ? [...seenIds] : [];
  let anyCycleReset = false;
  const results = [];

  for (let i = 0; i < safeCount; i += 1) {
    // Avoid picking the same song twice within a single x5 batch when pool has enough songs
    let stepExcluded = Array.from(excludedSet);
    if (canAvoidBatchDups && pickedInBatch.size > 0) {
      const remainingPool = activePool.filter((s) => !pickedInBatch.has(s.id));
      const needsPityGold = currentPity >= PITY_THRESHOLD;
      const remainingHasGold = remainingPool.some((s) => String(s.rarity).toUpperCase() === 'GOLD');

      // Only exclude intra-batch picks if doing so won't starve a Pity GOLD roll
      if (remainingPool.length > 0 && (!needsPityGold || remainingHasGold)) {
        stepExcluded = [...stepExcluded, ...pickedInBatch];
      }
    }

    const roll = rollSingle({
      songs,
      pityCount: currentPity,
      noDuplicate,
      seenIds: currentSeen,
      excludedIds: stepExcluded,
      rng
    });

    if (!roll.song) break;

    pickedInBatch.add(roll.song.id);
    currentPity = roll.nextPityCount;
    currentSeen = roll.nextSeenIds;
    if (roll.cycleReset) anyCycleReset = true;

    results.push({
      song: roll.song,
      isPity: roll.isPity,
      pityAfter: currentPity
    });
  }

  const playlistUrl = buildYoutubePlaylistUrl(results.map((r) => r.song));

  return {
    results,
    finalPityCount: currentPity,
    cycleReset: anyCycleReset,
    finalSeenIds: currentSeen,
    playlistUrl
  };
}
