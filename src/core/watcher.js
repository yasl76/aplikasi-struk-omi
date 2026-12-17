/**
 * src/core/watcher.js
 * Passive Directory Monitor & File Selector for OMI POS Log Analyzer
 * 100% Offline-First, Strictly Passive Read-Only
 * 
 * Responsibilities:
 * 1. Strictly passive read-only directory monitor using fs.watch (zero write/delete/rename)
 * 2. 300ms debouncing of filesystem change events
 * 3. Largest file size selector: selects file with largest size for duplicate date logs
 * 4. Recursive directory scanner with security validation and availableDates extraction
 * 5. LogWatcher class & createLogWatcher factory
 */

const fs = require('fs');
const path = require('path');

const LOG_FILE_REGEX = /^([0-9]{2})-([0-9]{8})(?:[^0-9\\/:*?"<>|][^\\/:*?"<>|]*)?\.TXT$/i;

/**
 * Extracts 8-digit dateKey (YYYYMMDD) from filename.
 * @param {string} filename 
 * @returns {string|null}
 */
function extractDateKeyFromFilename(filename) {
  if (!filename || typeof filename !== 'string') return null;
  const match = path.basename(filename).match(LOG_FILE_REGEX);
  return match ? match[2] : null;
}

/**
 * Formats YYYYMMDD to YYYY-MM-DD.
 * @param {string} dateKey 
 * @returns {string}
 */
function formatDateKey(dateKey) {
  if (!dateKey || typeof dateKey !== 'string' || dateKey.length !== 8) return dateKey;
  return `${dateKey.substring(0, 4)}-${dateKey.substring(4, 6)}-${dateKey.substring(6, 8)}`;
}

/**
 * Normalizes and retrieves byte size of a file object or file path.
 * @param {object|string} item 
 * @returns {number}
 */
function getFileSize(item) {
  if (!item) return 0;
  if (typeof item === 'object') {
    if (Number.isFinite(item.size) && item.size >= 0) return item.size;
    if (Number.isFinite(item.fileSize) && item.fileSize >= 0) return item.fileSize;
    const p = item.fullPath || item.path || item.filePath;
    if (p && typeof p === 'string' && fs.existsSync(p)) {
      try { return fs.statSync(p).size; } catch (_) { return 0; }
    }
    return 0;
  }
  if (typeof item === 'string' && fs.existsSync(item)) {
    try { return fs.statSync(item).size; } catch (_) { return 0; }
  }
  return 0;
}

/**
 * Selects the file with largest byte size from an array of files.
 * Accepts array of { name, size, path } objects or string file paths.
 * 
 * @param {Array<object|string>} files 
 * @returns {object|string|null}
 */
function selectLargestLogFile(files) {
  if (!Array.isArray(files) || files.length === 0) return null;
  let largest = files[0];
  let maxSize = Number.isFinite(getFileSize(largest)) ? getFileSize(largest) : 0;

  for (let i = 1; i < files.length; i++) {
    const current = files[i];
    const currentSize = Number.isFinite(getFileSize(current)) ? getFileSize(current) : 0;
    if (currentSize > maxSize) {
      maxSize = currentSize;
      largest = current;
    } else if (currentSize === maxSize && currentSize >= 0) {
      // Tie-breaker: latest mtime or keep first
      const currentMtime = current && typeof current === 'object' && current.mtimeMs ? current.mtimeMs : 0;
      const largestMtime = largest && typeof largest === 'object' && largest.mtimeMs ? largest.mtimeMs : 0;
      if (currentMtime > largestMtime) {
        largest = current;
      }
    }
  }
  return largest;
}

const getLargestFile = selectLargestLogFile;

/**
 * Helper to recursively collect files in directory without modifying filesystem.
 * @param {string} dirPath 
 * @param {string} rootFolder 
 * @returns {Array<{ name: string, fileName: string, filePath: string, fullPath: string }>}
 */
