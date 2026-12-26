'use strict';

const path = require('path');
const fs = require('fs');
const { app, BrowserWindow, ipcMain, dialog, session } = require('electron');

const cache = require('./src/core/cache');
const parser = require('./src/core/parser');
const reconciler = require('./src/core/reconciler');
const securityGuard = require('./src/core/securityGuard');
const watcher = require('./src/core/watcher');
const excelExporter = require('./src/core/excelExporter');
const titanTracker = require('./src/core/titanTracker');
const targetTracker = require('./src/core/targetTracker');

const HISTORY_CACHE_VERSION = 3;

let mainWindow = null;
let activeWatchedFolder = null;
let watcherInstance = null;
let cachedFolderScan = null; // { folderPath, scan }

function getConfigPath() {
  return path.join(app.getPath('userData'), 'config.json');
}

function getHistoryCachePath() {
  return path.join(app.getPath('userData'), 'pos_history_cache.json');
}

function getSimStatePath() {
  return path.join(app.getPath('userData'), 'sim_state.json');
}

function getFolderScan(folderPath, forceRefresh = false) {
  if (!folderPath || !fs.existsSync(folderPath)) {
    return { availableDates: [], dateFileMap: {}, largestFiles: {}, selectedFiles: {}, validFilesCount: 0 };
  }
  if (!forceRefresh && cachedFolderScan && cachedFolderScan.folderPath === folderPath && cachedFolderScan.scan) {
    return cachedFolderScan.scan;
  }
  if (typeof securityGuard.clearBlockedFilesAudit === 'function') {
    securityGuard.clearBlockedFilesAudit();
  }
  const scan = watcher.scanDirectory(folderPath);
  cachedFolderScan = { folderPath, scan };
  return scan;
}

function updateAppConfig(patch) {
  const cfgPath = getConfigPath();
  const existing = cache.loadConfig(cfgPath) || {};
  const merged = { ...existing, ...patch };
  cache.saveConfig(cfgPath, merged);
  return merged;
}

function createWindow() {
  const cfg = cache.loadConfig(getConfigPath()) || {};
  const isDark = cfg.theme === 'dark';

  mainWindow = new BrowserWindow({
    width: 1400,
    height: 900,
    minWidth: 1024,
    minHeight: 700,
    autoHideMenuBar: true,
    backgroundColor: isDark ? '#0f1115' : '#f5f6f8',
    title: 'OMI POS Log Analyzer & Shift Reconciliation',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true
    }
  });

  // Strict 100% Offline Network Enforcement
  session.defaultSession.webRequest.onBeforeRequest((details, callback) => {
    const url = details.url.toLowerCase();
    // Allow local file loading and devtools
    if (url.startsWith('file://') || url.startsWith('devtools://')) {
      return callback({ cancel: false });
    }
    // Block all outbound external requests
    return callback({ cancel: true });
  });

  mainWindow.loadFile(path.join(__dirname, 'src', 'ui', 'index.html'));

  mainWindow.on('closed', () => {
    mainWindow = null;
    if (watcherInstance) {
      watcherInstance.close();
      watcherInstance = null;
    }
  });
}

// ----------------------------------------------------
// Folder & Watcher Setup
// ----------------------------------------------------
function setupWatcher(folderPath) {
  if (watcherInstance) {
    try {
      watcherInstance.close();
    } catch (e) {
      // Ignore
    }
    watcherInstance = null;
  }

  activeWatchedFolder = folderPath;
  cachedFolderScan = null;
  updateAppConfig({ watchedFolder: folderPath });

  watcherInstance = watcher.startWatching(folderPath, (event, filename) => {
    const freshScan = getFolderScan(folderPath, true);
    const blocked = typeof securityGuard.getBlockedFilesAudit === 'function'
      ? securityGuard.getBlockedFilesAudit()
      : (securityGuard.blockedFiles || []);
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send('pos:folder-changed', {
        event,
        filename,
        watchedFolder: folderPath,
        availableDates: freshScan.availableDates || [],
        validFilesCount: freshScan.validFilesCount || 0,
        blockedFiles: blocked
      });
    }
  }, { skipInitialScan: true });
}

// ----------------------------------------------------
// Helpers
// ----------------------------------------------------
function toStandardDateKey(dStr) {
  if (!dStr) return '';
  const s = String(dStr).trim();
  const parts = s.split(/[-/]/);
  if (parts.length === 3) {
    if (parts[0].length === 4) {
      // YYYY-MM-DD -> YYYYMMDD
      return `${parts[0]}${parts[1].padStart(2, '0')}${parts[2].padStart(2, '0')}`;
    } else if (parts[2].length === 4) {
      // DD-MM-YYYY -> YYYYMMDD
      return `${parts[2]}${parts[1].padStart(2, '0')}${parts[0].padStart(2, '0')}`;
    }
  }
  const clean = s.replace(/[^0-9]/g, '');
  return clean.length === 8 ? clean : s;
}

const MONTH_SHORT_ID = {
  '01': 'Jan', '02': 'Feb', '03': 'Mar', '04': 'Apr',
  '05': 'Mei', '06': 'Jun', '07': 'Jul', '08': 'Agu',
  '09': 'Sep', '10': 'Okt', '11': 'Nov', '12': 'Des'
};

