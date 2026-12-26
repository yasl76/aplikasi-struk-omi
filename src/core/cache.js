/**
 * src/core/cache.js
 * Incremental History Cache & State Persistence for OMI POS Log Analyzer
 * Pure JSON Storage with Atomic File Write Swapping (.tmp -> rename)
 * 
 * Responsibilities:
 * 1. Pure JSON incremental history indexer stored in pos_history_cache.json
 * 2. Invalidation based on fileSize and mtimeMs (setCachedShift / getCachedShift)
 * 3. Atomic write via .tmp swap file with Windows lock fallback
 * 4. Application configuration persistence (saveConfig / loadConfig)
 * 5. Cash drawer simulation state persistence (saveSimulationState / getSimulationState)
 * 6. History cache store lifecycle (loadCache, saveCache, isCacheValid, updateCacheEntry, getCachedDay)
 */

const fs = require('fs');
const path = require('path');
const os = require('os');

// Internal in-memory stores for unit test speed and runtime cache hits
const _shiftCache = {};
const _simState = {};

/**
 * Performs atomic write to disk via temporary swap file.
 * Avoids 0-byte or corrupted JSON files on application crash or power loss.
 * 
 * @param {string} filePath 
 * @param {any} data 
 */
function atomicWriteJsonSync(filePath, data) {
  const dir = path.dirname(filePath);
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });

  const tempPath = `${filePath}.tmp_${Date.now()}_${Math.random().toString(36).substring(2, 8)}`;
  fs.writeFileSync(tempPath, JSON.stringify(data, null, 2), 'utf8');

  try {
    fs.renameSync(tempPath, filePath);
  } catch (err) {
    // Windows rename overwrite fallback (EPERM / EBUSY / EEXIST)
    if (err.code === 'EPERM' || err.code === 'EBUSY' || err.code === 'EEXIST') {
      try {
        fs.copyFileSync(tempPath, filePath);
        fs.unlinkSync(tempPath);
      } catch (copyErr) {
        try { if (fs.existsSync(tempPath)) fs.unlinkSync(tempPath); } catch (_) {}
        throw copyErr;
      }
    } else {
      try { if (fs.existsSync(tempPath)) fs.unlinkSync(tempPath); } catch (_) {}
      throw err;
    }
  }
}

/**
 * Loads JSON file safely, returning fallback on missing file or corruption.
 * @param {string} filePath 
 * @param {any} [fallback] 
 * @returns {any}
 */
function safeReadJsonSync(filePath, fallback = {}) {
  if (!filePath || typeof filePath !== 'string' || !fs.existsSync(filePath)) return fallback;
  try {
    const raw = fs.readFileSync(filePath, 'utf8');
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return fallback;
    if (Array.isArray(parsed) !== Array.isArray(fallback)) return fallback;
    return parsed;
  } catch (err) {
    return fallback;
  }
}

// ----------------------------------------------------------------------------
// 1. Shift / Day Cache Methods (T1_F28, T3_C05)
// ----------------------------------------------------------------------------

/**
 * Caches shift summary data keyed by dateKey or composite key,
 * associated with file size and modification time.
 * 
 * @param {string} key 
 * @param {number} fileSize 
 * @param {number} mtimeMs 
 * @param {any} data 
 */
function setCachedShift(key, fileSize, mtimeMs, data) {
  _shiftCache[key] = {
    fileSize: Number(fileSize),
    mtimeMs: Number(mtimeMs),
    data: data,
    lastCached: new Date().toISOString()
  };
}

const setCache = setCachedShift;

/**
 * Retrieves cached shift summary if fileSize and mtimeMs match exactly.
 * Returns null if size or mtime differs, triggering a cache miss and re-parse.
 * 
 * @param {string} key 
 * @param {number} fileSize 
 * @param {number} mtimeMs 
 * @returns {any|null}
 */
function getCachedShift(key, fileSize, mtimeMs) {
  const entry = _shiftCache[key];
  if (!entry) return null;
  if (entry.fileSize === Number(fileSize) && entry.mtimeMs === Number(mtimeMs)) {
    return entry.data;
  }
  return null;
}

const getCache = getCachedShift;

/**
 * Clears the shift cache.
 */
function clearCache() {
  for (const k of Object.keys(_shiftCache)) delete _shiftCache[k];
}

// ----------------------------------------------------------------------------
// 2. Full History Cache Store Persistence (ARCHITECTURE §4.1)
// ----------------------------------------------------------------------------

/**
 * Resolves path to pos_history_cache.json given a directory or explicit file path.
 * @param {string} [cacheDirOrPath] 
 * @returns {string}
 */
function resolveCachePath(cacheDirOrPath) {
  if (!cacheDirOrPath) {
    return path.join(os.homedir(), '.omi-pos-analyzer', 'pos_history_cache.json');
  }
  if (typeof cacheDirOrPath === 'string' && cacheDirOrPath.toLowerCase().endsWith('.json')) return cacheDirOrPath;
  return path.join(cacheDirOrPath, 'pos_history_cache.json');
}