function collectAllFiles(dirPath, rootFolder = dirPath) {
  let list = [];
  if (!dirPath || typeof dirPath !== 'string' || !fs.existsSync(dirPath)) return list;
  try {
    const entries = fs.readdirSync(dirPath, { withFileTypes: true });
    for (const entry of entries) {
      const fullPath = path.join(dirPath, entry.name);
      if (entry.isDirectory()) {
        if (entry.name !== 'node_modules' && entry.name !== '.git' && entry.name !== '.vscode') {
          list = list.concat(collectAllFiles(fullPath, rootFolder));
        }
      } else if (entry.isFile()) {
        list.push({
          name: entry.name,
          fileName: entry.name,
          filePath: fullPath,
          fullPath: fullPath
        });
      }
    }
  } catch (err) {
    // Ignore unreadable directory
  }
  return list;
}

/**
 * Scans a folder, runs security validation, groups valid logs by date,
 * resolves duplicate files per date, and returns scan results.
 * 
 * @param {string} folderPath 
 * @param {object} [options] 
 * @returns {object} ScanResult
 */
function scanDirectory(folderPath, options = {}) {
  let guard = options && options.securityGuard ? options.securityGuard : null;
  if (!guard) {
    try {
      guard = require('./securityGuard');
    } catch (_) {
      guard = {};
    }
  }
  const validateFn = guard.validateLogFile || guard.validateFile || (() => ({ allowed: true }));

  const allFiles = collectAllFiles(folderPath, folderPath);
  const filesByDate = {};
  const allValidFiles = [];

  for (const file of allFiles) {
    const check = validateFn(file.fullPath, folderPath);
    if (check && check.allowed) {
      try {
        const stat = fs.statSync(file.fullPath);
        const dateKey = extractDateKeyFromFilename(file.name);
        const fileInfo = {
          name: file.name,
          fileName: file.name,
          filePath: file.fullPath,
          fullPath: file.fullPath,
          path: file.fullPath,
          size: stat.size,
          fileSize: stat.size,
          mtimeMs: stat.mtimeMs,
          dateKey: dateKey,
          formattedDate: formatDateKey(dateKey)
        };
        allValidFiles.push(fileInfo);
        if (dateKey) {
          if (!filesByDate[dateKey]) filesByDate[dateKey] = [];
          filesByDate[dateKey].push(fileInfo);
        }
      } catch (_) {}
    }
  }

  // Resolve largest file per dateKey
  const dateFileMap = {};
  const selectedFiles = {};
  const availableDateKeys = Object.keys(filesByDate).sort((a, b) => b.localeCompare(a));
  const availableDates = [];

  for (const dateKey of availableDateKeys) {
    const winning = selectLargestLogFile(filesByDate[dateKey]);
    dateFileMap[dateKey] = winning;
    selectedFiles[dateKey] = winning;
    const formatted = formatDateKey(dateKey);
    if (formatted && formatted !== dateKey) {
      dateFileMap[formatted] = winning;
      selectedFiles[formatted] = winning;
    }
    availableDates.push(formatted);
  }

  return {
    availableDates: availableDates,
    availableDateKeys: availableDateKeys,
    dateFileMap: dateFileMap,
    largestFiles: dateFileMap,
    selectedFiles: selectedFiles,
    filesByDate: filesByDate,
    files: allValidFiles,
    validFilesCount: allValidFiles.length,
    validCount: allValidFiles.length,
    totalScanned: allFiles.length,
    blockedCount: guard.getBlockedFilesAudit ? guard.getBlockedFilesAudit().length : 0
  };
}

const scanLogFolder = scanDirectory;

/**
 * Active Directory Watcher Class using fs.watch with 300ms debounce.
 * Strictly passive read-only: does not modify or delete files.
 */