function shortPaymentName(type) {
  switch (type) {
    case 'TUNAI': return 'Tunai';
    case 'EMONEY_QRIS': return 'QRIS/E-Money';
    case 'CREDIT_CARD': return 'CC';
    case 'DEBIT_CARD': return 'DC';
    case 'KREDIT': return 'Kredit';
    case 'VOUCHER': return 'Voucher';
    case 'POINT_BELANJA': return 'Point';
    default: return type || '-';
  }
}

// ----------------------------------------------------
// IPC Handlers
// ----------------------------------------------------

ipcMain.handle('pos:get-initial-state', async () => {
  const cfg = cache.loadConfig(getConfigPath()) || {};
  let folder = (typeof cfg.watchedFolder === 'string' && cfg.watchedFolder.trim()) ? cfg.watchedFolder : null;
  const theme = cfg.theme === 'dark' ? 'dark' : 'light';
  const dailyTarget = targetTracker.normalizeDailyTarget(cfg.dailyTarget);

  // B-01: Validate persisted watchedFolder before watching (block missing/system dirs)
  if (folder) {
    const guardRes = securityGuard.validateDirectory(folder);
    if (!guardRes || guardRes.allowed === false) {
      folder = null;
      updateAppConfig({ watchedFolder: null });
    } else if (guardRes.dirPath) {
      folder = guardRes.dirPath;
    }
  }

  // Default to sample-logs or fixture dir if config doesn't exist or was invalid
  if (!folder) {
    const sampleDir = path.join(__dirname, 'sample-logs');
    const fixtureDir = path.join(__dirname, 'test', 'fixtures');
    for (const candidate of [sampleDir, fixtureDir]) {
      const guardRes = securityGuard.validateDirectory(candidate);
      if (guardRes && guardRes.allowed) {
        folder = guardRes.dirPath || candidate;
        break;
      }
    }
  }

  if (folder && fs.existsSync(folder)) {
    setupWatcher(folder);
    const scan = getFolderScan(folder, true);
    const blocked = typeof securityGuard.getBlockedFilesAudit === 'function'
      ? securityGuard.getBlockedFilesAudit()
      : (securityGuard.blockedFiles || []);

    return {
      watchedFolder: folder,
      theme,
      dailyTarget,
      availableDates: scan.availableDates || [],
      validFilesCount: scan.validFilesCount || 0,
      blockedFiles: blocked
    };
  }

  return {
    watchedFolder: null,
    theme,
    dailyTarget,
    availableDates: [],
    validFilesCount: 0,
    blockedFiles: []
  };
});

ipcMain.handle('pos:save-theme', async (event, theme) => {
  const normalized = theme === 'dark' ? 'dark' : 'light';
  updateAppConfig({ theme: normalized });
  return { success: true, theme: normalized };
});

ipcMain.handle('pos:save-target', async (event, rawTarget) => {
  const num = Number(rawTarget);
  if (!Number.isFinite(num) || num <= 0) {
    return { success: false, error: 'Target harian harus berupa angka positif' };
  }
  const normalized = Math.round(num);
  updateAppConfig({ dailyTarget: normalized });
  return { success: true, dailyTarget: normalized };
});

ipcMain.handle('pos:select-folder', async () => {
  const dialogParent = (mainWindow && !mainWindow.isDestroyed()) ? mainWindow : undefined;
  const result = await dialog.showOpenDialog(dialogParent, {
    title: 'Pilih Folder Log Struk POS (.TXT)',
    properties: ['openDirectory']
  });

  if (result.canceled || !result.filePaths || result.filePaths.length === 0) {
    return { canceled: true };
  }

  const selectedPath = result.filePaths[0];
  const guardRes = securityGuard.validateDirectory(selectedPath);
  if (!guardRes || guardRes.allowed === false) {
    return { error: (guardRes && guardRes.reason) || 'Direktori dilarang oleh Security Guard' };
  }

  const safeFolder = guardRes.dirPath || selectedPath;
  setupWatcher(safeFolder);
  const scan = getFolderScan(safeFolder, true);
  const blocked = typeof securityGuard.getBlockedFilesAudit === 'function'
    ? securityGuard.getBlockedFilesAudit()
    : (securityGuard.blockedFiles || []);

  return {
    watchedFolder: safeFolder,
    availableDates: scan.availableDates || [],
    validFilesCount: scan.validFilesCount || 0,
    blockedFiles: blocked
  };
});

