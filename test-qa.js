/**
 * test-qa.js - Standalone E2E Automated Test Suite
 * Project: OMI POS Log Analyzer & Shift Reconciliation Desktop App
 * Specifications: PROJECT.md & TEST_INFRA.md
 * 
 * Execution: node test-qa.js
 */

const fs = require('fs');
const path = require('path');
const assert = require('assert');
const os = require('os');
const xlsx = require('xlsx');

// ============================================================================
// 1. Dynamic Module Loader with Graceful MODULE_NOT_FOUND Handling
// ============================================================================

const moduleCache = {};

function safeRequire(relativeModulePath) {
  const fullPath = path.resolve(__dirname, relativeModulePath);
  if (!fs.existsSync(fullPath)) {
    const err = new Error(`Module not implemented yet: ${relativeModulePath}`);
    err.code = 'MODULE_NOT_FOUND';
    err.isNotImplemented = true;
    throw err;
  }
  if (!moduleCache[fullPath]) {
    try {
      moduleCache[fullPath] = require(fullPath);
    } catch (e) {
      if (e.code === 'MODULE_NOT_FOUND' && e.message.includes(relativeModulePath)) {
        e.isNotImplemented = true;
      }
      throw e;
    }
  }
  return moduleCache[fullPath];
}

// ============================================================================
// 2. Authoritative Sample Log Path Resolver (Strict Local Fixtures Only)
// ============================================================================

function getSampleLogPath(logNum) {
  const localPaths = [
    path.join(__dirname, 'test', 'fixtures', 'valid_pos', '02-20261109-10.TXT'),
    path.join(__dirname, 'test', 'fixtures', 'valid_pos', '02-20261110-3.TXT')
  ];
  const idx = logNum - 1;
  if (localPaths[idx] && fs.existsSync(localPaths[idx])) {
    return localPaths[idx];
  }
  return null;
}

// Helper to extract first receipt without inline fallback closures
function extractFirstReceipt(parser, receiptSnippet) {
  const parseLog = parser.parsePOSLog || parser.parseLog;
  const parseReceipt = parser.parseReceipt;
  assert.ok(typeof parseReceipt === 'function' || typeof parseLog === 'function', 'parser.js must export parseReceipt, parsePOSLog, or parseLog');
  if (typeof parseReceipt === 'function') {
    return parseReceipt(receiptSnippet);
  }
  const shiftHeader = "============ INISIALISASI ==============\nStation : 02       Tanggal : 09-11-2026 \nShift   : 1        Jam     :   07:02:19 \n------------ INISIALISASI --------------\nID Kasir   : K01\nNama Kasir : KASIR DEMO 1\nCash Awal  : Rp. 228.000\n============ INISIALISASI ==============\n";
  const res = parseLog(shiftHeader + receiptSnippet);
  const shift = Array.isArray(res) ? res[0] : res;
  assert.ok(shift && Array.isArray(shift.receipts) && shift.receipts.length > 0, 'Shift must contain at least 1 parsed receipt');
  return shift.receipts[0];
}

// ============================================================================
// 3. Lightweight Custom Test Runner Engine
// ============================================================================

class TestRunner {
  constructor() {
    this.tests = [];
    this.results = [];
  }

  register(tier, id, description, fn) {
    this.tests.push({ tier, id, description, fn });
  }

  cleanGeneratedReports() {
    const reportsDir = path.join(__dirname, 'test', 'fixtures', 'generated_reports');
    if (fs.existsSync(reportsDir)) {
      try {
        const files = fs.readdirSync(reportsDir);
        for (const f of files) {
          if (f.endsWith('.xlsx')) {
            try { fs.unlinkSync(path.join(reportsDir, f)); } catch (_) {}
          }
        }
      } catch (_) {}
    }
  }

  async run() {
    this.cleanGeneratedReports();

    console.log('='.repeat(80));
    console.log('   OMI POS Log Analyzer & Shift Reconciliation - Standalone E2E Test Suite   ');
    console.log('='.repeat(80));

    let currentTier = '';
    const startTime = Date.now();

    for (const test of this.tests) {
      if (test.tier !== currentTier) {
        currentTier = test.tier;
        console.log(`\n--- ${currentTier} ---`);
      }

      const testStart = Date.now();
      try {
        await test.fn();
        const duration = Date.now() - testStart;
        this.results.push({ ...test, passed: true, duration });
        console.log(`[PASS] ${test.id}: ${test.description} (${duration}ms)`);
      } catch (err) {
        const duration = Date.now() - testStart;
        const isNotImpl = err.isNotImplemented || (err.message && err.message.startsWith('Module not implemented yet:'));
        this.results.push({ ...test, passed: false, duration, error: err, isNotImpl });
        console.log(`[FAIL] ${test.id}: ${test.description} (${duration}ms)`);
        console.log(`       Reason: ${err.message}`);
      }
    }

    const totalDuration = Date.now() - startTime;
    this.cleanGeneratedReports();
    this.printSummary(totalDuration);
  }

  printSummary(totalDuration) {
    console.log('\n' + '='.repeat(80));
    console.log('                               TEST SUMMARY REPORT                              ');
    console.log('='.repeat(80));

    const tiers = [
      'Tier 1: Feature Coverage (40 Tests)',
      'Tier 2: Boundary & Corner Cases (14 Tests)',
      'Tier 3: Cross-Feature Combinations (6 Tests)',
      'Tier 4: Real-World Acceptance Benchmarks (5 Tests)',
      'Tier 5: Voucher, Multi-Shift, Auto-Audit, Chart & Styled Excel (10 Tests)',
      'Tier 6: Date Validation, Excel Preview & 500-File Store-Scale (6 Tests)',
      'Tier 7: Rekap Barang Keluar TITAN / TTN (PLU 74*) & Bug Audit Regressions (7 Tests)',
      'Tier 8: Laporan Sales Bulanan OMI & Reach Target / Performa SPD (8 Tests)'
    ];

    for (const tier of tiers) {
      const tierTests = this.results.filter(r => r.tier === tier);
      const passed = tierTests.filter(r => r.passed).length;
      const total = tierTests.length;
      console.log(` ${tier.padEnd(46)}: ${String(passed).padStart(2)} / ${String(total).padStart(2)} Passed`);
    }

    const totalPassed = this.results.filter(r => r.passed).length;
    const totalFailed = this.results.filter(r => !r.passed).length;
    const notImplCount = this.results.filter(r => r.isNotImpl).length;

    console.log('-'.repeat(80));
    console.log(` Total Tests:       ${this.results.length}`);
    console.log(` Passed:            ${totalPassed}`);
    console.log(` Failed:            ${totalFailed} (${notImplCount} pending module implementation)`);
    console.log(` Total Duration:    ${totalDuration}ms`);
    console.log(` Suite Status:      ${totalFailed === 0 ? 'ALL TESTS PASSED' : 'TESTS FAILED / PENDING IMPLEMENTATION'}`);
    console.log('='.repeat(80));

    process.exitCode = totalFailed > 0 ? 1 : 0;
  }
}

const runner = new TestRunner();

// ============================================================================
// 4. TIER 1: Feature Coverage (40 Tests)
// ============================================================================

const T1 = 'Tier 1: Feature Coverage (40 Tests)';

// Feature 1: Architecture & Design Document
runner.register(T1, 'T1_F01_ARCH_DOC', 'Verify ARCHITECTURE.md exists and contains core sections', async () => {
  const archPath = path.resolve(__dirname, 'ARCHITECTURE.md');
  assert.ok(fs.existsSync(archPath), 'ARCHITECTURE.md not found in workspace root');
  const content = fs.readFileSync(archPath, 'utf8');
  assert.ok(content.length > 300, 'ARCHITECTURE.md content is too short');
  assert.match(content, /parser/i, 'ARCHITECTURE.md must document parser logic');
  assert.match(content, /state|cache/i, 'ARCHITECTURE.md must document state management or cache');
  assert.match(content, /ipc|preload/i, 'ARCHITECTURE.md must document IPC channels');
  assert.match(content, /security/i, 'ARCHITECTURE.md must document security boundaries');
});

// Feature 2: Filename Security Filter
runner.register(T1, 'T1_F02_FILENAME_REGEX', 'Validates filenames matching regex ^[0-9]{2}-[0-9]{8}.*\\.TXT$', async () => {
  const guard = safeRequire('src/core/securityGuard.js');
  assert.strictEqual(typeof guard.isValidLogFilename, 'function', 'securityGuard.js must export isValidLogFilename');
  const isValid = guard.isValidLogFilename;
  
  assert.strictEqual(isValid('02-20261109-10.TXT'), true, 'Valid log filename with suffix rejected');
  assert.strictEqual(isValid('01-20260101.TXT'), true, 'Valid standard log filename rejected');
  assert.strictEqual(isValid('99-20261231-1.TXT'), true, 'Valid station 99 log filename rejected');
  assert.strictEqual(isValid('02-20261109.TXT'), true, 'Valid log filename rejected');
  
  assert.strictEqual(isValid('2-20261109.TXT'), false, '1-digit station code should be rejected');
  assert.strictEqual(isValid('02-2026119.TXT'), false, '7-digit date code should be rejected');
  assert.strictEqual(isValid('report.pdf'), false, '.pdf should be rejected');
  assert.strictEqual(isValid('setup.exe'), false, '.exe should be rejected');
  assert.strictEqual(isValid('script.bat'), false, '.bat should be rejected');
});

// Feature 3: Content Structural Validation
runner.register(T1, 'T1_F03_CONTENT_VALID', 'Accepts file containing INISIALISASI and transaction header', async () => {
  const guard = safeRequire('src/core/securityGuard.js');
  const validateContent = guard.validateContent || guard.validateLogContent;
  assert.strictEqual(typeof validateContent, 'function', 'securityGuard.js must export validateContent or validateLogContent');
  const validContent = "============ INISIALISASI ==============\nStation : 02       Tanggal : 09-11-2026 \nShift   : 1        Jam     :   07:02:19 \n------------ INISIALISASI --------------\nID Kasir   : K01\nNama Kasir : KASIR DEMO 1\nCash Awal  : Rp. 228.000\n============ INISIALISASI ==============\n";
  const invalidContent = "This is a random text document without receipt headers.";
  
  assert.strictEqual(Boolean(validateContent(validContent)), true, 'Valid content should be accepted');
  assert.strictEqual(Boolean(validateContent(invalidContent)), false, 'Invalid content without inisialisasi must be rejected');
});

// Feature 4: Passive Read-Only Enforcement
runner.register(T1, 'T1_F04_READONLY_ENFORCE', 'Verifies parser and watcher never mutate watched directory', async () => {
  const parser = safeRequire('src/core/parser.js');
  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'pos_test_ro_'));
  try {
    const testFile = path.join(tempDir, '02-20261109-10.TXT');
    const samplePath = getSampleLogPath(1);
    if (samplePath) {
      fs.copyFileSync(samplePath, testFile);
    } else {
      const syntheticLog = [
        '============ INISIALISASI ==============',
        'Station : 02       Tanggal : 09-11-2026 ',
        'Shift   : 1        Jam     :   07:02:19 ',
        '------------ INISIALISASI --------------',
        'ID Kasir   : K01',
        'Nama Kasir : KASIR DEMO 1',
        'Cash Awal  : Rp. 228.000',
        '============ INISIALISASI ==============',
        '========================================',
        '1.  08:10:00  K01  02',
        '----------------------------------------',
        '2001001 AQUA 600ML           2  4.000      8.000',
        '----------------------------------------',
        'HARGA JUAL     :      8.000',
        'TOTAL          :      8.000',
        'TUNAI          :     10.000',
        'KEMBALI        :      2.000',
        '========================================'
      ].join('\n');
      fs.writeFileSync(testFile, syntheticLog, 'utf8');
    }
    
    const initialStat = fs.statSync(testFile);
    const initialDir = fs.readdirSync(tempDir);

    const parseFn = parser.parsePOSLog || parser.parseLog || parser.parse;
    assert.strictEqual(typeof parseFn, 'function', 'parser.js must export parsePOSLog or parseLog');
    parseFn(testFile);

    const afterStat = fs.statSync(testFile);
    const afterDir = fs.readdirSync(tempDir);

    assert.strictEqual(afterDir.length, initialDir.length, 'Directory entries changed during parse (violation of read-only)');
    assert.strictEqual(afterStat.size, initialStat.size, 'File size changed during parse (file was written to)');
  } finally {
    fs.rmSync(tempDir, { recursive: true, force: true });
  }
});

// Feature 5: Blocked Files Audit Logging
runner.register(T1, 'T1_F05_BLOCKED_LOG', 'Ingestion of non-receipt file logs to blocked audit array', async () => {
  const guard = safeRequire('src/core/securityGuard.js');
  if (typeof guard.clearBlockedFilesAudit === 'function') guard.clearBlockedFilesAudit();
  const validateFile = guard.validateLogFile || guard.validateFile;
  assert.strictEqual(typeof validateFile, 'function', 'securityGuard.js must export validateLogFile or validateFile');
  
  const dummyBlocked = path.join(__dirname, 'test', 'fixtures', 'blocked_files', 'report.pdf');
  const res = validateFile(dummyBlocked, __dirname);
  assert.strictEqual(res.allowed, false, 'Non-receipt file should not be allowed');
  
  const audit = typeof guard.getBlockedFilesAudit === 'function' ? guard.getBlockedFilesAudit() : (guard.blockedFiles || []);
  assert.ok(Array.isArray(audit), 'Audit log must be an array');
  assert.ok(audit.length > 0, 'Audit log should record blocked item');
  const lastItem = audit[audit.length - 1];
  assert.ok(lastItem.filename && lastItem.filename.includes('report.pdf'), 'Audit item must contain filename');
  assert.ok(lastItem.reason, 'Audit item must contain reason');
  assert.ok(lastItem.timestamp, 'Audit item must contain timestamp');
});

// Feature 6: 100% Offline Network Enforcement
runner.register(T1, 'T1_F06_OFFLINE_EGRESS', 'Electron session webRequest filter blocks non-local protocols', async () => {
  const mainPath = path.resolve(__dirname, 'main.js');
  if (!fs.existsSync(mainPath)) throw new Error('Module not implemented yet: main.js');
  const content = fs.readFileSync(mainPath, 'utf8');
  assert.match(content, /webRequest\.onBeforeRequest/i, 'main.js must register onBeforeRequest filter');
  assert.match(content, /cancel:\s*true/i, 'main.js webRequest handler must cancel outbound requests');
  assert.match(content, /contextIsolation:\s*true/i, 'main.js must enable contextIsolation');
  assert.match(content, /nodeIntegration:\s*false/i, 'main.js must disable nodeIntegration');
});

// Feature 7: Dynamic Folder Setup & Persistence
runner.register(T1, 'T1_F07_FOLDER_CONFIG', 'Config serializer stores and loads watchedFolder in config.json', async () => {
  const cache = safeRequire('src/core/cache.js');
  assert.strictEqual(typeof cache.saveConfig, 'function', 'cache.js must export saveConfig');
  assert.strictEqual(typeof cache.loadConfig, 'function', 'cache.js must export loadConfig');
  const saveCfg = cache.saveConfig;
  const loadCfg = cache.loadConfig;

  const tempCfgPath = path.join(os.tmpdir(), `test_pos_cfg_${Date.now()}.json`);
  try {
    saveCfg(tempCfgPath, { watchedFolder: 'C:\\POS_Logs_Active' });
    const loaded = loadCfg(tempCfgPath);
    assert.strictEqual(loaded.watchedFolder, 'C:\\POS_Logs_Active');
  } finally {
    if (fs.existsSync(tempCfgPath)) fs.unlinkSync(tempCfgPath);
  }
});

// Feature 8: Largest File Size Selector
runner.register(T1, 'T1_F08_LARGEST_FILE', 'Selects file with largest size for duplicate YYYYMMDD date logs', async () => {
  const watcher = safeRequire('src/core/watcher.js');
  const selectLargest = watcher.selectLargestLogFile || watcher.getLargestFile;
  assert.strictEqual(typeof selectLargest, 'function', 'watcher.js must export selectLargestLogFile or getLargestFile');

  const files = [
    { name: '02-20261109.TXT', size: 10240, path: 'C:/logs/02-20261109.TXT' },
    { name: '02-20261109-10.TXT', size: 95632, path: 'C:/logs/02-20261109-10.TXT' }
  ];
  const selected = selectLargest(files);
  const selectedName = typeof selected === 'string' ? path.basename(selected) : (selected.name || selected.fileName);
  assert.strictEqual(selectedName, '02-20261109-10.TXT');
});

// Feature 9: ESC/POS Binary Character Handling
runner.register(T1, 'T1_F09_ESCPOS_CLEAN', 'Sanitizer strips ESC/POS control codes without corrupting text or numbers', async () => {
  const parser = safeRequire('src/core/parser.js');
  const cleanFn = parser.cleanEscPos || parser.sanitize || parser.stripEscPos;
  assert.strictEqual(typeof cleanFn, 'function', 'parser.js must export cleanEscPos, sanitize, or stripEscPos');

  const input = "\x1b@\x1bp00 TITAN EKSEKUTIF MART \x1b!\x01\n\x1dVB\x00Total: 50.000";
  const cleaned = cleanFn(input);
  assert.ok(!cleaned.includes('\x1b@'), 'Should strip ESC @');
  assert.ok(!cleaned.includes('\x1dVB'), 'Should strip GS V B');
  assert.ok(cleaned.includes('TITAN EKSEKUTIF MART'), 'Should retain text');
  assert.ok(cleaned.includes('Total: 50.000'), 'Should retain numbers and punctuation');
});

// Feature 10: Shift Demarcation & Metadata Extraction
runner.register(T1, 'T1_F10_SHIFT_METADATA', 'Extracts station, tanggal, shift, kasir, and cashAwal from INISIALISASI', async () => {
  const parser = safeRequire('src/core/parser.js');
  const parseFn = parser.parseShiftMetadata || parser.parsePOSLog || parser.parseLog;
  assert.strictEqual(typeof parseFn, 'function', 'parser.js must export parseShiftMetadata, parsePOSLog, or parseLog');

  const block = `
============ INISIALISASI ==============
Station : 02       Tanggal : 09-11-2026 
Shift   : 1        Jam     :   07:02:19 
------------ INISIALISASI --------------
ID Kasir   : K01                        
Nama Kasir : KASIR DEMO 1               
Cash Awal  : Rp. 228.000                
============ INISIALISASI ==============
`;
  const res = parseFn(block);
  const meta = Array.isArray(res) ? res[0] : res;
  assert.strictEqual(meta.station, '02');
  assert.strictEqual(meta.tanggal, '09-11-2026');
  assert.strictEqual(meta.dateKey, '20261109', 'meta.dateKey must be YYYYMMDD string');
  assert.strictEqual(Number(meta.shift), 1);
  assert.strictEqual(meta.jamBuka, '07:02:19');
  assert.strictEqual(meta.idKasir, 'K01');
  assert.strictEqual(meta.namaKasir, 'KASIR DEMO 1');
  assert.strictEqual(Number(meta.cashAwal), 228000);
});

// Feature 11: Shift Status Detection
runner.register(T1, 'T1_F11_SHIFT_STATUS', 'Flags isClosed=true when SLIP PENJUALAN present, false when absent', async () => {
  const parser = safeRequire('src/core/parser.js');
  const parse = parser.parsePOSLog || parser.parseLog;
  assert.strictEqual(typeof parse, 'function', 'parser.js must export parsePOSLog or parseLog');

  const closedBlock = "============ INISIALISASI ==============\nStation : 02       Tanggal : 09-11-2026 \nShift   : 1        Jam     :   07:02:19 \n------------ INISIALISASI --------------\nID Kasir   : K01\nNama Kasir : KASIR DEMO 1\nCash Awal  : Rp. 228.000\n============ INISIALISASI ==============\n=========== SLIP PENJUALAN =============\nVARIANCE                             300\n";
  const activeBlock = "============ INISIALISASI ==============\nStation : 02       Tanggal : 09-11-2026 \nShift   : 1        Jam     :   07:02:19 \n------------ INISIALISASI --------------\nID Kasir   : K01\nNama Kasir : KASIR DEMO 1\nCash Awal  : Rp. 228.000\n============ INISIALISASI ==============\n";

  const resClosed = parse(closedBlock);
  const shiftClosed = Array.isArray(resClosed) ? resClosed[0] : resClosed;
  assert.strictEqual(Boolean(shiftClosed.isClosed), true, 'Shift with SLIP PENJUALAN must be closed');

  const resActive = parse(activeBlock);
  const shiftActive = Array.isArray(resActive) ? resActive[0] : resActive;
  assert.strictEqual(Boolean(shiftActive.isClosed), false, 'Shift without SLIP PENJUALAN must be active');
});

// Feature 12: Receipt Header & Item Extraction
runner.register(T1, 'T1_F12_RECEIPT_ITEMS', 'Extracts receipt number, time, item names, PLU, qty, unit price, and total', async () => {
  const parser = safeRequire('src/core/parser.js');
  const receiptSnippet = `
----------------------------------------
 : 09-11-26/07:03:08 O8BM/00001/1/RAF   
----------------------------------------
7401200 TITAN PAPAYA 1300gr            *
  #    1     20.000       0       20.000
TOTAL BELANJA .............:      20.000
PEMBAYARAN TUNAI           :      20.000
`;
  const r = extractFirstReceipt(parser, receiptSnippet);
  assert.strictEqual(Number(r.receiptNumber), 1);
  assert.strictEqual(r.time, '07:03:08');
  assert.ok(Array.isArray(r.items) && r.items.length >= 1, 'Items array expected');
  assert.strictEqual(r.items[0].plu, '7401200');
  assert.ok(r.items[0].name.includes('TITAN PAPAYA'));
  assert.strictEqual(Number(r.items[0].qty), 1);
  assert.strictEqual(Number(r.items[0].unitPrice), 20000);
  assert.strictEqual(Number(r.items[0].total), 20000);
  assert.ok(Array.isArray(r.rawLines), 'ReceiptItem.rawLines must be an array');
  assert.ok(r.rawLines.length > 0, 'ReceiptItem.rawLines must contain non-empty lines');
});

// Feature 13: Net Total Amount Extraction
runner.register(T1, 'T1_F13_NET_TOTAL', 'Extracts TOTAL...: if present, otherwise TOTAL BELANJA...:', async () => {
  const parser = safeRequire('src/core/parser.js');

  const withNet = `
----------------------------------------
 : 09-11-26/07:10:00 O8BM/00002/1/RAF
----------------------------------------
ITEM A                                 *
  #    1     30.000       0       30.000
TOTAL BELANJA .............:      30.000
POTONGAN PRODUK ...........:       5.000
TOTAL......................:      25.000
PEMBAYARAN TUNAI           :      25.000
`;
  const r1 = extractFirstReceipt(parser, withNet);
  assert.strictEqual(Number(r1.finalTotal), 25000, 'Expected finalTotal to be 25000 from net total line');

  const withoutNet = `
----------------------------------------
 : 09-11-26/07:20:00 O8BM/00003/1/RAF
----------------------------------------
ITEM B                                 *
  #    1     15.000       0       15.000
TOTAL BELANJA .............:      15.000
PEMBAYARAN TUNAI           :      15.000
`;
  const r2 = extractFirstReceipt(parser, withoutNet);
  assert.strictEqual(Number(r2.finalTotal), 15000, 'Expected finalTotal to be 15000 from total belanja');
});

