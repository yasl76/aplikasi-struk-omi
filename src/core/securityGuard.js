/**
 * src/core/securityGuard.js
 * OMI POS Log Analyzer - Security Guard Module
 * 
 * Responsibilities:
 * 1. Strict regex filename filtering: ^[0-9]{2}-[0-9]{8}.*\.TXT$ (case-insensitive)
 * 2. Operating System & System Directory Guard (rejects Windows, Program Files, System32, Temp, etc.)
 * 3. Path traversal guard (blocks navigation outside watchedFolder)
 * 4. Content structural validation: reads first 2KB chunk, verifies '============ INISIALISASI =============='
 * 5. Blocked files audit log collection and retrieval
 * 6. Safe, non-blocking passive read-only execution (zero disk mutation, zero unhandled exceptions)
 */

const fs = require('fs');
const path = require('path');

// Regex strictly requiring 2-digit station code (01-99), hyphen, 8-digit date, optional suffix, and .TXT extension
const POS_FILENAME_REGEX = /^[0-9]{2}-[0-9]{8}(?:[^0-9\\/:*?"<>|][^\\/:*?"<>|]*)?\.TXT$/i;

// Forbidden OS and System Directory patterns
const FORBIDDEN_DIR_PATTERNS = [
  /^[a-zA-Z]:[/\\]windows([/\\].*)?$/i,
  /^[a-zA-Z]:[/\\]program files([/\\].*)?$/i,
  /^[a-zA-Z]:[/\\]program files \(x86\)([/\\].*)?$/i,
  /^[a-zA-Z]:[/\\]programdata([/\\].*)?$/i,
  /[/\\]system32([/\\].*)?$/i,
  /[/\\]syswow64([/\\].*)?$/i,
  /[/\\]appdata[/\\]local[/\\]temp([/\\].*)?$/i,
  /^[a-zA-Z]:[/\\]\$recycle\.bin/i,
  /^[a-zA-Z]:[/\\]system volume information/i,
  /^[a-zA-Z]:[/\\]recovery/i,
  /^[a-zA-Z]:[/\\]boot/i,
  /^\/(etc|usr|bin|sbin|var|sys|proc|dev|root)([/\\]|$)/i
];

const INITIALIZATION_HEADER = '============ INISIALISASI ==============';

// In-memory blocked files audit trail
let blockedFilesAuditLog = [];

/**
 * Validates a filename against the POS pattern.
 * Supports station numbers 01 to 99 and dates YYYYMMDD.
 * @param {string} filename 
 * @returns {boolean}
 */
function isValidLogFilename(filename) {
  if (!filename || typeof filename !== 'string') return false;
  const base = path.basename(filename);
  return POS_FILENAME_REGEX.test(base);
}

/**
 * Validates text or buffer content for the presence of the POS INISIALISASI header.
 * @param {string|Buffer} content 
 * @returns {boolean}
 */
function validateContent(content) {
  if (!content) return false;
  const str = Buffer.isBuffer(content) ? content.toString('latin1') : String(content);
  return str.includes(INITIALIZATION_HEADER);
}

/**
 * Checks if a path is located in a prohibited system directory or attempts path traversal.
 * @param {string} filePath 
 * @param {string} [watchedFolder] 
 * @returns {{ isBlocked: boolean, reason?: string }}
 */
function checkSystemAndTraversalSecurity(filePath, watchedFolder) {
  if (!filePath || typeof filePath !== 'string') {
    return { isBlocked: true, reason: 'Invalid file path argument' };
  }

  const normalized = path.normalize(filePath);
  const resolved = path.resolve(filePath);
  const posixNormalized = normalized.replace(/\\/g, '/');

  // Check forbidden system directories
  for (const pattern of FORBIDDEN_DIR_PATTERNS) {
    if (pattern.test(normalized) || pattern.test(resolved) || pattern.test(filePath) || pattern.test(posixNormalized)) {
      return { isBlocked: true, reason: 'System directory access prohibited' };
    }
  }

  // Check watched folder confinement if watchedFolder is provided
  if (watchedFolder && typeof watchedFolder === 'string') {
    const resolvedWatched = path.resolve(watchedFolder);
    const rel = path.relative(resolvedWatched, resolved);
    if (rel === '..' || rel.startsWith('..' + path.sep) || rel.startsWith('../') || path.isAbsolute(rel)) {
      return { isBlocked: true, reason: 'Path traversal detected: file resides outside watched directory' };
    }
  }

  return { isBlocked: false };
}

/**
 * Appends a blocked file to the audit log.
 * @param {string} filename 
 * @param {string} filePath 
 * @param {number} fileSize 
 * @param {string} reason 
 * @returns {object} The created audit record
 */
function recordBlockedFile(filename, filePath, fileSize, reason) {
  const record = {
    filename: filename || (filePath ? path.basename(filePath) : 'unknown'),
    filePath: filePath || '',
    fileSize: typeof fileSize === 'number' ? fileSize : 0,
    reason: reason || 'Blocked by security guard',
    timestamp: new Date().toISOString()
  };

  // Deduplicate by normalized filePath (or filename + reason if path absent) so repeated folder scans never leak memory
  const normTarget = record.filePath ? path.resolve(record.filePath).toLowerCase() : '';
  const existingIdx = blockedFilesAuditLog.findIndex(item => {
    if (normTarget && item.filePath) {
      return path.resolve(item.filePath).toLowerCase() === normTarget;
    }
    return !normTarget && item.filename === record.filename && item.reason === record.reason;
  });

  if (existingIdx >= 0) {
    blockedFilesAuditLog[existingIdx] = record;
  } else {
    blockedFilesAuditLog.push(record);
  }
  return record;
}