/**
 * Loads entire HistoryCacheStore from pos_history_cache.json.
 * @param {string} [cacheDirOrPath] 
 * @returns {object} HistoryCacheStore
 */
function loadCache(cacheDirOrPath) {
  const targetPath = resolveCachePath(cacheDirOrPath);
  const fallbackStore = {
    version: '1.0.0',
    lastScannedFolder: '',
    entries: {}
  };
  const store = safeReadJsonSync(targetPath, fallbackStore);

  // Sync entries into in-memory _shiftCache
  if (store && store.entries) {
    for (const [dateKey, item] of Object.entries(store.entries)) {
      if (item && item.fileSize !== undefined && item.mtimeMs !== undefined) {
        _shiftCache[dateKey] = {
          fileSize: Number(item.fileSize),
          mtimeMs: Number(item.mtimeMs),
          data: item.daySummary || item
        };
      }
    }
  }
  return store;
}

/**
 * Atomically saves HistoryCacheStore to pos_history_cache.json.
 * @param {string} cacheDirOrPath 
 * @param {object} cacheStore 
 */
function saveCache(cacheDirOrPath, cacheStore) {
  const targetPath = resolveCachePath(cacheDirOrPath);
  atomicWriteJsonSync(targetPath, cacheStore);
}

/**
 * Checks if a cache entry is still valid against the current file stat.
 * @param {object} cacheEntry 
 * @param {object} fileStat 
 * @returns {boolean}
 */
function isCacheValid(cacheEntry, fileStat) {
  if (!cacheEntry || !fileStat) return false;
  return (
    Number(cacheEntry.fileSize) === Number(fileStat.size) &&
    Math.floor(Number(cacheEntry.mtimeMs)) === Math.floor(Number(fileStat.mtimeMs))
  );
}

/**
 * Updates or sets an entry in the HistoryCacheStore and the in-memory cache.
 * @param {object} cacheStore 
 * @param {string} dateKey 
 * @param {object} entryData 
 */
function updateCacheEntry(cacheStore, dateKey, entryData) {
  if (!cacheStore.entries) cacheStore.entries = {};
  cacheStore.entries[dateKey] = entryData;
  setCachedShift(dateKey, entryData.fileSize, entryData.mtimeMs, entryData.daySummary || entryData);
}

/**
 * Retrieves a day entry from the HistoryCacheStore.
 * @param {object} cacheStore 
 * @param {string} dateKey 
 * @returns {object|null}
 */
function getCachedDay(cacheStore, dateKey) {
  if (!cacheStore || !cacheStore.entries) return null;
  return cacheStore.entries[dateKey] || null;
}

// ----------------------------------------------------------------------------
// 3. Application Configuration (T1_F07, ARCHITECTURE §4.2)
// ----------------------------------------------------------------------------

/**
 * Loads application config from config.json.
 * @param {string} configPath 
 * @returns {object}
 */
function loadConfig(configPath) {
  const defaultConfig = {
    watchedFolder: null,
    windowBounds: { width: 1366, height: 850, x: 100, y: 100 },
    selectedDate: null,
    activeTab: 'shift-1',
    dailyTarget: 4725000
  };
  return safeReadJsonSync(configPath, defaultConfig);
}

/**
 * Atomically saves application config to config.json.
 * @param {string} configPath 
 * @param {object} configData 
 */
function saveConfig(configPath, configData) {
  atomicWriteJsonSync(configPath, configData);
}

// ----------------------------------------------------------------------------
// 4. Cash Drawer Simulator State Persistence (T1_F27, ARCHITECTURE §4.3)
// ----------------------------------------------------------------------------

/**
 * Saves cash drawer simulator state keyed by ${dateKey}_${shiftNo}.
 * @param {string} key 
 * @param {object} state 
 * @param {string} [storePath] 
 */
function saveSimulationState(key, state, storePath) {
  _simState[key] = state;
  if (storePath) {
    try {
      const current = safeReadJsonSync(storePath, {});
      current[key] = state;
      atomicWriteJsonSync(storePath, current);
    } catch (_) {}
  }
}

/**
 * Retrieves cash drawer simulator state for a given key.
 * @param {string} key 
 * @param {string} [storePath] 
 * @returns {object|null}
 */
function getSimulationState(key, storePath) {
  if (_simState[key]) return _simState[key];
  if (storePath && fs.existsSync(storePath)) {
    const current = safeReadJsonSync(storePath, {});
    return current[key] || null;
  }
  return null;
}

/**
 * Clears in-memory simulation states.
 */
function clearSimulationState() {
  for (const k of Object.keys(_simState)) delete _simState[k];
}

module.exports = {
  // Shift / Day caching (T1_F28, T3_C05)
  setCachedShift,
  setCache,
  getCachedShift,
  getCache,
  clearCache,
  // Full store persistence
  loadCache,
  saveCache,
  isCacheValid,
  updateCacheEntry,
  getCachedDay,
  // Config persistence (T1_F07)
  loadConfig,
  saveConfig,
  // Simulator state persistence (T1_F27)
  saveSimulationState,
  getSimulationState,
  clearSimulationState,
  // Low-level atomic write
  atomicWriteJsonSync
};