// Feature 14: Discount Aggregation
runner.register(T1, 'T1_F14_DISCOUNT_SUM', 'Aggregates POTONGAN PRODUK and slip discounts (POT.POT )', async () => {
  const parser = safeRequire('src/core/parser.js');

  const discountText = `
----------------------------------------
 : 09-11-26/07:30:00 O8BM/00004/1/RAF
----------------------------------------
KANZLER SINGLES                        *
  #    1     10.000       0       10.000
TOTAL BELANJA .............:      10.000
POTONGAN PRODUK ...........:       2.000
POT.POT KANZLER SINGLES > N:       2.800
TOTAL......................:       5.200
PEMBAYARAN TUNAI           :       5.200
`;
  const r = extractFirstReceipt(parser, discountText);
  assert.strictEqual(Number(r.potProduk), 2000, 'Item discount expected 2000');
  assert.strictEqual(Number(r.discTotStruk), 2800, 'Slip discount expected 2800');
});

// Feature 15: Pulsa Virtual Product Classifier
runner.register(T1, 'T1_F15_PULSA_CLASSIFIER', 'Detects SLIP PULSA, flags isPulsa=true, and isolates pulsa amount', async () => {
  const parser = safeRequire('src/core/parser.js');

  const pulsaSnippet = `
=========== SLIP PULSA =================
PULSA TELKOMSEL 15.000
TOTAL BELANJA .............:      15.000
PEMBAYARAN TUNAI           :      15.000
`;
  const r = extractFirstReceipt(parser, pulsaSnippet);
  assert.strictEqual(Boolean(r.isPulsa), true, 'Expected isPulsa to be true');
  assert.strictEqual(Number(r.pulsaAmount || r.finalTotal), 15000);
});

// Feature 16: Payment Method Classification
runner.register(T1, 'T1_F16_PAYMENT_TYPES', 'Categorizes payments into TUNAI, EMONEY_QRIS, CREDIT_CARD, DEBIT_CARD, KREDIT', async () => {
  const parser = safeRequire('src/core/parser.js');

  const makeSnippet = payLine => `
----------------------------------------
 : 09-11-26/07:00:00 O8BM/00001/1/RAF
----------------------------------------
ITEM                                   *
  #    1     10.000       0       10.000
TOTAL BELANJA .............:      10.000
${payLine}
`;
  const r1 = extractFirstReceipt(parser, makeSnippet("PEMBAYARAN TUNAI           :      10.000"));
  assert.strictEqual(r1.payments[0].type, 'TUNAI');

  const r2 = extractFirstReceipt(parser, makeSnippet("PEMBAYARAN E-MONEY         :      10.000"));
  assert.strictEqual(r2.payments[0].type, 'EMONEY_QRIS');

  const r3 = extractFirstReceipt(parser, makeSnippet("CC.1234-5678-9012          :      10.000"));
  assert.strictEqual(r3.payments[0].type, 'CREDIT_CARD');

  const r4 = extractFirstReceipt(parser, makeSnippet("DC.9876-5432-1098          :      10.000"));
  assert.strictEqual(r4.payments[0].type, 'DEBIT_CARD');

  const r5 = extractFirstReceipt(parser, makeSnippet("PEMBAYARAN KREDIT          :      10.000\nNo.Anggota : 123"));
  assert.strictEqual(r5.payments[0].type, 'KREDIT');
});

// Feature 17: EDC Card Detail Extraction
runner.register(T1, 'T1_F17_EDC_CARD_INFO', 'Extracts card numbers from CC.<no> and DC.<no>', async () => {
  const parser = safeRequire('src/core/parser.js');

  const snippetCC = `
----------------------------------------
 : 09-11-26/07:00:00 O8BM/00001/1/RAF
----------------------------------------
TOTAL BELANJA .............:      35.600
CC.4000-0000-0000-0001     :      35.600
`;
  const rCC = extractFirstReceipt(parser, snippetCC);
  assert.strictEqual(rCC.payments[0].type, 'CREDIT_CARD');
  const cardNo = rCC.payments[0].details?.cardNumber || rCC.payments[0].cardNumber || rCC.payments[0].details?.cardNo;
  assert.ok(cardNo && cardNo.includes('4000-0000-0000-0001'), 'Card number not extracted for CC');

  const snippetDC = `
----------------------------------------
 : 09-11-26/07:00:00 O8BM/00002/1/RAF
----------------------------------------
TOTAL BELANJA .............:     122.500
DC.5520-0012-3456-7890     :     122.500
`;
  const rDC = extractFirstReceipt(parser, snippetDC);
  assert.strictEqual(rDC.payments[0].type, 'DEBIT_CARD');
  const dcNo = rDC.payments[0].details?.cardNumber || rDC.payments[0].cardNumber || rDC.payments[0].details?.cardNo;
  assert.ok(dcNo && dcNo.includes('5520-0012-3456-7890'), 'Card number not extracted for DC');
});

// Feature 18: Member Credit Detail Extraction
runner.register(T1, 'T1_F18_MEMBER_CREDIT', 'Extracts member number, name, contact, usage, and limit from PEMBAYARAN KREDIT', async () => {
  const parser = safeRequire('src/core/parser.js');

  const creditSnippet = `
----------------------------------------
 : 09-11-26/07:00:00 O8BM/00001/1/RAF
----------------------------------------
TOTAL BELANJA .............:      78.100
PEMBAYARAN KREDIT          :      78.100
No.Anggota   : 00123
Nama Anggota : ANGGOTA DEMO
Pemakaian    : 78.100
Sisa K.Anggota : 421.900
`;
  const r = extractFirstReceipt(parser, creditSnippet);
  assert.strictEqual(r.payments[0].type, 'KREDIT');
  const details = r.payments[0].details || r.payments[0];
  const memName = details.namaAnggota || details.memberName || (details.memberInfo && details.memberInfo.name);
  assert.ok(memName && memName.includes('ANGGOTA DEMO'), 'Member name ANGGOTA DEMO expected');
  assert.strictEqual(Number(r.finalTotal), 78100);
});

// Feature 19: Split Payment Distribution
runner.register(T1, 'T1_F19_SPLIT_PAYMENT', 'Single payment uses finalTotal; multi-payment distributes exact line amounts', async () => {
  const reconciler = safeRequire('src/core/reconciler.js');
  const reconcileFn = reconciler.reconcileShift || reconciler.reconcile;
  assert.strictEqual(typeof reconcileFn, 'function', 'reconciler.js must export reconcileShift or reconcile');

  const shiftData = {
    station: '02', tanggal: '09-11-2026', dateKey: '20261109', shift: 1, cashAwal: 100000, isClosed: false,
    receipts: [
      {
        receiptNumber: 1, finalTotal: 15000, potProduk: 0, discTotStruk: 0, isPulsa: false, pulsaAmount: 0,
        payments: [{ type: 'TUNAI', rawAmount: 50000 }],
        rawLines: ['LINE1', 'LINE2']
      },
      {
        receiptNumber: 2, finalTotal: 43000, potProduk: 0, discTotStruk: 0, isPulsa: false, pulsaAmount: 0,
        payments: [
          { type: 'TUNAI', rawAmount: 300 },
          { type: 'EMONEY_QRIS', rawAmount: 42700 }
        ],
        rawLines: ['LINE3', 'LINE4']
      }
    ]
  };
  const rec = reconcileFn(shiftData);
  assert.strictEqual(rec.tunai, 15300, `Tunai expected 15300 (15000 + 300) but got ${rec.tunai}`);
  assert.strictEqual(rec.emoneyQris, 42700, `E-Money expected 42700 but got ${rec.emoneyQris}`);
  assert.ok(rec.shiftMeta, 'ShiftReconciliation.shiftMeta must be present');
  assert.ok(rec.paymentCounts, 'ShiftReconciliation.paymentCounts must be present');
  assert.strictEqual(rec.paymentCounts.split, 1, 'paymentCounts.split must record 1 split payment');
});

// Feature 20: Total Pembayaran Masuk Formula
runner.register(T1, 'T1_F20_TOTAL_BAYAR', 'Computes TUNAI + EMONEY_QRIS + CC + DC + KREDIT', async () => {
  const reconciler = safeRequire('src/core/reconciler.js');
  const reconcileFn = reconciler.reconcileShift || reconciler.reconcile;
  assert.strictEqual(typeof reconcileFn, 'function', 'reconciler.js must export reconcileShift or reconcile');

  const shiftData = {
    station: '02', tanggal: '09-11-2026', dateKey: '20261109', shift: 1, cashAwal: 0, isClosed: false,
    receipts: [
      { finalTotal: 100000, potProduk: 0, discTotStruk: 0, isPulsa: false, payments: [{ type: 'TUNAI', rawAmount: 100000 }], rawLines: ['L1'] },
      { finalTotal: 200000, potProduk: 0, discTotStruk: 0, isPulsa: false, payments: [{ type: 'EMONEY_QRIS', rawAmount: 200000 }], rawLines: ['L2'] },
      { finalTotal: 50000,  potProduk: 0, discTotStruk: 0, isPulsa: false, payments: [{ type: 'CREDIT_CARD', rawAmount: 50000 }], rawLines: ['L3'] },
      { finalTotal: 25000,  potProduk: 0, discTotStruk: 0, isPulsa: false, payments: [{ type: 'DEBIT_CARD', rawAmount: 25000 }], rawLines: ['L4'] },
      { finalTotal: 75000,  potProduk: 0, discTotStruk: 0, isPulsa: false, payments: [{ type: 'KREDIT', rawAmount: 75000 }], rawLines: ['L5'] }
    ]
  };
  const rec = reconcileFn(shiftData);
  assert.strictEqual(rec.totalPembayaranMasuk, 450000);
  assert.ok(rec.paymentCounts, 'ShiftReconciliation.paymentCounts must be present');
  assert.strictEqual(typeof rec.paymentCounts.tunai, 'number');
  assert.strictEqual(typeof rec.paymentCounts.emoneyQris, 'number');
  assert.strictEqual(typeof rec.paymentCounts.creditCard, 'number');
  assert.strictEqual(typeof rec.paymentCounts.debitCard, 'number');
  assert.strictEqual(typeof rec.paymentCounts.kreditAnggota, 'number');
  assert.strictEqual(typeof rec.paymentCounts.split, 'number');
});

// Feature 21: Penjualan Bersih POS (Div 1–4) Formula
runner.register(T1, 'T1_F21_PENJ_BERSIH', 'Computes (Total Pembayaran - Pulsa) + Pot.Produk + Disc.Tot.Struk', async () => {
  const reconciler = safeRequire('src/core/reconciler.js');
  assert.strictEqual(typeof reconciler.calculatePenjualanBersih, 'function', 'reconciler.js must export calculatePenjualanBersih');
  const calcPenjBersih = reconciler.calculatePenjualanBersih;
  const result = calcPenjBersih(1826000, 15000, 12750, 2800);
  assert.strictEqual(result, 1826550, 'Penjualan Bersih POS formula output mismatch');
});

// Feature 22: Estimasi Tunai di Laci Formula
runner.register(T1, 'T1_F22_ESTIMASI_LACI', 'Computes Cash Awal + TUNAI', async () => {
  const reconciler = safeRequire('src/core/reconciler.js');
  assert.strictEqual(typeof reconciler.calculateDrawerEstimate, 'function', 'reconciler.js must export calculateDrawerEstimate');
  const calcEstimasi = reconciler.calculateDrawerEstimate;
  assert.strictEqual(calcEstimasi(228000, 599700), 827700);
});

// Feature 23: Cash Variance Formula
runner.register(T1, 'T1_F23_CASH_VARIANCE', 'Computes Kas Aktual - TUNAI', async () => {
  const reconciler = safeRequire('src/core/reconciler.js');
  assert.strictEqual(typeof reconciler.calculateVariance, 'function', 'reconciler.js must export calculateVariance');
  const calcVariance = reconciler.calculateVariance;
  assert.strictEqual(calcVariance(600000, 599700), 300);
  assert.strictEqual(calcVariance(894000, 923600), -29600);
});

// Feature 24: Cash Drawer Simulator
runner.register(T1, 'T1_F24_DRAWER_SIM', 'Evaluates variance dynamically given custom Kas Aktual input', async () => {
  const reconciler = safeRequire('src/core/reconciler.js');
  assert.strictEqual(typeof reconciler.calculateVariance, 'function', 'reconciler.js must export calculateVariance');
  const calcVariance = reconciler.calculateVariance;
  const tunai = 330000;
  assert.strictEqual(calcVariance(335000, tunai), 5000);
  assert.strictEqual(calcVariance(320000, tunai), -10000);
});

// Feature 25: Cash Denomination Calculator
runner.register(T1, 'T1_F25_DENOM_CALC', 'Computes Kas Aktual across 10 denominations (100k down to 100)', async () => {
  const reconciler = safeRequire('src/core/reconciler.js');
  assert.strictEqual(typeof reconciler.calculateDenominations, 'function', 'reconciler.js must export calculateDenominations');
  const calcDenoms = reconciler.calculateDenominations;

  const counts = {
    '100000': 3,
    '50000': 1,
    '20000': 2,
    '10000': 1,
    '5000': 1,
    '2000': 2,
    '1000': 1,
    '500': 1,
    '200': 2,
    '100': 1
  };
  assert.strictEqual(calcDenoms(counts), 411000);
});

// Feature 26: Dynamic Variance Status Badges
runner.register(T1, 'T1_F26_VARIANCE_BADGE', 'Returns PAS (0), LEBIH (>0), KURANG (<0)', async () => {
  const reconciler = safeRequire('src/core/reconciler.js');
  assert.strictEqual(typeof reconciler.getVarianceStatus, 'function', 'reconciler.js must export getVarianceStatus');
  const getBadge = reconciler.getVarianceStatus;

  assert.ok(JSON.stringify(getBadge(0)).includes('PAS'));
  assert.ok(JSON.stringify(getBadge(300)).includes('LEBIH'));
  assert.ok(JSON.stringify(getBadge(-29600)).includes('KURANG'));
});

// Feature 27: Simulator State Persistence
runner.register(T1, 'T1_F27_STATE_PERSIST', 'Saves and restores simulation state keyed by ${dateKey}_${shiftNo}', async () => {
  const cache = safeRequire('src/core/cache.js');
  assert.strictEqual(typeof cache.saveSimulationState, 'function', 'cache.js must export saveSimulationState');
  assert.strictEqual(typeof cache.getSimulationState, 'function', 'cache.js must export getSimulationState');
  const saveSim = cache.saveSimulationState;
  const getSim = cache.getSimulationState;

  saveSim('20261109_1', { kasAktual: 600000, denominations: { '100000': 6 } });
  const loaded = getSim('20261109_1');
  assert.strictEqual(loaded.kasAktual, 600000);
  assert.strictEqual(loaded.denominations['100000'], 6);
});

// Feature 28: Incremental History Indexing
runner.register(T1, 'T1_F28_HISTORY_INDEX', 'Indexer checks fileSize and mtimeMs against pos_history_cache.json', async () => {
  const cache = safeRequire('src/core/cache.js');
  const setCached = cache.setCachedShift || cache.setCache;
  const getCached = cache.getCachedShift || cache.getCache;
  assert.strictEqual(typeof setCached, 'function', 'cache.js must export setCachedShift or setCache');
  assert.strictEqual(typeof getCached, 'function', 'cache.js must export getCachedShift or getCache');

  const summary = { dateKey: '20261109', totalSales: 4965950 };
  setCached('20261109', 93396, 1700000000, summary);

  const hit = getCached('20261109', 93396, 1700000000);
  assert.ok(hit !== null, 'Cache hit expected');
  assert.strictEqual(hit.totalSales, 4965950);

  const missSize = getCached('20261109', 95000, 1700000000);
  assert.strictEqual(missSize, null, 'Cache should invalidate on size change');

  const missMtime = getCached('20261109', 93396, 1700000010);
  assert.strictEqual(missMtime, null, 'Cache should invalidate on mtime change');
});

// Feature 29: UI Live Daily Dashboard Structure
runner.register(T1, 'T1_F29_UI_DASHBOARD', 'Validates presence of header, folder status, date selector in src/ui/index.html', async () => {
  const htmlPath = path.resolve(__dirname, 'src/ui/index.html');
  if (!fs.existsSync(htmlPath)) throw new Error('Module not implemented yet: src/ui/index.html');
  const html = fs.readFileSync(htmlPath, 'utf8');
  assert.match(html, /folder/i, 'index.html must include folder selector container/button');
  assert.match(html, /date|tanggal/i, 'index.html must include date selector dropdown');
  assert.match(html, /watch/i, 'index.html must include live auto-watch badge');
  assert.match(html, /security/i, 'index.html must include security guard badge');
});

// Feature 30: UI Session Sub-Tabs Structure
runner.register(T1, 'T1_F30_UI_SUBTABS', 'Validates Shift 1, Shift 2, and Grand Total tab navigation definitions', async () => {
  const htmlPath = path.resolve(__dirname, 'src/ui/index.html');
  if (!fs.existsSync(htmlPath)) throw new Error('Module not implemented yet: src/ui/index.html');
  const html = fs.readFileSync(htmlPath, 'utf8');
  assert.match(html, /shift\s*1/i, 'index.html must include Shift 1 tab');
  assert.match(html, /shift\s*2/i, 'index.html must include Shift 2 tab');
  assert.match(html, /grand\s*total/i, 'index.html must include Grand Total tab');
});

// Feature 31: UI Payment Summary Cards
runner.register(T1, 'T1_F31_UI_PAY_CARDS', 'Verifies summary card metrics calculation (amount, count, percentage share)', async () => {
  const appPath = path.resolve(__dirname, 'src/ui/app.js');
  if (!fs.existsSync(appPath)) throw new Error('Module not implemented yet: src/ui/app.js');
  const appContent = fs.readFileSync(appPath, 'utf8');
  assert.match(appContent, /card|payment|metode/i, 'app.js must render payment summary cards');
  assert.match(appContent, /percentage|persen|%/i, 'app.js must calculate payment share percentages');

  const app = safeRequire('src/ui/app.js');
  const calcCardMetrics = app.calculatePaymentCardMetrics || app.calcCardMetrics || app.getPaymentMetrics;
  assert.strictEqual(typeof calcCardMetrics, 'function', 'src/ui/app.js must export calculatePaymentCardMetrics');

  const totalPayments = 1826000;
  const emoney = calcCardMetrics(1112600, totalPayments);
  const tunai = calcCardMetrics(599700, totalPayments);
  const cc = calcCardMetrics(35600, totalPayments);
  const kredit = calcCardMetrics(78100, totalPayments);

  assert.strictEqual(emoney.percentage, 60.9);
  assert.strictEqual(tunai.percentage, 32.8);
  assert.strictEqual(cc.percentage, 1.9);
  assert.strictEqual(kredit.percentage, 4.3);
  assert.strictEqual(Math.round(emoney.percentage + tunai.percentage + cc.percentage + kredit.percentage), 100);
});

// Feature 32: UI Filterable Receipt Table
runner.register(T1, 'T1_F32_UI_RECEIPT_FILTER', 'Verifies filtering logic for receipt table (Semua, Tunai, E-Money, Kartu, Kredit, Split)', async () => {
  const appPath = path.resolve(__dirname, 'src/ui/app.js');
  if (!fs.existsSync(appPath)) throw new Error('Module not implemented yet: src/ui/app.js');
  const appContent = fs.readFileSync(appPath, 'utf8');
  assert.match(appContent, /filter/i, 'app.js must contain filter handler');
  assert.match(appContent, /split/i, 'app.js must filter for split payments');
  assert.match(appContent, /tunai/i, 'app.js must filter for tunai payments');
});

// Feature 33: UI Raw Receipt Modal Inspector
runner.register(T1, 'T1_F33_UI_RAW_MODAL', 'Verifies modal elements and raw line retention for receipt viewing', async () => {
  const htmlPath = path.resolve(__dirname, 'src/ui/index.html');
  if (!fs.existsSync(htmlPath)) throw new Error('Module not implemented yet: src/ui/index.html');
  const html = fs.readFileSync(htmlPath, 'utf8');
  assert.match(html, /modal/i, 'index.html must have receipt modal inspector');
  assert.match(html, /<pre/i, 'Modal must contain <pre> tag for monospace verbatim display');

  const appPath = path.resolve(__dirname, 'src/ui/app.js');
  if (!fs.existsSync(appPath)) throw new Error('Module not implemented yet: src/ui/app.js');
  const appContent = fs.readFileSync(appPath, 'utf8');
  assert.match(appContent, /rawLines|rawReceipt|raw/i, 'app.js must display raw receipt lines in modal');
});

// Feature 34: UI Period Recap Structure
runner.register(T1, 'T1_F34_UI_PERIOD_RECAP', 'Verifies period date range filter and recap table layout', async () => {
  const htmlPath = path.resolve(__dirname, 'src/ui/index.html');
  if (!fs.existsSync(htmlPath)) throw new Error('Module not implemented yet: src/ui/index.html');
  const html = fs.readFileSync(htmlPath, 'utf8');
  assert.match(html, /recap|rekap/i, 'index.html must contain recap section');
  assert.match(html, /export/i, 'index.html must contain export button');
});

// Feature 35: UI Blocked Files Audit Modal
runner.register(T1, 'T1_F35_UI_BLOCKED_MODAL', 'Verifies modal list representation of blocked files audit items', async () => {
  const htmlPath = path.resolve(__dirname, 'src/ui/index.html');
  if (!fs.existsSync(htmlPath)) throw new Error('Module not implemented yet: src/ui/index.html');
  const html = fs.readFileSync(htmlPath, 'utf8');
  assert.match(html, /blocked|security.*modal/i, 'index.html must contain blocked files modal');
});

// Feature 36: Excel Export Monthly Sales Sheet (OMI Format)
runner.register(T1, 'T1_F36_XLS_REKAP_HARIAN', 'Validates monthly OMI sheet name, weekly/monthly blocks, and live SUM formulas', async () => {
  const exporter = safeRequire('src/core/excelExporter.js');
  const exportFn = exporter.exportExcel || exporter.exportMultiSheetExcel || exporter.generateExcelWorkbook;
  assert.strictEqual(typeof exportFn, 'function', 'excelExporter.js must export exportExcel');
  const tempFile = path.join(__dirname, 'test', 'fixtures', 'generated_reports', 'test_f36.xlsx');
  
  if (fs.existsSync(tempFile)) fs.unlinkSync(tempFile);

  const mockRecap = {
    daily: [{
      tanggal: '09-11-2026', totalStruk: 131, penjBersihPOS: 4965950, penjPulsa: 47000,
      totalDiskon: 63200, tunai: 1523300, emoneyQris: 3021150, debitCard: 0,
      creditCard: 295200, kreditAnggota: 110100, totalPembayaran: 4949750, totalVariance: -29300
    }],
    shifts: [],
    periodic: { weekly: [], monthly: [] },
    audit: { memberCredit: [], edcCards: [] }
  };
  try {
    await exportFn(mockRecap, tempFile);
    assert.ok(fs.existsSync(tempFile), 'Excel file not generated');
    const wb = xlsx.readFile(tempFile);
    assert.ok(wb.SheetNames.includes('NOV-26'), `Monthly OMI sheet NOV-26 missing, got: ${wb.SheetNames.join(', ')}`);
    const sheet = wb.Sheets['NOV-26'];
    const rows = xlsx.utils.sheet_to_json(sheet, { header: 1 });
    assert.ok(rows.length > 35, 'Monthly OMI sheet must contain full calendar month + weekly/monthly totals');
    const flatText = JSON.stringify(rows);
    assert.ok(flatText.includes('TOTAL MINGGU 1') && flatText.includes('TOTAL BULAN NOVEMBER 2026'), 'Monthly OMI totals missing');
  } finally {
    if (fs.existsSync(tempFile)) fs.unlinkSync(tempFile);
  }
});

