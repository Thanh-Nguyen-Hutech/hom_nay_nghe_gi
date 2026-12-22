/**
 * Random Engine (4-Tier Weighted Gacha + Pity System + No-Duplicate + x5 Batch
 * + TCG Booster Pack + CS2 Trade-Up Contract)
 * Pure, deterministic-testable module with injectable RNG (`rng = Math.random`).
 */

import { buildYoutubePlaylistUrl } from './customCaseService.js';

export const RARITY_WEIGHTS = Object.freeze({
  GOLD: 10,
  RED: 20,
  PINK: 30,
  PURPLE: 40
});

export const BOOSTER_PACK_SIZE = 5;
export const BOOSTER_SLOT5_WEIGHTS = Object.freeze({
  GOLD: 100,
  RED: 0,
  PINK: 0,
  PURPLE: 0
});

export const TRADEUP_REQUIRED_COUNT = 5;
export const TRADEUP_NEXT_RARITY = Object.freeze({
  PURPLE: 'PINK',
  PINK: 'RED',
  RED: 'GOLD'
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
 * Falls back gracefully to standard `RARITY_WEIGHTS` if custom `weights` assign 0 to all available tiers.
 * @param {Array<object>} pool
 * @param {() => number} rng
 * @param {Record<string, number>} [weights=RARITY_WEIGHTS]
 */
function pickWeightedFromPool(pool, rng, weights = RARITY_WEIGHTS) {
  const buckets = groupByRarity(pool);
  let activeWeights = weights || RARITY_WEIGHTS;
  let availableTiers = RARITY_ORDER.filter(
    (tier) => buckets[tier].length > 0 && Number(activeWeights[tier]) > 0
  );

  // Graceful fallback if boosted weights (e.g. Slot 5 PURPLE=0) match no available tiers in pool
  if (availableTiers.length === 0 && activeWeights !== RARITY_WEIGHTS) {
    activeWeights = RARITY_WEIGHTS;
    availableTiers = RARITY_ORDER.filter(
      (tier) => buckets[tier].length > 0 && Number(activeWeights[tier]) > 0
    );
  }

  if (availableTiers.length === 0) {
    return pickRandom(pool, rng);
  }

  const totalWeight = availableTiers.reduce((sum, tier) => sum + Number(activeWeights[tier]), 0);
  let roll = rng() * totalWeight;

  for (const tier of availableTiers) {
    roll -= Number(activeWeights[tier]);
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
  weights = RARITY_WEIGHTS,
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
    chosen = pickWeightedFromPool(candidatePool, rng, weights);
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

/**
 * Roll a 5-card TCG Booster Pack:
 * - Slots 0..3 (first 4 cards) use standard `RARITY_WEIGHTS` (10/20/30/40), updating `pityCount`
 *   sequentially after each slot and honoring `PITY_THRESHOLD = 9`.
 * - Slot 4 (5th card — Hit Slot / Guaranteed GOLD) is 100% GUARANTEED to pick a `GOLD` song
 *   whenever the case has >= 1 `GOLD` song, using `BOOSTER_SLOT5_WEIGHTS` ({ GOLD: 100, RED: 0, PINK: 0, PURPLE: 0 })
 *   and strict priority order:
 *     1. GOLD songs not excluded, not in `seenIds` (when `noDuplicate` is true), and not picked in Slots 0..3.
 *     2. GOLD songs not excluded and not picked in Slots 0..3 (even if previously seen in No-Duplicate mode).
 *     3. Any GOLD song in the case (preferring not excluded first, then any GOLD song in `songs`).
 *     4. Only if a custom case has literally zero GOLD songs total, fall back to the highest available rarity.
 * - Because Slot 5 lands on GOLD, `pityCount` resets to 0, `isGuaranteedSlot` is `true`, and
 *   `isPity` is `currentPityBeforeSlot5 >= PITY_THRESHOLD`.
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
 *   results: Array<{ song: object, isPity: boolean, isGuaranteedSlot: boolean, pityAfter: number }>,
 *   finalPityCount: number,
 *   cycleReset: boolean,
 *   finalSeenIds: string[],
 *   playlistUrl: string
 * }}
 */
export function rollBoosterPack({
  songs = [],
  pityCount = 0,
  noDuplicate = false,
  seenIds = [],
  excludedIds = [],
  rng = Math.random
} = {}) {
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

  const canAvoidPackDups = activePool.length >= BOOSTER_PACK_SIZE;
  const pickedInPack = new Set();

  let currentPity = Number.isFinite(pityCount) ? Math.max(0, Math.trunc(pityCount)) : 0;
  let currentSeen = Array.isArray(seenIds) ? [...seenIds] : [];
  let anyCycleReset = false;
  const results = [];

  // Slots 0..3 (first 4 cards): standard RARITY_WEIGHTS + sequential Pity
  for (let slot = 0; slot < BOOSTER_PACK_SIZE - 1; slot += 1) {
    let stepExcluded = Array.from(excludedSet);
    if (canAvoidPackDups && pickedInPack.size > 0) {
      const remainingPool = activePool.filter((s) => !pickedInPack.has(s.id));
      const needsPityGold = currentPity >= PITY_THRESHOLD;
      const remainingHasGold = remainingPool.some((s) => String(s.rarity).toUpperCase() === 'GOLD');

      if (remainingPool.length > 0 && (!needsPityGold || remainingHasGold)) {
        stepExcluded = [...stepExcluded, ...pickedInPack];
      }
    }

    const roll = rollSingle({
      songs,
      pityCount: currentPity,
      noDuplicate,
      seenIds: currentSeen,
      excludedIds: stepExcluded,
      weights: RARITY_WEIGHTS,
      rng
    });

    if (!roll.song) break;

    pickedInPack.add(roll.song.id);
    currentPity = roll.nextPityCount;
    currentSeen = roll.nextSeenIds;
    if (roll.cycleReset) anyCycleReset = true;

    results.push({
      song: roll.song,
      isPity: roll.isPity,
      isGuaranteedSlot: false,
      pityAfter: currentPity
    });
  }

  // Slot 4 (5th card — Hit Slot): 100% GUARANTEED GOLD whenever the case has >= 1 GOLD song
  const currentPityBeforeSlot5 = currentPity;
  const isSlot5Pity = currentPityBeforeSlot5 >= PITY_THRESHOLD;
  let seenSet = new Set(currentSeen);

  if (noDuplicate) {
    const hasUnseenInActive = activePool.some((s) => !seenSet.has(s.id));
    if (!hasUnseenInActive) {
      anyCycleReset = true;
      seenSet = new Set();
    }
  }

  const isGold = (s) => Boolean(s) && String(s.rarity || '').trim().toUpperCase() === 'GOLD';
  const activeGolds = activePool.filter(isGold);
  const allCaseGolds = songs.filter(isGold);

  let slot5Song = null;

  // Priority 1: GOLD not excluded, not in noDuplicate seenIds (if enabled), and not picked in Slots 0..3
  const priority1Golds = activeGolds.filter(
    (s) => !pickedInPack.has(s.id) && (!noDuplicate || !seenSet.has(s.id))
  );
  if (priority1Golds.length > 0) {
    slot5Song = pickRandom(priority1Golds, rng);
  }

  // Priority 2: GOLD not excluded and not picked in Slots 0..3 (ignores noDuplicate seenIds to preserve 100% GOLD)
  if (!slot5Song) {
    const priority2Golds = activeGolds.filter((s) => !pickedInPack.has(s.id));
    if (priority2Golds.length > 0) {
      slot5Song = pickRandom(priority2Golds, rng);
    }
  }

  // Priority 3: Any GOLD song in the case (preferring not excluded first, then any GOLD in `songs`)
  if (!slot5Song && activeGolds.length > 0) {
    slot5Song = pickRandom(activeGolds, rng);
  }
  if (!slot5Song && allCaseGolds.length > 0) {
    slot5Song = pickRandom(allCaseGolds, rng);
  }

  // Priority 4: Only if custom case has literally ZERO GOLD songs total -> highest available rarity
  if (!slot5Song) {
    const pickHighestRarity = (pool) => {
      const buckets = groupByRarity(pool);
      for (const tier of RARITY_ORDER) {
        if (buckets[tier].length > 0) {
          return pickRandom(buckets[tier], rng);
        }
      }
      return null;
    };

    const fallbackPools = [
      activePool.filter((s) => !pickedInPack.has(s.id) && (!noDuplicate || !seenSet.has(s.id))),
      activePool.filter((s) => !pickedInPack.has(s.id)),
      activePool,
      songs
    ];
    for (const pool of fallbackPools) {
      if (pool.length > 0) {
        slot5Song = pickHighestRarity(pool);
        if (slot5Song) break;
      }
    }
  }

  if (slot5Song) {
    pickedInPack.add(slot5Song.id);
    const slot5Rarity = String(slot5Song.rarity || 'PURPLE').trim().toUpperCase();
    currentPity = (slot5Rarity === 'GOLD' || isSlot5Pity)
      ? 0
      : Math.min(PITY_THRESHOLD, currentPityBeforeSlot5 + 1);

    if (noDuplicate && slot5Song.id) {
      seenSet.add(slot5Song.id);
    }
    currentSeen = Array.from(seenSet);

    results.push({
      song: slot5Song,
      isPity: isSlot5Pity,
      isGuaranteedSlot: true,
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

/**
 * Resolve a song's real source caseId (`kpop`, `vpop`, `vietrap`, `usuk`, `chill`, `focus`)
 * from `song.caseId` or by scanning `allSongsByCase`.
 * @param {object} song
 * @param {Record<string, Array<object>>} allSongsByCase
 * @returns {string|null}
 */
function resolveTradeUpSongCaseId(song, allSongsByCase) {
  if (!song || typeof song !== 'object') return null;

  if (
    typeof song.caseId === 'string'
    && song.caseId.trim()
    && allSongsByCase
    && Object.prototype.hasOwnProperty.call(allSongsByCase, song.caseId.trim())
  ) {
    return song.caseId.trim();
  }

  if (allSongsByCase && typeof allSongsByCase === 'object' && song.id) {
    for (const [caseId, list] of Object.entries(allSongsByCase)) {
      if (Array.isArray(list) && list.some((s) => s && s.id === song.id)) {
        return caseId;
      }
    }
  }

  if (typeof song.caseId === 'string' && song.caseId.trim()) {
    return song.caseId.trim();
  }

  if (typeof song.id === 'string' && song.id.includes('-')) {
    return song.id.split('-')[0];
  }

  return null;
}

/**
 * Compute exact CS2 Trade-Up Contract probabilities for 5 same-rarity input songs.
 * Each input slot contributes equal weight (20%) toward its source caseId.
 * Cases with 0 target-tier songs are excluded and remaining eligible cases are re-normalized.
 *
 * @param {{
 *   inputSongs: Array<object>,
 *   allSongsByCase: Record<string, Array<object>>
 * }} params
 * @returns {{
 *   valid: true,
 *   inputRarity: string,
 *   targetRarity: string,
 *   breakdown: Array<{ caseId: string, count: number, percent: number, poolCount: number }>,
 *   candidateCount: number
 * } | { valid: false, error: string }}
 */
export function computeTradeUpOdds({ inputSongs = [], allSongsByCase = {} } = {}) {
  if (!Array.isArray(inputSongs) || inputSongs.length !== TRADEUP_REQUIRED_COUNT) {
    return {
      valid: false,
      error: `Cần chọn đúng ${TRADEUP_REQUIRED_COUNT} bài hát để thực hiện Trade-Up Contract.`
    };
  }

  if (!allSongsByCase || typeof allSongsByCase !== 'object') {
    return {
      valid: false,
      error: 'Thiếu dữ liệu danh sách bài hát theo hộp (allSongsByCase).'
    };
  }

  let inputRarity = null;
  const caseSlotCounts = new Map();

  for (const song of inputSongs) {
    if (!song || typeof song !== 'object' || !song.id) {
      return { valid: false, error: 'Danh sách bài hát đầu vào chứa phần tử không hợp lệ.' };
    }
    const rarity = typeof song.rarity === 'string' ? song.rarity.trim().toUpperCase() : '';
    if (!RARITY_ORDER.includes(rarity)) {
      return { valid: false, error: 'Độ hiếm (Rarity) của bài hát đầu vào không hợp lệ.' };
    }
    if (inputRarity === null) {
      inputRarity = rarity;
    } else if (rarity !== inputRarity) {
      return { valid: false, error: 'Cả 5 bài hát đầu vào phải có cùng độ hiếm (Rarity).' };
    }

    const caseId = resolveTradeUpSongCaseId(song, allSongsByCase);
    if (!caseId) {
      return { valid: false, error: `Không xác định được hộp gốc của bài hát "${song.id}".` };
    }
    caseSlotCounts.set(caseId, (caseSlotCounts.get(caseId) || 0) + 1);
  }

  const targetRarity = TRADEUP_NEXT_RARITY[inputRarity];
  if (!targetRarity) {
    return {
      valid: false,
      error: 'Bài hát bậc GOLD đã đạt độ hiếm cao nhất, không thể Trade-Up thêm.'
    };
  }

  const eligibleCases = [];
  let totalEligibleSlots = 0;
  let candidateCount = 0;

  for (const [caseId, count] of caseSlotCounts.entries()) {
    const casePool = Array.isArray(allSongsByCase[caseId]) ? allSongsByCase[caseId] : [];
    const targetPool = casePool.filter(
      (s) => s && String(s.rarity || '').trim().toUpperCase() === targetRarity
    );
    if (targetPool.length > 0) {
      eligibleCases.push({ caseId, count, poolCount: targetPool.length });
      totalEligibleSlots += count;
      candidateCount += targetPool.length;
    }
  }

  if (eligibleCases.length === 0 || totalEligibleSlots === 0) {
    return {
      valid: false,
      error: `Không tìm thấy bài hát bậc ${targetRarity} khả dụng trong các hộp đầu vào.`
    };
  }

  const breakdown = eligibleCases
    .map((entry) => ({
      caseId: entry.caseId,
      count: entry.count,
      percent: Math.round((entry.count / totalEligibleSlots) * 10000) / 100,
      poolCount: entry.poolCount
    }))
    .sort((a, b) => (b.count - a.count) || a.caseId.localeCompare(b.caseId));

  return {
    valid: true,
    inputRarity,
    targetRarity,
    breakdown,
    candidateCount
  };
}

/**
 * Execute a CS2 Trade-Up Contract using exact weighted source-case odds from `computeTradeUpOdds`,
 * then uniformly picking a `targetRarity` song from the winning case.
 *
 * @param {{
 *   inputSongs: Array<object>,
 *   allSongsByCase: Record<string, Array<object>>,
 *   rng?: () => number
 * }} params
 * @returns {{
 *   ok: true,
 *   song: object,
 *   outputCaseId: string,
 *   targetRarity: string,
 *   breakdown: Array<{ caseId: string, count: number, percent: number, poolCount: number }>
 * } | { ok: false, error: string }}
 */
export function executeTradeUp({
  inputSongs = [],
  allSongsByCase = {},
  rng = Math.random
} = {}) {
  const odds = computeTradeUpOdds({ inputSongs, allSongsByCase });
  if (!odds.valid) {
    return { ok: false, error: odds.error };
  }

  const totalWeight = odds.breakdown.reduce((sum, item) => sum + item.count, 0);
  let roll = rng() * totalWeight;
  let chosenEntry = odds.breakdown[odds.breakdown.length - 1];

  for (const entry of odds.breakdown) {
    roll -= entry.count;
    if (roll <= 0) {
      chosenEntry = entry;
      break;
    }
  }

  const outputCaseId = chosenEntry.caseId;
  const targetPool = (allSongsByCase[outputCaseId] || []).filter(
    (s) => s && String(s.rarity || '').trim().toUpperCase() === odds.targetRarity
  );

  const picked = pickRandom(targetPool, rng);
  if (!picked) {
    return { ok: false, error: 'Không thể chọn bài hát kết quả cho Trade-Up.' };
  }

  const song = picked.caseId ? picked : { ...picked, caseId: outputCaseId };

  return {
    ok: true,
    song,
    outputCaseId,
    targetRarity: odds.targetRarity,
    breakdown: odds.breakdown
  };
}