ipcMain.handle('pos:load-date', async (event, dateKey) => {
  if (typeof dateKey !== 'string' || !dateKey.trim()) {
    return { error: 'Parameter tanggal tidak valid' };
  }
  if (!activeWatchedFolder || !fs.existsSync(activeWatchedFolder)) {
    return { error: 'Folder belum dipilih' };
  }

  const scan = getFolderScan(activeWatchedFolder, false);
  const normKey = toStandardDateKey(dateKey);
  const matched = (scan.dateFileMap && (scan.dateFileMap[dateKey] || scan.dateFileMap[normKey]))
    || (scan.largestFiles && (scan.largestFiles[dateKey] || scan.largestFiles[normKey]));
  if (!matched) {
    return { error: `File untuk tanggal ${dateKey} tidak ditemukan` };
  }

  const fullPath = matched.fullPath || matched.filePath || path.join(activeWatchedFolder, matched.fileName || matched);
  const parseFn = parser.parsePOSLog || parser.parseLog;
  const rawShifts = parseFn(fullPath);

  const simPath = getSimStatePath();
  const reconcileFn = reconciler.reconcileShift || reconciler.reconcile;
  const reconciledShifts = rawShifts.map(s => {
    const rec = reconcileFn(s);
    // Load persisted simulation if available (check both raw dateKey & normalized YYYYMMDD key)
    const sim = cache.getSimulationState
      ? (cache.getSimulationState(`${normKey}_${s.shift}`, simPath) || cache.getSimulationState(`${dateKey}_${s.shift}`, simPath))
      : null;
    if (sim) {
      rec.simulatedKasAktual = sim.kasAktual;
      rec.simulatedDenominations = sim.denominations;
      if (!s.isClosed) {
        rec.kasAktual = sim.kasAktual;
        rec.variance = reconciler.calculateVariance(sim.kasAktual, rec.tunai);
      }
    }
    return rec;
  });

  return {
    dateKey,
    shifts: reconciledShifts
  };
});

ipcMain.handle('pos:save-simulation', async (event, payload) => {
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
    return { success: false, error: 'Payload simulasi tidak valid' };
  }
  const { simKey, kasAktual, denominations } = payload;
  if (typeof simKey !== 'string' || !simKey.trim()) {
    return { success: false, error: 'simKey tidak valid' };
  }
  if (cache.saveSimulationState) {
    cache.saveSimulationState(simKey, { kasAktual, denominations }, getSimStatePath());
    return { success: true };
  }
  return { success: false };
});

function buildDayRecapSummary(dateKey, normKey, fullPath, parseFn, reconcileFn) {
  const rawShifts = parseFn(fullPath);

  let dayStruk = 0;
  let dayBatal = 0;
  let dayPenjBersih = 0;
  let dayPenjPulsa = 0;
  let dayDiskon = 0;
  let dayPotGWP = 0;
  let dayTunai = 0;
  let dayEmoney = 0;
  let dayDC = 0;
  let dayCC = 0;
  let dayKredit = 0;
  let dayVoucher = 0;
  let dayPointBelanja = 0;
  let dayBayar = 0;
  let dayVar = 0;
  let dayHasDiscrepancy = false;
  let dayAllVerified = rawShifts.length > 0;
  let displayDate = dateKey;

  const shiftRows = [];
  const memberCreditRows = [];
  const edcCardRows = [];
  const voucherRows = [];

  for (const s of rawShifts) {
    const rec = reconcileFn(s);
    displayDate = rec.tanggal || s.tanggal || dateKey;

    const auditSt = rec.reconciliationAudit ? rec.reconciliationAudit.status : (s.isClosed ? 'VERIFIED' : 'LIVE_OK');
    if (auditSt === 'DISCREPANCY') dayHasDiscrepancy = true;
    if (auditSt !== 'VERIFIED') dayAllVerified = false;

    dayStruk += s.receipts ? s.receipts.length : 0;
    dayBatal += rec.totStrukBatal || 0;
    dayPenjBersih += rec.penjualanBersihPOS || 0;
    dayPenjPulsa += rec.penjPulsa || 0;
    dayDiskon += rec.totalDiskon || 0;
    dayPotGWP += rec.potGWP || 0;
    dayTunai += rec.tunai || 0;
    dayEmoney += rec.emoneyQris || 0;
    dayDC += rec.debitCard || 0;
    dayCC += rec.creditCard || 0;
    dayKredit += rec.kreditAnggota || 0;
    dayVoucher += rec.voucher || 0;
    dayPointBelanja += rec.pointBelanja || 0;
    dayBayar += rec.totalPembayaranMasuk || 0;
    dayVar += rec.variance || 0;

    shiftRows.push({
      tanggal: displayDate,
      dateKey: normKey,
      shift: s.shift,
      idKasir: s.idKasir,
      namaKasir: s.namaKasir,
      status: s.isClosed ? 'CLOSED' : 'ACTIVE',
      auditStatus: auditSt,
      cashAwal: s.cashAwal || 0,
      tunai: rec.tunai || 0,
      kasAktual: rec.kasAktual,
      variance: rec.variance,
      totalStruk: s.receipts ? s.receipts.length : 0,
      totStrukBatal: rec.totStrukBatal || 0,
      emoneyQris: rec.emoneyQris || 0,
      creditCard: rec.creditCard || 0,
      debitCard: rec.debitCard || 0,
      kreditAnggota: rec.kreditAnggota || 0,
      voucher: rec.voucher || 0,
      penjualanBersihPOS: rec.penjualanBersihPOS || 0,
      penjPulsa: rec.penjPulsa || 0,
      totalDiskon: rec.totalDiskon || 0
    });

    if (s.receipts) {
      for (const r of s.receipts) {
        if (!r.payments) continue;
        for (const p of r.payments) {
          const allocAmt = p.allocatedAmount ?? p.rawAmount ?? r.finalTotal ?? 0;
          if (p.type === 'KREDIT') {
            const details = p.details || p;
            memberCreditRows.push({
              receiptNo: r.receiptNumber || r.receiptIndex,
              date: displayDate,
              shift: s.shift != null ? s.shift : '-',
              kasir: s.namaKasir || s.idKasir || '-',
              idKasir: s.idKasir || '-',
              namaKasir: s.namaKasir || '-',
              memberName: details.namaAnggota || details.memberName || '-',
              memberNo: details.noAnggota || details.memberNo || '-',
              amount: allocAmt,
              remainingLimit: details.sisaLimit ?? details.sisaKAnggota ?? 0
            });
          } else if (p.type === 'CREDIT_CARD' || p.type === 'DEBIT_CARD') {
            const details = p.details || p;
            edcCardRows.push({
              receiptNo: r.receiptNumber || r.receiptIndex,
              date: displayDate,
              shift: s.shift != null ? s.shift : '-',
              kasir: s.namaKasir || s.idKasir || '-',
              idKasir: s.idKasir || '-',
              namaKasir: s.namaKasir || '-',
              type: p.type === 'DEBIT_CARD' ? 'DC' : 'CC',
              cardNo: details.cardNumber || details.cardNo || details.maskedCardNumber || '-',
              isShortCard: Boolean(p.isShortCard || details.isShortCard),
              amount: allocAmt
            });
          } else if (p.type === 'VOUCHER') {
            const paired = r.payments
              .filter(other => other !== p)
              .map(other => `${shortPaymentName(other.type)} Rp ${(other.allocatedAmount ?? other.rawAmount ?? 0).toLocaleString('id-ID')}`)
              .join(' + ') || '100% Voucher';
            voucherRows.push({
              receiptNo: r.receiptNumber || r.receiptIndex,
              date: displayDate,
              shift: s.shift != null ? s.shift : '-',
              kasir: s.namaKasir || s.idKasir || '-',
              idKasir: s.idKasir || '-',
              namaKasir: s.namaKasir || '-',
              amount: allocAmt,
              pairedMethods: paired,
              receiptTotal: r.finalTotal ?? 0
            });
          }
        }
      }
    }
  }

  const rawTitanDay = titanTracker.extractTitanDayFromShifts(rawShifts, normKey, displayDate);
  const titanDay = {
    summary: rawTitanDay.summary,
    items: (Array.isArray(rawTitanDay.items) ? rawTitanDay.items : []).map(item => ({
      plu: item.plu,
      name: item.name,
      qtyOut: item.qtyOut,
      txCount: item.txCount,
      minPrice: item.minPrice,
      maxPrice: item.maxPrice,
      lastPrice: item.lastPrice,
      grossSales: item.grossSales,
      itemDiscount: item.itemDiscount,
      netSales: item.netSales,
      transactions: (Array.isArray(item.transactions) ? item.transactions : []).map(tx => ({
        receiptNo: tx.receiptNo,
        time: tx.time,
        shift: tx.shift,
        qty: tx.qty,
        unitPrice: tx.unitPrice,
        discount: tx.discount,
        total: tx.total
      }))
    }))
  };

  return {
    dailyRow: {
      tanggal: displayDate,
      dateKey: normKey,
      shiftCount: rawShifts.length,
      totalStruk: dayStruk,
      totStrukBatal: dayBatal,
      penjBersihPOS: dayPenjBersih,
      penjPulsa: dayPenjPulsa,
      totalDiskon: dayDiskon,
      potGWP: dayPotGWP,
      tunai: dayTunai,
      emoneyQris: dayEmoney,
      debitCard: dayDC,
      creditCard: dayCC,
      kreditAnggota: dayKredit,
      voucher: dayVoucher,
      pointBelanja: dayPointBelanja,
      totalPembayaran: dayBayar,
      totalVariance: dayVar,
      auditStatus: dayHasDiscrepancy ? 'DISCREPANCY' : (dayAllVerified ? 'VERIFIED' : 'LIVE_OK')
    },
    shiftRows,
    memberCreditRows,
    edcCardRows,
    voucherRows,
    titanDay
  };
}