// Feature 37: Excel Export Sheet 2 (Rincian Per Shift)
runner.register(T1, 'T1_F37_XLS_RINCIAN_SHIFT', 'Validates per-shift row structure and column headers', async () => {
  const exporter = safeRequire('src/core/excelExporter.js');
  const exportFn = exporter.exportExcel || exporter.exportMultiSheetExcel || exporter.generateExcelWorkbook;
  assert.strictEqual(typeof exportFn, 'function', 'excelExporter.js must export exportExcel');
  const tempFile = path.join(__dirname, 'test', 'fixtures', 'generated_reports', 'test_f37.xlsx');
  
  if (fs.existsSync(tempFile)) fs.unlinkSync(tempFile);

  const mockRecap = {
    daily: [],
    shifts: [{
      tanggal: '09-11-2026', shift: 1, idKasir: 'K01', namaKasir: 'KASIR DEMO 1', status: 'CLOSED',
      cashAwal: 228000, tunai: 599700, kasAktual: 600000, variance: 300, totalStruk: 60
    }],
    periodic: { weekly: [], monthly: [] },
    audit: { memberCredit: [], edcCards: [] }
  };
  try {
    await exportFn(mockRecap, tempFile);
    assert.ok(fs.existsSync(tempFile), 'Excel file not generated');
    const wb = xlsx.readFile(tempFile);
    assert.ok(wb.SheetNames.includes('Rincian Per Shift'), 'Sheet Rincian Per Shift missing');
  } finally {
    if (fs.existsSync(tempFile)) fs.unlinkSync(tempFile);
  }
});

// Feature 38: Excel Export Supporting Sheet (Ringkasan & Performa SPD)
runner.register(T1, 'T1_F38_XLS_PERIODIC', 'Validates weekly/monthly groupings, SPD metrics, and payment percentage columns', async () => {
  const exporter = safeRequire('src/core/excelExporter.js');
  const exportFn = exporter.exportExcel || exporter.exportMultiSheetExcel || exporter.generateExcelWorkbook;
  assert.strictEqual(typeof exportFn, 'function', 'excelExporter.js must export exportExcel');
  const tempFile = path.join(__dirname, 'test', 'fixtures', 'generated_reports', 'test_f38.xlsx');
  
  if (fs.existsSync(tempFile)) fs.unlinkSync(tempFile);

  const mockRecap = {
    daily: [],
    shifts: [],
    periodic: {
      weekly: [{ period: 'Minggu 1', totalStruk: 131, totalPenjualan: 4965950 }],
      monthly: [{ period: '2026-11', totalStruk: 131, totalPenjualan: 4965950 }]
    },
    audit: { memberCredit: [], edcCards: [] }
  };
  try {
    await exportFn(mockRecap, tempFile);
    assert.ok(fs.existsSync(tempFile), 'Excel file not generated');
    const wb = xlsx.readFile(tempFile);
    assert.ok(wb.SheetNames.includes('Ringkasan & Performa SPD'), 'Sheet Ringkasan & Performa SPD missing');
  } finally {
    if (fs.existsSync(tempFile)) fs.unlinkSync(tempFile);
  }
});

// Feature 39: Excel Export Sheet 4 (Audit Kredit & Kartu EDC)
runner.register(T1, 'T1_F39_XLS_AUDIT', 'Validates Kredit Anggota and EDC Card transaction audit tables', async () => {
  const exporter = safeRequire('src/core/excelExporter.js');
  const exportFn = exporter.exportExcel || exporter.exportMultiSheetExcel || exporter.generateExcelWorkbook;
  assert.strictEqual(typeof exportFn, 'function', 'excelExporter.js must export exportExcel');
  const tempFile = path.join(__dirname, 'test', 'fixtures', 'generated_reports', 'test_f39.xlsx');
  
  if (fs.existsSync(tempFile)) fs.unlinkSync(tempFile);

  const mockRecap = {
    daily: [],
    shifts: [],
    periodic: { weekly: [], monthly: [] },
    audit: {
      memberCredit: [{ receiptNo: 1, date: '09-11-2026', memberName: 'ANGGOTA DEMO', amount: 78100 }],
      edcCards: [{ receiptNo: 2, date: '09-11-2026', type: 'CC', cardNo: '4000-****-****-0001', amount: 35600 }]
    }
  };
  try {
    await exportFn(mockRecap, tempFile);
    assert.ok(fs.existsSync(tempFile), 'Excel file not generated');
    const wb = xlsx.readFile(tempFile);
    assert.ok(wb.SheetNames.includes('Audit Kredit & Kartu EDC'), 'Sheet Audit Kredit & Kartu EDC missing');
  } finally {
    if (fs.existsSync(tempFile)) fs.unlinkSync(tempFile);
  }
});

// Feature 40: Portable Executable Packaging Target
runner.register(T1, 'T1_F40_PORTABLE_CONFIG', 'Validates package.json electron-builder configuration for win.target: "portable"', async () => {
  const pkgPath = path.resolve(__dirname, 'package.json');
  assert.ok(fs.existsSync(pkgPath), 'package.json not found');
  const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf8'));
  assert.ok(pkg.scripts && pkg.scripts.test, 'package.json must define scripts.test');
  assert.strictEqual(pkg.scripts.test, 'node test-qa.js');
  assert.ok(pkg.dependencies && pkg.dependencies.xlsx, 'package.json must include xlsx dependency');
  assert.ok(pkg.build && pkg.build.win && pkg.build.win.target, 'package.json must configure electron-builder win target');
  
  const targets = pkg.build.win.target;
  const hasPortable = Array.isArray(targets) 
    ? targets.some(t => (typeof t === 'string' && t === 'portable') || (t.target === 'portable'))
    : targets === 'portable';
  assert.ok(hasPortable, 'win.target must include "portable"');
});

// ============================================================================
// 5. TIER 2: Boundary & Corner Cases (14 Tests)
// ============================================================================

const T2 = 'Tier 2: Boundary & Corner Cases (14 Tests)';

// B01: Empty File Handling
runner.register(T2, 'T2_B01_EMPTY_FILE', '0-byte file rejected by guard, returns empty shifts without crash', async () => {
  const guard = safeRequire('src/core/securityGuard.js');
  const parser = safeRequire('src/core/parser.js');
  const emptyPath = path.join(__dirname, 'test', 'fixtures', 'blocked_files', 'empty.TXT');
  
  const validateFile = guard.validateLogFile || guard.validateFile;
  assert.strictEqual(typeof validateFile, 'function', 'securityGuard.js must export validateLogFile or validateFile');
  const guardRes = validateFile(emptyPath, __dirname);
  assert.strictEqual(guardRes.allowed, false, '0-byte file must be disallowed');

  const parseFn = parser.parsePOSLog || parser.parseLog;
  assert.strictEqual(typeof parseFn, 'function', 'parser.js must export parsePOSLog or parseLog');
  const res = parseFn(emptyPath);
  assert.ok(Array.isArray(res) && res.length === 0, 'Parser should return empty array for 0-byte file');
});

// B02: Missing Header
runner.register(T2, 'T2_B02_MISSING_HEADER', 'Log file missing INISIALISASI block is rejected and logged', async () => {
  const guard = safeRequire('src/core/securityGuard.js');
  const corruptPath = path.join(__dirname, 'test', 'fixtures', 'blocked_files', '02-corrupt.TXT');
  const validateFile = guard.validateLogFile || guard.validateFile;
  assert.strictEqual(typeof validateFile, 'function', 'securityGuard.js must export validateLogFile or validateFile');
  const res = validateFile(corruptPath, __dirname);
  assert.strictEqual(res.allowed, false);
});

// B03: Malformed Hyphen Dashes
runner.register(T2, 'T2_B03_MALFORMED_DASHES', 'Receipt demarcator matches header regex robustly without fixed dash count', async () => {
  const parser = safeRequire('src/core/parser.js');
  const parse = parser.parsePOSLog || parser.parseLog;
  assert.strictEqual(typeof parse, 'function', 'parser.js must export parsePOSLog or parseLog');
  
  // Varied dashes: 35, 43, 47 dashes
  const testText = `
============ INISIALISASI ==============
Station : 02       Tanggal : 09-11-2026 
Shift   : 1        Jam     :   07:02:19 
------------ INISIALISASI --------------
ID Kasir   : RAF                        
Nama Kasir : KASIR DEMO 1               
Cash Awal  : Rp. 228.000                
============ INISIALISASI ==============
-----------------------------------
 : 09-11-26/07:03:08 O8BM/00001/1/RAF
-------------------------------------------
ITEM 1                                 *
  #    1     10.000       0       10.000
TOTAL BELANJA .............:      10.000
PEMBAYARAN TUNAI           :      10.000
-----------------------------------------------
 : 09-11-26/07:05:12 O8BM/00002/1/RAF
----------------------------------------
ITEM 2                                 *
  #    1     20.000       0       20.000
TOTAL BELANJA .............:      20.000
PEMBAYARAN TUNAI           :      20.000
`;
  const shifts = parse(testText);
  const shift = Array.isArray(shifts) ? shifts[0] : shifts;
  assert.strictEqual(shift.receipts.length, 2, 'Should identify both receipts despite irregular dashes');
});

// B04: Active Shift Ending Abruptly at EOF
runner.register(T2, 'T2_B04_ACTIVE_SHIFT_EOF', 'Shift ending abruptly at EOF has isClosed=false and exact receipt count', async () => {
  const parser = safeRequire('src/core/parser.js');
  const parse = parser.parsePOSLog || parser.parseLog;
  assert.strictEqual(typeof parse, 'function', 'parser.js must export parsePOSLog or parseLog');
  
  const text = `
============ INISIALISASI ==============
Station : 02       Tanggal : 10-11-2026 
Shift   : 1        Jam     :   07:45:00 
------------ INISIALISASI --------------
ID Kasir   : RAF                        
Nama Kasir : KASIR DEMO 1               
Cash Awal  : Rp. 324.000                
============ INISIALISASI ==============
----------------------------------------
 : 10-11-26/07:46:04 O8BM/00001/1/RAF
----------------------------------------
ITEM A                                 *
  #    1     15.000       0       15.000
TOTAL BELANJA .............:      15.000
PEMBAYARAN TUNAI           :      15.000
`;
  const res = parse(text);
  const shift = Array.isArray(res) ? res[0] : res;
  assert.strictEqual(Boolean(shift.isClosed), false);
  assert.strictEqual(shift.closingSlip || null, null);
  assert.strictEqual(shift.receipts.length, 1);
});

// B05: Split Payment with Zero Change (No KEMBALI)
runner.register(T2, 'T2_B05_SPLIT_PAY_ZERO_CHANGE', 'Split payment with 2 lines and no KEMBALI allocates raw amounts directly', async () => {
  const reconciler = safeRequire('src/core/reconciler.js');
  const reconcile = reconciler.reconcileShift || reconciler.reconcile;
  assert.strictEqual(typeof reconcile, 'function', 'reconciler.js must export reconcileShift or reconcile');

  const shiftData = {
    station: '02', tanggal: '09-11-2026', dateKey: '20261109', shift: 2, cashAwal: 450000, isClosed: true,
    receipts: [{
      receiptNumber: 71, finalTotal: 5000, potProduk: 0, discTotStruk: 0, isPulsa: false, pulsaAmount: 0,
      payments: [
        { type: 'TUNAI', rawAmount: 500 },
        { type: 'EMONEY_QRIS', rawAmount: 4500 }
      ],
      rawLines: ['L1', 'L2']
    }]
  };
  const rec = reconcile(shiftData);
  assert.strictEqual(rec.tunai, 500);
  assert.strictEqual(rec.emoneyQris, 4500);
});

// B06: Single Cash Payment with Large Tender and Change
runner.register(T2, 'T2_B06_SINGLE_PAY_LARGE_TENDER', 'Single cash payment with 100k tendered on 15k total allocates 15k to Tunai', async () => {
  const reconciler = safeRequire('src/core/reconciler.js');
  const reconcile = reconciler.reconcileShift || reconciler.reconcile;
  assert.strictEqual(typeof reconcile, 'function', 'reconciler.js must export reconcileShift or reconcile');

  const shiftData = {
    station: '02', tanggal: '09-11-2026', dateKey: '20261109', shift: 1, cashAwal: 200000, isClosed: true,
    receipts: [{
      receiptNumber: 1, finalTotal: 15000, potProduk: 0, discTotStruk: 0, isPulsa: false, pulsaAmount: 0,
      payments: [{ type: 'TUNAI', rawAmount: 100000 }], // Tender 100.000, Change 85.000
      rawLines: ['L1', 'L2']
    }]
  };
  const rec = reconcile(shiftData);
  assert.strictEqual(rec.tunai, 15000, 'Single payment must allocate net total (15000), not raw tender amount');
});

// B07: Corrupt Control Bytes Scattered in Receipt
runner.register(T2, 'T2_B07_CORRUPT_CONTROL_BYTES', 'Non-printable control bytes scattered in receipt are cleanly stripped', async () => {
  const parser = safeRequire('src/core/parser.js');
  const cleanFn = parser.cleanEscPos || parser.sanitize || parser.stripEscPos;
  assert.strictEqual(typeof cleanFn, 'function', 'parser.js must export cleanEscPos, sanitize, or stripEscPos');

  const dirty = "TITAN\x01\x02 EKSEKUTIF\x06\x07 MART \x1b!\x01TOTAL: \x1d\x0050.000\x00";
  const clean = cleanFn(dirty);
  assert.ok(clean.includes('TITAN EKSEKUTIF MART'));
  assert.ok(clean.includes('TOTAL: 50.000'));
  assert.ok(!clean.includes('\x01') && !clean.includes('\x02') && !clean.includes('\x1b'));
});

// B08: System Directory Blocking
runner.register(T2, 'T2_B08_SYSTEM_DIR_BLOCKING', 'Attempt to validate or read file in C:\\Windows or Program Files is blocked', async () => {
  const guard = safeRequire('src/core/securityGuard.js');
  const validateFile = guard.validateLogFile || guard.validateFile;
  assert.strictEqual(typeof validateFile, 'function', 'securityGuard.js must export validateLogFile or validateFile');
  
  const sysPath1 = 'C:\\Windows\\System32\\02-20261109.TXT';
  const sysPath2 = 'C:\\Program Files\\02-20261109.TXT';

  const res1 = validateFile(sysPath1, 'C:\\allowed_folder');
  assert.strictEqual(res1.allowed, false, 'Files in Windows directory must be blocked');
  
  const res2 = validateFile(sysPath2, 'C:\\allowed_folder');
  assert.strictEqual(res2.allowed, false, 'Files in Program Files must be blocked');
});

// B09: Non-TXT Extensions Blocked
runner.register(T2, 'T2_B09_NON_TXT_EXTENSION', 'Files with extensions .pdf, .csv, .bat, .exe are blocked and logged', async () => {
  const guard = safeRequire('src/core/securityGuard.js');
  const validateFile = guard.validateLogFile || guard.validateFile;
  assert.strictEqual(typeof validateFile, 'function', 'securityGuard.js must export validateLogFile or validateFile');

  const blockedList = ['report.pdf', 'data.csv', 'script.bat', 'run.exe'];
  for (const f of blockedList) {
    const res = validateFile(path.join(__dirname, 'test', 'fixtures', 'blocked_files', f), __dirname);
    assert.strictEqual(res.allowed, false, `File ${f} must be blocked`);
  }
});

// B10: Negative Variance Calculation
runner.register(T2, 'T2_B10_NEGATIVE_VARIANCE', 'Kas Aktual less than Tunai computes negative variance and KURANG badge', async () => {
  const reconciler = safeRequire('src/core/reconciler.js');
  assert.strictEqual(typeof reconciler.calculateVariance, 'function', 'reconciler.js must export calculateVariance');
  assert.strictEqual(typeof reconciler.getVarianceStatus, 'function', 'reconciler.js must export getVarianceStatus');
  const calcVariance = reconciler.calculateVariance;
  const getBadge = reconciler.getVarianceStatus;

  const v = calcVariance(894000, 923600);
  assert.strictEqual(v, -29600);
  assert.ok(JSON.stringify(getBadge(v)).includes('KURANG'));
});

// B11: Positive Variance Calculation
runner.register(T2, 'T2_B11_POSITIVE_VARIANCE', 'Kas Aktual greater than Tunai computes positive variance and LEBIH badge', async () => {
  const reconciler = safeRequire('src/core/reconciler.js');
  assert.strictEqual(typeof reconciler.calculateVariance, 'function', 'reconciler.js must export calculateVariance');
  assert.strictEqual(typeof reconciler.getVarianceStatus, 'function', 'reconciler.js must export getVarianceStatus');
  const calcVariance = reconciler.calculateVariance;
  const getBadge = reconciler.getVarianceStatus;

  const v = calcVariance(600000, 599700);
  assert.strictEqual(v, 300);
  assert.ok(JSON.stringify(getBadge(v)).includes('LEBIH'));
});

// B12: Zero Variance Calculation
runner.register(T2, 'T2_B12_ZERO_VARIANCE', 'Kas Aktual equal to Tunai computes 0 variance and PAS badge', async () => {
  const reconciler = safeRequire('src/core/reconciler.js');
  assert.strictEqual(typeof reconciler.calculateVariance, 'function', 'reconciler.js must export calculateVariance');
  assert.strictEqual(typeof reconciler.getVarianceStatus, 'function', 'reconciler.js must export getVarianceStatus');
  const calcVariance = reconciler.calculateVariance;
  const getBadge = reconciler.getVarianceStatus;

  const v = calcVariance(500000, 500000);
  assert.strictEqual(v, 0);
  assert.ok(JSON.stringify(getBadge(v)).includes('PAS'));
});

// B13: Station Code Range Validation
runner.register(T2, 'T2_B13_STATION_CODE_RANGE', 'Valid station codes from 01 through 99 are accepted', async () => {
  const guard = safeRequire('src/core/securityGuard.js');
  assert.strictEqual(typeof guard.isValidLogFilename, 'function', 'securityGuard.js must export isValidLogFilename');
  const isValid = guard.isValidLogFilename;

  assert.strictEqual(isValid('01-20261109.TXT'), true);
  assert.strictEqual(isValid('02-20261109.TXT'), true);
  assert.strictEqual(isValid('50-20261109.TXT'), true);
  assert.strictEqual(isValid('99-20261109.TXT'), true);
  assert.strictEqual(isValid('001-20261109.TXT'), false);
  assert.strictEqual(isValid('1-20261109.TXT'), false);
});

// B14: Zero Receipt Shift
runner.register(T2, 'T2_B14_ZERO_RECEIPT_SHIFT', 'Shift with INISIALISASI and SLIP PENJUALAN but 0 receipts handles without error', async () => {
  const parser = safeRequire('src/core/parser.js');
  const reconciler = safeRequire('src/core/reconciler.js');
  const parse = parser.parsePOSLog || parser.parseLog;
  const reconcile = reconciler.reconcileShift || reconciler.reconcile;
  assert.strictEqual(typeof parse, 'function', 'parser.js must export parsePOSLog or parseLog');
  assert.strictEqual(typeof reconcile, 'function', 'reconciler.js must export reconcileShift or reconcile');

  const emptyShiftText = `
============ INISIALISASI ==============
Station : 02       Tanggal : 09-11-2026 
Shift   : 1        Jam     :   07:00:00 
------------ INISIALISASI --------------
ID Kasir   : RAF                        
Nama Kasir : KASIR DEMO 1               
Cash Awal  : Rp. 200.000                
============ INISIALISASI ==============
=========== SLIP PENJUALAN =============
Tgl Closing : 09-11-2026  07:05:00
- Kas Aktual                         200.000
VARIANCE                                   0
TOTAL STRUK                                0
`;
  const shifts = parse(emptyShiftText);
  const shift = Array.isArray(shifts) ? shifts[0] : shifts;
  assert.strictEqual(shift.receipts.length, 0);
  const rec = reconcile(shift);
  assert.strictEqual(rec.tunai, 0);
  assert.strictEqual(rec.totalPembayaranMasuk, 0);
  assert.strictEqual(rec.penjualanBersihPOS, 0);
  assert.strictEqual(rec.estimasiKasLaci, 200000);
});

// ============================================================================
// 6. TIER 3: Cross-Feature Combinations (6 Tests)
// ============================================================================

const T3 = 'Tier 3: Cross-Feature Combinations (6 Tests)';

// C01: Pulsa + Member Credit Combination
runner.register(T3, 'T3_C01_PULSA_AND_MEMBER_CREDIT', 'Pulsa virtual product paid via PEMBAYARAN KREDIT isolates pulsa from Div 1-4', async () => {
  const reconciler = safeRequire('src/core/reconciler.js');
  const reconcile = reconciler.reconcileShift || reconciler.reconcile;
  assert.strictEqual(typeof reconcile, 'function', 'reconciler.js must export reconcileShift or reconcile');

  const shiftData = {
    station: '02', tanggal: '09-11-2026', dateKey: '20261109', shift: 2, cashAwal: 450000, isClosed: true,
    receipts: [{
      receiptNumber: 24, finalTotal: 15000, potProduk: 0, discTotStruk: 0, isPulsa: true, pulsaAmount: 15000,
      payments: [{
        type: 'KREDIT', rawAmount: 15000,
        details: { namaAnggota: 'ANGGOTA DEMO', memberNo: '00123' }
      }],
      rawLines: ['PULSA LINE']
    }]
  };
  const rec = reconcile(shiftData);
  assert.strictEqual(rec.penjPulsa, 15000);
  assert.strictEqual(rec.kreditAnggota, 15000);
  assert.strictEqual(rec.totalPembayaranMasuk, 15000);
  // Net sales formula: (Total Pembayaran - Pulsa) + Pot.Produk + Disc.Tot.Struk = (15000 - 15000) + 0 = 0
  assert.strictEqual(rec.penjualanBersihPOS, 0);
});

// C02: Discounts + Split Payment Combination
runner.register(T3, 'T3_C02_DISCOUNTS_AND_SPLIT_PAY', 'Receipt with item discount, slip discount, and split payment (Tunai + EMoney)', async () => {
  const reconciler = safeRequire('src/core/reconciler.js');
  const reconcile = reconciler.reconcileShift || reconciler.reconcile;
  assert.strictEqual(typeof reconcile, 'function', 'reconciler.js must export reconcileShift or reconcile');

  const shiftData = {
    station: '02', tanggal: '09-11-2026', dateKey: '20261109', shift: 1, cashAwal: 100000, isClosed: true,
    receipts: [{
      receiptNumber: 50, finalTotal: 47000, potProduk: 2000, discTotStruk: 1000, isPulsa: false, pulsaAmount: 0,
      payments: [
        { type: 'TUNAI', rawAmount: 2000 },
        { type: 'EMONEY_QRIS', rawAmount: 45000 }
      ],
      rawLines: ['SPLIT LINE 1', 'SPLIT LINE 2']
    }]
  };
  const rec = reconcile(shiftData);
  assert.strictEqual(rec.tunai, 2000);
  assert.strictEqual(rec.emoneyQris, 45000);
  assert.strictEqual(rec.potProduk, 2000);
  assert.strictEqual(rec.discTotStruk, 1000);
  assert.strictEqual(rec.totalPembayaranMasuk, 47000);
  // Net sales formula: (47000 - 0) + 2000 + 1000 = 50000
  assert.strictEqual(rec.penjualanBersihPOS, 50000);
});