class LogWatcher {
  constructor(options = {}) {
    this.watchedFolder = options.watchedFolder || null;
    this.debounceMs = options.pollInterval || options.debounceMs || 300;
    this.onUpdate = options.onUpdate || null;
    this.onBlocked = options.onBlocked || null;
    this.onError = options.onError || null;
    this.securityGuard = options.securityGuard || null;
    this.skipInitialScan = Boolean(options.skipInitialScan);
    this._fsWatcher = null;
    this._debounceTimer = null;
    this._pendingFiles = new Set();
    this._trackedFiles = {};
    this._isWatching = false;
  }

  start() {
    if (this._isWatching || !this.watchedFolder || !fs.existsSync(this.watchedFolder)) return;

    try {
      const watchHandler = (eventType, filename) => {
        if (filename) this._pendingFiles.add(filename);
        if (this._debounceTimer) clearTimeout(this._debounceTimer);

        this._debounceTimer = setTimeout(() => {
          this._debounceTimer = null;
          this._handleDebouncedEvents();
        }, this.debounceMs);
      };

      const tryRecursive = process.platform === 'win32' || process.platform === 'darwin';
      try {
        this._fsWatcher = fs.watch(this.watchedFolder, { recursive: tryRecursive }, watchHandler);
      } catch (watchErr) {
        if (tryRecursive) {
          this._fsWatcher = fs.watch(this.watchedFolder, { recursive: false }, watchHandler);
        } else {
          throw watchErr;
        }
      }

      this._fsWatcher.on('error', (err) => {
        if (this.onError) this.onError(err);
      });

      this._isWatching = true;
      if (!this.skipInitialScan) {
        this.scanOnce();
      }
    } catch (err) {
      if (this.onError) this.onError(err);
    }
  }

  stop() {
    if (this._debounceTimer) {
      clearTimeout(this._debounceTimer);
      this._debounceTimer = null;
    }
    if (this._fsWatcher) {
      try { this._fsWatcher.close(); } catch (_) {}
      this._fsWatcher = null;
    }
    this._pendingFiles.clear();
    this._isWatching = false;
  }

  scanOnce() {
    if (!this.watchedFolder || !fs.existsSync(this.watchedFolder)) return null;
    const res = scanDirectory(this.watchedFolder, { securityGuard: this.securityGuard });
    this._trackedFiles = res.dateFileMap || {};
    return res;
  }

  _handleDebouncedEvents() {
    const res = this.scanOnce();
    if (this.onUpdate && res) {
      this.onUpdate({ type: 'change', scanResult: res });
    }
    this._pendingFiles.clear();
  }

  getTrackedFiles() {
    return this._trackedFiles;
  }

  getWatchedFolder() {
    return this.watchedFolder;
  }

  setWatchedFolder(newFolder) {
    this.stop();
    this.watchedFolder = newFolder;
    this.start();
  }
}

function createLogWatcher(options) {
  return new LogWatcher(options);
}

/**
 * Start watching a folder with a callback on changes.
 * Returns a controller object with close(), stop(), and the underlying instance.
 *
 * @param {string} folderPath - Path of folder to watch
 * @param {Function} [callback] - Function invoked as callback(event, filename)
 * @returns {{ close: Function, stop: Function, instance: LogWatcher }}
 */
function startWatching(folderPath, callback, options = {}) {
  const watcher = new LogWatcher({
    watchedFolder: folderPath,
    skipInitialScan: Boolean(options && options.skipInitialScan),
    debounceMs: options && options.debounceMs,
    securityGuard: options && options.securityGuard,
    onError: options && options.onError,
    onUpdate: (event) => {
      if (typeof callback === 'function') {
        callback('change', event);
      }
    }
  });
  watcher.start();
  return {
    close: () => watcher.stop(),
    stop: () => watcher.stop(),
    instance: watcher
  };
}

module.exports = {
  selectLargestLogFile,
  getLargestFile,
  extractDateKeyFromFilename,
  formatDateKey,
  scanDirectory,
  scanLogFolder,
  createLogWatcher,
  startWatching,
  LogWatcher
};