function loadCachedDaySummaries(startDate, endDate) {
  const normStart = toStandardDateKey(startDate);
  const normEnd = toStandardDateKey(endDate);

  const scan = getFolderScan(activeWatchedFolder, false);
  const parseFn = parser.parsePOSLog || parser.parseLog;
  const reconcileFn = reconciler.reconcileShift || reconciler.reconcile;

  const allDates = (scan.availableDates || []).slice().sort((a, b) => toStandardDateKey(a).localeCompare(toStandardDateKey(b)));
  const availableRange = allDates.length > 0
    ? {
        minDate: toStandardDateKey(allDates[0]),
        maxDate: toStandardDateKey(allDates[allDates.length - 1]),
        availableDates: allDates
      }
    : { minDate: '', maxDate: '', availableDates: [] };

  const filteredDates = allDates.filter(d => {
    const normD = toStandardDateKey(d);
    if (normStart && normD < normStart) return false;
    if (normEnd && normD > normEnd) return false;
    return true;
  });

  // Incremental History Cache (pos_history_cache.json) v3 for instant 500-1000+ file recap & TITAN tracking
  const cachePath = getHistoryCachePath();
  let cacheStore = cache.loadCache ? cache.loadCache(cachePath) : { cacheVersion: HISTORY_CACHE_VERSION, lastScannedFolder: activeWatchedFolder, entries: {} };
  if (!cacheStore || cacheStore.cacheVersion !== HISTORY_CACHE_VERSION || cacheStore.lastScannedFolder !== activeWatchedFolder) {
    cacheStore = {
      version: '1.0.0',
      cacheVersion: HISTORY_CACHE_VERSION,
      lastScannedFolder: activeWatchedFolder,
      entries: {}
    };
  }

  let cacheDirty = false;
  let cacheHits = 0;
  let cacheMisses = 0;
  let skippedFiles = 0;

  const dailyRecap = [];
  const shiftRecap = [];
  const memberCreditAudit = [];
  const edcCardAudit = [];
  const voucherAudit = [];
  const titanDays = [];

  for (const dateKey of filteredDates) {
    const normKey = toStandardDateKey(dateKey);
    const matched = (scan.dateFileMap && (scan.dateFileMap[dateKey] || scan.dateFileMap[normKey]))
      || (scan.largestFiles && (scan.largestFiles[dateKey] || scan.largestFiles[normKey]))
      || scan.selectedFiles?.[dateKey] || scan.selectedFiles?.[normKey];
    if (!matched) continue;
    const fullPath = matched.fullPath || matched.filePath || path.join(activeWatchedFolder, matched.fileName || matched);

    let stat;
    try {
      stat = fs.statSync(fullPath);
    } catch (_) {
      skippedFiles++;
      continue;
    }

    let summary = null;
    const cachedEntry = cache.getCachedDay ? cache.getCachedDay(cacheStore, normKey) : null;
    if (
      cachedEntry
      && cachedEntry.cacheVersion === HISTORY_CACHE_VERSION
      && cachedEntry.filePath === fullPath
      && cachedEntry.daySummary
      && cachedEntry.daySummary.titanDay
      && cache.isCacheValid(cachedEntry, stat)
    ) {
      summary = cachedEntry.daySummary;
      cacheHits++;
    } else {
      try {
        summary = buildDayRecapSummary(dateKey, normKey, fullPath, parseFn, reconcileFn);
        cacheMisses++;
        if (cache.updateCacheEntry) {
          cache.updateCacheEntry(cacheStore, normKey, {
            cacheVersion: HISTORY_CACHE_VERSION,
            filePath: fullPath,
            fileSize: stat.size,
            mtimeMs: stat.mtimeMs,
            daySummary: summary
          });
          cacheDirty = true;
        }
      } catch (_) {
        // Resilient per-file handling if POS is writing/locking a file (EBUSY) or file is malformed
        skippedFiles++;
        continue;
      }
    }

    if (summary && summary.dailyRow) {
      dailyRecap.push(summary.dailyRow);
      if (Array.isArray(summary.shiftRows)) shiftRecap.push(...summary.shiftRows);
      if (Array.isArray(summary.memberCreditRows)) memberCreditAudit.push(...summary.memberCreditRows);
      if (Array.isArray(summary.edcCardRows)) edcCardAudit.push(...summary.edcCardRows);
      if (Array.isArray(summary.voucherRows)) voucherAudit.push(...summary.voucherRows);
      if (summary.titanDay && summary.titanDay.summary) titanDays.push(summary.titanDay);
    }
  }

  if (cacheDirty && cache.saveCache) {
    try {
      cache.saveCache(cachePath, cacheStore);
    } catch (_) {
      // Non-fatal: cache write failure never blocks recap output
    }
  }

  return {
    scan,
    dailyRecap,
    shiftRecap,
    memberCreditAudit,
    edcCardAudit,
    voucherAudit,
    titanDays,
    meta: {
      totalDays: dailyRecap.length,
      cacheHits,
      cacheMisses,
      skippedFiles,
      availableRange
    }
  };
}