// C03: Active Shift + Cash Drawer Simulator
runner.register(T3, 'T3_C03_ACTIVE_SHIFT_AND_SIMULATOR', 'Active shift parsed + cashier enters denomination breakdown', async () => {
  const reconciler = safeRequire('src/core/reconciler.js');
  assert.strictEqual(typeof reconciler.calculateDenominations, 'function', 'reconciler.js must export calculateDenominations');
  assert.strictEqual(typeof reconciler.calculateVariance, 'function', 'reconciler.js must export calculateVariance');
  assert.strictEqual(typeof reconciler.getVarianceStatus, 'function', 'reconciler.js must export getVarianceStatus');
  const calcDenoms = reconciler.calculateDenominations;
  const calcVariance = reconciler.calculateVariance;
  const getBadge = reconciler.getVarianceStatus;

  // In active shift 02-20261110-3.TXT, parsed Tunai is 330.000
  const tunaiParsed = 330000;
  // Cashier inputs: 3x 100k (300k), 1x 20k (20k), 2x 2k (4k) = 324.000
  const denomCounts = { '100000': 3, '20000': 1, '2000': 2 };
  const kasAktual = calcDenoms(denomCounts);
  assert.strictEqual(kasAktual, 324000);

  const variance = calcVariance(kasAktual, tunaiParsed);
  assert.strictEqual(variance, -6000);
  assert.ok(JSON.stringify(getBadge(variance)).includes('KURANG'));
});

// C04: Directory Watcher + Security Guard
runner.register(T3, 'T3_C04_WATCHER_AND_SECURITY_GUARD', 'Watcher scans mixed directory: blocks non-receipts and selects largest valid log', async () => {
  const guard = safeRequire('src/core/securityGuard.js');
  const watcher = safeRequire('src/core/watcher.js');
  const validateFile = guard.validateLogFile || guard.validateFile;
  const selectLargest = watcher.selectLargestLogFile || watcher.getLargestFile;
  assert.strictEqual(typeof validateFile, 'function', 'securityGuard.js must export validateLogFile or validateFile');
  assert.strictEqual(typeof selectLargest, 'function', 'watcher.js must export selectLargestLogFile or getLargestFile');

  const mockDir = [
    { name: '02-20261109.TXT', size: 10240, fullPath: 'C:/pos/02-20261109.TXT' },
    { name: '02-20261109-10.TXT', size: 93396, fullPath: 'C:/pos/02-20261109-10.TXT' },
    { name: 'notes.docx', size: 15000, fullPath: 'C:/pos/notes.docx' },
    { name: '02-corrupt.TXT', size: 500, fullPath: 'C:/pos/02-corrupt.TXT' }
  ];

  // Security guard check
  const allowedFiles = mockDir.filter(f => validateFile(f.fullPath, 'C:/pos').allowed);
  assert.strictEqual(allowedFiles.length, 2, 'Only 2 valid POS logs should pass guard');
  
  // Watcher selects largest
  const bestFile = selectLargest(allowedFiles);
  const bestName = typeof bestFile === 'string' ? path.basename(bestFile) : (bestFile.name || bestFile.fileName);
  assert.strictEqual(bestName, '02-20261109-10.TXT');
});

// C05: History Cache & Invalidation
runner.register(T3, 'T3_C05_CACHE_AND_REPARSING', 'Indexer returns cache on identical mtime/size, invalidates when modified', async () => {
  const cache = safeRequire('src/core/cache.js');
  const setCached = cache.setCachedShift || cache.setCache;
  const getCached = cache.getCachedShift || cache.getCache;
  assert.strictEqual(typeof setCached, 'function', 'cache.js must export setCachedShift or setCache');
  assert.strictEqual(typeof getCached, 'function', 'cache.js must export getCachedShift or getCache');

  const testKey = '20261109_combo';
  const data = { totalStruk: 131, totalSales: 4965950 };
  setCached(testKey, 93396, 1700000000, data);

  // 1. Identical size & mtime -> cache hit
  const hit = getCached(testKey, 93396, 1700000000);
  assert.deepStrictEqual(hit, data);

  // 2. Modified size (e.g., active log updated) -> cache miss (invalidation)
  const missOnSize = getCached(testKey, 94000, 1700000000);
  assert.strictEqual(missOnSize, null);

  // 3. Update cache with new size
  setCached(testKey, 94000, 1700000050, { ...data, totalStruk: 132 });
  const hitUpdated = getCached(testKey, 94000, 1700000050);
  assert.strictEqual(hitUpdated.totalStruk, 132);
});

// C06: Excel Export Full Dataset Integration
runner.register(T3, 'T3_C06_EXCEL_EXPORT_FULL_DATASET', 'Generates valid multi-sheet Excel matching combined multi-day dataset', async () => {
  const exporter = safeRequire('src/core/excelExporter.js');
  const exportFn = exporter.exportExcel || exporter.exportMultiSheetExcel || exporter.generateExcelWorkbook;
  assert.strictEqual(typeof exportFn, 'function', 'excelExporter.js must export exportExcel');
  const tempPath = path.join(__dirname, 'test', 'fixtures', 'generated_reports', 'e2e_combo_dataset.xlsx');

  if (fs.existsSync(tempPath)) fs.unlinkSync(tempPath);

  const fullDataset = {
    daily: [
      { tanggal: '09-11-2026', totalStruk: 131, penjBersihPOS: 4965950, penjPulsa: 47000, totalDiskon: 63200, tunai: 1523300, emoneyQris: 3021150, debitCard: 0, creditCard: 295200, kreditAnggota: 110100, totalPembayaran: 4949750, totalVariance: -29300 },
      { tanggal: '10-11-2026', totalStruk: 46, penjBersihPOS: 1484400, penjPulsa: 0, totalDiskon: 19650, tunai: 330000, emoneyQris: 1012250, debitCard: 122500, creditCard: 0, kreditAnggota: 0, totalPembayaran: 1464750, totalVariance: 0 }
    ],
    shifts: [
      { tanggal: '09-11-2026', shift: 1, idKasir: 'K01', namaKasir: 'KASIR DEMO 1', status: 'CLOSED', cashAwal: 228000, tunai: 599700, kasAktual: 600000, variance: 300, totalStruk: 60 },
      { tanggal: '09-11-2026', shift: 2, idKasir: 'K02', namaKasir: 'KASIR DEMO 2', status: 'CLOSED', cashAwal: 450000, tunai: 923600, kasAktual: 894000, variance: -29600, totalStruk: 71 },
      { tanggal: '10-11-2026', shift: 1, idKasir: 'K01', namaKasir: 'KASIR DEMO 1', status: 'ACTIVE', cashAwal: 324000, tunai: 330000, kasAktual: 330000, variance: 0, totalStruk: 46 }
    ],
    periodic: {
      weekly: [{ period: 'Minggu 1', totalStruk: 177, totalPenjualan: 6450350 }],
      monthly: [{ period: '2026-11', totalStruk: 177, totalPenjualan: 6450350 }]
    },
    audit: {
      memberCredit: [{ receiptNo: 3, date: '09-11-2026', memberName: 'ANGGOTA DEMO', amount: 78100 }],
      edcCards: [{ receiptNo: 10, date: '10-11-2026', type: 'DC', cardNo: '4000-****-****-0001', amount: 122500 }]
    }
  };

  try {
    await exportFn(fullDataset, tempPath);
    assert.ok(fs.existsSync(tempPath), 'Excel output file missing');
    const wb = xlsx.readFile(tempPath);
    assert.strictEqual(wb.SheetNames.length, 4, 'Single-month workbook must contain 1 monthly sheet + 3 supporting sheets');
    assert.ok(wb.SheetNames.includes('NOV-26'));
    assert.ok(wb.SheetNames.includes('Rincian Per Shift'));
    assert.ok(wb.SheetNames.includes('Ringkasan & Performa SPD'));
    assert.ok(wb.SheetNames.includes('Audit Kredit & Kartu EDC'));
  } finally {
    if (fs.existsSync(tempPath)) fs.unlinkSync(tempPath);
  }
});

// ============================================================================
// 7. TIER 4: Real-World Acceptance Benchmarks (5 Tests)
// ============================================================================

const T4 = 'Tier 4: Real-World Acceptance Benchmarks (5 Tests)';

// Benchmark 1: Shift 1 Closed (02-20261109-10.TXT)
runner.register(T4, 'T4_R01_BENCHMARK_SHIFT1_CLOSED', '02-20261109-10.TXT Shift 1 matches PRD Section 7 numerical benchmarks', async () => {
  const parser = safeRequire('src/core/parser.js');
  const reconciler = safeRequire('src/core/reconciler.js');
  const samplePath = getSampleLogPath(1);
  if (!samplePath) return; // Local real POS log excluded from public repo via .gitignore

  const parseFn = parser.parsePOSLog || parser.parseLog;
  const reconcileFn = reconciler.reconcileShift || reconciler.reconcile;
  assert.strictEqual(typeof parseFn, 'function', 'parser.js must export parsePOSLog or parseLog');
  assert.strictEqual(typeof reconcileFn, 'function', 'reconciler.js must export reconcileShift or reconcile');

  const rawShifts = parseFn(samplePath);
  assert.ok(Array.isArray(rawShifts) && rawShifts.length >= 1, 'Expected at least 1 shift parsed');
  const shift1Raw = rawShifts[0];

  assert.strictEqual(Boolean(shift1Raw.isClosed), true, 'Shift 1 must be CLOSED');
  assert.ok(shift1Raw.idKasir && shift1Raw.idKasir.length > 0, 'Cashier ID must be present');
  assert.ok(shift1Raw.namaKasir && shift1Raw.namaKasir.length > 0, 'Cashier name must be present');
  assert.strictEqual(shift1Raw.receipts.length, 60, 'Shift 1 must have exactly 60 receipts');
  assert.strictEqual(Number(shift1Raw.cashAwal), 228000, 'Cash Awal must be 228.000');
  assert.strictEqual(shift1Raw.dateKey, '20261109', 'Shift 1 dateKey must be 20261109');
  assert.ok(Array.isArray(shift1Raw.receipts[0].rawLines) && shift1Raw.receipts[0].rawLines.length > 0, 'receipt.rawLines must be non-empty string array');

  const s1 = reconcileFn(shift1Raw);
  assert.strictEqual(s1.shiftMeta, shift1Raw, 'ShiftReconciliation.shiftMeta must reference shift raw data');
  assert.strictEqual(s1.penjualanBersihPOS, 1826550, 'Penj. Bersih POS (Div 1-4) must be 1.826.550');
  assert.strictEqual(s1.penjPulsa, 15000, 'Penj. Pulsa must be 15.000');
  assert.strictEqual(s1.potProduk, 12750, 'Potongan Produk must be 12.750');
  assert.strictEqual(s1.discTotStruk, 2800, 'Disc.Tot.Struk must be 2.800');
  assert.strictEqual(s1.totalDiskon, 15550, 'Total Diskon must be 15.550');
  assert.strictEqual(s1.totalPembayaranMasuk, 1826000, 'Total Pembayaran Masuk must be 1.826.000');
  assert.strictEqual(s1.tunai, 599700, 'Tunai must be 599.700');
  assert.strictEqual(s1.emoneyQris, 1112600, 'E-Money & QRIS must be 1.112.600');
  assert.strictEqual(s1.creditCard, 35600, 'Credit Card must be 35.600');
  assert.strictEqual(s1.debitCard, 0, 'Debit Card must be 0');
  assert.strictEqual(s1.kreditAnggota, 78100, 'Kredit Anggota must be 78.100');
  assert.strictEqual(Number(s1.kasAktual), 600000, 'Kas Aktual must be 600.000');
  assert.strictEqual(s1.variance, 300, 'Variance must be +300');

  // Interface Contract: paymentCounts
  assert.ok(s1.paymentCounts, 'Shift 1 paymentCounts must exist');
  assert.strictEqual(s1.paymentCounts.tunai, 25, 'Shift 1 Tunai count must be 25');
  assert.strictEqual(s1.paymentCounts.emoneyQris, 32, 'Shift 1 E-Money count must be 32');
  assert.strictEqual(s1.paymentCounts.creditCard, 1, 'Shift 1 Credit Card count must be 1');
  assert.strictEqual(s1.paymentCounts.debitCard, 0, 'Shift 1 Debit Card count must be 0');
  assert.strictEqual(s1.paymentCounts.kreditAnggota, 2, 'Shift 1 Kredit Anggota count must be 2');
  assert.strictEqual(s1.paymentCounts.split, 0, 'Shift 1 Split count must be 0');
});

// Benchmark 2: Shift 2 Closed with Split Payments (02-20261109-10.TXT)
runner.register(T4, 'T4_R02_BENCHMARK_SHIFT2_CLOSED', '02-20261109-10.TXT Shift 2 matches PRD Section 7 numerical benchmarks (Split payments #61, #71)', async () => {
  const parser = safeRequire('src/core/parser.js');
  const reconciler = safeRequire('src/core/reconciler.js');
  const samplePath = getSampleLogPath(1);
  if (!samplePath) return; // Local real POS log excluded from public repo via .gitignore

  const parseFn = parser.parsePOSLog || parser.parseLog;
  const reconcileFn = reconciler.reconcileShift || reconciler.reconcile;
  assert.strictEqual(typeof parseFn, 'function', 'parser.js must export parsePOSLog or parseLog');
  assert.strictEqual(typeof reconcileFn, 'function', 'reconciler.js must export reconcileShift or reconcile');

  const rawShifts = parseFn(samplePath);
  assert.ok(Array.isArray(rawShifts) && rawShifts.length >= 2, 'Expected 2 shifts parsed in log 1');
  const shift2Raw = rawShifts[1];

  assert.strictEqual(Boolean(shift2Raw.isClosed), true, 'Shift 2 must be CLOSED');
  assert.ok(shift2Raw.idKasir && shift2Raw.idKasir.length > 0, 'Cashier ID must be present');
  assert.ok(shift2Raw.namaKasir && shift2Raw.namaKasir.length > 0, 'Cashier name must be present');
  assert.strictEqual(shift2Raw.receipts.length, 71, 'Shift 2 must have exactly 71 receipts');
  assert.strictEqual(Number(shift2Raw.cashAwal), 450000, 'Cash Awal must be 450.000');
  assert.strictEqual(shift2Raw.dateKey, '20261109', 'Shift 2 dateKey must be 20261109');
  assert.ok(Array.isArray(shift2Raw.receipts[0].rawLines) && shift2Raw.receipts[0].rawLines.length > 0, 'receipt.rawLines must be non-empty string array');

  // Verify split payments on receipt #61 and receipt #71
  const r61 = shift2Raw.receipts.find(r => r.receiptNumber === 61 || r.receiptIndex === 61);
  assert.ok(r61, 'Receipt #61 not found');
  assert.strictEqual(r61.payments.length, 2, 'Receipt #61 must have 2 split payment lines');
  
  const r71 = shift2Raw.receipts.find(r => r.receiptNumber === 71 || r.receiptIndex === 71);
  assert.ok(r71, 'Receipt #71 not found');
  assert.strictEqual(r71.payments.length, 2, 'Receipt #71 must have 2 split payment lines');

  const s2 = reconcileFn(shift2Raw);
  assert.strictEqual(s2.shiftMeta, shift2Raw, 'ShiftReconciliation.shiftMeta must reference shift raw data');
  assert.strictEqual(s2.penjualanBersihPOS, 3139400, 'Penj. Bersih POS (Div 1-4) must be 3.139.400');
  assert.strictEqual(s2.penjPulsa, 32000, 'Penj. Pulsa must be 32.000');
  assert.strictEqual(s2.potProduk, 42050, 'Potongan Produk must be 42.050');
  assert.strictEqual(s2.discTotStruk, 5600, 'Disc.Tot.Struk must be 5.600');
  assert.strictEqual(s2.totalDiskon, 47650, 'Total Diskon must be 47.650');
  assert.strictEqual(s2.totalPembayaranMasuk, 3123750, 'Total Pembayaran Masuk must be 3.123.750');
  assert.strictEqual(s2.tunai, 923600, 'Tunai must be 923.600');
  assert.strictEqual(s2.emoneyQris, 1908550, 'E-Money & QRIS must be 1.908.550');
  assert.strictEqual(s2.creditCard, 259600, 'Credit Card must be 259.600');
  assert.strictEqual(s2.debitCard, 0, 'Debit Card must be 0');
  assert.strictEqual(s2.kreditAnggota, 32000, 'Kredit Anggota must be 32.000');
  assert.strictEqual(Number(s2.kasAktual), 894000, 'Kas Aktual must be 894.000');
  assert.strictEqual(s2.variance, -29600, 'Variance must be -29.600');

  // Interface Contract: paymentCounts
  assert.ok(s2.paymentCounts, 'Shift 2 paymentCounts must exist');
  assert.strictEqual(s2.paymentCounts.tunai, 30, 'Shift 2 Tunai count must be 30');
  assert.strictEqual(s2.paymentCounts.emoneyQris, 39, 'Shift 2 E-Money count must be 39');
  assert.strictEqual(s2.paymentCounts.creditCard, 3, 'Shift 2 Credit Card count must be 3');
  assert.strictEqual(s2.paymentCounts.debitCard, 0, 'Shift 2 Debit Card count must be 0');
  assert.strictEqual(s2.paymentCounts.kreditAnggota, 1, 'Shift 2 Kredit Anggota count must be 1');
  assert.strictEqual(s2.paymentCounts.split, 2, 'Shift 2 Split count must be 2');
});

// Benchmark 3: Active Shift (02-20261110-3.TXT)
runner.register(T4, 'T4_R03_BENCHMARK_ACTIVE_SHIFT', '02-20261110-3.TXT Shift 1 matches ACTIVE unclosed benchmarks (exactly 46 receipts)', async () => {
  const parser = safeRequire('src/core/parser.js');
  const reconciler = safeRequire('src/core/reconciler.js');
  const samplePath = getSampleLogPath(2);
  if (!samplePath) return; // Local real POS log excluded from public repo via .gitignore

  const parseFn = parser.parsePOSLog || parser.parseLog;
  const reconcileFn = reconciler.reconcileShift || reconciler.reconcile;
  assert.strictEqual(typeof parseFn, 'function', 'parser.js must export parsePOSLog or parseLog');
  assert.strictEqual(typeof reconcileFn, 'function', 'reconciler.js must export reconcileShift or reconcile');

  const rawShifts = parseFn(samplePath);
  assert.ok(Array.isArray(rawShifts) && rawShifts.length >= 1, 'Expected active shift parsed');
  const shiftActiveRaw = rawShifts[0];

  assert.strictEqual(Boolean(shiftActiveRaw.isClosed), false, 'Shift must be ACTIVE (isClosed=false)');
  assert.strictEqual(shiftActiveRaw.closingSlip || null, null, 'Closing slip must be null');
  assert.ok(shiftActiveRaw.idKasir && shiftActiveRaw.idKasir.length > 0, 'Cashier ID must be present');
  assert.strictEqual(shiftActiveRaw.receipts.length, 46, 'Must contain exactly 46 receipts, NO phantom #47');
  assert.strictEqual(Number(shiftActiveRaw.cashAwal), 324000, 'Cash Awal must be 324.000');
  assert.strictEqual(shiftActiveRaw.dateKey, '20261110', 'Active shift dateKey must be 20261110');
  assert.ok(Array.isArray(shiftActiveRaw.receipts[0].rawLines) && shiftActiveRaw.receipts[0].rawLines.length > 0, 'receipt.rawLines must be non-empty string array');

  const sActive = reconcileFn(shiftActiveRaw);
  assert.strictEqual(sActive.shiftMeta, shiftActiveRaw, 'ShiftReconciliation.shiftMeta must reference shift raw data');
  assert.strictEqual(sActive.tunai, 330000, 'Tunai must be 330.000');
  assert.strictEqual(sActive.emoneyQris, 1012250, 'E-Money & QRIS must be 1.012.250');
  assert.strictEqual(sActive.debitCard, 122500, 'Debit Card must be 122.500');
  assert.strictEqual(sActive.creditCard, 0, 'Credit Card must be 0');
  assert.strictEqual(sActive.kreditAnggota, 0, 'Kredit Anggota must be 0');
  assert.strictEqual(sActive.totalPembayaranMasuk, 1464750, 'Total Pembayaran Masuk must be 1.464.750');
  assert.strictEqual(sActive.penjPulsa, 0, 'Penj. Pulsa must be 0');
  assert.strictEqual(sActive.potProduk, 19650, 'Potongan Produk must be 19.650');
  assert.strictEqual(sActive.discTotStruk, 0, 'Disc.Tot.Struk must be 0');
  assert.strictEqual(sActive.penjualanBersihPOS, 1484400, 'Penj. Bersih POS (Div 1-4) must be 1.484.400');
  assert.strictEqual(sActive.estimasiKasLaci, 654000, 'Estimasi Uang Tunai di Laci must be 654.000');

  // Interface Contract: paymentCounts
  assert.ok(sActive.paymentCounts, 'Active Shift paymentCounts must exist');
  assert.strictEqual(sActive.paymentCounts.tunai, 20, 'Active Shift Tunai count must be 20');
  assert.strictEqual(sActive.paymentCounts.emoneyQris, 25, 'Active Shift E-Money count must be 25');
  assert.strictEqual(sActive.paymentCounts.debitCard, 1, 'Active Shift Debit Card count must be 1');
  assert.strictEqual(sActive.paymentCounts.creditCard, 0, 'Active Shift Credit Card count must be 0');
  assert.strictEqual(sActive.paymentCounts.kreditAnggota, 0, 'Active Shift Kredit Anggota count must be 0');
  assert.strictEqual(sActive.paymentCounts.split, 0, 'Active Shift Split count must be 0');
});

// Benchmark 4: Security Audit Log Ingestion
runner.register(T4, 'T4_R04_SECURITY_AUDIT_LOG', 'Directory scan populates valid logs into available dates and logs blocked files', async () => {
  const guard = safeRequire('src/core/securityGuard.js');
  const watcher = safeRequire('src/core/watcher.js');
  const scanFn = watcher.scanDirectory || watcher.scanLogFolder;
  assert.strictEqual(typeof scanFn, 'function', 'watcher.js must export scanDirectory or scanLogFolder');

  const fixtureDir = path.join(__dirname, 'test', 'fixtures');
  const scanResult = scanFn(fixtureDir);
  if (getSampleLogPath(1)) {
    assert.ok(scanResult.availableDates && scanResult.availableDates.length > 0, 'Should find available dates from valid logs');
  }
  
  const audit = typeof guard.getBlockedFilesAudit === 'function' ? guard.getBlockedFilesAudit() : (guard.blockedFiles || []);
  assert.ok(Array.isArray(audit), 'Audit log must be an array');
});