/**
 * Helper to record a blocked file audit entry from external callers.
 * @param {string} filePath 
 * @param {string} reason 
 * @param {number} [fileSize] 
 * @returns {object}
 */
function logBlockedFile(filePath, reason, fileSize = 0) {
  const filename = filePath ? path.basename(filePath) : 'unknown';
  return recordBlockedFile(filename, filePath, fileSize, reason);
}

/**
 * Core validation function for incoming log files.
 * Validates path security, filename regex, and content header (if file exists).
 * Automatically logs blocked files to the audit array.
 * 
 * @param {string} filePath 
 * @param {string} [watchedFolder] 
 * @returns {{ allowed: boolean, reason?: string, filePath: string, filename: string }}
 */
function validateLogFile(filePath, watchedFolder) {
  if (!filePath || typeof filePath !== 'string') {
    const reason = 'Invalid file path argument';
    recordBlockedFile('unknown', '', 0, reason);
    return { allowed: false, reason, filePath: '', filename: '' };
  }

  const filename = path.basename(filePath);
  const resolvedPath = path.resolve(filePath);

  // 1. Path traversal & system directory check
  const secCheck = checkSystemAndTraversalSecurity(filePath, watchedFolder);
  if (secCheck.isBlocked) {
    recordBlockedFile(filename, resolvedPath, 0, secCheck.reason);
    return {
      allowed: false,
      reason: secCheck.reason,
      filePath: resolvedPath,
      filename
    };
  }

  // 2. Filename format check
  if (!isValidLogFilename(filename)) {
    const reason = 'Invalid filename format: must match ^[0-9]{2}-[0-9]{8}.*\\.TXT$';
    recordBlockedFile(filename, resolvedPath, 0, reason);
    return {
      allowed: false,
      reason,
      filePath: resolvedPath,
      filename
    };
  }

  // 3. Content structural verification (if file exists on disk)
  try {
    if (fs.existsSync(resolvedPath)) {
      const stat = fs.statSync(resolvedPath);
      if (stat.isDirectory()) {
        const reason = 'Path is a directory, not a receipt log file';
        recordBlockedFile(filename, resolvedPath, 0, reason);
        return { allowed: false, reason, filePath: resolvedPath, filename };
      }

      if (stat.size === 0) {
        const reason = 'File is empty (0 bytes)';
        recordBlockedFile(filename, resolvedPath, 0, reason);
        return { allowed: false, reason, filePath: resolvedPath, filename };
      }

      // Read first 2KB chunk with read-only flag
      let fd = null;
      let headerChunk = '';
      try {
        fd = fs.openSync(resolvedPath, 'r');
        const readLen = Math.min(stat.size, 2048);
        const buffer = Buffer.alloc(readLen);
        const bytesRead = fs.readSync(fd, buffer, 0, readLen, 0);
        headerChunk = buffer.subarray(0, bytesRead).toString('latin1');
      } finally {
        if (fd !== null) {
          try { fs.closeSync(fd); } catch (_) {}
        }
      }

      if (!validateContent(headerChunk)) {
        const reason = 'Missing POS initialization block (Header INISIALISASI tidak ditemukan)';
        recordBlockedFile(filename, resolvedPath, stat.size, reason);
        return { allowed: false, reason, filePath: resolvedPath, filename };
      }
    }
  } catch (err) {
    const reason = `File read error: ${err.message}`;
    recordBlockedFile(filename, resolvedPath, 0, reason);
    return {
      allowed: false,
      reason,
      filePath: resolvedPath,
      filename
    };
  }

  // All checks passed
  return {
    allowed: true,
    filePath: resolvedPath,
    filename
  };
}

/**
 * Validates a directory path before watching/scanning.
 * Blocks system directories and non-directory/missing paths.
 *
 * @param {string} dirPath
 * @returns {{ allowed: boolean, reason?: string, dirPath: string }}
 */
function validateDirectory(dirPath) {
  if (!dirPath || typeof dirPath !== 'string' || !dirPath.trim()) {
    return { allowed: false, reason: 'Path direktori tidak valid', dirPath: '' };
  }

  const resolvedPath = path.resolve(dirPath);
  const secCheck = checkSystemAndTraversalSecurity(resolvedPath);
  if (secCheck.isBlocked) {
    return {
      allowed: false,
      reason: secCheck.reason,
      dirPath: resolvedPath
    };
  }

  try {
    if (!fs.existsSync(resolvedPath)) {
      return {
        allowed: false,
        reason: 'Direktori tidak ditemukan',
        dirPath: resolvedPath
      };
    }
    const stat = fs.statSync(resolvedPath);
    if (!stat.isDirectory()) {
      return {
        allowed: false,
        reason: 'Path bukan merupakan direktori',
        dirPath: resolvedPath
      };
    }
  } catch (err) {
    return {
      allowed: false,
      reason: `Gagal memeriksa direktori: ${err.message}`,
      dirPath: resolvedPath
    };
  }

  return {
    allowed: true,
    dirPath: resolvedPath
  };
}

/**
 * Returns a copy of the blocked files audit log.
 * @returns {Array<{ filename: string, filePath: string, fileSize: number, reason: string, timestamp: string }>}
 */
function getBlockedFilesAudit() {
  return [...blockedFilesAuditLog];
}

/**
 * Clears the blocked files audit log.
 */
function clearBlockedFilesAudit() {
  blockedFilesAuditLog.length = 0;
}

module.exports = {
  isValidLogFilename,
  validateContent,
  validateLogContent: validateContent,
  validateLogFile,
  validateFile: validateLogFile,
  validateDirectory,
  getBlockedFilesAudit,
  clearBlockedFilesAudit,
  logBlockedFile,
  get blockedFiles() {
    return [...blockedFilesAuditLog];
  }
};