ipcMain.handle('pos:get-period-recap', async (event, payload = {}) => {
  if (payload !== undefined && payload !== null && (typeof payload !== 'object' || Array.isArray(payload))) {
    return {
      error: 'Parameter filter tidak valid',
      daily: [],
      shifts: [],
      periodic: { weekly: [], monthly: [], yearly: [] },
      audit: { memberCredit: [], edcCards: [], vouchers: [] }
    };
  }
  const { startDate, endDate } = payload || {};

  if (!activeWatchedFolder || !fs.existsSync(activeWatchedFolder)) {
    return { error: 'Folder belum dipilih' };
  }

  const normStart = toStandardDateKey(startDate);
  const normEnd = toStandardDateKey(endDate);

  // Defense-in-depth reversed date range guard
  if (normStart && normEnd && normStart > normEnd) {
    return {
      error: 'REVERSED_DATE_RANGE',
      message: 'Tanggal mulai tidak boleh lebih besar daripada tanggal sampai.',
      startDate: startDate || '',
      endDate: endDate || '',
      daily: [],
      shifts: [],
      periodic: { weekly: [], monthly: [], yearly: [] },
      audit: { memberCredit: [], edcCards: [], vouchers: [] }
    };
  }

  const {
    dailyRecap,
    shiftRecap,
    memberCreditAudit,
    edcCardAudit,
    voucherAudit,
    meta
  } = loadCachedDaySummaries(startDate, endDate);

  const cfg = cache.loadConfig(getConfigPath()) || {};
  const dailyTarget = targetTracker.normalizeDailyTarget(
    payload && payload.dailyTarget != null ? payload.dailyTarget : cfg.dailyTarget
  );

  // Periodic aggregations: Weekly (Senin-Minggu), Monthly, and Yearly (single source of truth for Chart & Excel)
  const weeklyMap = {};
  const monthlyMap = {};
  const yearlyMap = {};

  for (const d of dailyRecap) {
    const sDate = toStandardDateKey(d.dateKey || d.tanggal);
    const weekInfo = targetTracker.getCalendarWeekInMonth(sDate);
    const y = String(weekInfo.year);
    const m = String(weekInfo.month).padStart(2, '0');
    const monthName = MONTH_SHORT_ID[m] || m;
    const daysInMonth = targetTracker.getDaysInMonth(weekInfo.year, weekInfo.month);

    const weekSort = weekInfo.sortKey;
    const weekLabel = weekInfo.label;
    const monthSort = `${y}-${m}`;
    const monthLabel = `${monthName} ${y}`;
    const yearSort = y;
    const yearLabel = `Tahun ${y}`;

    const accumulate = (map, sortKey, label, extraMeta = {}) => {
      if (!map[sortKey]) {
        map[sortKey] = {
          sortKey,
          period: label,
          days: 0,
          activeNetDays: 0,
          daysReached: 0,
          totalStruk: 0,
          penjBersihPOS: 0,
          penjPulsa: 0,
          totalDiskon: 0,
          totalPenjualan: 0,
          tunai: 0,
          emoneyQris: 0,
          edc: 0,
          kreditAnggota: 0,
          voucher: 0,
          totalVariance: 0,
          ...extraMeta
        };
      }
      const bucket = map[sortKey];
      const net = d.penjBersihPOS || 0;
      bucket.days += 1;
      if (net > 0) {
        bucket.activeNetDays += 1;
        if (net >= dailyTarget) bucket.daysReached += 1;
      }
      bucket.totalStruk += d.totalStruk || 0;
      bucket.penjBersihPOS += net;
      bucket.penjPulsa += d.penjPulsa || 0;
      bucket.totalDiskon += d.totalDiskon || 0;
      bucket.totalPenjualan += d.totalPembayaran || 0;
      bucket.tunai += d.tunai || 0;
      bucket.emoneyQris += d.emoneyQris || 0;
      bucket.edc += (d.debitCard || 0) + (d.creditCard || 0);
      bucket.kreditAnggota += d.kreditAnggota || 0;
      bucket.voucher += d.voucher || 0;
      bucket.totalVariance += d.totalVariance || 0;
    };

    accumulate(weeklyMap, weekSort, weekLabel, { shortLabel: weekInfo.shortLabel });
    accumulate(monthlyMap, monthSort, monthLabel, {
      year: weekInfo.year,
      month: weekInfo.month,
      daysInMonth,
      sheetName: targetTracker.formatMonthSheetName(weekInfo.year, weekInfo.month)
    });
    accumulate(yearlyMap, yearSort, yearLabel);
  }

  const finalizeBuckets = (map, type) => Object.values(map)
    .sort((a, b) => a.sortKey.localeCompare(b.sortKey))
    .map(item => {
      const denom = (item.totalPenjualan + item.voucher) > 0 ? (item.totalPenjualan + item.voucher) : 0;
      const pct = (v) => denom > 0 ? Math.round((v / denom) * 1000) / 10 : 0;
      const activeDays = item.activeNetDays || item.days || 0;
      const spdActual = activeDays > 0 ? Math.round(item.penjBersihPOS / activeDays) : 0;
      const spdDiff = activeDays > 0 ? (spdActual - dailyTarget) : 0;
      const spdPct = (activeDays > 0 && dailyTarget > 0) ? Math.round((spdActual / dailyTarget) * 1000) / 10 : 0;
      const periodTarget = type === 'monthly' && item.daysInMonth
        ? dailyTarget * item.daysInMonth
        : dailyTarget * activeDays;
      const periodTargetDiff = item.penjBersihPOS - periodTarget;
      const periodTargetPct = periodTarget > 0 ? Math.round((item.penjBersihPOS / periodTarget) * 1000) / 10 : 0;
      return {
        ...item,
        dailyTarget,
        spdActual,
        spdDiff,
        spdPct,
        periodTarget,
        periodTargetDiff,
        periodTargetPct,
        tunaiPct: pct(item.tunai),
        emoneyPct: pct(item.emoneyQris),
        edcPct: pct(item.edc),
        kreditPct: pct(item.kreditAnggota),
        voucherPct: pct(item.voucher)
      };
    });

  const periodic = {
    weekly: finalizeBuckets(weeklyMap, 'weekly'),
    monthly: finalizeBuckets(monthlyMap, 'monthly'),
    yearly: finalizeBuckets(yearlyMap, 'yearly')
  };

  const targetPerformance = targetTracker.computePeriodTargetPerformance(dailyRecap, dailyTarget);

  return {
    startDate: startDate || '',
    endDate: endDate || '',
    dailyTarget,
    targetPerformance,
    daily: dailyRecap,
    shifts: shiftRecap,
    periodic,
    audit: {
      memberCredit: memberCreditAudit,
      edcCards: edcCardAudit,
      vouchers: voucherAudit
    },
    meta
  };
});