// Benchmark 5: Multi-Sheet Excel Workbook Export Integrity
runner.register(T4, 'T4_R05_EXCEL_4_SHEETS_EXPORT', 'Multi-day export produces valid .xlsx containing all 4 sheets with correct headers', async () => {
  const exporter = safeRequire('src/core/excelExporter.js');
  const exportFn = exporter.exportExcel || exporter.exportMultiSheetExcel || exporter.generateExcelWorkbook;
  assert.strictEqual(typeof exportFn, 'function', 'excelExporter.js must export exportExcel');
  const outputPath = path.join(__dirname, 'test', 'fixtures', 'generated_reports', 'e2e_benchmark_recap.xlsx');

  if (fs.existsSync(outputPath)) fs.unlinkSync(outputPath);

  const recapData = {
    daily: [
      { tanggal: '09-11-2026', totalStruk: 131, penjBersihPOS: 4965950, penjPulsa: 47000, totalDiskon: 63200, tunai: 1523300, emoneyQris: 3021150, debitCard: 0, creditCard: 295200, kreditAnggota: 110100, totalPembayaran: 4949750, totalVariance: -29300 },
      { tanggal: '10-11-2026', totalStruk: 46, penjBersihPOS: 1484400, penjPulsa: 0, totalDiskon: 19650, tunai: 330000, emoneyQris: 1012250, debitCard: 122500, creditCard: 0, kreditAnggota: 0, totalPembayaran: 1464750, totalVariance: 0 }
    ],
    shifts: [
      { tanggal: '09-11-2026', shift: 1, idKasir: 'K01', namaKasir: 'KASIR DEMO 1', status: 'CLOSED', cashAwal: 228000, tunai: 599700, kasAktual: 600000, variance: 300, totalStruk: 60 },
      { tanggal: '09-11-2026', shift: 2, idKasir: 'K02', namaKasir: 'KASIR DEMO 2', status: 'CLOSED', cashAwal: 450000, tunai: 923600, kasAktual: 894000, variance: -29600, totalStruk: 71 },
      { tanggal: '10-11-2026', shift: 1, idKasir: 'K01', namaKasir: 'KASIR DEMO 1', status: 'ACTIVE', cashAwal: 324000, tunai: 330000, kasAktual: 330000, variance: 0, totalStruk: 46 }
    ],
    periodic: {
      weekly: [{ period: 'Minggu 1', totalStruk: 177, totalPenjualan: 6450350 }],
      monthly: [{ period: '2026-11', totalStruk: 177, totalPenjualan: 6450350 }]
    },
    audit: {
      memberCredit: [{ receiptNo: 3, date: '09-11-2026', memberName: 'ANGGOTA DEMO', amount: 78100 }],
      edcCards: [{ receiptNo: 10, date: '10-11-2026', type: 'DC', cardNo: '4000-****-****-0001', amount: 122500 }]
    }
  };

  try {
    await exportFn(recapData, outputPath);
    assert.ok(fs.existsSync(outputPath), 'Excel output file missing');
    const wb = xlsx.readFile(outputPath);
    
    const expectedSheets = ['NOV-26', 'Rincian Per Shift', 'Ringkasan & Performa SPD', 'Audit Kredit & Kartu EDC'];
    assert.strictEqual(wb.SheetNames.length, 4, 'Single-month workbook must contain 1 monthly sheet + 3 supporting sheets');
    for (const s of expectedSheets) {
      assert.ok(wb.SheetNames.includes(s), `Missing sheet: ${s}`);
      const sheetData = xlsx.utils.sheet_to_json(wb.Sheets[s]);
      assert.ok(sheetData.length > 0, `Sheet ${s} is empty`);
    }
  } finally {
    if (fs.existsSync(outputPath)) fs.unlinkSync(outputPath);
  }
});

// ============================================================================
// Tier 5: Voucher, Multi-Shift, Auto-Audit, Chart & Styled Excel (10 Tests)
// ============================================================================

const T5 = 'Tier 5: Voucher, Multi-Shift, Auto-Audit, Chart & Styled Excel (10 Tests)';

// Helper: extract a named entry from a .xlsx ZIP archive using built-in zlib
function readZipEntryUtf8(zipPath, targetEntryName) {
  const zlib = require('zlib');
  const buf = fs.readFileSync(zipPath);
  // Locate End of Central Directory (EOCD) signature 0x06054b50
  let eocdOffset = -1;
  for (let i = buf.length - 22; i >= Math.max(0, buf.length - 65557); i--) {
    if (buf.readUInt32LE(i) === 0x06054b50) {
      eocdOffset = i;
      break;
    }
  }
  assert.ok(eocdOffset >= 0, 'Valid ZIP EOCD header not found in .xlsx file');
  const cdOffset = buf.readUInt32LE(eocdOffset + 16);
  const cdEntries = buf.readUInt16LE(eocdOffset + 10);

  let pos = cdOffset;
  for (let n = 0; n < cdEntries; n++) {
    assert.strictEqual(buf.readUInt32LE(pos), 0x02014b50, 'Invalid ZIP central directory signature');
    const compMethod = buf.readUInt16LE(pos + 10);
    const compSize = buf.readUInt32LE(pos + 20);
    const nameLen = buf.readUInt16LE(pos + 28);
    const extraLen = buf.readUInt16LE(pos + 30);
    const commentLen = buf.readUInt16LE(pos + 32);
    const localHeaderOffset = buf.readUInt32LE(pos + 42);
    const entryName = buf.toString('utf8', pos + 46, pos + 46 + nameLen);

    if (entryName === targetEntryName) {
      const lNameLen = buf.readUInt16LE(localHeaderOffset + 26);
      const lExtraLen = buf.readUInt16LE(localHeaderOffset + 28);
      const dataStart = localHeaderOffset + 30 + lNameLen + lExtraLen;
      const slice = buf.subarray(dataStart, dataStart + compSize);
      if (compMethod === 0) return slice.toString('utf8');
      if (compMethod === 8) return zlib.inflateRawSync(slice).toString('utf8');
      throw new Error(`Unsupported ZIP compression method: ${compMethod}`);
    }
    pos += 46 + nameLen + extraLen + commentLen;
  }
  return null;
}

// T5_V01: Voucher + E-Money with NO TOTAL: line (only TOTAL BELANJA)
runner.register(T5, 'T5_V01_VOUCHER_NO_TOTAL_LINE', 'Parses PEMBAYARAN VOUCHER + E-MONEY without TOTAL: line and matches SLIP PENJUALAN', async () => {
  const parser = safeRequire('src/core/parser.js');
  const reconciler = safeRequire('src/core/reconciler.js');

  const log = [
    '============ INISIALISASI ==============',
    'Station : 02       Tanggal : 15-12-2026 ',
    'Shift   : 1        Jam     :   07:05:00 ',
    '------------ INISIALISASI --------------',
    'ID Kasir   : DIN',
    'Nama Kasir : DINI',
    'Cash Awal  : Rp. 200.000',
    '============ INISIALISASI ==============',
    '----------------------------------------',
    ': 15-12-26/08:10:00  02/8/1/DIN',
    '----------------------------------------',
    '1001234 AIR MINERAL 600ML',
    ' #   1   5.000   0   5.000',
    '1001235 SNACK KEMASAN',
    ' #   1  15.000   0  15.000',
    '----------------------------------------',
    'TOTAL BELANJA..............:      20.000',
    'PEMBAYARAN VOUCHER.........:       5.000',
    'PEMBAYARAN E-MONEY.........:      15.000',
    '============ SLIP PENJUALAN ==============',
    'Tgl Closing : 15-12-2026 15:00:00',
    '- Penj. Bersih                   20.000',
    '- Penj. Pulsa                         0',
    '- Voucher                         5.000',
    '- Pot.Produk                          0',
    '- Disc.Tot.Struk                      0',
    '- Kas Aktual                          0',
    '- Tunai                               0',
    '- Kredit                              0',
    '- Debit Card                          0',
    '- Credit Card                         0',
    '- E-Money                        15.000',
    'VARIANCE                              0',
    'TOTAL STRUK                           1',
    'TOT. STRUK BATAL                      0',
    '========================================'
  ].join('\n');

  const shifts = parser.parsePOSLog(log);
  assert.strictEqual(shifts.length, 1);
  const r = shifts[0].receipts[0];
  assert.strictEqual(r.finalTotal, 20000);
  assert.strictEqual(r.payments.length, 2);
  assert.strictEqual(r.payments[0].type, 'VOUCHER');
  assert.strictEqual(r.payments[0].allocatedAmount, 5000);
  assert.strictEqual(r.payments[1].type, 'EMONEY_QRIS');
  assert.strictEqual(r.payments[1].allocatedAmount, 15000);
  assert.strictEqual(r.audit.status, 'OK');

  const rec = reconciler.reconcileShift(shifts[0]);
  assert.strictEqual(rec.voucher, 5000);
  assert.strictEqual(rec.emoneyQris, 15000);
  assert.strictEqual(rec.totalPembayaranMasuk, 15000, 'Voucher is non-cash and must be excluded from real money collected');
  assert.strictEqual(rec.penjualanBersihPOS, 20000, 'Penj. Bersih POS includes Voucher per OMI formula');
  assert.strictEqual(rec.reconciliationAudit.status, 'VERIFIED');
  assert.strictEqual(rec.reconciliationAudit.discrepancies.length, 0);
});

// T5_V02: Voucher + Tunai + Kembali split allocation
runner.register(T5, 'T5_V02_VOUCHER_TUNAI_KEMBALI', 'Deducts KEMBALI from TUNAI when split with PEMBAYARAN VOUCHER', async () => {
  const parser = safeRequire('src/core/parser.js');
  const reconciler = safeRequire('src/core/reconciler.js');

  const snippet = [
    '----------------------------------------',
    ': 02-03-26/09:15:10  02/16/1/RAF',
    '----------------------------------------',
    '2001001 BERAS PREMIUM 5KG',
    ' #   1  35.000   0  35.000',
    '----------------------------------------',
    'TOTAL BELANJA..............:      35.000',
    'TOTAL......................:      35.000',
    'PEMBAYARAN VOUCHER.........:      10.000',
    'PEMBAYARAN TUNAI...........:      50.000',
    'KEMBALI....................:      25.000',
    '----------------------------------------'
  ].join('\n');

  const r = extractFirstReceipt(parser, snippet);
  assert.strictEqual(r.finalTotal, 35000);
  assert.strictEqual(r.kembali, 25000);
  assert.strictEqual(r.payments.length, 2);
  assert.strictEqual(r.payments[0].type, 'VOUCHER');
  assert.strictEqual(r.payments[0].allocatedAmount, 10000);
  assert.strictEqual(r.payments[1].type, 'TUNAI');
  assert.strictEqual(r.payments[1].rawAmount, 50000);
  assert.strictEqual(r.payments[1].allocatedAmount, 25000);
  assert.strictEqual(r.audit.status, 'OK');

  const rec = reconciler.reconcileShift({ shift: 1, cashAwal: 0, isClosed: false, receipts: [r] });
  assert.strictEqual(rec.voucher, 10000);
  assert.strictEqual(rec.tunai, 25000);
  assert.strictEqual(rec.totalPembayaranMasuk, 25000);
  assert.strictEqual(rec.penjualanBersihPOS, 35000);
});

// T5_V03: Split Tunai + E-Money with KEMBALI Rp 100
runner.register(T5, 'T5_V03_SPLIT_TUNAI_EMONEY_KEMBALI', 'Allocates split TUNAI + E-MONEY with KEMBALI 100 without overcounting TUNAI', async () => {
  const parser = safeRequire('src/core/parser.js');
  const reconciler = safeRequire('src/core/reconciler.js');

  const snippet = [
    '----------------------------------------',
    ': 05-03-26/16:45:22  02/16/2/RAN',
    '----------------------------------------',
    '2002001 BELANJA BULANAN',
    ' #   1 180.600   0 180.600',
    '----------------------------------------',
    'TOTAL BELANJA..............:     180.600',
    'TOTAL......................:     180.600',
    'PEMBAYARAN TUNAI...........:      15.000',
    'PEMBAYARAN E-MONEY.........:     165.700',
    'KEMBALI....................:         100',
    '----------------------------------------'
  ].join('\n');

  const r = extractFirstReceipt(parser, snippet);
  assert.strictEqual(r.payments.length, 2);
  assert.strictEqual(r.payments[0].type, 'TUNAI');
  assert.strictEqual(r.payments[0].allocatedAmount, 14900);
  assert.strictEqual(r.payments[1].type, 'EMONEY_QRIS');
  assert.strictEqual(r.payments[1].allocatedAmount, 165700);
  assert.strictEqual(r.audit.paymentMathValid, true);

  const rec = reconciler.reconcileShift({ shift: 2, cashAwal: 0, isClosed: false, receipts: [r] });
  assert.strictEqual(rec.tunai, 14900);
  assert.strictEqual(rec.emoneyQris, 165700);
  assert.strictEqual(rec.totalPembayaranMasuk, 180600);
});

// T5_V04: Multiple payment lines of the same channel (/gm global matching)
runner.register(T5, 'T5_V04_MULTI_SAME_PAYMENT_CHANNEL', 'Captures repeated payment lines of the same channel in a single receipt', async () => {
  const parser = safeRequire('src/core/parser.js');
  const reconciler = safeRequire('src/core/reconciler.js');

  const snippet = [
    '----------------------------------------',
    ': 15-12-26/10:00:00  02/10/1/DIN',
    '----------------------------------------',
    '2003001 PAKET SEMBAKO',
    ' #   1  35.000   0  35.000',
    '----------------------------------------',
    'TOTAL BELANJA..............:      35.000',
    'TOTAL......................:      35.000',
    'PEMBAYARAN VOUCHER.........:       5.000',
    'PEMBAYARAN VOUCHER.........:       5.000',
    'PEMBAYARAN TUNAI...........:      10.000',
    'PEMBAYARAN TUNAI...........:      15.000',
    '----------------------------------------'
  ].join('\n');

  const r = extractFirstReceipt(parser, snippet);
  assert.strictEqual(r.payments.length, 4);
  const rec = reconciler.reconcileShift({ shift: 1, cashAwal: 0, isClosed: false, receipts: [r] });
  assert.strictEqual(rec.voucher, 10000);
  assert.strictEqual(rec.tunai, 25000);
  assert.strictEqual(rec.paymentCounts.voucher, 1, 'Receipt count per channel must count unique receipts');
  assert.strictEqual(rec.paymentCounts.tunai, 1);
  assert.strictEqual(rec.paymentCounts.split, 1);
});

// T5_V05: Large discount + multi-stack item discounts + flexible POT.GWP / POT.DISKON
runner.register(T5, 'T5_V05_LARGE_DISCOUNT_MULTISTACK_FLEXIBLE', 'Handles large discounts (>=25k), 3 stacked item Potongan lines, POT.GWP and POT.DISKON', async () => {
  const parser = safeRequire('src/core/parser.js');
  const reconciler = safeRequire('src/core/reconciler.js');

  const snippet = [
    '----------------------------------------',
    ': 06-03-26/11:20:00  02/7/1/RAF',
    '----------------------------------------',
    '2004001 MINYAK GORENG 1L',
    ' # 216  12.000   0 2.592.000',
    'Potongan : 72 x -2.000          -144.000',
    'Potongan : 72 x -2.000          -144.000',
    'Potongan : 72 x -2.000          -144.000',
    '----------------------------------------',
    'TOTAL BELANJA..............:   2.592.000',
    'POTONGAN PRODUK............:    -432.000',
    'POT.GWP....................:      -5.000',
    'POT.DISKON.................:     -10.000',
    'TOTAL......................:   2.145.000',
    'PEMBAYARAN E-MONEY.........:   2.145.000',
    '----------------------------------------'
  ].join('\n');

  const r = extractFirstReceipt(parser, snippet);
  assert.strictEqual(r.items.length, 1);
  assert.strictEqual(r.items[0].itemDiscounts.length, 3);
  assert.strictEqual(r.items[0].discount, 432000);
  assert.strictEqual(r.potProduk, 432000);
  assert.strictEqual(r.potGWP, 5000);
  assert.strictEqual(r.discTotStruk, 10000);
  assert.strictEqual(r.finalTotal, 2145000);
  assert.strictEqual(r.audit.discountMathValid, true);
  assert.strictEqual(r.audit.status, 'OK');

  const rec = reconciler.reconcileShift({ shift: 1, cashAwal: 0, isClosed: false, receipts: [r] });
  assert.strictEqual(rec.potProduk, 432000);
  assert.strictEqual(rec.potGWP, 5000);
  assert.strictEqual(rec.discTotStruk, 10000);
  assert.strictEqual(rec.totalDiskon, 447000);
  assert.strictEqual(rec.largeDiscountCount, 1);
  assert.strictEqual(rec.penjualanBersihPOS, 2592000);
});

// T5_V06: Short EDC card (CC.123), Rp 25 units, and --- KETERANGAN --- isolation
runner.register(T5, 'T5_V06_SHORT_EDC_RP25_KETERANGAN', 'Flags short EDC card (<12 digits), detects Rp 25 units, and isolates KETERANGAN notes', async () => {
  const parser = safeRequire('src/core/parser.js');
  const reconciler = safeRequire('src/core/reconciler.js');

  const snippet = [
    '----------------------------------------',
    ': 15-12-26/14:22:10  02/56/1/DIN',
    '----------------------------------------',
    '2155245 KOPI SUSU GULA AREN',
    ' #   1  25.425   0  25.425',
    '----------------------------------------',
    'TOTAL BELANJA..............:      25.425',
    'POTONGAN PRODUK............:        -875',
    'TOTAL......................:      24.550',
    'CC.123                     :      24.550',
    '--- KETERANGAN ---',
    '2155245 COFFEE LESS ICE EXTRA SHOT',
    '----------------------------------------'
  ].join('\n');

  const r = extractFirstReceipt(parser, snippet);
  assert.strictEqual(r.items.length, 1, 'KETERANGAN line must not be parsed as an item');
  assert.strictEqual(r.finalTotal, 24550);
  assert.strictEqual(r.potProduk, 875);
  assert.strictEqual(r.payments.length, 1);
  assert.strictEqual(r.payments[0].type, 'CREDIT_CARD');
  assert.strictEqual(r.payments[0].cardNumber, '123');
  assert.strictEqual(r.payments[0].isShortCard, true);
  assert.ok(Array.isArray(r.notes) && r.notes.some(n => n.includes('COFFEE LESS ICE')));

  const rec = reconciler.reconcileShift({ shift: 1, cashAwal: 0, isClosed: false, receipts: [r] });
  assert.strictEqual(rec.hasRp25Units, true);
  assert.strictEqual(rec.shortCardAlerts.length, 1);
  assert.strictEqual(rec.shortCardAlerts[0].cardNumber, '123');
});

// T5_V07: 3+ Shifts in 1 day (parsePOSLog + reconcileDay + app.combineShifts)
runner.register(T5, 'T5_V07_THREE_SHIFTS_PER_DAY', 'Parses and aggregates 3 shifts in a single day across reconciler and UI combineShifts', async () => {
  const parser = safeRequire('src/core/parser.js');
  const reconciler = safeRequire('src/core/reconciler.js');
  const app = safeRequire('src/ui/app.js');

  const fmtDot = (n) => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  const makeShift = (shiftNo, kasir, amt, batalCount) => [
    '============ INISIALISASI ==============',
    `Station : 02       Tanggal : 07-03-2026 `,
    `Shift   : ${shiftNo}        Jam     :   0${shiftNo}:00:00 `,
    '------------ INISIALISASI --------------',
    `ID Kasir   : K0${shiftNo}`,
    `Nama Kasir : ${kasir}`,
    'Cash Awal  : Rp. 100.000',
    '============ INISIALISASI ==============',
    '----------------------------------------',
    `: 07-03-26/0${shiftNo}:10:00  02/1/${shiftNo}/K0${shiftNo}`,
    '----------------------------------------',
    `300000${shiftNo} ITEM SHIFT ${shiftNo}`,
    ` #   1 ${fmtDot(amt)}   0 ${fmtDot(amt)}`,
    '----------------------------------------',
    `TOTAL BELANJA..............:     ${fmtDot(amt)}`,
    `PEMBAYARAN TUNAI...........:     ${fmtDot(amt)}`,
    '============ SLIP PENJUALAN ==============',
    `Tgl Closing : 07-03-2026 1${shiftNo}:00:00`,
    `- Penj. Bersih                   ${fmtDot(amt)}`,
    '- Penj. Pulsa                         0',
    '- Pot.Produk                          0',
    '- Disc.Tot.Struk                      0',
    `- Kas Aktual                     ${fmtDot(amt)}`,
    `- Tunai                          ${fmtDot(amt)}`,
    '- Kredit                              0',
    '- Debit Card                          0',
    '- Credit Card                         0',
    '- E-Money                             0',
    'VARIANCE                              0',
    'TOTAL STRUK                           1',
    `TOT. STRUK BATAL                      ${batalCount}`,
    '========================================'
  ].join('\n');

  const fullLog = [
    makeShift(1, 'GAV', 100000, 1),
    makeShift(2, 'RAN', 200000, 0),
    makeShift(3, 'RAN', 350000, 2)
  ].join('\n');

  const rawShifts = parser.parsePOSLog(fullLog);
  assert.strictEqual(rawShifts.length, 3, 'Must parse all 3 shifts');

  const day = reconciler.reconcileDay(rawShifts);
  assert.strictEqual(day.shifts.length, 3);
  assert.strictEqual(day.grandTotal.shiftCount, 3);
  assert.strictEqual(day.grandTotal.tunai, 650000);
  assert.strictEqual(day.grandTotal.totalStruk, 3);
  assert.strictEqual(day.grandTotal.totStrukBatal, 3);
  assert.strictEqual(day.grandTotal.auditStatus, 'VERIFIED');

  assert.strictEqual(typeof app.combineShifts, 'function', 'app.js must export combineShifts');
  const uiCombined = app.combineShifts(day.shifts);
  assert.strictEqual(uiCombined.shiftCount, 3);
  assert.strictEqual(uiCombined.tunai, 650000);
  assert.strictEqual(uiCombined.totalStruk, 3);
  assert.strictEqual(uiCombined.totStrukBatal, 3);
  assert.strictEqual(uiCombined.reconciliationAudit.status, 'VERIFIED');
});

// T5_V08: Auto-Audit detects discrepancy against mismatched official SLIP PENJUALAN
runner.register(T5, 'T5_V08_AUTO_AUDIT_DISCREPANCY', 'Flags DISCREPANCY with exact field delta when official closing slip disagrees', async () => {
  const reconciler = safeRequire('src/core/reconciler.js');

  const shiftWithMismatch = {
    tanggal: '15-12-2026',
    dateKey: '20261215',
    shift: 1,
    idKasir: 'DIN',
    namaKasir: 'DINI',
    cashAwal: 200000,
    isClosed: true,
    receipts: [
      {
        receiptNumber: 1,
        time: '08:00:00',
        finalTotal: 50000,
        potProduk: 0,
        potGWP: 0,
        discTotStruk: 0,
        isPulsa: false,
        payments: [{ type: 'TUNAI', rawAmount: 50000, allocatedAmount: 50000 }],
        audit: { status: 'OK', warnings: [] }
      }
    ],
    closingSlip: {
      totalStruk: 1,
      penjBersih: 50000,
      penjPulsa: 0,
      voucher: 0,
      potProduk: 0,
      discTotStruk: 0,
      tunai: 45000, // intentional 5.000 discrepancy
      eMoney: 0,
      debitCard: 0,
      creditCard: 0,
      kredit: 0,
      kasAktual: 50000,
      variance: 0
    }
  };

  const rec = reconciler.reconcileShift(shiftWithMismatch);
  assert.strictEqual(rec.reconciliationAudit.status, 'DISCREPANCY');
  assert.strictEqual(rec.reconciliationAudit.slipMatches, false);
  const tunaiDisc = rec.reconciliationAudit.discrepancies.find(d => d.field === 'tunai');
  assert.ok(tunaiDisc, 'Expected tunai discrepancy row');
  assert.strictEqual(tunaiDisc.delta, 5000);
});

// T5_V09: UI filterReceipts (voucher, diskon, search) & aggregateRecapForChart (daily/weekly/monthly/yearly)
runner.register(T5, 'T5_V09_UI_FILTER_SEARCH_AND_CHART_AGG', 'Verifies voucher/diskon/search filtering and daily/weekly/monthly/yearly chart aggregation', async () => {
  const app = safeRequire('src/ui/app.js');
  assert.strictEqual(typeof app.filterReceipts, 'function');
  assert.strictEqual(typeof app.aggregateRecapForChart, 'function');

  const receipts = [
    {
      receiptNumber: 8, time: '08:15:00', finalTotal: 20000, potProduk: 0, discTotStruk: 0,
      items: [{ name: 'AIR MINERAL 600ML', plu: '1001' }],
      payments: [{ type: 'VOUCHER', allocatedAmount: 5000 }, { type: 'EMONEY_QRIS', allocatedAmount: 15000 }],
      notes: []
    },
    {
      receiptNumber: 56, time: '14:22:00', finalTotal: 24550, potProduk: 875, discTotStruk: 0,
      items: [{ name: 'KOPI SUSU', plu: '2155' }],
      payments: [{ type: 'CREDIT_CARD', cardNumber: '123', allocatedAmount: 24550 }],
      notes: ['EXTRA SHOT']
    },
    {
      receiptNumber: 70, time: '16:00:00', finalTotal: 50000, potProduk: 0, discTotStruk: 0,
      items: [{ name: 'BERAS 5KG', plu: '3001' }],
      payments: [{ type: 'KREDIT', details: { namaAnggota: 'BUDI SANTOSO', noAnggota: '0042' }, allocatedAmount: 50000 }],
      notes: []
    }
  ];

  assert.strictEqual(app.filterReceipts(receipts, 'voucher').length, 1);
  assert.strictEqual(app.filterReceipts(receipts, 'diskon').length, 1);
  assert.strictEqual(app.filterReceipts(receipts, 'semua', 'budi').length, 1);
  assert.strictEqual(app.filterReceipts(receipts, 'semua', 'extra shot').length, 1);
  assert.strictEqual(app.filterReceipts(receipts, 'semua', '#56').length, 1);

  const syntheticRecap = {
    daily: [
      { tanggal: '28-02-2026', dateKey: '20260228', totalStruk: 40, penjBersihPOS: 1000000, totalPembayaran: 980000, tunai: 400000, emoneyQris: 580000, debitCard: 0, creditCard: 0, kreditAnggota: 0, voucher: 20000 },
      { tanggal: '05-03-2026', dateKey: '20260305', totalStruk: 50, penjBersihPOS: 1500000, totalPembayaran: 1500000, tunai: 600000, emoneyQris: 800000, debitCard: 100000, creditCard: 0, kreditAnggota: 0, voucher: 0 },
      { tanggal: '15-12-2026', dateKey: '20261215', totalStruk: 60, penjBersihPOS: 2000000, totalPembayaran: 1995000, tunai: 700000, emoneyQris: 1100000, debitCard: 100000, creditCard: 95000, kreditAnggota: 0, voucher: 5000 },
      { tanggal: '10-01-2027', dateKey: '20270110', totalStruk: 55, penjBersihPOS: 1800000, totalPembayaran: 1800000, tunai: 600000, emoneyQris: 1200000, debitCard: 0, creditCard: 0, kreditAnggota: 0, voucher: 0 }
    ]
  };

  assert.strictEqual(app.aggregateRecapForChart(syntheticRecap, 'daily').length, 4);
  assert.strictEqual(app.aggregateRecapForChart(syntheticRecap, 'weekly').length, 4);
  assert.strictEqual(app.aggregateRecapForChart(syntheticRecap, 'monthly').length, 4);
  const yearly = app.aggregateRecapForChart(syntheticRecap, 'yearly');
  assert.strictEqual(yearly.length, 2, 'Must group into 2 years (2026 and 2027)');
  assert.strictEqual(yearly[0].penjBersihPOS, 4500000);
  assert.strictEqual(yearly[1].penjBersihPOS, 1800000);
});

// T5_V10: Styled Excel Export (xl/styles.xml verification + Sheet 3 Yearly + Sheet 4 Voucher Audit)
runner.register(T5, 'T5_V10_STYLED_EXCEL_AND_VOUCHER_AUDIT', 'Verifies xlsx-js-style fills/borders in xl/styles.xml, Yearly table, and Voucher audit section', async () => {
  const exporter = safeRequire('src/core/excelExporter.js');
  const outputPath = path.join(__dirname, 'test', 'fixtures', 'generated_reports', 'test_t5_styled.xlsx');
  if (fs.existsSync(outputPath)) fs.unlinkSync(outputPath);

  const recapData = {
    startDate: '2026-02-28',
    endDate: '2026-12-15',
    daily: [
      { tanggal: '15-12-2026', shiftCount: 2, totalStruk: 100, penjBersihPOS: 3500000, penjPulsa: 25000, totalDiskon: 50000, tunai: 1200000, emoneyQris: 2000000, debitCard: 150000, creditCard: 100000, kreditAnggota: 20000, voucher: 5000, totalPembayaran: 3470000, totalVariance: 0, auditStatus: 'VERIFIED' }
    ],
    shifts: [
      { tanggal: '15-12-2026', shift: 1, idKasir: 'DIN', namaKasir: 'DINI', status: 'CLOSED', auditStatus: 'VERIFIED', cashAwal: 200000, tunai: 600000, kasAktual: 600000, variance: 0, totalStruk: 50, voucher: 5000, totalDiskon: 25000, penjualanBersihPOS: 1750000 }
    ],
    periodic: {
      weekly: [{ period: 'Minggu 3 (Des 2026)', days: 1, totalStruk: 100, penjBersihPOS: 3500000, totalPenjualan: 3470000, tunai: 1200000, emoneyQris: 2000000, edc: 250000, kreditAnggota: 20000, voucher: 5000 }],
      monthly: [{ period: 'Des 2026', days: 1, totalStruk: 100, penjBersihPOS: 3500000, totalPenjualan: 3470000, tunai: 1200000, emoneyQris: 2000000, edc: 250000, kreditAnggota: 20000, voucher: 5000 }],
      yearly: [{ period: 'Tahun 2026', days: 1, totalStruk: 100, penjBersihPOS: 3500000, totalPenjualan: 3470000, tunai: 1200000, emoneyQris: 2000000, edc: 250000, kreditAnggota: 20000, voucher: 5000 }]
    },
    audit: {
      memberCredit: [{ receiptNo: 5, date: '15-12-2026', shift: 1, kasir: 'DINI', memberNo: '001', memberName: 'ANGGOTA DEMO', amount: 20000, remainingLimit: 100000 }],
      edcCards: [{ receiptNo: 56, date: '15-12-2026', shift: 1, kasir: 'DINI', type: 'CC', cardNo: '123', isShortCard: true, amount: 24550 }],
      vouchers: [{ receiptNo: 8, date: '15-12-2026', shift: 1, kasir: 'DINI', amount: 5000, pairedMethods: 'QRIS/E-Money Rp 15.000', receiptTotal: 20000 }]
    }
  };

  try {
    await exporter.exportExcel(recapData, outputPath);
    assert.ok(fs.existsSync(outputPath), 'Styled Excel file must exist');

    // Verify sheets and content
    const wb = xlsx.readFile(outputPath);
    assert.strictEqual(wb.SheetNames.length, 4);
    assert.ok(wb.SheetNames.includes('DES-26'), 'Expected DES-26 monthly sheet');

    const s3Text = JSON.stringify(xlsx.utils.sheet_to_json(wb.Sheets['Ringkasan & Performa SPD'], { header: 1 }));
    assert.ok(s3Text.includes('Tahun 2026'), 'Ringkasan & Performa SPD must include Yearly summary table');

    const s4Text = JSON.stringify(xlsx.utils.sheet_to_json(wb.Sheets['Audit Kredit & Kartu EDC'], { header: 1 }));
    assert.ok(s4Text.includes('AUDIT TRANSAKSI VOUCHER TOKO'), 'Sheet 4 must include Audit Voucher Toko section');
    assert.ok(s4Text.includes('PERLU CEK EDC'), 'Sheet 4 must flag short EDC cards');

    // Verify OpenXML rich styling directly inside xl/styles.xml
    const stylesXml = readZipEntryUtf8(outputPath, 'xl/styles.xml');
    assert.ok(stylesXml && stylesXml.length > 5000, 'xl/styles.xml must contain rich style definitions');
    assert.ok(stylesXml.includes('101828'), 'xl/styles.xml must contain dark navy title banner fill');
    assert.ok(stylesXml.includes('1E3A8A'), 'xl/styles.xml must contain deep blue table header fill');
    assert.ok(stylesXml.includes('FEF3C7'), 'xl/styles.xml must contain soft cream OMI header fill');
    assert.ok(stylesXml.includes('style="double"'), 'xl/styles.xml must contain accounting double bottom border on Grand Total');
  } finally {
    if (fs.existsSync(outputPath)) fs.unlinkSync(outputPath);
  }
});

// ============================================================================
// Tier 6: Date Validation, Excel Preview & 500-File Store-Scale (6 Tests)
// ============================================================================

const T6 = 'Tier 6: Date Validation, Excel Preview & 500-File Store-Scale (6 Tests)';

// T6_S01: Reversed & out-of-range date validation
runner.register(T6, 'T6_S01_REVERSED_DATE_VALIDATION', 'Flags reversed startDate > endDate with canSwap=true and detects out-of-range dates', async () => {
  const app = safeRequire('src/ui/app.js');
  assert.strictEqual(typeof app.validateRecapDateRange, 'function', 'app.js must export validateRecapDateRange');

  const reversed = app.validateRecapDateRange('2026-03-15', '2026-03-01', ['2026-02-28', '2026-03-15']);
  assert.strictEqual(reversed.valid, false);
  assert.strictEqual(reversed.code, 'REVERSED_RANGE');
  assert.strictEqual(reversed.canSwap, true);
  assert.ok(reversed.message.includes('15-03-2026') && reversed.message.includes('01-03-2026'));

  const valid = app.validateRecapDateRange('2026-03-01', '2026-03-15', ['2026-02-28', '2026-03-15']);
  assert.strictEqual(valid.valid, true);
  assert.strictEqual(valid.code, 'OK');
  assert.strictEqual(valid.canSwap, false);

  const outOfRange = app.validateRecapDateRange('2026-05-01', '2026-05-31', ['2026-02-28', '2026-03-15']);
  assert.strictEqual(outOfRange.valid, true);
  assert.strictEqual(outOfRange.code, 'OUT_OF_DATA_RANGE');
  assert.strictEqual(outOfRange.severity, 'warning');
});

// T6_S02: 4-Sheet Excel Preview summary builder
runner.register(T6, 'T6_S02_EXCEL_PREVIEW_SUMMARY', 'Builds accurate 4-sheet preview summary metadata including short EDC & filename', async () => {
  const app = safeRequire('src/ui/app.js');
  assert.strictEqual(typeof app.buildExcelPreviewSummary, 'function', 'app.js must export buildExcelPreviewSummary');

  const summary = app.buildExcelPreviewSummary({
    startDate: '2026-02-26',
    endDate: '2026-12-15',
    daily: [
      { tanggal: '26-02-2026', dateKey: '20260226', shiftCount: 2, totalStruk: 50, penjBersihPOS: 2000000, totalPembayaran: 1990000, voucher: 10000, totalDiskon: 50000, totalVariance: 0 },
      { tanggal: '15-12-2026', dateKey: '20261215', shiftCount: 2, totalStruk: 63, penjBersihPOS: 2730250, totalPembayaran: 2696625, voucher: 5000, totalDiskon: 28625, totalVariance: 575 }
    ],
    shifts: [{ shift: 1 }, { shift: 2 }, { shift: 1 }, { shift: 2 }],
    audit: {
      memberCredit: [{ amount: 85000 }],
      edcCards: [{ cardNo: '123', isShortCard: true, amount: 24550 }, { cardNo: '4000-****-****-0001', amount: 122500 }],
      vouchers: [{ amount: 10000 }, { amount: 5000 }]
    }
  });

  assert.strictEqual(summary.dailyCount, 2);
  assert.strictEqual(summary.shiftCount, 4);
  assert.strictEqual(summary.totalStruk, 113);
  assert.strictEqual(summary.voucher, 15000);
  assert.strictEqual(summary.shortCardCount, 1);
  assert.strictEqual(summary.totalAuditCount, 5);
  assert.deepStrictEqual(summary.monthlySheetNames, ['FEB-26', 'DES-26']);
  assert.strictEqual(summary.sheetCount, 5);
  assert.strictEqual(summary.suggestedFilename, 'Laporan_Sales_OMI_20260226_sd_20261215.xlsx');
});

// T6_S03: Security Guard blocked-files audit deduplication under repeated scans
runner.register(T6, 'T6_S03_BLOCKED_AUDIT_DEDUP', 'Deduplicates repeated blocked file entries instead of leaking memory across rescans', async () => {
  const guard = safeRequire('src/core/securityGuard.js');
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'omi-dedup-'));
  try {
    const fakePdf = path.join(tmpDir, 'laporan.pdf');
    const fakeBak = path.join(tmpDir, 'backup.bak');
    fs.writeFileSync(fakePdf, 'PDFDATA');
    fs.writeFileSync(fakeBak, 'BAKDATA');

    guard.clearBlockedFilesAudit();
    for (let i = 0; i < 10; i++) {
      guard.validateLogFile(fakePdf, tmpDir);
      guard.validateLogFile(fakeBak, tmpDir);
    }
    const audit = guard.getBlockedFilesAudit();
    assert.strictEqual(audit.length, 2, `Expected exactly 2 deduplicated blocked files, got ${audit.length}`);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
    guard.clearBlockedFilesAudit();
  }
});