function buildSuggestedExcelFilename(recapData, prefix = 'Laporan_Sales_OMI') {
  const s = toStandardDateKey(recapData?.startDate);
  const e = toStandardDateKey(recapData?.endDate);

  if (prefix === 'Laporan_Sales_OMI') {
    const monthlyList = Array.isArray(recapData?.targetPerformance?.months)
      ? recapData.targetPerformance.months
      : [];
    if (monthlyList.length === 1 && (!s || !e || s.substring(0, 6) === e.substring(0, 6))) {
      return `${prefix}_${monthlyList[0].sheetName}.xlsx`;
    }
  }

  if (s && e) {
    return s === e ? `${prefix}_${s}.xlsx` : `${prefix}_${s}_sd_${e}.xlsx`;
  }
  if (Array.isArray(recapData?.daily) && recapData.daily.length > 0) {
    const first = toStandardDateKey(recapData.daily[0].dateKey || recapData.daily[0].tanggal);
    const last = toStandardDateKey(recapData.daily[recapData.daily.length - 1].dateKey || recapData.daily[recapData.daily.length - 1].tanggal);
    if (first && last) {
      return first === last ? `${prefix}_${first}.xlsx` : `${prefix}_${first}_sd_${last}.xlsx`;
    }
  }
  const now = new Date();
  const stamp = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}${String(now.getDate()).padStart(2, '0')}`;
  return `${prefix}_${stamp}.xlsx`;
}

ipcMain.handle('pos:export-excel', async (event, recapData) => {
  if (!recapData || typeof recapData !== 'object' || Array.isArray(recapData)) {
    return { error: 'Data rekap tidak valid untuk ekspor Excel' };
  }
  const cfg = cache.loadConfig(getConfigPath()) || {};
  const payload = {
    ...recapData,
    dailyTarget: targetTracker.normalizeDailyTarget(
      recapData.dailyTarget != null ? recapData.dailyTarget : cfg.dailyTarget
    )
  };
  const defaultFilename = buildSuggestedExcelFilename(payload, 'Laporan_Sales_OMI');
  const dialogParent = (mainWindow && !mainWindow.isDestroyed()) ? mainWindow : undefined;
  const result = await dialog.showSaveDialog(dialogParent, {
    title: 'Simpan Laporan Sales Bulanan & Rekap POS Excel (.xlsx)',
    defaultPath: defaultFilename,
    filters: [{ name: 'Excel Workbook', extensions: ['xlsx'] }]
  });

  if (result.canceled || !result.filePath) {
    return { canceled: true };
  }

  try {
    await excelExporter.exportExcel(payload, result.filePath);
    return { success: true, filePath: result.filePath };
  } catch (err) {
    return { error: err.message };
  }
});

// ----------------------------------------------------
// TITAN / TTN (PLU 74*) Outgoing Goods IPC Handlers
// ----------------------------------------------------

ipcMain.handle('pos:get-titan-recap', async (event, payload = {}) => {
  if (payload !== undefined && payload !== null && (typeof payload !== 'object' || Array.isArray(payload))) {
    return {
      error: 'Parameter filter tidak valid',
      totals: null,
      skus: [],
      daily: [],
      periodic: { weekly: [], monthly: [], quarterly: [], semiannual: [], yearly: [] }
    };
  }
  const { startDate, endDate } = payload || {};

  if (!activeWatchedFolder || !fs.existsSync(activeWatchedFolder)) {
    return { error: 'Folder belum dipilih' };
  }

  const normStart = toStandardDateKey(startDate);
  const normEnd = toStandardDateKey(endDate);

  if (normStart && normEnd && normStart > normEnd) {
    return {
      error: 'REVERSED_DATE_RANGE',
      message: 'Tanggal mulai tidak boleh lebih besar daripada tanggal sampai.',
      startDate: startDate || '',
      endDate: endDate || '',
      totals: null,
      skus: [],
      daily: [],
      periodic: { weekly: [], monthly: [], quarterly: [], semiannual: [], yearly: [] }
    };
  }

  const { titanDays, meta } = loadCachedDaySummaries(startDate, endDate);
  const aggregated = titanTracker.aggregateTitanRecap(titanDays, { startDate, endDate });
  return {
    ...aggregated,
    meta
  };
});

ipcMain.handle('pos:export-titan-excel', async (event, titanRecapData) => {
  if (!titanRecapData || typeof titanRecapData !== 'object' || Array.isArray(titanRecapData)) {
    return { error: 'Data rekap TITAN tidak valid untuk ekspor Excel' };
  }
  const defaultFilename = buildSuggestedExcelFilename(titanRecapData, 'Rekap_TITAN');
  const dialogParent = (mainWindow && !mainWindow.isDestroyed()) ? mainWindow : undefined;
  const result = await dialog.showSaveDialog(dialogParent, {
    title: 'Simpan Laporan Rekap Barang TITAN Excel (.xlsx)',
    defaultPath: defaultFilename,
    filters: [{ name: 'Excel Workbook', extensions: ['xlsx'] }]
  });

  if (result.canceled || !result.filePath) {
    return { canceled: true };
  }

  try {
    await excelExporter.exportTitanExcel(titanRecapData, result.filePath);
    return { success: true, filePath: result.filePath };
  } catch (err) {
    return { error: err.message };
  }
});

ipcMain.handle('pos:get-titan-sku-receipts', async (event, payload = {}) => {
  if (payload !== undefined && payload !== null && (typeof payload !== 'object' || Array.isArray(payload))) {
    return { error: 'Parameter permintaan tidak valid', receipts: [], totalReceipts: 0 };
  }
  const { plu = '', name = '', startDate = '', endDate = '' } = payload || {};

  if (!activeWatchedFolder || !fs.existsSync(activeWatchedFolder)) {
    return { error: 'Folder belum dipilih', receipts: [], totalReceipts: 0 };
  }

  const normStart = toStandardDateKey(startDate);
  const normEnd = toStandardDateKey(endDate);
  if (normStart && normEnd && normStart > normEnd) {
    return {
      error: 'REVERSED_DATE_RANGE',
      message: 'Tanggal mulai tidak boleh lebih besar daripada tanggal sampai.',
      plu: String(plu || '').trim(),
      name: String(name || '').trim(),
      receipts: [],
      totalReceipts: 0
    };
  }

  const cleanPlu = String(plu || '').trim();
  const cleanName = String(name || '').trim();
  const targetKey = cleanPlu || cleanName.toUpperCase();
  if (!targetKey) {
    return { error: 'PLU atau nama barang TITAN wajib diisi', plu: cleanPlu, name: cleanName, receipts: [], totalReceipts: 0 };
  }

  const { scan, titanDays } = loadCachedDaySummaries(startDate, endDate);
  const parseFn = parser.parsePOSLog || parser.parseLog;
  const matchingDays = titanDays.filter(day =>
    Array.isArray(day.items) && day.items.some(it => {
      const k = String(it.plu || '').trim() || String(it.name || '').trim().toUpperCase();
      return k === targetKey;
    })
  );

  const receipts = [];
  for (const day of matchingDays) {
    const dk = toStandardDateKey(day.summary?.dateKey || day.summary?.tanggal || '');
    const formatted = dk.length === 8 ? `${dk.substring(0, 4)}-${dk.substring(4, 6)}-${dk.substring(6, 8)}` : dk;
    const matched = (scan.dateFileMap && (scan.dateFileMap[dk] || scan.dateFileMap[formatted]))
      || (scan.largestFiles && (scan.largestFiles[dk] || scan.largestFiles[formatted]))
      || scan.selectedFiles?.[dk] || scan.selectedFiles?.[formatted];
    if (!matched) continue;

    const fullPath = matched.fullPath || matched.filePath || path.join(activeWatchedFolder, matched.fileName || matched);
    let rawShifts = [];
    try {
      rawShifts = parseFn(fullPath);
    } catch (_) {
      continue;
    }

    for (let sIdx = 0; sIdx < rawShifts.length; sIdx++) {
      const s = rawShifts[sIdx];
      if (!s || typeof s !== 'object') continue;
      const shiftNo = s.shift != null ? s.shift : (sIdx + 1);
      const tanggal = s.tanggal || day.summary?.tanggal || '';
      const shiftReceipts = Array.isArray(s.receipts) ? s.receipts : [];

      for (let rIdx = 0; rIdx < shiftReceipts.length; rIdx++) {
        const r = shiftReceipts[rIdx];
        if (!r || typeof r !== 'object') continue;
        const rItems = Array.isArray(r.items) ? r.items : [];

        let matchedCount = 0;
        let qtySum = 0;
        let discSum = 0;
        let itemTotalSum = 0;
        let unitPrice = 0;

        for (const item of rItems) {
          if (!item || typeof item !== 'object') continue;
          const itemKey = String(item.plu || '').trim() || String(item.name || '').trim().toUpperCase();
          if (itemKey !== targetKey) continue;

          matchedCount += 1;
          const q = Number(item.qty) || 0;
          const up = Number(item.unitPrice) || 0;
          const gross = item.total != null ? (Number(item.total) || 0) : Math.round(q * up);
          const disc = Math.abs(Number(item.discount) || 0);
          qtySum += q;
          discSum += disc;
          itemTotalSum += (gross - disc);
          if (unitPrice === 0 && up > 0) unitPrice = up;
        }

        if (matchedCount > 0) {
          receipts.push({
            dateKey: dk,
            tanggal,
            shift: shiftNo,
            receiptNumber: r.receiptNumber != null ? r.receiptNumber : (r.receiptIndex != null ? r.receiptIndex : (rIdx + 1)),
            receiptIndex: r.receiptIndex != null ? r.receiptIndex : (rIdx + 1),
            time: r.time || '',
            qty: titanTracker.roundQty(qtySum),
            unitPrice,
            discount: discSum,
            itemTotal: itemTotalSum,
            finalTotal: r.finalTotal != null ? r.finalTotal : (r.totalBelanja || 0),
            totalBelanja: r.totalBelanja != null ? r.totalBelanja : (r.finalTotal || 0),
            potProduk: r.potProduk || 0,
            potGWP: r.potGWP || 0,
            discTotStruk: r.discTotStruk || 0,
            kembali: r.kembali || 0,
            payments: Array.isArray(r.payments) ? r.payments : [],
            notes: Array.isArray(r.notes) ? r.notes : [],
            audit: r.audit || null,
            rawLines: Array.isArray(r.rawLines) ? r.rawLines : []
          });
        }
      }
    }
  }

  return {
    plu: cleanPlu,
    name: cleanName,
    receipts,
    totalReceipts: receipts.length
  };
});

// App Lifecycle
app.whenReady().then(createWindow);

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});

app.on('activate', () => {
  if (BrowserWindow.getAllWindows().length === 0) {
    createWindow();
  }
});