// T6_S04: 500-file store-scale incremental history cache benchmark & invalidation
runner.register(T6, 'T6_S04_INCREMENTAL_CACHE_500_FILES', 'Scales across 500 daily POS logs with fast warm cache hits and single-file invalidation', async () => {
  const parser = safeRequire('src/core/parser.js');
  const reconciler = safeRequire('src/core/reconciler.js');
  const cache = safeRequire('src/core/cache.js');

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'omi-500-'));
  const cacheFile = path.join(tmpDir, 'pos_history_cache.json');
  const logFiles = [];

  try {
    // Generate 500 synthetic daily POS log files (spanning ~1.5 years)
    const baseDate = new Date(2025, 0, 1);
    for (let i = 0; i < 500; i++) {
      const d = new Date(baseDate.getTime() + i * 86400000);
      const y = String(d.getFullYear());
      const m = String(d.getMonth() + 1).padStart(2, '0');
      const day = String(d.getDate()).padStart(2, '0');
      const dk = `${y}${m}${day}`;
      const fpath = path.join(tmpDir, `02-${dk}.TXT`);
      const content = [
        '============ INISIALISASI ==============',
        `Station : 02       Tanggal : ${day}-${m}-${y} `,
        'Shift   : 1        Jam     :   07:00:00 ',
        '------------ INISIALISASI --------------',
        'ID Kasir   : DIN',
        'Nama Kasir : DINI',
        'Cash Awal  : Rp. 200.000',
        '============ INISIALISASI ==============',
        '----------------------------------------',
        `: ${day}-${m}-${y.slice(2)}/08:00:00  02/1/1/DIN`,
        '----------------------------------------',
        '1001001 ITEM HARIAN',
        ' #   1  25.000   0  25.000',
        '----------------------------------------',
        'TOTAL BELANJA..............:      25.000',
        'PEMBAYARAN TUNAI...........:      25.000',
        '============ SLIP PENJUALAN ==============',
        `Tgl Closing : ${day}-${m}-${y} 15:00:00`,
        '- Penj. Bersih                   25.000',
        '- Penj. Pulsa                         0',
        '- Pot.Produk                          0',
        '- Disc.Tot.Struk                      0',
        '- Kas Aktual                     25.000',
        '- Tunai                          25.000',
        'VARIANCE                              0',
        'TOTAL STRUK                           1',
        '========================================'
      ].join('\n');
      fs.writeFileSync(fpath, content, 'latin1');
      logFiles.push({ dk, fpath });
    }

    // Pass 1: Cold parse & populate incremental cache
    const store = { version: '1.0.0', cacheVersion: 2, lastScannedFolder: tmpDir, entries: {} };
    for (const { dk, fpath } of logFiles) {
      const stat = fs.statSync(fpath);
      const shifts = parser.parsePOSLog(fpath);
      const rec = reconciler.reconcileShift(shifts[0]);
      cache.updateCacheEntry(store, dk, {
        cacheVersion: 2,
        filePath: fpath,
        fileSize: stat.size,
        mtimeMs: stat.mtimeMs,
        daySummary: { tunai: rec.tunai, penjBersihPOS: rec.penjualanBersihPOS }
      });
    }
    cache.saveCache(cacheFile, store);

    // Pass 2: Warm cache read across all 500 files
    const warmStart = Date.now();
    const loadedStore = cache.loadCache(cacheFile);
    let hits = 0;
    let totalTunai = 0;
    for (const { dk, fpath } of logFiles) {
      const stat = fs.statSync(fpath);
      const entry = cache.getCachedDay(loadedStore, dk);
      if (entry && cache.isCacheValid(entry, stat)) {
        hits++;
        totalTunai += entry.daySummary.tunai;
      }
    }
    const warmMs = Date.now() - warmStart;
    assert.strictEqual(hits, 500, 'All 500 files must be warm cache hits');
    assert.strictEqual(totalTunai, 500 * 25000);
    assert.ok(warmMs < 1500, `Warm 500-file cache load took too long: ${warmMs}ms`);

    // Pass 3: Modify 1 file and verify exact 1 invalidation (499 hits)
    const modifiedTarget = logFiles[499];
    fs.appendFileSync(modifiedTarget.fpath, '\n ');
    let hitsAfterEdit = 0;
    for (const { dk, fpath } of logFiles) {
      const stat = fs.statSync(fpath);
      const entry = cache.getCachedDay(loadedStore, dk);
      if (entry && cache.isCacheValid(entry, stat)) hitsAfterEdit++;
    }
    assert.strictEqual(hitsAfterEdit, 499, 'Modifying 1 file must invalidate exactly 1 entry');
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

// T6_S05: UI Date Warning Banner & 4-Sheet Excel Preview Modal markup
runner.register(T6, 'T6_S05_UI_MODAL_AND_WARNING_MARKUP', 'Verifies date warning banner, swap button, and 4-sheet Excel preview modal in index.html', async () => {
  const html = fs.readFileSync(path.resolve(__dirname, 'src/ui/index.html'), 'utf8');
  assert.ok(html.includes('id="recapDateWarningBanner"'), 'Missing recapDateWarningBanner');
  assert.ok(html.includes('id="btnSwapRecapDates"'), 'Missing btnSwapRecapDates');
  assert.ok(html.includes('id="excelPreviewModal"'), 'Missing excelPreviewModal');
  assert.ok(html.includes('id="excelPreviewMonthTabs"') && html.includes('data-sheet="shifts"') && html.includes('data-sheet="periodic"') && html.includes('data-sheet="audit"'), 'Monthly dynamic tabs and 3 supporting sheet preview tabs must exist');
  assert.ok(html.includes('id="btnConfirmExportExcel"'), 'Missing btnConfirmExportExcel save button');
});

// T6_S06: Main process reversed-date guard & incremental cache wiring
runner.register(T6, 'T6_S06_MAIN_GUARD_AND_CACHE_HOOKS', 'Verifies main.js has REVERSED_DATE_RANGE guard, pos_history_cache.json, and scan memoization', async () => {
  const mainSrc = fs.readFileSync(path.resolve(__dirname, 'main.js'), 'utf8');
  assert.ok(mainSrc.includes('REVERSED_DATE_RANGE'), 'main.js must guard reversed date ranges');
  assert.ok(mainSrc.includes('pos_history_cache.json'), 'main.js must persist incremental history cache');
  assert.ok(mainSrc.includes('cachedFolderScan'), 'main.js must memoize directory scan results');
  assert.ok(mainSrc.includes('buildSuggestedExcelFilename'), 'main.js must build descriptive default .xlsx filenames');
});

// ============================================================================
// Tier 7: Rekap Barang Keluar TITAN / TTN (PLU 74*) & Bug Audit Regressions (7 Tests)
// ============================================================================

const T7 = 'Tier 7: Rekap Barang Keluar TITAN / TTN (PLU 74*) & Bug Audit Regressions (7 Tests)';

// T7_T01: PLU 74* detection, typo SKUs, TTN/TITAN fallbacks, and non-74 rejection
runner.register(T7, 'T7_T01_DETECT_PLU74_AND_TYPO', 'isTitanItem captures 74*, typo SKUs, TTN/TITAN names and rejects non-74 items', async () => {
  const tracker = safeRequire('src/core/titanTracker.js');
  assert.strictEqual(typeof tracker.isTitanItem, 'function', 'titanTracker must export isTitanItem');

  // Positive cases: PLU 74*, known typo SKUs, and TITAN/TTN fallback names
  assert.strictEqual(tracker.isTitanItem({ plu: '7401200', name: 'TITAN BUTTER COOKIES' }), true);
  assert.strictEqual(tracker.isTitanItem({ plu: '7401910', name: 'PALETAS COCONUT PRESTIGE' }), true);
  assert.strictEqual(tracker.isTitanItem({ plu: '7400390', name: 'TITA PROTAPE' }), true);
  assert.strictEqual(tracker.isTitanItem({ plu: '  7499999 ', name: 'PRODUK BARU' }), true);
  assert.strictEqual(tracker.isTitanItem({ plu: '', name: 'TTN CRISPY CHIPS 100G' }), true);
  assert.strictEqual(tracker.isTitanItem({ plu: '8800123', name: 'SNACK TITAN PREMIUM' }), true);

  // Negative cases: non-74 PLU containing '74' mid-string, empty/null/non-object
  assert.strictEqual(tracker.isTitanItem({ plu: '1074001', name: 'AQUA 600ML' }), false);
  assert.strictEqual(tracker.isTitanItem({ plu: '2001234', name: 'ROTI TAWAR GANDUM' }), false);
  assert.strictEqual(tracker.isTitanItem({ plu: '', name: 'TITANIC DVD' }), false);
  assert.strictEqual(tracker.isTitanItem(null), false);
  assert.strictEqual(tracker.isTitanItem(undefined), false);
});

// T7_T02: Daily TITAN sales extraction with item discounts, unique txCount, and store turnover share
runner.register(T7, 'T7_T02_EXTRACT_DAILY_TITAN_SALES', 'extractTitanDayFromShifts computes qtyOut, grossSales, itemDiscount, netSales, storeTotalSales, titanSharePct', async () => {
  const tracker = safeRequire('src/core/titanTracker.js');
  assert.strictEqual(typeof tracker.extractTitanDayFromShifts, 'function', 'titanTracker must export extractTitanDayFromShifts');

  const syntheticShifts = [
    {
      shift: 1,
      tanggal: '15-12-2026',
      dateKey: '20261215',
      receipts: [
        {
          receiptNumber: 101,
          time: '08:15:00',
          finalTotal: 85000,
          items: [
            // Same SKU split across 2 lines in 1 receipt -> txCount for 7401910 from this receipt must be 1
            { plu: '7401910', name: 'PALETAS COCONUT PRESTIGE', qty: 2, unitPrice: 25000, discount: 5000, total: 50000 },
            { plu: '7401910', name: 'PALETAS COCONUT PRESTIGE', qty: 1, unitPrice: 25000, discount: 0, total: 25000 },
            { plu: '1074001', name: 'AQUA 600ML', qty: 3, unitPrice: 5000, discount: 0, total: 15000 }
          ]
        },
        {
          receiptNumber: 102,
          time: '09:30:00',
          finalTotal: 30000,
          items: [
            { plu: '7400390', name: 'TITA PROTAPE', qty: 2, unitPrice: 15000, discount: 0, total: 30000 }
          ]
        }
      ]
    },
    {
      shift: 2,
      tanggal: '15-12-2026',
      dateKey: '20261215',
      receipts: [
        {
          receiptNumber: 201,
          time: '16:10:00',
          finalTotal: 43000,
          items: [
            { plu: '7401910', name: 'PALETAS COCONUT PRESTIGE', qty: 1, unitPrice: 25000, discount: 2000, total: 25000 },
            { plu: '', name: 'TTN WAFER ROLL', qty: 1, unitPrice: 20000, discount: 0, total: 20000 }
          ]
        }
      ]
    }
  ];

  const day = tracker.extractTitanDayFromShifts(syntheticShifts, '20261215', '15-12-2026');
  assert.strictEqual(day.summary.dateKey, '20261215');
  assert.strictEqual(day.summary.tanggal, '15-12-2026');
  assert.strictEqual(day.summary.shiftCount, 2);
  assert.strictEqual(day.summary.totalSkusSold, 3);
  assert.strictEqual(day.summary.totalTxLines, 5);
  assert.strictEqual(day.summary.totalQtyOut, 7);
  assert.strictEqual(day.summary.grossSales, 150000);
  assert.strictEqual(day.summary.totalDiscount, 7000);
  assert.strictEqual(day.summary.netSales, 143000);
  assert.strictEqual(day.summary.storeTotalSales, 158000);
  assert.strictEqual(day.summary.titanSharePct, Math.round((143000 / 158000) * 1000) / 10);

  // Top SKU must be 7401910 with unique txCount = 2 (receipts #101 and #201)
  const topSku = day.items[0];
  assert.strictEqual(topSku.plu, '7401910');
  assert.strictEqual(topSku.qtyOut, 4);
  assert.strictEqual(topSku.txCount, 2);
  assert.strictEqual(topSku.grossSales, 100000);
  assert.strictEqual(topSku.itemDiscount, 7000);
  assert.strictEqual(topSku.netSales, 93000);
});

// T7_T03: 6 Periodic buckets, Top SKU order, and UI preset/chart pure helpers
runner.register(T7, 'T7_T03_PERIOD_BUCKETS_ALL_6_RANGES', 'aggregateTitanRecap builds daily + 5 periodic buckets and UI helpers handle presets/clamping/charts', async () => {
  const tracker = safeRequire('src/core/titanTracker.js');
  const app = safeRequire('src/ui/app.js');

  const dayEntries = [
    tracker.extractTitanDayFromShifts([{
      shift: 1,
      receipts: [{ receiptNumber: 1, finalTotal: 100000, items: [{ plu: '7400001', name: 'TITAN ITEM A', qty: 2, unitPrice: 25000, discount: 0, total: 50000 }] }]
    }], '20260226', '26-02-2026'),
    tracker.extractTitanDayFromShifts([{
      shift: 1,
      receipts: [{ receiptNumber: 1, finalTotal: 200000, items: [{ plu: '7400002', name: 'TITAN ITEM B', qty: 5, unitPrice: 20000, discount: 0, total: 100000 }] }]
    }], '20260718', '18-07-2026'),
    tracker.extractTitanDayFromShifts([{
      shift: 1,
      receipts: [{ receiptNumber: 1, finalTotal: 300000, items: [{ plu: '7400002', name: 'TITAN ITEM B', qty: 4, unitPrice: 20000, discount: 5000, total: 80000 }] }]
    }], '20270110', '10-01-2027')
  ];

  const recap = tracker.aggregateTitanRecap(dayEntries);
  assert.strictEqual(recap.daily.length, 3);
  assert.strictEqual(recap.periodic.weekly.length, 3);
  assert.strictEqual(recap.periodic.monthly.length, 3);
  assert.strictEqual(recap.periodic.quarterly.length, 3, 'Must cover Q1 2026, Q3 2026, Q1 2027');
  assert.strictEqual(recap.periodic.semiannual.length, 3, 'Must cover S1 2026, S2 2026, S1 2027');
  assert.strictEqual(recap.periodic.yearly.length, 2, 'Must cover 2026 and 2027');

  assert.strictEqual(recap.totals.totalQtyOut, 11);
  assert.strictEqual(recap.totals.netSales, 225000);
  assert.strictEqual(recap.totals.topSku.plu, '7400002');
  assert.strictEqual(recap.totals.topSku.netSales, 175000);

  // Filtered range check
  const filtered2026 = tracker.aggregateTitanRecap(dayEntries, { startDate: '2026-01-01', endDate: '2026-12-31' });
  assert.strictEqual(filtered2026.daily.length, 2);
  assert.strictEqual(filtered2026.periodic.yearly.length, 1);

  // UI helpers: computeTitanPresetRange (inclusive 7D & month-end clamping) + aggregateTitanChartData (all 6)
  assert.strictEqual(typeof app.computeTitanPresetRange, 'function');
  assert.strictEqual(typeof app.aggregateTitanChartData, 'function');

  const r7d = app.computeTitanPresetRange('7d', ['20260301', '20260320']);
  assert.deepStrictEqual(r7d, { startDate: '2026-03-14', endDate: '2026-03-20' }, '7D preset must span 7 inclusive days');

  const rClamp = app.computeTitanPresetRange('1m', ['20260101', '20260331']);
  assert.deepStrictEqual(rClamp, { startDate: '2026-02-28', endDate: '2026-03-31' }, '2026-03-31 minus 1M must clamp to 2026-02-28');

  const rToday = app.computeTitanPresetRange('today', ['20260301', '20260331']);
  assert.deepStrictEqual(rToday, { startDate: '2026-03-31', endDate: '2026-03-31' });

  const rAll = app.computeTitanPresetRange('all', ['20260301', '20260331']);
  assert.deepStrictEqual(rAll, { startDate: '', endDate: '' });

  for (const gran of ['daily', 'weekly', 'monthly', 'quarterly', 'semiannual', 'yearly']) {
    const series = app.aggregateTitanChartData(recap, gran);
    assert.ok(Array.isArray(series) && series.length > 0, `aggregateTitanChartData must return points for ${gran}`);
  }
});

// T7_T04: TITAN 3-sheet styled Excel export + OpenXML styles verification
runner.register(T7, 'T7_T04_TITAN_EXCEL_3_SHEETS_STYLED', 'exportTitanExcel generates 3 styled sheets with weighted % formula and xl/styles.xml', async () => {
  const tracker = safeRequire('src/core/titanTracker.js');
  const exporter = safeRequire('src/core/excelExporter.js');
  assert.strictEqual(typeof exporter.exportTitanExcel, 'function', 'excelExporter must export exportTitanExcel');

  const outputPath = path.join(__dirname, 'test', 'fixtures', 'generated_reports', 'test_t7_titan_styled.xlsx');
  if (fs.existsSync(outputPath)) fs.unlinkSync(outputPath);

  const day1 = tracker.extractTitanDayFromShifts([{
    shift: 1,
    receipts: [
      { receiptNumber: 1, finalTotal: 120000, items: [{ plu: '7401910', name: 'PALETAS COCONUT PRESTIGE', qty: 3, unitPrice: 25000, discount: 5000, total: 75000 }] }
    ]
  }], '20260301', '01-03-2026');
  const day2 = tracker.extractTitanDayFromShifts([{
    shift: 2,
    receipts: [
      { receiptNumber: 2, finalTotal: 200000, items: [{ plu: '7400390', name: 'TITA PROTAPE', qty: 4, unitPrice: 15000, discount: 0, total: 60000 }] }
    ]
  }], '20260718', '18-07-2026');

  const titanRecap = tracker.aggregateTitanRecap([day1, day2], { startDate: '2026-03-01', endDate: '2026-07-18' });

  try {
    await exporter.exportTitanExcel(titanRecap, outputPath);
    assert.ok(fs.existsSync(outputPath), 'TITAN Excel file must exist');

    const wb = xlsx.readFile(outputPath);
    assert.deepStrictEqual(
      wb.SheetNames,
      ['Rekap Barang TITAN (SKU)', 'Rekap Harian TITAN', 'Rekap Periodik TITAN'],
      'TITAN workbook must contain exact 3 sheets'
    );

    // Check Sheet 2 weighted % formula on GRAND TOTAL row (col I)
    const wsDaily = wb.Sheets['Rekap Harian TITAN'];
    const grandCell = Object.entries(wsDaily).find(([addr, cell]) => /^I\d+$/.test(addr) && cell && typeof cell.f === 'string');
    assert.ok(grandCell, 'Sheet 2 must have a formula cell in column I for weighted % Kontribusi Toko');
    assert.ok(/IF\(H\d+>0,G\d+\/H\d+,0\)/.test(grandCell[1].f), `Unexpected Sheet 2 weighted % formula: ${grandCell[1].f}`);

    // Check Sheet 3 includes all 5 periodic section titles
    const s3Rows = JSON.stringify(xlsx.utils.sheet_to_json(wb.Sheets['Rekap Periodik TITAN'], { header: 1 }));
    assert.ok(s3Rows.includes('REKAP BARANG KELUAR MINGGUAN'));
    assert.ok(s3Rows.includes('REKAP BARANG KELUAR BULANAN'));
    assert.ok(s3Rows.includes('REKAP BARANG KELUAR 3 BULANAN'));
    assert.ok(s3Rows.includes('REKAP BARANG KELUAR 6 BULANAN'));
    assert.ok(s3Rows.includes('REKAP BARANG KELUAR TAHUNAN'));

    // Check OpenXML styles
    const stylesXml = readZipEntryUtf8(outputPath, 'xl/styles.xml');
    assert.ok(stylesXml && stylesXml.length > 5000, 'xl/styles.xml must contain rich OpenXML styles');
    assert.ok(stylesXml.includes('1E3A8A'), 'Missing navy fill in xl/styles.xml');
    assert.ok(stylesXml.includes('0F766E'), 'Missing teal fill in xl/styles.xml');
    assert.ok(stylesXml.includes('FEF3C7'), 'Missing amber section fill in xl/styles.xml');
    assert.ok(stylesXml.includes('E2E8F0'), 'Missing slate section fill in xl/styles.xml');
    assert.ok(stylesXml.includes('style="double"'), 'Missing double bottom border in xl/styles.xml');
  } finally {
    if (fs.existsSync(outputPath)) fs.unlinkSync(outputPath);
  }
});

// T7_T05: UI 3 Head Bars, 7 presets, 6 granularities, tables, modal stacking, and Excel preview tabs
runner.register(T7, 'T7_T05_UI_THREE_HEADBARS_AND_PRESETS', 'index.html has 3 Head Bars, 7 TITAN presets, 6 granularities, tables, and modal layering', async () => {
  const html = fs.readFileSync(path.resolve(__dirname, 'src/ui/index.html'), 'utf8');

  // 3 Head Bars
  for (const id of ['btnViewDaily', 'btnViewRecap', 'btnViewTitan', 'viewTitan']) {
    assert.ok(html.includes(`id="${id}"`), `Missing ${id} in index.html`);
  }

  // 7 period presets
  for (const id of [
    'btnTitanPresetToday', 'btnTitanPreset7D', 'btnTitanPreset1M',
    'btnTitanPreset3M', 'btnTitanPreset6M', 'btnTitanPreset1Y', 'btnTitanPresetAll'
  ]) {
    assert.ok(html.includes(`id="${id}"`), `Missing preset button ${id}`);
  }

  // 6 chart granularities + 2 series buttons
  for (const id of [
    'btnTitanSeriesSales', 'btnTitanSeriesQty',
    'btnTitanGranDaily', 'btnTitanGranWeekly', 'btnTitanGranMonthly',
    'btnTitanGranQuarterly', 'btnTitanGranSemiannual', 'btnTitanGranYearly'
  ]) {
    assert.ok(html.includes(`id="${id}"`), `Missing chart control ${id}`);
  }

  // SKU & Daily tables + modals + Excel preview tab containers
  for (const id of ['tbodyTitanSkus', 'tbodyTitanDaily', 'titanSkuReceiptsModal', 'excelPreviewTabsRecap', 'excelPreviewTabsTitan']) {
    assert.ok(html.includes(`id="${id}"`), `Missing ${id}`);
  }

  // #titanSkuReceiptsModal must appear before #receiptRawModal (which carries z-[60])
  const skuModalPos = html.indexOf('id="titanSkuReceiptsModal"');
  const rawModalPos = html.indexOf('id="receiptRawModal"');
  assert.ok(skuModalPos > 0 && rawModalPos > skuModalPos, '#titanSkuReceiptsModal must precede #receiptRawModal in DOM order');
  assert.ok(html.includes('id="receiptRawModal"') && html.includes('z-[60]'), '#receiptRawModal must have z-[60] for drill-down layering');

  // Recap dynamic monthly tabs & supporting data-sheet attributes preserved
  assert.ok(html.includes('id="excelPreviewMonthTabs"'), 'Missing excelPreviewMonthTabs');
  for (const ds of ['shifts', 'periodic', 'audit']) {
    assert.ok(html.includes(`data-sheet="${ds}"`), `Missing Recap data-sheet="${ds}"`);
  }
});

// T7_T06: Main process Cache v3 + TITAN IPC handlers & preload bindings
runner.register(T7, 'T7_T06_MAIN_TITAN_IPC_AND_CACHE_V3', 'main.js has HISTORY_CACHE_VERSION=3 + TITAN IPCs and preload.js exposes bindings', async () => {
  const mainSrc = fs.readFileSync(path.resolve(__dirname, 'main.js'), 'utf8');
  const preloadSrc = fs.readFileSync(path.resolve(__dirname, 'preload.js'), 'utf8');

  assert.ok(/HISTORY_CACHE_VERSION\s*=\s*3\b/.test(mainSrc), 'main.js must set HISTORY_CACHE_VERSION = 3');
  for (const ch of ['pos:get-titan-recap', 'pos:export-titan-excel', 'pos:get-titan-sku-receipts', 'REVERSED_DATE_RANGE']) {
    assert.ok(mainSrc.includes(ch), `main.js missing ${ch}`);
  }
  for (const fn of ['getTitanRecap', 'exportTitanExcel', 'getTitanSkuReceipts']) {
    assert.ok(preloadSrc.includes(fn), `preload.js missing ${fn}`);
  }
});

// T7_T07: Comprehensive Bug Audit Regressions (B-01, B-02, B-05, B-06, B-07, B-14, B-15, B-16)
runner.register(T7, 'T7_T07_BUG_AUDIT_REGRESSIONS', 'Verifies securityGuard, reconciler, parser, cache, and excelExporter bug audit fixes', async () => {
  const guard = safeRequire('src/core/securityGuard.js');
  const reconciler = safeRequire('src/core/reconciler.js');
  const parser = safeRequire('src/core/parser.js');
  const cache = safeRequire('src/core/cache.js');
  const exporter = safeRequire('src/core/excelExporter.js');

  // B-01 & B-02: validateDirectory blocks C:\Windows; ..log.TXT inside safe watched folder is not blocked as traversal
  assert.strictEqual(typeof guard.validateDirectory, 'function', 'securityGuard must export validateDirectory (B-01)');
  const winDirCheck = guard.validateDirectory('C:\\Windows');
  assert.strictEqual(winDirCheck.allowed, false, 'System directory C:\\Windows must be blocked');

  const reportsBase = path.join(__dirname, 'test', 'fixtures', 'generated_reports');
  if (!fs.existsSync(reportsBase)) fs.mkdirSync(reportsBase, { recursive: true });
  const safeWatchedDir = fs.mkdtempSync(path.join(reportsBase, 'b02-guard-'));
  try {
    assert.strictEqual(guard.validateDirectory(safeWatchedDir).allowed, true, 'Non-system directory must be allowed');

    const dotFileInside = path.join(safeWatchedDir, '..log.TXT');
    fs.writeFileSync(dotFileInside, 'DUMMY');
    const dotRes = guard.validateLogFile(dotFileInside, safeWatchedDir);
    assert.strictEqual(dotRes.allowed, false);
    assert.ok(!String(dotRes.reason || '').toLowerCase().includes('traversal'), '..log.TXT inside watched folder must not be falsely flagged as path traversal (B-02)');

    const dotValidLog = path.join(safeWatchedDir, '02-20261215..log.TXT');
    fs.writeFileSync(dotValidLog, '============ INISIALISASI ==============\nStation : 02       Tanggal : 15-12-2026 \n');
    const dotValidRes = guard.validateLogFile(dotValidLog, safeWatchedDir);
    assert.strictEqual(dotValidRes.allowed, true, 'Valid POS filename containing .. inside watched folder must be allowed');

    const outsideTraversal = path.join(safeWatchedDir, '..', 'outside.TXT');
    const outsideRes = guard.validateLogFile(outsideTraversal, safeWatchedDir);
    assert.strictEqual(outsideRes.allowed, false);
    assert.ok(String(outsideRes.reason || '').toLowerCase().includes('traversal'), 'Parent traversal must still be blocked');
  } finally {
    fs.rmSync(safeWatchedDir, { recursive: true, force: true });
    guard.clearBlockedFilesAudit();
  }

  // B-05: calculateVariance(NaN, 1000) -> null; reconcileDay handles undefined kasAktual without NaN
  assert.strictEqual(reconciler.calculateVariance(NaN, 1000), null, 'calculateVariance(NaN, ...) must return null (B-05)');
  assert.strictEqual(reconciler.calculateVariance('', 1000), null, 'calculateVariance("", ...) must return null (B-05)');
  const activeDay = reconciler.reconcileDay([
    { shift: 1, tanggal: '15-12-2026', dateKey: '20261215', cashAwal: 200000, isClosed: false, receipts: [{ receiptNumber: 1, finalTotal: 10000, payments: [{ type: 'TUNAI', allocatedAmount: 10000 }] }] }
  ]);
  assert.strictEqual(activeDay.grandTotal.kasAktual, null, 'reconcileDay must keep kasAktual null for unclosed shift without kasAktual (B-05)');
  assert.strictEqual(activeDay.grandTotal.variance, null, 'reconcileDay must keep variance null (never NaN) when kasAktual is missing (B-05)');

  // B-06 & B-15: '/' date separator in INISIALISASI and leading whitespace before PLU in receipt item
  const slashLog = [
    '============ INISIALISASI ==============',
    'Station : 02       Tanggal : 09/11/2026 ',
    'Shift   : 1        Jam     :   07:00:00 ',
    '------------ INISIALISASI --------------',
    'ID Kasir   : K01',
    'Nama Kasir : KASIR TEST',
    'Cash Awal  : Rp. 100.000',
    '============ INISIALISASI ==============',
    '----------------------------------------',
    ': 09-11-26/08:00:00  02/1/1/K01',
    '----------------------------------------',
    '   7401234 TITAN TEST SNACK',
    ' #   1  10.000   0  10.000',
    '----------------------------------------',
    'TOTAL BELANJA..............:      10.000',
    'PEMBAYARAN TUNAI...........:      10.000',
    '----------------------------------------'
  ].join('\n');
  const parsedSlash = parser.parsePOSLog(slashLog);
  assert.strictEqual(parsedSlash.length, 1);
  assert.strictEqual(parsedSlash[0].dateKey, '20261109', 'parseShiftBlock must normalize DD/MM/YYYY dateKey (B-06)');
  assert.strictEqual(parsedSlash[0].receipts[0].items[0].plu, '7401234', 'parseReceiptBlock must extract PLU despite leading whitespace (B-15)');
  assert.strictEqual(parsedSlash[0].receipts[0].items[0].name, 'TITAN TEST SNACK');

  // B-07 & B-16: uppercase .JSON path in cache & array JSON [] fallback
  const cacheTmpDir = fs.mkdtempSync(path.join(reportsBase, 'b07-cache-'));
  try {
    const upperJsonPath = path.join(cacheTmpDir, 'POS_HISTORY_CACHE.JSON');
    fs.writeFileSync(upperJsonPath, '[]', 'utf8');
    const loadedArrayFallback = cache.loadCache(upperJsonPath);
    assert.strictEqual(Array.isArray(loadedArrayFallback), false, 'loadCache must reject JSON array [] and return object store fallback (B-07, B-16)');
    assert.ok(loadedArrayFallback && typeof loadedArrayFallback.entries === 'object', 'Fallback store must contain entries object');

    const upperCfgPath = path.join(cacheTmpDir, 'CONFIG.JSON');
    fs.writeFileSync(upperCfgPath, '[]', 'utf8');
    const loadedCfg = cache.loadConfig(upperCfgPath);
    assert.strictEqual(Array.isArray(loadedCfg), false, 'loadConfig must reject JSON array [] (B-16)');
    assert.ok(loadedCfg && typeof loadedCfg.windowBounds === 'object');
  } finally {
    fs.rmSync(cacheTmpDir, { recursive: true, force: true });
  }

  // B-14: exportExcel Sheet 3 formats 0.8% (val = 0.8 without rawAmt) as 0.008 (not 0.8)
  const b14Xlsx = path.join(reportsBase, 'test_t7_b14_pct.xlsx');
  if (fs.existsSync(b14Xlsx)) fs.unlinkSync(b14Xlsx);
  try {
    await exporter.exportExcel({
      daily: [{ tanggal: '15-12-2026', shiftCount: 1, totalStruk: 10, penjBersihPOS: 100000, penjPulsa: 0, totalDiskon: 0, tunai: 99200, emoneyQris: 0, debitCard: 0, creditCard: 0, kreditAnggota: 800, voucher: 0, totalPembayaran: 100000, totalVariance: 0 }],
      shifts: [{ tanggal: '15-12-2026', shift: 1, idKasir: 'K01', namaKasir: 'TEST', status: 'CLOSED', cashAwal: 0, tunai: 99200, kasAktual: 99200, variance: 0, totalStruk: 10 }],
      periodic: {
        weekly: [{ period: 'Minggu 3 (Des 2026)', days: 1, totalStruk: 10, penjBersihPOS: 100000, totalPenjualan: 100000, voucher: 0, tunaiPct: 99.2, emoneyPct: 0, edcPct: 0, kreditPct: 0.8 }],
        monthly: [{ period: 'Des 2026', days: 1, totalStruk: 10, penjBersihPOS: 100000, totalPenjualan: 100000, voucher: 0, tunaiPct: 99.2, emoneyPct: 0, edcPct: 0, kreditPct: 0.8 }],
        yearly: [{ period: 'Tahun 2026', days: 1, totalStruk: 10, penjBersihPOS: 100000, totalPenjualan: 100000, voucher: 0, tunaiPct: 99.2, emoneyPct: 0, edcPct: 0, kreditPct: 0.8 }]
      },
      audit: { memberCredit: [], edcCards: [], vouchers: [] }
    }, b14Xlsx);

    const wb = xlsx.readFile(b14Xlsx);
    const wsS3 = wb.Sheets['Ringkasan & Performa SPD'];
    const rows = xlsx.utils.sheet_to_json(wsS3, { header: 1 });
    const weeklyDataRow = rows.find(r => r[0] === 'Mingguan' && r[1] === 'Minggu 3 (Des 2026)');
    assert.ok(weeklyDataRow, 'Ringkasan & Performa SPD must include weekly data row');
    assert.ok(Math.abs(weeklyDataRow[14] - 0.008) < 1e-6, `Expected 0.8% stored as 0.008 in Excel, got ${weeklyDataRow[14]} (B-14)`);
  } finally {
    if (fs.existsSync(b14Xlsx)) fs.unlinkSync(b14Xlsx);
  }
});

// ============================================================================
// Tier 8: Laporan Sales Bulanan OMI & Reach Target / Performa SPD (8 Tests)
// ============================================================================

const T8 = 'Tier 8: Laporan Sales Bulanan OMI & Reach Target / Performa SPD (8 Tests)';

// T8_M01: Calendar Weeks (Senin-Minggu) & Dynamic Monthly Target (28/29/30/31 days)
runner.register(T8, 'T8_M01_CALENDAR_WEEKS_AND_MONTH_TARGET', 'Verifies Senin-Minggu calendar weeks and monthly target = 4.725.000 x total calendar days', async () => {
  const tt = safeRequire('src/core/targetTracker.js');
  assert.strictEqual(tt.DEFAULT_DAILY_TARGET, 4725000);

  // Dynamic monthly targets across 28, 29 (leap year), 30, and 31 day months
  assert.strictEqual(tt.getDaysInMonth(2026, 2), 28);
  assert.strictEqual(tt.getMonthlyTarget(2026, 2), 4725000 * 28); // 132.300.000
  assert.strictEqual(tt.getDaysInMonth(2028, 2), 29);
  assert.strictEqual(tt.getMonthlyTarget(2028, 2), 4725000 * 29); // 137.025.000
  assert.strictEqual(tt.getDaysInMonth(2026, 11), 30);
  assert.strictEqual(tt.getMonthlyTarget(2026, 11), 4725000 * 30); // 141.750.000
  assert.strictEqual(tt.getDaysInMonth(2026, 7), 31);
  assert.strictEqual(tt.getMonthlyTarget(2026, 7), 4725000 * 31); // 146.475.000

  // May 2026 starts Friday (May 1) -> Week 1 = May 1..3 (3 days), total 5 weeks
  const mayWeeks = tt.getCalendarWeeksInMonth(2026, 5);
  assert.strictEqual(mayWeeks.length, 5);
  assert.strictEqual(mayWeeks[0].days.length, 3);
  assert.strictEqual(mayWeeks[0].days[0].dayName, "JUM'AT");
  assert.strictEqual(mayWeeks[0].days[2].dayName, 'MINGGU');

  // Nov 2026 starts Sunday (Nov 1) -> Week 1 = Nov 1 (1 day), Week 6 = Nov 30 (1 day)
  const novWeeks = tt.getCalendarWeeksInMonth(2026, 11);
  assert.strictEqual(novWeeks.length, 6);
  assert.strictEqual(novWeeks[0].days.length, 1);
  assert.strictEqual(novWeeks[0].days[0].dayName, 'MINGGU');
  assert.strictEqual(novWeeks[5].days.length, 1);
  assert.strictEqual(novWeeks[5].days[0].dayName, 'SENIN');

  // getCalendarWeekInMonth aligns with calendar weeks
  assert.strictEqual(tt.getCalendarWeekInMonth('20260503').weekNo, 1);
  assert.strictEqual(tt.getCalendarWeekInMonth('20260504').weekNo, 2);
  assert.strictEqual(tt.getCalendarWeekInMonth('20261130').weekNo, 6);
  assert.strictEqual(tt.formatMonthSheetName(2026, 7), 'JUL-26');
  assert.strictEqual(tt.formatMonthSheetName(2026, 11), 'NOV-26');
});

// T8_M02: Option A Column Mapping & Shift 3+ Merging into Shift 2
runner.register(T8, 'T8_M02_SHIFT3_MERGE_AND_OPSI_A_MAPPING', 'Maps Option A (KREDIT=CC only, Kredit Anggota excluded) and merges Shift 3+ into Shift 2', async () => {
  const tt = safeRequire('src/core/targetTracker.js');
  const recapData = {
    daily: [{
      tanggal: '07-03-2026', dateKey: '20260307', shiftCount: 3, totalStruk: 90,
      penjBersihPOS: 5200000, tunai: 1500000, emoneyQris: 2800000,
      debitCard: 300000, creditCard: 250000, kreditAnggota: 200000, voucher: 50000,
      totalPembayaran: 5050000, totalVariance: 0
    }],
    shifts: [
      { tanggal: '07-03-2026', dateKey: '20260307', shift: 1, tunai: 500000, emoneyQris: 1000000, debitCard: 100000, creditCard: 50000, kreditAnggota: 80000, penjualanBersihPOS: 1750000 },
      { tanggal: '07-03-2026', dateKey: '20260307', shift: 2, tunai: 600000, emoneyQris: 1100000, debitCard: 150000, creditCard: 120000, kreditAnggota: 70000, penjualanBersihPOS: 2050000 },
      { tanggal: '07-03-2026', dateKey: '20260307', shift: 3, tunai: 400000, emoneyQris: 700000, debitCard: 50000, creditCard: 80000, kreditAnggota: 50000, penjualanBersihPOS: 1400000 }
    ]
  };

  const models = tt.buildMonthlySalesModel(recapData, 4725000);
  assert.strictEqual(models.length, 1);
  const mar = models[0];
  assert.strictEqual(mar.sheetName, 'MAR-26');
  assert.deepStrictEqual(mar.mergedShift3Dates, ['07/03/2026']);

  const day7 = mar.weeks.flatMap(w => w.days).find(d => d.dateKey === '20260307');
  assert.ok(day7 && day7.hasData);
  // Shift 1 exact
  assert.strictEqual(day7.shift1.cash, 500000);
  assert.strictEqual(day7.shift1.qris, 1000000);
  assert.strictEqual(day7.shift1.debit, 100000);
  assert.strictEqual(day7.shift1.kredit, 50000, 'Option A: Shift 1 KREDIT must be CC only (not including Kredit Anggota 80k)');
  // Shift 2 = Shift 2 + Shift 3 merged
  assert.strictEqual(day7.shift2.cash, 1000000);
  assert.strictEqual(day7.shift2.qris, 1800000);
  assert.strictEqual(day7.shift2.debit, 200000);
  assert.strictEqual(day7.shift2.kredit, 200000, 'Option A: Shift 2+3 KREDIT must be CC only (120k + 80k)');
  assert.strictEqual(day7.totalSales, 4850000);
  assert.strictEqual(day7.penjBersihPOS, 5200000);
  assert.strictEqual(day7.targetDiff, 475000);
});

// T8_M03: Accurate Active-Day Average (SPD) for Weekly & Mid-Month Recaps
runner.register(T8, 'T8_M03_ACCURATE_ACTIVE_DAY_AVERAGE_AND_SPD', 'Divides weekly and monthly SPD strictly by active days (>0) without NaN or calendar dilution', async () => {
  const tt = safeRequire('src/core/targetTracker.js');
  // 2 active days inside a 7-day week in July 2026
  const recapData = {
    daily: [
      { tanggal: '16-07-2026', dateKey: '20260716', penjBersihPOS: 4000000, tunai: 1000000, emoneyQris: 2500000, debitCard: 200000, creditCard: 300000 },
      { tanggal: '17-07-2026', dateKey: '20260717', penjBersihPOS: 5000000, tunai: 2000000, emoneyQris: 2500000, debitCard: 300000, creditCard: 200000 }
    ],
    shifts: []
  };
  const models = tt.buildMonthlySalesModel(recapData, 4725000);
  const jul = models[0];
  assert.strictEqual(jul.totals.activeNetDays, 2);
  // SPD must be 9.000.000 / 2 = 4.500.000 (NOT divided by 31 or 7)
  assert.strictEqual(jul.averages.penjBersihPOS, 4500000);
  assert.strictEqual(jul.averages.targetDiff, -225000);
  // Week 3 (July 13..19) must average over 2 active days
  const w3 = jul.weeks.find(w => w.weekNo === 3);
  assert.strictEqual(w3.totals.activeNetDays, 2);
  assert.strictEqual(w3.averages.penjBersihPOS, 4500000);
  // Empty week (Week 1) must yield clean 0 (no NaN / Infinity)
  const w1 = jul.weeks[0];
  assert.strictEqual(w1.averages.penjBersihPOS, 0);
  assert.strictEqual(w1.averages.targetDiff, 0);
  assert.ok(Number.isFinite(w1.averages.targetPct));
});

// T8_M04: Daily & Period Target Performance Evaluation (Surplus, On-Target, Deficit, Monthly Pace)
runner.register(T8, 'T8_M04_DAILY_AND_PERIOD_TARGET_PERFORMANCE', 'Evaluates surplus/deficit/on-target daily & multi-month SPD performance accurately', async () => {
  const tt = safeRequire('src/core/targetTracker.js');

  const sur = tt.evaluateDailyTarget(5000000, 4725000, true);
  assert.strictEqual(sur.status, 'SURPLUS');
  assert.strictEqual(sur.diff, 275000);
  assert.strictEqual(sur.reached, true);

  const exact = tt.evaluateDailyTarget(4725000, 4725000, true);
  assert.strictEqual(exact.status, 'ON_TARGET');
  assert.strictEqual(exact.diff, 0);
  assert.strictEqual(exact.reached, true);

  const def = tt.evaluateDailyTarget(4000000, 4725000, true);
  assert.strictEqual(def.status, 'DEFICIT');
  assert.strictEqual(def.diff, -725000);
  assert.strictEqual(def.reached, false);

  const perf = tt.computePeriodTargetPerformance([
    { tanggal: '16-07-2026', dateKey: '20260716', penjBersihPOS: 5000000, totalStruk: 100 },
    { tanggal: '17-07-2026', dateKey: '20260717', penjBersihPOS: 4000000, totalStruk: 80 },
    { tanggal: '09-11-2026', dateKey: '20261109', penjBersihPOS: 4965950, totalStruk: 131 }
  ], 4725000);

  assert.strictEqual(perf.activeDays, 3);
  assert.strictEqual(perf.daysReached, 2);
  assert.strictEqual(perf.monthlyCount, 2);
  assert.strictEqual(perf.monthlyCalendarDays, 61); // 31 (Jul) + 30 (Nov)
  assert.strictEqual(perf.monthlyTargetTotal, 4725000 * 61);
  assert.strictEqual(perf.paceTarget, 4725000 * 3);
  assert.strictEqual(perf.paceDiff, (5000000 + 4000000 + 4965950) - (4725000 * 3));
  assert.strictEqual(perf.months[0].sheetName, 'JUL-26');
  assert.strictEqual(perf.months[1].sheetName, 'NOV-26');
});

// T8_M05: Multi-Month Excel Workbook Formulas (Zero #NAME?/#DIV/0!), Blank LPP, & Soft Palette
runner.register(T8, 'T8_M05_EXCEL_MONTHLY_SHEETS_FORMULAS_AND_STYLES', 'Generates multi-month OMI sheets with error-free formulas, blank LPP, and soft color palette', async () => {
  const exporter = safeRequire('src/core/excelExporter.js');
  const outPath = path.join(__dirname, 'test', 'fixtures', 'generated_reports', 'test_t8_multimonth.xlsx');
  if (fs.existsSync(outPath)) fs.unlinkSync(outPath);

  const recap = {
    startDate: '2026-07-16',
    endDate: '2026-11-09',
    dailyTarget: 4725000,
    daily: [
      { tanggal: '16-07-2026', dateKey: '20260716', shiftCount: 2, totalStruk: 95, penjBersihPOS: 2614400, tunai: 984200, emoneyQris: 1275900, debitCard: 253700, creditCard: 97550, kreditAnggota: 0, voucher: 0, totalPembayaran: 2611350, totalVariance: -98200 },
      { tanggal: '09-11-2026', dateKey: '20261109', shiftCount: 2, totalStruk: 131, penjBersihPOS: 4965950, tunai: 1523300, emoneyQris: 3021150, debitCard: 0, creditCard: 295200, kreditAnggota: 110100, voucher: 0, totalPembayaran: 4949750, totalVariance: -29300 }
    ],
    shifts: [
      { tanggal: '16-07-2026', dateKey: '20260716', shift: 1, idKasir: 'K01', namaKasir: 'KASIR 1', status: 'CLOSED', tunai: 366300, emoneyQris: 511450, debitCard: 216200, creditCard: 8000, kreditAnggota: 0, penjualanBersihPOS: 1077900, totalStruk: 40 },
      { tanggal: '16-07-2026', dateKey: '20260716', shift: 2, idKasir: 'K02', namaKasir: 'KASIR 2', status: 'CLOSED', tunai: 617900, emoneyQris: 764450, debitCard: 37500, creditCard: 89550, kreditAnggota: 0, penjualanBersihPOS: 1536500, totalStruk: 55 },
      { tanggal: '09-11-2026', dateKey: '20261109', shift: 1, idKasir: 'K01', namaKasir: 'KASIR 1', status: 'CLOSED', tunai: 599700, emoneyQris: 1112600, debitCard: 0, creditCard: 35600, kreditAnggota: 78100, penjualanBersihPOS: 1826550, totalStruk: 60 },
      { tanggal: '09-11-2026', dateKey: '20261109', shift: 2, idKasir: 'K02', namaKasir: 'KASIR 2', status: 'CLOSED', tunai: 923600, emoneyQris: 1908550, debitCard: 0, creditCard: 259600, kreditAnggota: 32000, penjualanBersihPOS: 3139400, totalStruk: 71 }
    ],
    audit: { memberCredit: [], edcCards: [], vouchers: [] }
  };

  try {
    await exporter.exportExcel(recap, outPath);
    const wb = xlsx.readFile(outPath, { cellFormula: true });
    assert.deepStrictEqual(
      wb.SheetNames,
      ['JUL-26', 'NOV-26', 'Rincian Per Shift', 'Ringkasan & Performa SPD', 'Audit Kredit & Kartu EDC']
    );

    // Inspect EVERY cell of JUL-26 & NOV-26 for zero formula errors (#NAME?, #REF!, #DIV/0!)
    let countifFormulaFound = false;
    for (const sName of ['JUL-26', 'NOV-26']) {
      const ws = wb.Sheets[sName];
      for (const [addr, cell] of Object.entries(ws)) {
        if (addr.startsWith('!')) continue;
        if (cell.f) {
          assert.ok(!/#REF!|#NAME\?|#DIV\/0!/i.test(cell.f), `Broken formula in ${sName}!${addr}: ${cell.f}`);
          if (cell.f.includes('COUNTIF(')) countifFormulaFound = true;
        }
        if (typeof cell.v === 'string') {
          assert.ok(!/#REF!|#NAME\?|#DIV\/0!/i.test(cell.v), `Error string in ${sName}!${addr}: ${cell.v}`);
        }
      }
      // LPP cell on first day row (C7) must be empty for manual cashier entry
      assert.strictEqual(ws['C7'] ? ws['C7'].v : '', '', `${sName}!C7 (LPP) must be blank`);
    }
    assert.ok(countifFormulaFound, 'Monthly sheets must use COUNTIF active-day denominator for AVERAGE (SPD) formulas');

    // Verify soft color palette fills in xl/styles.xml
    const stylesXml = readZipEntryUtf8(outPath, 'xl/styles.xml');
    for (const rgb of ['FEF3C7', 'DBEAFE', 'CCFBF1', 'EDE9FE', 'FEE2E2', 'E2E8F0', 'DCFCE7', 'BBF7D0']) {
      assert.ok(stylesXml.includes(rgb), `Expected soft palette RGB ${rgb} in xl/styles.xml`);
    }
  } finally {
    if (fs.existsSync(outPath)) fs.unlinkSync(outPath);
  }
});

// T8_M06: Real July 16-21 Benchmark Match (Rp 0 Variance vs Sample JUL-26)
runner.register(T8, 'T8_M06_REAL_JULY_BENCHMARK_ZERO_VARIANCE', 'Replicates verified JUL-26 daily & weekly totals to exact Rp 0 in exported Excel sheet', async () => {
  const exporter = safeRequire('src/core/excelExporter.js');
  const outPath = path.join(__dirname, 'test', 'fixtures', 'generated_reports', 'test_t8_july_bench.xlsx');
  if (fs.existsSync(outPath)) fs.unlinkSync(outPath);

  const shifts = [
    { tanggal: '16-07-2026', dateKey: '20260716', shift: 1, tunai: 366300, emoneyQris: 511450, debitCard: 216200, creditCard: 8000, penjualanBersihPOS: 1077900 },
    { tanggal: '16-07-2026', dateKey: '20260716', shift: 2, tunai: 617900, emoneyQris: 764450, debitCard: 37500, creditCard: 89550, penjualanBersihPOS: 1536500 },
    { tanggal: '17-07-2026', dateKey: '20260717', shift: 1, tunai: 720050, emoneyQris: 726950, debitCard: 15400, creditCard: 38300, penjualanBersihPOS: 1518600 },
    { tanggal: '17-07-2026', dateKey: '20260717', shift: 2, tunai: 2006150, emoneyQris: 681800, debitCard: 210500, creditCard: 0, penjualanBersihPOS: 2910700 },
    { tanggal: '18-07-2026', dateKey: '20260718', shift: 1, tunai: 816250, emoneyQris: 691850, debitCard: 66000, creditCard: 131900, penjualanBersihPOS: 1727600 },
    { tanggal: '18-07-2026', dateKey: '20260718', shift: 2, tunai: 1000750, emoneyQris: 1131200, debitCard: 0, creditCard: 40750, penjualanBersihPOS: 2186100 },
    { tanggal: '19-07-2026', dateKey: '20260719', shift: 1, tunai: 665850, emoneyQris: 489200, debitCard: 44100, creditCard: 576000, penjualanBersihPOS: 1782950 },
    { tanggal: '19-07-2026', dateKey: '20260719', shift: 2, tunai: 1211700, emoneyQris: 1043500, debitCard: 168400, creditCard: 299600, penjualanBersihPOS: 2772050 }
  ];

  try {
    await exporter.exportExcel({ daily: [], shifts, dailyTarget: 4725000, audit: { memberCredit: [], edcCards: [], vouchers: [] } }, outPath);
    const wb = xlsx.readFile(outPath);
    const rows = xlsx.utils.sheet_to_json(wb.Sheets['JUL-26'], { header: 1 });

    const findDay = (ddmm) => rows.find(r => r[0] === ddmm);
    assert.strictEqual(findDay('16/07/2026')[11], 2611350);
    assert.strictEqual(findDay('17/07/2026')[11], 4399150);
    assert.strictEqual(findDay('18/07/2026')[11], 3878700);
    assert.strictEqual(findDay('19/07/2026')[11], 4498350);

    const w3Total = rows.find(r => r[0] === 'TOTAL MINGGU 3');
    assert.strictEqual(w3Total[11], 2611350 + 4399150 + 3878700 + 4498350);
    const monthTotal = rows.find(r => r[0] === 'TOTAL BULAN JULI 2026');
    assert.strictEqual(monthTotal[13], 4725000 * 31); // Target Bulanan Juli = 146.475.000
  } finally {
    if (fs.existsSync(outPath)) fs.unlinkSync(outPath);
  }
});

// T8_M07: Config Daily Target Persistence & Validation
runner.register(T8, 'T8_M07_CONFIG_DAILY_TARGET_PERSISTENCE', 'Persists custom dailyTarget in config.json and safely falls back to 4.725.000 on invalid input', async () => {
  const cache = safeRequire('src/core/cache.js');
  const tt = safeRequire('src/core/targetTracker.js');

  const tmpCfg = path.join(os.tmpdir(), `omi_target_cfg_${Date.now()}.json`);
  try {
    const defCfg = cache.loadConfig(tmpCfg);
    assert.strictEqual(defCfg.dailyTarget, 4725000, 'Default config must initialize dailyTarget = 4725000');

    cache.saveConfig(tmpCfg, { ...defCfg, dailyTarget: 5500000 });
    const reloaded = cache.loadConfig(tmpCfg);
    assert.strictEqual(reloaded.dailyTarget, 5500000);

    // Invalid inputs fall back safely to 4.725.000
    assert.strictEqual(tt.normalizeDailyTarget(0), 4725000);
    assert.strictEqual(tt.normalizeDailyTarget(-50000), 4725000);
    assert.strictEqual(tt.normalizeDailyTarget('invalid'), 4725000);
    assert.strictEqual(tt.normalizeDailyTarget(null), 4725000);
    assert.strictEqual(tt.normalizeDailyTarget(5250000), 5250000);
  } finally {
    if (fs.existsSync(tmpCfg)) fs.unlinkSync(tmpCfg);
  }
});

// T8_M08: UI Reach Target Markup, IPC Wiring & App Pure Helpers
runner.register(T8, 'T8_M08_UI_TARGET_MARKUP_AND_IPC_WIRING', 'Verifies Reach Target UI, Target Modal, SPD sub-tab, IPC saveTarget, and app.js target exports', async () => {
  const html = fs.readFileSync(path.resolve(__dirname, 'src/ui/index.html'), 'utf8');
  const mainSrc = fs.readFileSync(path.resolve(__dirname, 'main.js'), 'utf8');
  const preloadSrc = fs.readFileSync(path.resolve(__dirname, 'preload.js'), 'utf8');
  const app = safeRequire('src/ui/app.js');

  for (const id of [
    'dailyTargetStrip', 'dailyTargetBar', 'dailyTargetDeltaBadge', 'btnEditDailyTarget',
    'recapTargetCard', 'rpTargetSpdActual', 'rpTargetMonthlyVal', 'rpTargetPaceDelta',
    'rpTabDaily', 'rpTabMonthly', 'tbodyPeriodMonthlySpd',
    'targetConfigModal', 'inputDailyTarget', 'btnSaveTargetModal', 'btnResetDefaultTarget',
    'excelPreviewMonthTabs'
  ]) {
    assert.ok(html.includes(`id="${id}"`), `Missing UI element id="${id}" in index.html`);
  }

  assert.ok(mainSrc.includes('pos:save-target'), 'main.js must handle pos:save-target');
  assert.ok(mainSrc.includes('targetPerformance'), 'main.js must include targetPerformance in recap payload');
  assert.ok(preloadSrc.includes('saveTarget'), 'preload.js must expose saveTarget');

  assert.strictEqual(typeof app.evaluateDailyTarget, 'function');
  assert.strictEqual(typeof app.computePeriodTargetPerformance, 'function');
  assert.strictEqual(typeof app.buildMonthlySalesModel, 'function');
  assert.strictEqual(app.DEFAULT_DAILY_TARGET, 4725000);
});

// ============================================================================
// 8. Execute Test Suite
// ============================================================================

runner.run().catch(err => {
  console.error('Fatal Test Runner Execution Error:', err);
  process.exit(1);
});
