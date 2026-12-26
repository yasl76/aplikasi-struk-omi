'use strict';

const path = require('path');
const fs = require('fs');
const targetTracker = require('./targetTracker');
// Use xlsx-js-style for real fills, fonts, borders, and alignment (fallback to xlsx if unavailable)
let xlsx;
try {
  xlsx = require('xlsx-js-style');
} catch (_) {
  xlsx = require('xlsx');
}

/**
 * Currency and Number Formats
 */
const FMT_CURRENCY = '"Rp "#,##0;[Red]("-Rp "#,##0);"-"';
const FMT_SIGNED_CURRENCY = '+"Rp "#,##0;[Red]-"Rp "#,##0;"Rp 0"';
const FMT_NUM = '#,##0;[Red](#,##0);"-"';
const FMT_NUM_ZERO = '#,##0;[Red](#,##0);0';
const FMT_SIGNED_NUM = '+#,##0;[Red]-#,##0;"-"';
const FMT_INTEGER = '#,##0';
const FMT_PERCENT = '0.0%';

const MONTH_SHORT_ID = {
  '01': 'Jan', '02': 'Feb', '03': 'Mar', '04': 'Apr',
  '05': 'Mei', '06': 'Jun', '07': 'Jul', '08': 'Agu',
  '09': 'Sep', '10': 'Okt', '11': 'Nov', '12': 'Des'
};

/**
 * Reusable Professional Accounting Cell Styles (Soft, Comfortable Palette)
 */
const THIN_BORDER = {
  top: { style: 'thin', color: { rgb: 'CBD5E1' } },
  bottom: { style: 'thin', color: { rgb: 'CBD5E1' } },
  left: { style: 'thin', color: { rgb: 'CBD5E1' } },
  right: { style: 'thin', color: { rgb: 'CBD5E1' } }
};

const SOFT_HEADER_BORDER = {
  top: { style: 'thin', color: { rgb: '94A3B8' } },
  bottom: { style: 'medium', color: { rgb: '64748B' } },
  left: { style: 'thin', color: { rgb: '94A3B8' } },
  right: { style: 'thin', color: { rgb: '94A3B8' } }
};

const TOTAL_BORDER = {
  top: { style: 'medium', color: { rgb: '1E3A8A' } },
  bottom: { style: 'double', color: { rgb: '1E3A8A' } },
  left: { style: 'thin', color: { rgb: '93C5FD' } },
  right: { style: 'thin', color: { rgb: '93C5FD' } }
};

const MONTH_TOTAL_BORDER = {
  top: { style: 'medium', color: { rgb: '166534' } },
  bottom: { style: 'double', color: { rgb: '166534' } },
  left: { style: 'thin', color: { rgb: '86EFAC' } },
  right: { style: 'thin', color: { rgb: '86EFAC' } }
};

const WEEK_TOTAL_BORDER = {
  top: { style: 'thin', color: { rgb: '4ADE80' } },
  bottom: { style: 'thin', color: { rgb: '4ADE80' } },
  left: { style: 'thin', color: { rgb: 'BBF7D0' } },
  right: { style: 'thin', color: { rgb: 'BBF7D0' } }
};

const WEEK_AVG_BORDER = {
  top: { style: 'thin', color: { rgb: '93C5FD' } },
  bottom: { style: 'medium', color: { rgb: '60A5FA' } },
  left: { style: 'thin', color: { rgb: 'BFDBFE' } },
  right: { style: 'thin', color: { rgb: 'BFDBFE' } }
};

const HEADER_BORDER = {
  top: { style: 'thin', color: { rgb: '1E293B' } },
  bottom: { style: 'medium', color: { rgb: '0F172A' } },
  left: { style: 'thin', color: { rgb: '475569' } },
  right: { style: 'thin', color: { rgb: '475569' } }
};

const STYLES = {
  bannerTitle: {
    font: { name: 'Calibri', sz: 13, bold: true, color: { rgb: 'FFFFFF' } },
    fill: { patternType: 'solid', fgColor: { rgb: '101828' } },
    alignment: { horizontal: 'left', vertical: 'center', indent: 1 }
  },
  bannerSubtitle: {
    font: { name: 'Calibri', sz: 10.5, bold: true, color: { rgb: 'FFFFFF' } },
    fill: { patternType: 'solid', fgColor: { rgb: '1E3A8A' } },
    alignment: { horizontal: 'left', vertical: 'center', indent: 1 }
  },
  bannerMeta: {
    font: { name: 'Calibri', sz: 9.5, italic: true, color: { rgb: '475467' } },
    fill: { patternType: 'solid', fgColor: { rgb: 'EEF2F6' } },
    alignment: { horizontal: 'left', vertical: 'center', indent: 1 },
    border: { bottom: { style: 'thin', color: { rgb: 'CBD5E1' } } }
  },
  omiBannerTitle: {
    font: { name: 'Calibri', sz: 12.5, bold: true, color: { rgb: 'FFFFFF' } },
    fill: { patternType: 'solid', fgColor: { rgb: '1E293B' } },
    alignment: { horizontal: 'left', vertical: 'center', indent: 1 }
  },
  omiBannerMeta: {
    font: { name: 'Calibri', sz: 9.5, italic: true, color: { rgb: '334155' } },
    fill: { patternType: 'solid', fgColor: { rgb: 'F1F5F9' } },
    alignment: { horizontal: 'left', vertical: 'center', indent: 1 },
    border: { bottom: { style: 'thin', color: { rgb: 'CBD5E1' } } }
  },
  sectionBlue: {
    font: { name: 'Calibri', sz: 10, bold: true, color: { rgb: '1E3A8A' } },
    fill: { patternType: 'solid', fgColor: { rgb: 'E0E7FF' } },
    alignment: { horizontal: 'left', vertical: 'center', indent: 1 },
    border: { bottom: { style: 'thin', color: { rgb: 'A5B4FC' } } }
  },
  sectionTeal: {
    font: { name: 'Calibri', sz: 10, bold: true, color: { rgb: '0F766E' } },
    fill: { patternType: 'solid', fgColor: { rgb: 'CCFBF1' } },
    alignment: { horizontal: 'left', vertical: 'center', indent: 1 },
    border: { bottom: { style: 'thin', color: { rgb: '5EEAD4' } } }
  },
  sectionViolet: {
    font: { name: 'Calibri', sz: 10, bold: true, color: { rgb: '5B21B6' } },
    fill: { patternType: 'solid', fgColor: { rgb: 'EDE9FE' } },
    alignment: { horizontal: 'left', vertical: 'center', indent: 1 },
    border: { bottom: { style: 'thin', color: { rgb: 'C4B5FD' } } }
  },
  sectionAmber: {
    font: { name: 'Calibri', sz: 10, bold: true, color: { rgb: 'B45309' } },
    fill: { patternType: 'solid', fgColor: { rgb: 'FEF3C7' } },
    alignment: { horizontal: 'left', vertical: 'center', indent: 1 },
    border: { bottom: { style: 'thin', color: { rgb: 'FCD34D' } } }
  },
  sectionSlate: {
    font: { name: 'Calibri', sz: 10, bold: true, color: { rgb: '334155' } },
    fill: { patternType: 'solid', fgColor: { rgb: 'E2E8F0' } },
    alignment: { horizontal: 'left', vertical: 'center', indent: 1 },
    border: { bottom: { style: 'thin', color: { rgb: 'CBD5E1' } } }
  },
  noteRow: {
    font: { name: 'Calibri', sz: 9, italic: true, color: { rgb: '475569' } },
    alignment: { horizontal: 'left', vertical: 'center', wrapText: true }
  },
  summaryBoxRow: {
    font: { name: 'Calibri', sz: 9.5, bold: true, color: { rgb: '1E293B' } },
    fill: { patternType: 'solid', fgColor: { rgb: 'F8FAFC' } },
    alignment: { horizontal: 'left', vertical: 'center', indent: 1, wrapText: true },
    border: THIN_BORDER
  }
};

function makeSoftHeaderStyle(bgRgb, textRgb, horiz = 'center', sz = 10) {
  return {
    font: { name: 'Calibri', sz, bold: true, color: { rgb: textRgb } },
    fill: { patternType: 'solid', fgColor: { rgb: bgRgb } },
    alignment: { horizontal: horiz, vertical: 'center', wrapText: true },
    border: SOFT_HEADER_BORDER
  };
}

function makeHeaderStyle(bgRgb = '1E3A8A', horiz = 'center') {
  return {
    font: { name: 'Calibri', sz: 10, bold: true, color: { rgb: 'FFFFFF' } },
    fill: { patternType: 'solid', fgColor: { rgb: bgRgb } },
    alignment: { horizontal: horiz, vertical: 'center', wrapText: true },
    border: HEADER_BORDER
  };
}

function makeDataStyle({ zebra = false, horiz = 'left', bold = false, italic = false, colorRgb = '101828', fillRgb = null, border = THIN_BORDER } = {}) {
  return {
    font: { name: 'Calibri', sz: 10, bold, italic, color: { rgb: colorRgb } },
    fill: { patternType: 'solid', fgColor: { rgb: fillRgb || (zebra ? 'F8FAFC' : 'FFFFFF') } },
    alignment: { horizontal: horiz, vertical: 'center' },
    border
  };
}

function makeTotalStyle({ horiz = 'right', colorRgb = '0F172A', fillRgb = 'DBEAFE', border = TOTAL_BORDER } = {}) {
  return {
    font: { name: 'Calibri', sz: 10, bold: true, color: { rgb: colorRgb } },
    fill: { patternType: 'solid', fgColor: { rgb: fillRgb } },
    alignment: { horizontal: horiz, vertical: 'center' },
    border
  };
}

function setCellStyle(ws, r, c, style) {
  const addr = xlsx.utils.encode_cell({ r, c });
  if (!ws[addr]) {
    ws[addr] = { t: 's', v: '' };
  }
  ws[addr].s = style;
}

function styleBannerRows(ws, colCount) {
  for (let c = 0; c < colCount; c++) {
    setCellStyle(ws, 0, c, STYLES.bannerTitle);
    setCellStyle(ws, 1, c, STYLES.bannerSubtitle);
    setCellStyle(ws, 2, c, STYLES.bannerMeta);
  }
}

function styleRowRange(ws, r, colCount, style) {
  for (let c = 0; c < colCount; c++) {
    setCellStyle(ws, r, c, style);
  }
}

/**
 * Standardize any date representation to YYYYMMDD
 */
function toStandardDateKey(dStr) {
  return targetTracker.toStandardDateKey(dStr) || String(dStr || '');
}

function getReportTimestamp() {
  const now = new Date();
  const d = String(now.getDate()).padStart(2, '0');
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const y = now.getFullYear();
  const h = String(now.getHours()).padStart(2, '0');
  const min = String(now.getMinutes()).padStart(2, '0');
  const s = String(now.getSeconds()).padStart(2, '0');
  return `${d}/${m}/${y} ${h}:${min}:${s} WIB`;
}

function getPeriodString(recapData) {
  if (recapData.period && typeof recapData.period === 'string') {
    return recapData.period;
  }
  if (recapData.startDate || recapData.endDate) {
    const s = recapData.startDate || 'Awal';
    const e = recapData.endDate || 'Akhir';
    return `${s} s/d ${e}`;
  }
  if (Array.isArray(recapData.daily) && recapData.daily.length > 0) {
    const first = recapData.daily[0]?.tanggal || '';
    const last = recapData.daily[recapData.daily.length - 1]?.tanggal || '';
    if (first && last && first !== last) {
      return `${first} s/d ${last}`;
    }
    if (first) return first;
  }
  return 'Semua Riwayat Terdata';
}

function formatRpInline(val) {
  const n = Math.round(Number(val) || 0);
  const absStr = Math.abs(n).toLocaleString('id-ID');
  return n < 0 ? `-Rp ${absStr}` : `Rp ${absStr}`;
}

function formatSignedRpInline(val) {
  const n = Math.round(Number(val) || 0);
  const absStr = Math.abs(n).toLocaleString('id-ID');
  if (n > 0) return `+Rp ${absStr}`;
  if (n < 0) return `-Rp ${absStr}`;
  return 'Rp 0';
}

function applyColumnWidths(ws, padding = 4) {
  if (!ws || !ws['!ref']) return;
  const range = xlsx.utils.decode_range(ws['!ref']);
  const colWidths = [];

  for (let C = range.s.c; C <= range.e.c; ++C) {
    let maxLen = 13;
    for (let R = range.s.r; R <= range.e.r; ++R) {
      if (R <= 2) continue;
      const cellAddress = xlsx.utils.encode_cell({ r: R, c: C });
      const cell = ws[cellAddress];
      if (!cell || cell.v == null) continue;

      let valStr = '';
      if (typeof cell.v === 'number') {
        if (cell.z === FMT_PERCENT) {
          valStr = '100.0%';
        } else if (cell.z === FMT_INTEGER || cell.z === FMT_NUM || cell.z === FMT_NUM_ZERO) {
          valStr = Math.abs(cell.v).toLocaleString('id-ID');
        } else if (cell.z === FMT_SIGNED_CURRENCY) {
          valStr = '+Rp ' + Math.abs(cell.v).toLocaleString('id-ID');
        } else {
          valStr = 'Rp ' + Math.abs(cell.v).toLocaleString('id-ID');
        }
      } else {
        valStr = String(cell.v);
      }

      if (C === 0 && valStr.length > 26) {
        const nextCell = ws[xlsx.utils.encode_cell({ r: R, c: C + 1 })];
        if (!nextCell || nextCell.v == null || nextCell.v === '') {
          continue;
        }
      }

      if (valStr.length > maxLen) {
        maxLen = valStr.length;
      }
    }
    colWidths.push({ wch: Math.min(maxLen + padding, 44) });
  }

  ws['!cols'] = colWidths;
}

/**
 * Extracts and dynamically computes weekly (Senin-Minggu), monthly, and yearly breakdowns
 * enriched with SPD & Target Performance metrics.
 */
function extractPeriodicData(recapData, dailyTarget) {
  const target = targetTracker.normalizeDailyTarget(
    dailyTarget != null ? dailyTarget : recapData?.dailyTarget
  );
  let weekly = recapData.periodic && Array.isArray(recapData.periodic.weekly) ? [...recapData.periodic.weekly] : [];
  let monthly = recapData.periodic && Array.isArray(recapData.periodic.monthly) ? [...recapData.periodic.monthly] : [];
  let yearly = recapData.periodic && Array.isArray(recapData.periodic.yearly) ? [...recapData.periodic.yearly] : [];

  const hasDaily = Array.isArray(recapData.daily) && recapData.daily.length > 0;

  if (hasDaily && (weekly.length === 0 || monthly.length === 0 || yearly.length === 0)) {
    const weeklyMap = {};
    const monthlyMap = {};
    const yearlyMap = {};

    for (const d of recapData.daily) {
      const sDate = toStandardDateKey(d.dateKey || d.tanggal);
      const weekInfo = targetTracker.getCalendarWeekInMonth(sDate);
      const y = String(weekInfo.year);
      const m = String(weekInfo.month).padStart(2, '0');
      const mName = MONTH_SHORT_ID[m] || m;
      const daysInMonth = targetTracker.getDaysInMonth(weekInfo.year, weekInfo.month);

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
            totalPenjualan: 0,
            tunai: 0,
            emoneyQris: 0,
            edc: 0,
            kreditAnggota: 0,
            voucher: 0,
            ...extraMeta
          };
        }
        const net = d.penjBersihPOS || 0;
        map[sortKey].days += 1;
        if (net > 0) {
          map[sortKey].activeNetDays += 1;
          if (net >= target) map[sortKey].daysReached += 1;
        }
        map[sortKey].totalStruk += d.totalStruk || 0;
        map[sortKey].penjBersihPOS += net;
        map[sortKey].totalPenjualan += d.totalPembayaran != null ? d.totalPembayaran : (d.totalPembayaranMasuk || 0);
        map[sortKey].tunai += d.tunai || 0;
        map[sortKey].emoneyQris += d.emoneyQris || 0;
        map[sortKey].edc += (d.debitCard || 0) + (d.creditCard || 0);
        map[sortKey].kreditAnggota += d.kreditAnggota || 0;
        map[sortKey].voucher += d.voucher || 0;
      };

      accumulate(weeklyMap, weekInfo.sortKey, weekInfo.label);
      accumulate(monthlyMap, `${y}-${m}`, `${mName} ${y}`, { year: weekInfo.year, month: weekInfo.month, daysInMonth });
      accumulate(yearlyMap, y, `Tahun ${y}`);
    }

    if (weekly.length === 0) weekly = Object.values(weeklyMap).sort((a, b) => a.sortKey.localeCompare(b.sortKey));
    if (monthly.length === 0) monthly = Object.values(monthlyMap).sort((a, b) => a.sortKey.localeCompare(b.sortKey));
    if (yearly.length === 0) yearly = Object.values(yearlyMap).sort((a, b) => a.sortKey.localeCompare(b.sortKey));
  }

  const normalizeRow = (item, type) => {
    const sales = item.totalPenjualan != null ? item.totalPenjualan : (item.totalSales || 0);
    const voucher = item.voucher != null ? item.voucher : 0;
    const bersih = item.penjBersihPOS != null ? item.penjBersihPOS : sales;
    const denom = (sales + voucher) > 0 ? (sales + voucher) : (sales > 0 ? sales : 0);

    // Preserve B-14 percentage handling: numeric percentage (e.g. 0.8 = 0.8%) -> 0.008 ratio
    const parsePct = (val, rawAmt) => {
      if (denom > 0 && rawAmt != null) {
        return (Number(rawAmt) || 0) / denom;
      }
      if (val != null && typeof val === 'number' && Number.isFinite(val)) {
        return val / 100;
      }
      if (typeof val === 'string' && val.includes('%')) {
        const num = parseFloat(val);
        return Number.isNaN(num) ? 0 : num / 100;
      }
      return denom > 0 ? (Number(rawAmt) || 0) / denom : 0;
    };

    let daysInMonth = item.daysInMonth || null;
    if (type === 'monthly' && !daysInMonth) {
      const ymMatch = String(item.sortKey || item.period || '').match(/(\d{4})-(\d{2})/);
      if (ymMatch) {
        daysInMonth = targetTracker.getDaysInMonth(parseInt(ymMatch[1], 10), parseInt(ymMatch[2], 10));
      }
    }

    const days = Number(item.days != null ? item.days : item.daysCount) || 0;
    const activeDays = Number(item.activeNetDays != null ? item.activeNetDays : item.activeDays) || days;
    const spdActual = item.spdActual != null
      ? Number(item.spdActual)
      : (item.spd != null ? Number(item.spd) : (activeDays > 0 ? Math.round(bersih / activeDays) : 0));
    const spdDiff = item.spdDiff != null
      ? Number(item.spdDiff)
      : (activeDays > 0 ? (spdActual - target) : 0);

    const periodTarget = item.periodTarget != null
      ? Number(item.periodTarget)
      : (item.monthlyTarget != null ? Number(item.monthlyTarget) : (type === 'monthly' && daysInMonth ? target * daysInMonth : target * activeDays));
    const periodTargetDiff = item.periodTargetDiff != null
      ? Number(item.periodTargetDiff)
      : (item.monthlyDiff != null ? Number(item.monthlyDiff) : (bersih - periodTarget));
    const periodTargetRatio = periodTarget > 0 ? (bersih / periodTarget) : 0;

    return {
      period: item.period || item.minggu || item.bulan || 'Periode 1',
      days,
      activeDays,
      daysInMonth: daysInMonth || days,
      totalStruk: item.totalStruk || 0,
      penjBersihPOS: bersih,
      totalPenjualan: sales,
      voucher,
      spdActual,
      dailyTarget: target,
      spdDiff,
      periodTarget,
      periodTargetDiff,
      periodTargetRatio,
      tunaiPct: parsePct(item.tunaiPct, item.tunai),
      emoneyPct: parsePct(item.emoneyPct, item.emoneyQris),
      edcPct: parsePct(item.edcPct, item.edc != null ? item.edc : item.kartu),
      kreditPct: parsePct(item.kreditPct, item.kreditAnggota != null ? item.kreditAnggota : item.kredit),
      voucherPct: parsePct(item.voucherPct, item.voucher)
    };
  };

  return {
    weekly: weekly.map(r => normalizeRow(r, 'weekly')),
    monthly: monthly.map(r => normalizeRow(r, 'monthly')),
    yearly: yearly.map(r => normalizeRow(r, 'yearly'))
  };
}

/**
 * Builds a single Monthly OMI Sales Report worksheet (16 cols: A..P)
 * matching LAPORAN SALES OMI TITAN 2026.xlsx structure with:
 * - Soft eye-friendly color palette
 * - Full calendar month grouped Senin-Minggu (Saturday soft slate, Sunday soft rose)
 * - Blank formatted LPP column ready for cashier entry
 * - Option A columns: Shift 1 & Shift 2 (CASH | QRIS | DEBIT | KREDIT=CC), Shift 3+ merged into Shift 2
 * - Live error-free SUM & active-day COUNTIF AVERAGE formulas (zero #NAME? / #DIV/0!)
 * - Right-hand Reach Target & SPD performance block (Penj. Bersih POS, Target Harian, Selisih +/-, % Capai)
 */
function buildMonthlySalesWorksheet(monthModel, { storeName, periodText, timestamp }) {
  const cols = 16; // A..P
  const dailyTarget = monthModel.dailyTarget;
  const aoa = [
    [`${storeName} — LAPORAN SALES BULANAN ${monthModel.monthTitle}`],
    [
      `Periode Filter: ${periodText}  |  Target Harian: ${formatRpInline(dailyTarget)}  |  Target Bulanan (${monthModel.daysInMonth} Hari): ${formatRpInline(monthModel.monthlyTarget)}  |  Dicetak: ${timestamp}`
    ],
    [],
    ['TGL', 'HARI', 'LPP', 'S A L E S', '', '', '', 'S A L E S', '', '', '', 'TOTAL SALES', 'PERFORMA TARGET & SPD', '', '', ''],
    ['', '', '', 'SHIFT 1', '', '', '', 'SHIFT 2', '', '', '', '', `TARGET HARIAN: ${formatRpInline(dailyTarget)}`, '', '', ''],
    ['', '', '', 'CASH', 'QRIS', 'DEBIT', 'KREDIT', 'CASH', 'QRIS', 'DEBIT', 'KREDIT', '', 'PENJ. BERSIH POS', 'TARGET HARIAN', 'SELISIH (+/-)', '% CAPAI']
  ];

  const merges = [
    { s: { r: 0, c: 0 }, e: { r: 0, c: cols - 1 } },
    { s: { r: 1, c: 0 }, e: { r: 1, c: cols - 1 } },
    { s: { r: 3, c: 0 }, e: { r: 5, c: 0 } }, // TGL
    { s: { r: 3, c: 1 }, e: { r: 5, c: 1 } }, // HARI
    { s: { r: 3, c: 2 }, e: { r: 5, c: 2 } }, // LPP
    { s: { r: 3, c: 3 }, e: { r: 3, c: 6 } }, // SALES S1
    { s: { r: 4, c: 3 }, e: { r: 4, c: 6 } }, // SHIFT 1
    { s: { r: 3, c: 7 }, e: { r: 3, c: 10 } }, // SALES S2
    { s: { r: 4, c: 7 }, e: { r: 4, c: 10 } }, // SHIFT 2
    { s: { r: 3, c: 11 }, e: { r: 5, c: 11 } }, // TOTAL SALES
    { s: { r: 3, c: 12 }, e: { r: 3, c: 15 } }, // PERFORMA TARGET & SPD
    { s: { r: 4, c: 12 }, e: { r: 4, c: 15 } }  // TARGET HARIAN subtitle
  ];

  const rowMeta = []; // track row types for styling & formulas
  const weekTotalExcelRows = [];
  const weekDayExcelRanges = [];

  for (const w of monthModel.weeks) {
    const startIdx = aoa.length;
    for (const day of w.days) {
      const rIdx = aoa.length;
      const hasS1 = Boolean(day.hasData && day.shift1 && day.shift1.hasShift);
      const hasS2 = Boolean(day.hasData && day.shift2 && day.shift2.hasShift);
      const hasNet = Boolean(day.hasData && day.penjBersihPOS > 0);
      aoa.push([
        day.displayDate,
        day.dayName,
        '', // LPP blank for cashier entry
        hasS1 ? day.shift1.cash : '',
        hasS1 ? day.shift1.qris : '',
        hasS1 ? day.shift1.debit : '',
        hasS1 ? day.shift1.kredit : '',
        hasS2 ? day.shift2.cash : '',
        hasS2 ? day.shift2.qris : '',
        hasS2 ? day.shift2.debit : '',
        hasS2 ? day.shift2.kredit : '',
        day.totalSales,
        hasNet ? day.penjBersihPOS : '',
        hasNet ? dailyTarget : '',
        hasNet ? day.targetDiff : 0,
        hasNet ? (day.penjBersihPOS / dailyTarget) : 0
      ]);
      rowMeta.push({ type: 'day', rIdx, day });
    }
    const endIdx = aoa.length - 1;
    const startEx = startIdx + 1;
    const endEx = endIdx + 1;
    weekDayExcelRanges.push({ startEx, endEx });

    // TOTAL MINGGU X
    const totIdx = aoa.length;
    const totEx = totIdx + 1;
    weekTotalExcelRows.push(totEx);
    merges.push({ s: { r: totIdx, c: 0 }, e: { r: totIdx, c: 2 } });
    aoa.push([
      `TOTAL MINGGU ${w.weekNo}`, '', '',
      w.totals.s1Cash, w.totals.s1Qris, w.totals.s1Debit, w.totals.s1Kredit,
      w.totals.s2Cash, w.totals.s2Qris, w.totals.s2Debit, w.totals.s2Kredit,
      w.totals.totalSales,
      w.totals.penjBersihPOS,
      w.totals.targetActive,
      w.totals.diffActive,
      w.totals.targetActive > 0 ? (w.totals.penjBersihPOS / w.totals.targetActive) : 0
    ]);
    rowMeta.push({ type: 'weekTotal', rIdx: totIdx, startEx, endEx, week: w });

    // AVERAGE MINGGU X (SPD)
    const avgIdx = aoa.length;
    merges.push({ s: { r: avgIdx, c: 0 }, e: { r: avgIdx, c: 2 } });
    aoa.push([
      `AVERAGE MINGGU ${w.weekNo} (SPD)`, '', '',
      w.averages.s1Cash, w.averages.s1Qris, w.averages.s1Debit, w.averages.s1Kredit,
      w.averages.s2Cash, w.averages.s2Qris, w.averages.s2Debit, w.averages.s2Kredit,
      w.averages.totalSales,
      w.averages.penjBersihPOS,
      dailyTarget,
      w.averages.targetDiff,
      w.totals.activeNetDays > 0 ? (w.averages.penjBersihPOS / dailyTarget) : 0
    ]);
    rowMeta.push({ type: 'weekAvg', rIdx: avgIdx, totEx, startEx, endEx, week: w });

    // Spacer between weeks
    const spIdx = aoa.length;
    aoa.push([]);
    rowMeta.push({ type: 'spacer', rIdx: spIdx });
  }

  // TOTAL BULAN
  const mTotIdx = aoa.length;
  const mTotEx = mTotIdx + 1;
  merges.push({ s: { r: mTotIdx, c: 0 }, e: { r: mTotIdx, c: 2 } });
  aoa.push([
    `TOTAL BULAN ${monthModel.monthTitle}`, '', '',
    monthModel.totals.s1Cash, monthModel.totals.s1Qris, monthModel.totals.s1Debit, monthModel.totals.s1Kredit,
    monthModel.totals.s2Cash, monthModel.totals.s2Qris, monthModel.totals.s2Debit, monthModel.totals.s2Kredit,
    monthModel.totals.totalSales,
    monthModel.totals.penjBersihPOS,
    monthModel.monthlyTarget,
    monthModel.monthlyDiff,
    monthModel.monthlyTarget > 0 ? (monthModel.totals.penjBersihPOS / monthModel.monthlyTarget) : 0
  ]);
  rowMeta.push({ type: 'monthTotal', rIdx: mTotIdx });

  // AVERAGE BULAN (SPD)
  const mAvgIdx = aoa.length;
  merges.push({ s: { r: mAvgIdx, c: 0 }, e: { r: mAvgIdx, c: 2 } });
  aoa.push([
    `AVERAGE BULAN ${monthModel.monthTitle} (SPD)`, '', '',
    monthModel.averages.s1Cash, monthModel.averages.s1Qris, monthModel.averages.s1Debit, monthModel.averages.s1Kredit,
    monthModel.averages.s2Cash, monthModel.averages.s2Qris, monthModel.averages.s2Debit, monthModel.averages.s2Kredit,
    monthModel.averages.totalSales,
    monthModel.averages.penjBersihPOS,
    dailyTarget,
    monthModel.averages.targetDiff,
    monthModel.totals.activeNetDays > 0 ? (monthModel.averages.penjBersihPOS / dailyTarget) : 0
  ]);
  rowMeta.push({ type: 'monthAvg', rIdx: mAvgIdx, mTotEx });

  // Spacer + Compact Summary & Operational Notes
  const spEndIdx = aoa.length;
  aoa.push([]);
  rowMeta.push({ type: 'spacer', rIdx: spEndIdx });

  const sumBoxIdx = aoa.length;
  const paceSummary = `RINGKASAN TARGET ${monthModel.monthTitle}: Hari Aktif ${monthModel.totals.activeNetDays}/${monthModel.daysInMonth} hari  ·  Hari Tembus Target: ${monthModel.totals.daysReached}/${monthModel.totals.activeNetDays} (${monthModel.reachedPct.toFixed(1)}%)  ·  SPD Aktual: ${formatRpInline(monthModel.averages.penjBersihPOS)}/hari (${formatSignedRpInline(monthModel.averages.targetDiff)}/hari)  ·  Pace ${monthModel.totals.activeNetDays} Hari: ${formatSignedRpInline(monthModel.paceDiff)}  ·  vs Target Bulanan Penuh (${monthModel.daysInMonth} Hari): ${formatSignedRpInline(monthModel.monthlyDiff)} (${monthModel.monthlyPct.toFixed(1)}%)`;
  aoa.push([paceSummary]);
  merges.push({ s: { r: sumBoxIdx, c: 0 }, e: { r: sumBoxIdx, c: cols - 1 } });
  rowMeta.push({ type: 'summaryBox', rIdx: sumBoxIdx });

  const noteIdx = aoa.length;
  const extraParts = [];
  if (monthModel.mergedShift3Dates.length > 0) {
    extraParts.push(`Shift 3+ digabung ke Shift 2 pada tgl: ${monthModel.mergedShift3Dates.join(', ')} (rincian tiap shift tersedia di sheet Rincian Per Shift)`);
  }
  if (monthModel.totals.kreditAnggota > 0) {
    extraParts.push(`Kredit Anggota bulan ini: ${formatRpInline(monthModel.totals.kreditAnggota)}`);
  }
  if (monthModel.totals.voucher > 0) {
    extraParts.push(`Voucher Toko bulan ini: ${formatRpInline(monthModel.totals.voucher)}`);
  }
  const extraSuffix = extraParts.length > 0 ? `  |  ${extraParts.join(' · ')}.` : '';
  aoa.push([
    `* Catatan: Kolom LPP kosong untuk diisi manual kasir. Kolom KREDIT berisi transaksi Credit Card (CC) sesuai format OMI; rincian Kredit Anggota, Kartu EDC & Voucher tersedia di sheet Audit Kredit & Kartu EDC.${extraSuffix}`
  ]);
  merges.push({ s: { r: noteIdx, c: 0 }, e: { r: noteIdx, c: cols - 1 } });
  rowMeta.push({ type: 'note', rIdx: noteIdx });

  const ws = xlsx.utils.aoa_to_sheet(aoa);

  // Banner styling
  styleRowRange(ws, 0, cols, STYLES.omiBannerTitle);
  styleRowRange(ws, 1, cols, STYLES.omiBannerMeta);

  // 3-Row Header styling (Soft Warm Cream / Sky / Mint / Lavender)
  const creamHdr = makeSoftHeaderStyle('FEF3C7', '1E293B', 'center', 10);
  const s1HdrTop = makeSoftHeaderStyle('DBEAFE', '1E3A8A', 'center', 10);
  const s1HdrSub = makeSoftHeaderStyle('EFF6FF', '1E3A8A', 'center', 9.5);
  const s2HdrTop = makeSoftHeaderStyle('CCFBF1', '0F766E', 'center', 10);
  const s2HdrSub = makeSoftHeaderStyle('F0FDFA', '0F766E', 'center', 9.5);
  const tgtHdrTop = makeSoftHeaderStyle('EDE9FE', '4C1D95', 'center', 10);
  const tgtHdrSub = makeSoftHeaderStyle('F5F3FF', '4C1D95', 'center', 9.5);

  for (const r of [3, 4, 5]) {
    for (const c of [0, 1, 2, 11]) setCellStyle(ws, r, c, creamHdr);
    for (let c = 3; c <= 6; c++) setCellStyle(ws, r, c, r === 5 ? s1HdrSub : s1HdrTop);
    for (let c = 7; c <= 10; c++) setCellStyle(ws, r, c, r === 5 ? s2HdrSub : s2HdrTop);
    for (let c = 12; c <= 15; c++) setCellStyle(ws, r, c, r === 5 ? tgtHdrSub : tgtHdrTop);
  }

  // Helper to attach formula + cached numeric value + format cleanly
  const setFormulaCell = (r, c, formula, val, zFmt) => {
    const addr = xlsx.utils.encode_cell({ r, c });
    ws[addr] = { t: 'n', f: formula, v: Number.isFinite(val) ? val : 0, z: zFmt };
  };

  // Pre-build month active-day expressions for AVERAGE BULAN
  const mSalesCountExpr = `(${weekDayExcelRanges.map(rg => `COUNTIF($L$${rg.startEx}:$L$${rg.endEx},">0")`).join('+')})`;
  const mNetCountExpr = `(${weekDayExcelRanges.map(rg => `COUNTIF($M$${rg.startEx}:$M$${rg.endEx},">0")`).join('+')})`;

  // Populate live formulas & styles for every body/summary row
  for (const meta of rowMeta) {
    const r = meta.rIdx;
    const ex = r + 1;

    if (meta.type === 'day') {
      const day = meta.day;
      const isSat = day.isSaturday;
      const isSun = day.isSunday;
      const baseFill = isSun ? 'FEE2E2' : (isSat ? 'E2E8F0' : 'FFFFFF');
      const baseText = isSun ? '991B1B' : (isSat ? '1E293B' : '0F172A');
      const hasNet = Boolean(day.hasData && day.penjBersihPOS > 0);

      // Live formulas on L, O, P
      setFormulaCell(r, 11, `SUM(D${ex}:K${ex})`, day.totalSales, FMT_NUM);
      setFormulaCell(r, 14, `IF(M${ex}>0,M${ex}-N${ex},0)`, hasNet ? day.targetDiff : 0, FMT_SIGNED_NUM);
      setFormulaCell(r, 15, `IF(AND(M${ex}>0,N${ex}>0),M${ex}/N${ex},0)`, hasNet ? (day.penjBersihPOS / dailyTarget) : 0, FMT_PERCENT);

      for (let c = 0; c < cols; c++) {
        const addr = xlsx.utils.encode_cell({ r, c });
        if (!ws[addr]) ws[addr] = { t: 's', v: '' };
        const cell = ws[addr];
        if (c === 2) cell.z = FMT_INTEGER;
        if (c >= 3 && c <= 10 && typeof cell.v === 'number') cell.z = FMT_NUM_ZERO;
        if ((c === 12 || c === 13) && typeof cell.v === 'number') cell.z = FMT_NUM;

        let fillRgb = baseFill;
        let colorRgb = baseText;
        let bold = c === 1 && (isSat || isSun);
        let horiz = (c <= 1) ? 'center' : 'right';

        if (!day.hasData && c >= 11) {
          colorRgb = isSun ? 'B91C1C' : '94A3B8';
        }
        if (c === 11 && day.hasData) {
          bold = true;
          if (!isSun && !isSat) fillRgb = 'F8FAFC';
        }
        if (c === 12 && hasNet) {
          bold = true;
        }
        if ((c === 14 || c === 15) && hasNet) {
          bold = true;
          if (day.targetDiff >= 0) {
            fillRgb = 'ECFDF5';
            colorRgb = '047857';
          } else {
            fillRgb = 'FFF1F2';
            colorRgb = 'BE123C';
          }
        }
        setCellStyle(ws, r, c, makeDataStyle({ horiz, bold, colorRgb, fillRgb }));
      }
    } else if (meta.type === 'weekTotal') {
      const w = meta.week;
      for (let c = 3; c <= 10; c++) {
        const col = xlsx.utils.encode_col(c);
        const keyMap = [null, null, null, 's1Cash', 's1Qris', 's1Debit', 's1Kredit', 's2Cash', 's2Qris', 's2Debit', 's2Kredit'];
        setFormulaCell(r, c, `SUM(${col}${meta.startEx}:${col}${meta.endEx})`, w.totals[keyMap[c]], FMT_NUM);
      }
      setFormulaCell(r, 11, `SUM(D${ex}:K${ex})`, w.totals.totalSales, FMT_NUM);
      setFormulaCell(r, 12, `SUM(M${meta.startEx}:M${meta.endEx})`, w.totals.penjBersihPOS, FMT_NUM);
      setFormulaCell(r, 13, `SUM(N${meta.startEx}:N${meta.endEx})`, w.totals.targetActive, FMT_NUM);
      setFormulaCell(r, 14, `M${ex}-N${ex}`, w.totals.diffActive, FMT_SIGNED_NUM);
      setFormulaCell(r, 15, `IF(N${ex}>0,M${ex}/N${ex},0)`, w.totals.targetActive > 0 ? (w.totals.penjBersihPOS / w.totals.targetActive) : 0, FMT_PERCENT);

      for (let c = 0; c < cols; c++) {
        const horiz = c <= 2 ? 'center' : 'right';
        let colorRgb = '166534';
        let fillRgb = 'DCFCE7';
        if ((c === 14 || c === 15) && w.totals.activeNetDays > 0) {
          colorRgb = w.totals.diffActive >= 0 ? '047857' : 'BE123C';
          fillRgb = w.totals.diffActive >= 0 ? 'DCFCE7' : 'FFE4E6';
        }
        setCellStyle(ws, r, c, makeDataStyle({ horiz, bold: true, colorRgb, fillRgb, border: WEEK_TOTAL_BORDER }));
      }
    } else if (meta.type === 'weekAvg') {
      const w = meta.week;
      const salesCountExpr = `COUNTIF($L$${meta.startEx}:$L$${meta.endEx},">0")`;
      const netCountExpr = `COUNTIF($M$${meta.startEx}:$M$${meta.endEx},">0")`;
      const avgKeys = [null, null, null, 's1Cash', 's1Qris', 's1Debit', 's1Kredit', 's2Cash', 's2Qris', 's2Debit', 's2Kredit', 'totalSales'];
      for (let c = 3; c <= 11; c++) {
        const col = xlsx.utils.encode_col(c);
        setFormulaCell(r, c, `IF(${salesCountExpr}>0,${col}${meta.totEx}/${salesCountExpr},0)`, w.averages[avgKeys[c]], FMT_NUM);
      }
      setFormulaCell(r, 12, `IF(${netCountExpr}>0,M${meta.totEx}/${netCountExpr},0)`, w.averages.penjBersihPOS, FMT_NUM);
      const nAddr = xlsx.utils.encode_cell({ r, c: 13 });
      ws[nAddr] = { t: 'n', v: dailyTarget, z: FMT_NUM };
      setFormulaCell(r, 14, `IF(${netCountExpr}>0,M${ex}-N${ex},0)`, w.averages.targetDiff, FMT_SIGNED_NUM);
      setFormulaCell(r, 15, `IF(AND(${netCountExpr}>0,N${ex}>0),M${ex}/N${ex},0)`, w.totals.activeNetDays > 0 ? (w.averages.penjBersihPOS / dailyTarget) : 0, FMT_PERCENT);

      for (let c = 0; c < cols; c++) {
        const horiz = c <= 2 ? 'center' : 'right';
        let colorRgb = '1D4ED8';
        let fillRgb = 'EFF6FF';
        if ((c === 14 || c === 15) && w.totals.activeNetDays > 0) {
          colorRgb = w.averages.targetDiff >= 0 ? '047857' : 'BE123C';
          fillRgb = w.averages.targetDiff >= 0 ? 'ECFDF5' : 'FFF1F2';
        }
        setCellStyle(ws, r, c, makeDataStyle({ horiz, bold: true, italic: c <= 2, colorRgb, fillRgb, border: WEEK_AVG_BORDER }));
      }
    } else if (meta.type === 'monthTotal') {
      const mKeys = [null, null, null, 's1Cash', 's1Qris', 's1Debit', 's1Kredit', 's2Cash', 's2Qris', 's2Debit', 's2Kredit'];
      for (let c = 3; c <= 10; c++) {
        const col = xlsx.utils.encode_col(c);
        const refs = weekTotalExcelRows.map(rx => `${col}${rx}`).join(',');
        setFormulaCell(r, c, `SUM(${refs})`, monthModel.totals[mKeys[c]], FMT_NUM);
      }
      setFormulaCell(r, 11, `SUM(D${ex}:K${ex})`, monthModel.totals.totalSales, FMT_NUM);
      setFormulaCell(r, 12, `SUM(${weekTotalExcelRows.map(rx => `M${rx}`).join(',')})`, monthModel.totals.penjBersihPOS, FMT_NUM);
      const nAddr = xlsx.utils.encode_cell({ r, c: 13 });
      ws[nAddr] = { t: 'n', v: monthModel.monthlyTarget, z: FMT_NUM };
      setFormulaCell(r, 14, `M${ex}-N${ex}`, monthModel.monthlyDiff, FMT_SIGNED_NUM);
      setFormulaCell(r, 15, `IF(N${ex}>0,M${ex}/N${ex},0)`, monthModel.monthlyTarget > 0 ? (monthModel.totals.penjBersihPOS / monthModel.monthlyTarget) : 0, FMT_PERCENT);

      for (let c = 0; c < cols; c++) {
        const horiz = c <= 2 ? 'center' : 'right';
        let colorRgb = '14532D';
        let fillRgb = 'BBF7D0';
        if (c === 14 || c === 15) {
          colorRgb = monthModel.monthlyDiff >= 0 ? '047857' : 'BE123C';
          fillRgb = monthModel.monthlyDiff >= 0 ? 'BBF7D0' : 'FECDD3';
        }
        setCellStyle(ws, r, c, makeTotalStyle({ horiz, colorRgb, fillRgb, border: MONTH_TOTAL_BORDER }));
      }
    } else if (meta.type === 'monthAvg') {
      const avgKeys = [null, null, null, 's1Cash', 's1Qris', 's1Debit', 's1Kredit', 's2Cash', 's2Qris', 's2Debit', 's2Kredit', 'totalSales'];
      for (let c = 3; c <= 11; c++) {
        const col = xlsx.utils.encode_col(c);
        setFormulaCell(r, c, `IF(${mSalesCountExpr}>0,${col}${meta.mTotEx}/${mSalesCountExpr},0)`, monthModel.averages[avgKeys[c]], FMT_NUM);
      }
      setFormulaCell(r, 12, `IF(${mNetCountExpr}>0,M${meta.mTotEx}/${mNetCountExpr},0)`, monthModel.averages.penjBersihPOS, FMT_NUM);
      const nAddr = xlsx.utils.encode_cell({ r, c: 13 });
      ws[nAddr] = { t: 'n', v: dailyTarget, z: FMT_NUM };
      setFormulaCell(r, 14, `IF(${mNetCountExpr}>0,M${ex}-N${ex},0)`, monthModel.averages.targetDiff, FMT_SIGNED_NUM);
      setFormulaCell(r, 15, `IF(AND(${mNetCountExpr}>0,N${ex}>0),M${ex}/N${ex},0)`, monthModel.totals.activeNetDays > 0 ? (monthModel.averages.penjBersihPOS / dailyTarget) : 0, FMT_PERCENT);

      for (let c = 0; c < cols; c++) {
        const horiz = c <= 2 ? 'center' : 'right';
        let colorRgb = '1E3A8A';
        let fillRgb = 'DBEAFE';
        if ((c === 14 || c === 15) && monthModel.totals.activeNetDays > 0) {
          colorRgb = monthModel.averages.targetDiff >= 0 ? '047857' : 'BE123C';
          fillRgb = monthModel.averages.targetDiff >= 0 ? 'DCFCE7' : 'FFE4E6';
        }
        setCellStyle(ws, r, c, makeTotalStyle({ horiz, colorRgb, fillRgb, border: TOTAL_BORDER }));
      }
    } else if (meta.type === 'summaryBox') {
      styleRowRange(ws, r, cols, STYLES.summaryBoxRow);
    } else if (meta.type === 'note') {
      setCellStyle(ws, r, 0, STYLES.noteRow);
    }
  }

  ws['!merges'] = merges;
  ws['!rows'] = aoa.map((row, idx) => {
    if (idx === 0) return { hpt: 26 };
    if (idx === 1) return { hpt: 19 };
    if (idx === 2) return { hpt: 8 };
    if (idx >= 3 && idx <= 5) return { hpt: 21 };
    const m = rowMeta.find(x => x.rIdx === idx);
    if (!m) return { hpt: 19 };
    if (m.type === 'spacer') return { hpt: 8 };
    if (m.type === 'weekTotal' || m.type === 'weekAvg') return { hpt: 21 };
    if (m.type === 'monthTotal' || m.type === 'monthAvg') return { hpt: 24 };
    if (m.type === 'summaryBox') return { hpt: 26 };
    if (m.type === 'note') return { hpt: 24 };
    return { hpt: 19 };
  });
  ws['!cols'] = [
    { wch: 13 }, // A TGL
    { wch: 10 }, // B HARI
    { wch: 15 }, // C LPP
    { wch: 13 }, // D S1 CASH
    { wch: 13 }, // E S1 QRIS
    { wch: 13 }, // F S1 DEBIT
    { wch: 13 }, // G S1 KREDIT
    { wch: 13 }, // H S2 CASH
    { wch: 13 }, // I S2 QRIS
    { wch: 13 }, // J S2 DEBIT
    { wch: 13 }, // K S2 KREDIT
    { wch: 15 }, // L TOTAL SALES
    { wch: 16 }, // M PENJ. BERSIH POS
    { wch: 15 }, // N TARGET HARIAN
    { wch: 16 }, // O SELISIH (+/-)
    { wch: 11 }  // P % CAPAI
  ];
  ws['!views'] = [{ showGridLines: true, state: 'frozen', ySplit: 6, xSplit: 2, activePane: 'bottomRight' }];
  return ws;
}

/**
 * Multi-Sheet Styled Excel Exporter for OMI Monthly Sales & Reconciliation Reports
 * Generates a professionally styled .xlsx workbook with:
 * 1..M. Monthly OMI Sales Sheets ('MEI-26', 'JUN-26', 'JUL-26', ...) — 1 sheet per month
 * M+1.  Rincian Per Shift (improved with % Target Harian contribution)
 * M+2.  Ringkasan & Performa SPD (Weekly Senin-Minggu, Monthly w/ Target Bulanan & SPD, Yearly)
 * M+3.  Audit Kredit & Kartu EDC (Kredit Anggota, Kartu EDC & Voucher Toko)
 *
 * @param {Object} recapData
 * @param {string} outputPath
 * @returns {Promise<string>} outputPath
 */
async function exportExcel(recapData, outputPath) {
  if (!recapData) throw new Error('recapData is required for Excel export');
  if (!outputPath) throw new Error('outputPath is required for Excel export');

  const targetDir = path.dirname(outputPath);
  if (!fs.existsSync(targetDir)) {
    fs.mkdirSync(targetDir, { recursive: true });
  }

  const dailyTarget = targetTracker.normalizeDailyTarget(recapData.dailyTarget);
  const wb = xlsx.utils.book_new();
  wb.Props = {
    Title: 'Laporan Sales Bulanan OMI & Performa Target SPD',
    Subject: 'OMI POS Monthly Sales & Reconciliation Report',
    Author: 'Titan Eksekutif Mart / OMI POS',
    Company: 'Titan Eksekutif Mart',
    CreatedDate: new Date()
  };

  const timestamp = getReportTimestamp();
  const periodText = getPeriodString(recapData);
  const storeName = recapData.storeName || 'TITAN EKSEKUTIF MART (OMI POS)';

  // ====================================================
  // SHEETS 1..M: Monthly OMI Sales Sheets (e.g., JUL-26, NOV-26)
  // ====================================================
  const monthlyModels = targetTracker.buildMonthlySalesModel(recapData, dailyTarget);
  if (monthlyModels.length > 0) {
    const usedNames = new Set();
    for (const model of monthlyModels) {
      let sheetTitle = model.sheetName;
      if (usedNames.has(sheetTitle)) {
        sheetTitle = `${sheetTitle}_${model.monthKey}`.slice(0, 31);
      }
      usedNames.add(sheetTitle);
      const wsMonth = buildMonthlySalesWorksheet(model, { storeName, periodText, timestamp });
      xlsx.utils.book_append_sheet(wb, wsMonth, sheetTitle);
    }
  } else {
    // Graceful fallback empty monthly sheet if exportExcel is called with empty daily/shifts
    const now = new Date();
    const fallbackModel = {
      monthKey: `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`,
      year: now.getFullYear(),
      month: now.getMonth() + 1,
      sheetName: targetTracker.formatMonthSheetName(now.getFullYear(), now.getMonth() + 1),
      monthLabel: targetTracker.formatMonthLabel(now.getFullYear(), now.getMonth() + 1),
      monthTitle: targetTracker.formatMonthTitle(now.getFullYear(), now.getMonth() + 1),
      daysInMonth: targetTracker.getDaysInMonth(now.getFullYear(), now.getMonth() + 1),
      dailyTarget,
      monthlyTarget: targetTracker.getMonthlyTarget(now.getFullYear(), now.getMonth() + 1, dailyTarget),
      monthlyDiff: -targetTracker.getMonthlyTarget(now.getFullYear(), now.getMonth() + 1, dailyTarget),
      monthlyPct: 0,
      paceTarget: 0,
      paceDiff: 0,
      pacePct: 0,
      remainingDays: targetTracker.getDaysInMonth(now.getFullYear(), now.getMonth() + 1),
      requiredSpdRemaining: dailyTarget,
      reachedPct: 0,
      mergedShift3Dates: [],
      weeks: targetTracker.getCalendarWeeksInMonth(now.getFullYear(), now.getMonth() + 1).map(w => ({
        ...w,
        days: w.days.map(d => ({
          ...d, hasData: false, lpp: null, shift1: null, shift2: null,
          totalSales: 0, penjBersihPOS: 0, target: 0, targetDiff: 0, targetPct: 0, targetStatus: 'NO_DATA', mergedExtraShifts: 0
        })),
        totals: { s1Cash: 0, s1Qris: 0, s1Debit: 0, s1Kredit: 0, s2Cash: 0, s2Qris: 0, s2Debit: 0, s2Kredit: 0, totalSales: 0, penjBersihPOS: 0, targetActive: 0, diffActive: 0, pctActive: 0, activeDays: 0, activeSalesDays: 0, activeNetDays: 0, daysReached: 0 },
        averages: { s1Cash: 0, s1Qris: 0, s1Debit: 0, s1Kredit: 0, s2Cash: 0, s2Qris: 0, s2Debit: 0, s2Kredit: 0, totalSales: 0, penjBersihPOS: 0, target: dailyTarget, targetDiff: 0, targetPct: 0 }
      })),
      totals: { s1Cash: 0, s1Qris: 0, s1Debit: 0, s1Kredit: 0, s2Cash: 0, s2Qris: 0, s2Debit: 0, s2Kredit: 0, totalSales: 0, penjBersihPOS: 0, activeDays: 0, activeSalesDays: 0, activeNetDays: 0, daysReached: 0, kreditAnggota: 0, voucher: 0, totalStruk: 0, totalDiskon: 0, totalVariance: 0 },
      averages: { s1Cash: 0, s1Qris: 0, s1Debit: 0, s1Kredit: 0, s2Cash: 0, s2Qris: 0, s2Debit: 0, s2Kredit: 0, totalSales: 0, penjBersihPOS: 0, target: dailyTarget, targetDiff: 0, targetPct: 0 }
    };
    const wsEmptyMonth = buildMonthlySalesWorksheet(fallbackModel, { storeName, periodText, timestamp });
    xlsx.utils.book_append_sheet(wb, wsEmptyMonth, fallbackModel.sheetName);
  }

  // ====================================================
  // SUPPORTING SHEET 1: Rincian Per Shift (19 cols: A..S)
  // ====================================================
  const s2Cols = 19;
  const s2Headers = [
    'Tanggal', 'Shift', 'ID Kasir', 'Nama Kasir', 'Status Shift', 'Status Audit',
    'Cash Awal', 'Tunai Sistem', 'Kas Aktual', 'Variance Kas', 'Total Struk',
    'E-Money & QRIS', 'Credit Card (CC)', 'Debit Card (DC)', 'Kredit Anggota',
    'Voucher Toko', 'Total Diskon', 'Penj. Bersih POS', '% Target Harian'
  ];

  const s2Aoa = [
    [`${storeName} — SISTEM REKONSILIASI KAS POS`],
    ['LAPORAN RINCIAN TRANSAKSI PER SHIFT KASIR'],
    [`Periode: ${periodText}  |  Target Harian: ${formatRpInline(dailyTarget)}  |  Dicetak: ${timestamp}`],
    [],
    s2Headers
  ];

  const hasShifts = Array.isArray(recapData.shifts) && recapData.shifts.length > 0;
  const s2StartRow = 5;
  const s2Sums = new Array(s2Cols).fill(0);

  if (hasShifts) {
    for (const s of recapData.shifts) {
      const bersih = s.penjualanBersihPOS != null
        ? s.penjualanBersihPOS
        : (s.penjBersihPOS != null ? s.penjBersihPOS : 0);
      const targetRatio = dailyTarget > 0 ? bersih / dailyTarget : 0;
      const row = [
        s.tanggal || '',
        s.shift != null ? s.shift : '',
        s.idKasir || '',
        s.namaKasir || '',
        s.status || (s.isClosed ? 'CLOSED' : 'ACTIVE'),
        s.auditStatus || (s.isClosed || s.status === 'CLOSED' ? 'VERIFIED' : 'LIVE_OK'),
        s.cashAwal != null ? s.cashAwal : 0,
        s.tunai != null ? s.tunai : 0,
        s.kasAktual != null ? s.kasAktual : 0,
        s.variance != null ? s.variance : 0,
        s.totalStruk != null ? s.totalStruk : (s.receipts ? s.receipts.length : 0),
        s.emoneyQris != null ? s.emoneyQris : 0,
        s.creditCard != null ? s.creditCard : 0,
        s.debitCard != null ? s.debitCard : 0,
        s.kreditAnggota != null ? s.kreditAnggota : 0,
        s.voucher != null ? s.voucher : 0,
        s.totalDiskon != null ? s.totalDiskon : 0,
        bersih,
        targetRatio
      ];
      for (let c = 6; c <= 17; c++) s2Sums[c] += row[c];
      s2Aoa.push(row);
    }
    const avgShiftTargetRatio = recapData.shifts.length > 0 && dailyTarget > 0
      ? (s2Sums[17] / recapData.shifts.length) / dailyTarget
      : 0;
    s2Aoa.push([
      'TOTAL PERIODE', '', '', '', '', '',
      s2Sums[6], s2Sums[7], s2Sums[8], s2Sums[9], s2Sums[10],
      s2Sums[11], s2Sums[12], s2Sums[13], s2Sums[14], s2Sums[15], s2Sums[16], s2Sums[17],
      avgShiftTargetRatio
    ]);
  } else {
    s2Aoa.push(['Belum ada data', '-', '-', '-', '-', '-', 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]);
  }

  const wsShifts = xlsx.utils.aoa_to_sheet(s2Aoa);
  const s2EndRow = s2StartRow + (hasShifts ? recapData.shifts.length : 1);
  styleBannerRows(wsShifts, s2Cols);
  for (let c = 0; c < s2Cols; c++) {
    const hAlign = c <= 5 || c === 10 ? (c === 3 ? 'left' : 'center') : 'right';
    setCellStyle(wsShifts, 4, c, makeHeaderStyle('0F766E', hAlign));
  }

  for (let r = s2StartRow; r < s2EndRow; r++) {
    const zebra = (r - s2StartRow) % 2 === 1;
    const rowArr = s2Aoa[r];
    for (let c = 0; c < s2Cols; c++) {
      const addr = xlsx.utils.encode_cell({ r, c });
      const cell = wsShifts[addr];
      const val = rowArr[c];
      let st;
      if (c === 0 || c === 1 || c === 2) {
        st = makeDataStyle({ zebra, horiz: 'center', bold: c === 0 });
      } else if (c === 3) {
        st = makeDataStyle({ zebra, horiz: 'left' });
      } else if (c === 4) {
        const isClosed = val === 'CLOSED';
        st = makeDataStyle({ horiz: 'center', bold: true, colorRgb: isClosed ? '334155' : '0369A1', fillRgb: isClosed ? 'F1F5F9' : 'E0F2FE' });
      } else if (c === 5) {
        const isVer = val === 'VERIFIED';
        const isDisc = val === 'DISCREPANCY';
        st = makeDataStyle({
          horiz: 'center', bold: true,
          colorRgb: isVer ? '15803D' : isDisc ? 'B91C1C' : '0369A1',
          fillRgb: isVer ? 'DCFCE7' : isDisc ? 'FEE2E2' : 'E0F2FE'
        });
      } else if (c === 10) {
        if (cell) cell.z = FMT_INTEGER;
        st = makeDataStyle({ zebra, horiz: 'center' });
      } else if (c === 18) {
        if (cell && typeof cell.v === 'number') cell.z = FMT_PERCENT;
        st = makeDataStyle({ zebra, horiz: 'right', bold: true, colorRgb: '4C1D95' });
      } else {
        if (cell) cell.z = FMT_CURRENCY;
        let colorRgb = '101828';
        let fillRgb = null;
        let bold = c === 17;
        if (c === 9) {
          bold = true;
          if (val < 0) { colorRgb = 'B91C1C'; fillRgb = 'FEE2E2'; }
          else if (val > 0) colorRgb = '0369A1';
          else colorRgb = '15803D';
        }
        if (c === 15 && val > 0) { colorRgb = '6D28D9'; bold = true; }
        if (c === 16 && val > 0) colorRgb = 'BE123C';
        st = makeDataStyle({ zebra, horiz: 'right', bold, colorRgb, fillRgb });
      }
      setCellStyle(wsShifts, r, c, st);
    }
  }

  if (hasShifts) {
    const s2GrandIdx = s2EndRow;
    const s2GrandExcel = s2GrandIdx + 1;
    const s2FirstExcel = s2StartRow + 1;
    const s2LastExcel = s2EndRow;
    for (let c = 0; c < s2Cols; c++) {
      if (c >= 6 && c <= 17) {
        const colLetter = xlsx.utils.encode_col(c);
        const addr = `${colLetter}${s2GrandExcel}`;
        wsShifts[addr] = {
          t: 'n',
          f: `SUM(${colLetter}${s2FirstExcel}:${colLetter}${s2LastExcel})`,
          v: s2Sums[c],
          z: c === 10 ? FMT_INTEGER : FMT_CURRENCY
        };
      } else if (c === 18) {
        const addr = `S${s2GrandExcel}`;
        if (wsShifts[addr]) wsShifts[addr].z = FMT_PERCENT;
      }
      const hAlign = c <= 5 ? 'center' : (c === 10 ? 'center' : 'right');
      setCellStyle(wsShifts, s2GrandIdx, c, makeTotalStyle({ horiz: hAlign, colorRgb: c === 0 ? '0F766E' : '0F172A', fillRgb: 'CCFBF1' }));
    }
  }

  wsShifts['!merges'] = [
    { s: { r: 0, c: 0 }, e: { r: 0, c: s2Cols - 1 } },
    { s: { r: 1, c: 0 }, e: { r: 1, c: s2Cols - 1 } },
    { s: { r: 2, c: 0 }, e: { r: 2, c: s2Cols - 1 } }
  ];
  if (hasShifts) {
    wsShifts['!merges'].push({ s: { r: s2EndRow, c: 0 }, e: { r: s2EndRow, c: 5 } });
  }
  const s2RowHeights = [{ hpt: 28 }, { hpt: 22 }, { hpt: 18 }, { hpt: 8 }, { hpt: 28 }];
  for (let r = s2StartRow; r < s2EndRow; r++) s2RowHeights.push({ hpt: 20 });
  if (hasShifts) s2RowHeights.push({ hpt: 24 });
  wsShifts['!rows'] = s2RowHeights;
  wsShifts['!views'] = [{ showGridLines: true, state: 'frozen', ySplit: 5, activePane: 'bottomLeft' }];
  applyColumnWidths(wsShifts);
  xlsx.utils.book_append_sheet(wb, wsShifts, 'Rincian Per Shift');

  // ====================================================
  // SUPPORTING SHEET 2: Ringkasan & Performa SPD (15 cols: A..O)
  // ====================================================
  const s3Cols = 15;
  const periodicData = extractPeriodicData(recapData, dailyTarget);
  const s3Headers = [
    'Tipe Periode', 'Periode', 'Hari Aktif', 'Total Struk', 'Penj. Bersih POS',
    'SPD Aktual', 'Target Harian', 'Selisih SPD (+/-)',
    'Target Periode/Bulan', 'Selisih Target (+/-)', '% Capai',
    'Tunai (%)', 'QRIS (%)', 'EDC (%)', 'Kredit (%)'
  ];

  const s3Aoa = [
    [`${storeName} — SISTEM REKONSILIASI KAS POS`],
    ['RINGKASAN PENJUALAN & PERFORMA SPD (MINGGUAN, BULANAN & TAHUNAN)'],
    [`Periode: ${periodText}  |  Target Harian: ${formatRpInline(dailyTarget)}  |  Dicetak: ${timestamp}`],
    []
  ];

  const s3MetaRows = [];
  const appendPeriodicTable = (sectionTitle, typeLabel, totalLabel, rows, sectionStyle, headerBg) => {
    const titleIdx = s3Aoa.length;
    s3Aoa.push([sectionTitle]);
    const headerIdx = s3Aoa.length;
    s3Aoa.push(s3Headers);
    const dataStart = s3Aoa.length;

    let sumDays = 0, sumStruk = 0, sumBersih = 0, sumTarget = 0;
    if (rows.length > 0) {
      for (const r of rows) {
        sumDays += r.activeDays || r.days || 0;
        sumStruk += r.totalStruk || 0;
        sumBersih += r.penjBersihPOS || 0;
        sumTarget += r.periodTarget || 0;
        s3Aoa.push([
          typeLabel,
          r.period,
          r.days || 0,
          r.totalStruk || 0,
          r.penjBersihPOS || 0,
          r.spdActual || 0,
          r.dailyTarget || dailyTarget,
          r.spdDiff || 0,
          r.periodTarget || 0,
          r.periodTargetDiff || 0,
          r.periodTargetRatio || 0,
          r.tunaiPct,
          r.emoneyPct,
          r.edcPct,
          r.kreditPct
        ]);
      }
      const dataEnd = s3Aoa.length;
      const denom = rows.reduce((acc, r) => acc + (r.totalPenjualan + r.voucher), 0);
      const wAvg = (field) => denom > 0 ? rows.reduce((acc, r) => acc + r[field] * (r.totalPenjualan + r.voucher), 0) / denom : 0;
      const totSpd = sumDays > 0 ? Math.round(sumBersih / sumDays) : 0;
      const totSpdDiff = sumDays > 0 ? (totSpd - dailyTarget) : 0;
      const totTargetDiff = sumBersih - sumTarget;
      const totTargetRatio = sumTarget > 0 ? (sumBersih / sumTarget) : 0;
      const totalIdx = s3Aoa.length;
      s3Aoa.push([
        totalLabel, `Semua ${typeLabel}`, sumDays, sumStruk, sumBersih,
        totSpd, dailyTarget, totSpdDiff,
        sumTarget, totTargetDiff, totTargetRatio,
        wAvg('tunaiPct'), wAvg('emoneyPct'), wAvg('edcPct'), wAvg('kreditPct')
      ]);
      s3MetaRows.push({ titleIdx, headerIdx, dataStart, dataEnd, totalIdx, sectionStyle, headerBg });
    } else {
      s3Aoa.push([typeLabel, 'Belum ada data', 0, 0, 0, 0, dailyTarget, 0, 0, 0, 0, 0, 0, 0, 0]);
      s3MetaRows.push({ titleIdx, headerIdx, dataStart, dataEnd: dataStart + 1, totalIdx: -1, sectionStyle, headerBg });
    }
    s3Aoa.push([]);
  };

  appendPeriodicTable('TABEL 1: REKAPITULASI & PERFORMA SPD MINGGUAN (SENIN–MINGGU)', 'Mingguan', 'TOTAL MINGGUAN', periodicData.weekly, STYLES.sectionBlue, '1E3A8A');
  appendPeriodicTable('TABEL 2: REKAPITULASI & PERFORMA SPD BULANAN (TARGET = TARGET HARIAN × HARI BULAN)', 'Bulanan', 'TOTAL BULANAN', periodicData.monthly, STYLES.sectionTeal, '0F766E');
  appendPeriodicTable('TABEL 3: REKAPITULASI & PERFORMA SPD TAHUNAN', 'Tahunan', 'TOTAL TAHUNAN', periodicData.yearly, STYLES.sectionViolet, '5B21B6');

  const wsPeriodic = xlsx.utils.aoa_to_sheet(s3Aoa);
  styleBannerRows(wsPeriodic, s3Cols);

  const s3Merges = [
    { s: { r: 0, c: 0 }, e: { r: 0, c: s3Cols - 1 } },
    { s: { r: 1, c: 0 }, e: { r: 1, c: s3Cols - 1 } },
    { s: { r: 2, c: 0 }, e: { r: 2, c: s3Cols - 1 } }
  ];

  for (const meta of s3MetaRows) {
    s3Merges.push({ s: { r: meta.titleIdx, c: 0 }, e: { r: meta.titleIdx, c: s3Cols - 1 } });
    styleRowRange(wsPeriodic, meta.titleIdx, s3Cols, meta.sectionStyle);
    for (let c = 0; c < s3Cols; c++) {
      const hAlign = c <= 1 ? 'left' : (c <= 3 ? 'center' : 'right');
      setCellStyle(wsPeriodic, meta.headerIdx, c, makeHeaderStyle(meta.headerBg, hAlign));
    }
    for (let r = meta.dataStart; r < meta.dataEnd; r++) {
      const zebra = (r - meta.dataStart) % 2 === 1;
      for (let c = 0; c < s3Cols; c++) {
        const cell = wsPeriodic[xlsx.utils.encode_cell({ r, c })];
        if (cell && typeof cell.v === 'number') {
          if (c === 2 || c === 3) cell.z = FMT_INTEGER;
          else if (c === 7 || c === 9) cell.z = FMT_SIGNED_CURRENCY;
          else if (c >= 4 && c <= 8) cell.z = FMT_CURRENCY;
          else if (c >= 10) cell.z = FMT_PERCENT;
        }
        const hAlign = c <= 1 ? 'left' : (c <= 3 ? 'center' : 'right');
        let bold = c === 1 || c === 4 || c === 5 || c === 7 || c === 9 || c === 10;
        let colorRgb = '101828';
        let fillRgb = null;
        if ((c === 7 || c === 9) && cell && typeof cell.v === 'number' && cell.v !== 0) {
          colorRgb = cell.v >= 0 ? '047857' : 'BE123C';
          fillRgb = cell.v >= 0 ? 'ECFDF5' : 'FFF1F2';
        }
        setCellStyle(wsPeriodic, r, c, makeDataStyle({ zebra, horiz: hAlign, bold, colorRgb, fillRgb }));
      }
    }
    if (meta.totalIdx >= 0) {
      for (let c = 0; c < s3Cols; c++) {
        const cell = wsPeriodic[xlsx.utils.encode_cell({ r: meta.totalIdx, c })];
        if (cell && typeof cell.v === 'number') {
          if (c === 2 || c === 3) cell.z = FMT_INTEGER;
          else if (c === 7 || c === 9) cell.z = FMT_SIGNED_CURRENCY;
          else if (c >= 4 && c <= 8) cell.z = FMT_CURRENCY;
          else if (c >= 10) cell.z = FMT_PERCENT;
        }
        const hAlign = c <= 1 ? 'left' : (c <= 3 ? 'center' : 'right');
        let colorRgb = '0F172A';
        if ((c === 7 || c === 9) && cell && typeof cell.v === 'number') {
          colorRgb = cell.v >= 0 ? '047857' : 'BE123C';
        }
        setCellStyle(wsPeriodic, meta.totalIdx, c, makeTotalStyle({ horiz: hAlign, colorRgb }));
      }
    }
  }

  wsPeriodic['!merges'] = s3Merges;
  wsPeriodic['!rows'] = s3Aoa.map((row, idx) => {
    if (idx === 0) return { hpt: 28 };
    if (idx === 1) return { hpt: 22 };
    if (idx === 2) return { hpt: 18 };
    if (row.length === 0) return { hpt: 10 };
    if (s3MetaRows.some(m => m.titleIdx === idx)) return { hpt: 22 };
    if (s3MetaRows.some(m => m.headerIdx === idx)) return { hpt: 26 };
    if (s3MetaRows.some(m => m.totalIdx === idx)) return { hpt: 24 };
    return { hpt: 20 };
  });
  wsPeriodic['!views'] = [{ showGridLines: true, state: 'frozen', ySplit: 6, activePane: 'bottomLeft' }];
  applyColumnWidths(wsPeriodic);
  xlsx.utils.book_append_sheet(wb, wsPeriodic, 'Ringkasan & Performa SPD');

  // ====================================================
  // SHEET 4: Audit Kredit & Kartu EDC (+ Bagian 3: Voucher Toko! 9 cols: A..I)
  // ====================================================
  const s4Cols = 9;
  const memberCredit = recapData.audit && Array.isArray(recapData.audit.memberCredit) ? recapData.audit.memberCredit : [];
  const edcCards = recapData.audit && Array.isArray(recapData.audit.edcCards) ? recapData.audit.edcCards : [];
  const vouchers = recapData.audit && Array.isArray(recapData.audit.vouchers) ? recapData.audit.vouchers : [];

  const s4Aoa = [
    [`${storeName} — SISTEM REKONSILIASI KAS POS`],
    ['AUDIT KHUSUS KREDIT ANGGOTA, KARTU EDC & VOUCHER TOKO'],
    [`Periode: ${periodText}  |  Dicetak: ${timestamp}`],
    []
  ];

  const s4Meta = [];

  // Bagian 1: Kredit Anggota
  const s4Sec1Title = s4Aoa.length;
  s4Aoa.push(['BAGIAN 1: AUDIT TRANSAKSI PEMBAYARAN KREDIT ANGGOTA']);
  const s4Sec1Header = s4Aoa.length;
  s4Aoa.push(['Kategori', 'Tanggal', 'Shift', 'Kasir', 'No. Struk', 'Nama Anggota', 'No. Anggota / ID', 'Nominal Transaksi', 'Keterangan Limit']);
  const s4Sec1Start = s4Aoa.length;
  let totKredit = 0;
  if (memberCredit.length > 0) {
    for (const mc of memberCredit) {
      const amount = mc.amount != null ? mc.amount : (mc.finalTotal || 0);
      totKredit += amount;
      const limitText = mc.remainingLimit != null ? `Sisa: Rp ${Number(mc.remainingLimit).toLocaleString('id-ID')}` : '-';
      s4Aoa.push([
        'KREDIT ANGGOTA', mc.date || mc.tanggal || '', mc.shift != null ? mc.shift : '-',
        mc.kasir || mc.namaKasir || mc.idKasir || '-',
        mc.receiptNo != null ? mc.receiptNo : (mc.receiptNumber || '-'),
        mc.memberName || mc.namaAnggota || '-', mc.memberNo || mc.noAnggota || '-',
        amount, limitText
      ]);
    }
    const s4Sec1End = s4Aoa.length;
    const s4Sec1Total = s4Aoa.length;
    s4Aoa.push(['TOTAL KREDIT ANGGOTA', '', '', '', '', '', '', totKredit, `${memberCredit.length} transaksi`]);
    s4Meta.push({ titleIdx: s4Sec1Title, headerIdx: s4Sec1Header, dataStart: s4Sec1Start, dataEnd: s4Sec1End, totalIdx: s4Sec1Total, sectionStyle: STYLES.sectionBlue, headerBg: '1E3A8A', moneyCols: [7] });
  } else {
    s4Aoa.push(['KREDIT ANGGOTA', '-', '-', '-', '-', 'Belum ada data', '-', 0, '-']);
    s4Meta.push({ titleIdx: s4Sec1Title, headerIdx: s4Sec1Header, dataStart: s4Sec1Start, dataEnd: s4Sec1Start + 1, totalIdx: -1, sectionStyle: STYLES.sectionBlue, headerBg: '1E3A8A', moneyCols: [7] });
  }
  s4Aoa.push([]);

  // Bagian 2: Kartu EDC
  const s4Sec2Title = s4Aoa.length;
  s4Aoa.push(['BAGIAN 2: AUDIT TRANSAKSI KARTU EDC (DEBIT CARD & CREDIT CARD)']);
  const s4Sec2Header = s4Aoa.length;
  s4Aoa.push(['Kategori', 'Tanggal', 'Shift', 'Kasir', 'No. Struk', 'Tipe Kartu', 'Nomor Kartu (Masked)', 'Nominal Transaksi', 'Keterangan']);
  const s4Sec2Start = s4Aoa.length;
  let totEdc = 0;
  const shortCardRowIndices = new Set();
  if (edcCards.length > 0) {
    for (const card of edcCards) {
      const isDC = card.type === 'DC' || card.type === 'DEBIT_CARD';
      const amount = card.amount != null ? card.amount : 0;
      totEdc += amount;
      const cardNoStr = card.cardNo || card.cardNumber || '-';
      const isShort = Boolean(card.isShortCard || (cardNoStr !== '-' && cardNoStr.replace(/[^0-9*]/g, '').length < 12));
      if (isShort) shortCardRowIndices.add(s4Aoa.length);
      s4Aoa.push([
        isDC ? 'DEBIT CARD (DC)' : 'CREDIT CARD (CC)',
        card.date || card.tanggal || '', card.shift != null ? card.shift : '-',
        card.kasir || card.namaKasir || card.idKasir || '-',
        card.receiptNo != null ? card.receiptNo : (card.receiptNumber || '-'),
        isDC ? 'Debit Card' : 'Credit Card',
        cardNoStr,
        amount,
        isShort ? 'PERLU CEK EDC — No. kartu pendek (<12 digit)' : 'EDC Settlement'
      ]);
    }
    const s4Sec2End = s4Aoa.length;
    const s4Sec2Total = s4Aoa.length;
    s4Aoa.push(['TOTAL TRANSAKSI EDC', '', '', '', '', '', '', totEdc, `${edcCards.length} transaksi`]);
    s4Meta.push({ titleIdx: s4Sec2Title, headerIdx: s4Sec2Header, dataStart: s4Sec2Start, dataEnd: s4Sec2End, totalIdx: s4Sec2Total, sectionStyle: STYLES.sectionTeal, headerBg: '0F766E', moneyCols: [7] });
  } else {
    s4Aoa.push(['EDC CARD', '-', '-', '-', '-', 'Belum ada data', '-', 0, '-']);
    s4Meta.push({ titleIdx: s4Sec2Title, headerIdx: s4Sec2Header, dataStart: s4Sec2Start, dataEnd: s4Sec2Start + 1, totalIdx: -1, sectionStyle: STYLES.sectionTeal, headerBg: '0F766E', moneyCols: [7] });
  }
  s4Aoa.push([]);

  // Bagian 3: Audit Voucher Toko
  const s4Sec3Title = s4Aoa.length;
  s4Aoa.push(['BAGIAN 3: AUDIT TRANSAKSI VOUCHER TOKO (COCOKKAN LEMBAR FISIK)']);
  const s4Sec3Header = s4Aoa.length;
  s4Aoa.push(['Kategori', 'Tanggal', 'Shift', 'Kasir', 'No. Struk', 'Pasangan Metode Bayar', 'Total Struk', 'Nominal Voucher', 'Keterangan']);
  const s4Sec3Start = s4Aoa.length;
  let totVoucher = 0;
  if (vouchers.length > 0) {
    for (const v of vouchers) {
      const amount = v.amount != null ? v.amount : 0;
      totVoucher += amount;
      s4Aoa.push([
        'VOUCHER TOKO',
        v.date || v.tanggal || '', v.shift != null ? v.shift : '-',
        v.kasir || v.namaKasir || v.idKasir || '-',
        v.receiptNo != null ? v.receiptNo : '-',
        v.pairedMethods || '-',
        v.receiptTotal != null ? v.receiptTotal : 0,
        amount,
        'Cek Lembar Fisik Voucher'
      ]);
    }
    const s4Sec3End = s4Aoa.length;
    const s4Sec3Total = s4Aoa.length;
    s4Aoa.push(['TOTAL VOUCHER TOKO', '', '', '', '', '', '', totVoucher, `${vouchers.length} lembar`]);
    s4Meta.push({ titleIdx: s4Sec3Title, headerIdx: s4Sec3Header, dataStart: s4Sec3Start, dataEnd: s4Sec3End, totalIdx: s4Sec3Total, sectionStyle: STYLES.sectionViolet, headerBg: '5B21B6', moneyCols: [6, 7] });
  } else {
    s4Aoa.push(['VOUCHER TOKO', '-', '-', '-', '-', 'Belum ada transaksi voucher', 0, 0, '-']);
    s4Meta.push({ titleIdx: s4Sec3Title, headerIdx: s4Sec3Header, dataStart: s4Sec3Start, dataEnd: s4Sec3Start + 1, totalIdx: -1, sectionStyle: STYLES.sectionViolet, headerBg: '5B21B6', moneyCols: [6, 7] });
  }

  const wsAudit = xlsx.utils.aoa_to_sheet(s4Aoa);
  styleBannerRows(wsAudit, s4Cols);
  const s4Merges = [
    { s: { r: 0, c: 0 }, e: { r: 0, c: s4Cols - 1 } },
    { s: { r: 1, c: 0 }, e: { r: 1, c: s4Cols - 1 } },
    { s: { r: 2, c: 0 }, e: { r: 2, c: s4Cols - 1 } }
  ];

  for (const meta of s4Meta) {
    s4Merges.push({ s: { r: meta.titleIdx, c: 0 }, e: { r: meta.titleIdx, c: s4Cols - 1 } });
    styleRowRange(wsAudit, meta.titleIdx, s4Cols, meta.sectionStyle);
    for (let c = 0; c < s4Cols; c++) {
      const hAlign = meta.moneyCols.includes(c) ? 'right' : (c === 1 || c === 2 || c === 4 ? 'center' : 'left');
      setCellStyle(wsAudit, meta.headerIdx, c, makeHeaderStyle(meta.headerBg, hAlign));
    }
    for (let r = meta.dataStart; r < meta.dataEnd; r++) {
      const zebra = (r - meta.dataStart) % 2 === 1;
      const isShortRow = shortCardRowIndices.has(r);
      for (let c = 0; c < s4Cols; c++) {
        const cell = wsAudit[xlsx.utils.encode_cell({ r, c })];
        if (meta.moneyCols.includes(c) && cell && typeof cell.v === 'number') {
          cell.z = FMT_CURRENCY;
        }
        const hAlign = meta.moneyCols.includes(c) ? 'right' : (c === 1 || c === 2 || c === 4 ? 'center' : 'left');
        const isWarnCell = isShortRow && (c === 6 || c === 8);
        setCellStyle(wsAudit, r, c, makeDataStyle({
          zebra,
          horiz: hAlign,
          bold: c === 7 || isWarnCell,
          colorRgb: isWarnCell ? 'B45309' : (c === 7 && meta.headerBg === '5B21B6' ? '6D28D9' : '101828'),
          fillRgb: isWarnCell ? 'FEF3C7' : null
        }));
      }
    }
    if (meta.totalIdx >= 0) {
      for (let c = 0; c < s4Cols; c++) {
        const cell = wsAudit[xlsx.utils.encode_cell({ r: meta.totalIdx, c })];
        if (c === 7 && cell && typeof cell.v === 'number') cell.z = FMT_CURRENCY;
        const hAlign = c === 7 ? 'right' : 'left';
        setCellStyle(wsAudit, meta.totalIdx, c, makeTotalStyle({ horiz: hAlign }));
      }
    }
  }

  wsAudit['!merges'] = s4Merges;
  wsAudit['!rows'] = s4Aoa.map((row, idx) => {
    if (idx === 0) return { hpt: 28 };
    if (idx === 1) return { hpt: 22 };
    if (idx === 2) return { hpt: 18 };
    if (row.length === 0) return { hpt: 10 };
    if (s4Meta.some(m => m.titleIdx === idx)) return { hpt: 22 };
    if (s4Meta.some(m => m.headerIdx === idx)) return { hpt: 26 };
    if (s4Meta.some(m => m.totalIdx === idx)) return { hpt: 24 };
    return { hpt: 20 };
  });
  wsAudit['!views'] = [{ showGridLines: true, state: 'frozen', ySplit: 6, activePane: 'bottomLeft' }];
  applyColumnWidths(wsAudit);
  xlsx.utils.book_append_sheet(wb, wsAudit, 'Audit Kredit & Kartu EDC');

  xlsx.writeFile(wb, outputPath);
  return outputPath;
}

const FMT_DECIMAL_QTY = '#,##0.##';
const FMT_AVG_QTY = '0.00';

/**
 * Multi-Sheet Styled Excel Exporter for TITAN / TTN (PLU 74*) Outgoing Goods Recap
 * Generates a professionally styled .xlsx workbook with 3 worksheets:
 * 1. Rekap Barang TITAN (SKU)
 * 2. Rekap Harian TITAN
 * 3. Rekap Periodik TITAN (Mingguan, Bulanan, 3 Bulanan, 6 Bulanan, Tahunan)
 *
 * @param {Object} titanRecapData
 * @param {string} outputPath
 * @returns {Promise<string>} outputPath
 */
async function exportTitanExcel(titanRecapData, outputPath) {
  if (!titanRecapData) throw new Error('titanRecapData is required for TITAN Excel export');
  if (!outputPath) throw new Error('outputPath is required for TITAN Excel export');

  const targetDir = path.dirname(outputPath);
  if (!fs.existsSync(targetDir)) {
    fs.mkdirSync(targetDir, { recursive: true });
  }

  const wb = xlsx.utils.book_new();
  wb.Props = {
    Title: 'Laporan Rekap Barang Keluar TITAN / TTN (PLU 74*)',
    Subject: 'TITAN Outgoing Goods Report',
    Author: 'Titan Eksekutif Mart / OMI POS',
    Company: 'Titan Eksekutif Mart',
    CreatedDate: new Date()
  };

  const timestamp = getReportTimestamp();
  const periodText = getPeriodString(titanRecapData);
  const storeName = titanRecapData.storeName || 'TITAN EKSEKUTIF MART (OMI POS)';
  const totals = titanRecapData.totals || {};
  const skus = Array.isArray(titanRecapData.skus) ? titanRecapData.skus : [];
  const daily = Array.isArray(titanRecapData.daily) ? titanRecapData.daily : [];
  const periodic = titanRecapData.periodic || {};

  // ====================================================
  // SHEET 1: Rekap Barang TITAN (SKU) (11 cols: A..K)
  // ====================================================
  const s1Cols = 11;
  const s1Headers = [
    'No',
    'PLU',
    'Nama Barang TITAN',
    'Harga Jual',
    'Jml Struk',
    'Total Qty Keluar',
    'Rata2/Hari',
    'Omzet Kotor',
    'Diskon',
    'Omzet Bersih',
    '% Porsi TITAN'
  ];

  const s1Aoa = [
    [`${storeName} — REKAP BARANG KELUAR TITAN / TTN (PLU 74*)`],
    ['REKAPITULASI PENJUALAN PER BARANG (SKU TITAN)'],
    [`Periode: ${periodText}  |  Dicetak: ${timestamp}  |  Mode: 100% Offline Read-Only`],
    [],
    s1Headers
  ];

  const hasSkus = skus.length > 0;
  const s1StartRow = 5;
  const totalTitanNet = totals.netSales != null
    ? totals.netSales
    : skus.reduce((acc, s) => acc + (Number(s.netSales) || 0), 0);

  let sumTxCount = 0;
  let sumQtyOut = 0;
  let sumGross = 0;
  let sumDisc = 0;
  let sumNet = 0;

  if (hasSkus) {
    skus.forEach((sku, idx) => {
      const price = Number(sku.lastPrice ?? sku.maxPrice ?? sku.minPrice ?? 0) || 0;
      const txCount = Number(sku.txCount) || 0;
      const qtyOut = Number(sku.qtyOut) || 0;
      const avgQty = Number(sku.avgQtyPerDay) || 0;
      const gross = Number(sku.grossSales) || 0;
      const disc = Number(sku.itemDiscount) || 0;
      const net = Number(sku.netSales) || 0;
      const shareRatio = totalTitanNet > 0 ? net / totalTitanNet : 0;

      sumTxCount += txCount;
      sumQtyOut += qtyOut;
      sumGross += gross;
      sumDisc += disc;
      sumNet += net;

      s1Aoa.push([
        idx + 1,
        sku.plu || '-',
        sku.name || '-',
        price,
        txCount,
        qtyOut,
        avgQty,
        gross,
        disc,
        net,
        shareRatio
      ]);
    });
  } else {
    s1Aoa.push(['-', '-', 'Belum ada transaksi barang TITAN', 0, 0, 0, 0, 0, 0, 0, 0]);
  }

  sumQtyOut = Math.round(sumQtyOut * 1000) / 1000;
  const s1EndRow = s1StartRow + (hasSkus ? skus.length : 1);
  const grandAvgQty = Number(totals.avgQtyPerDay) || 0;
  s1Aoa.push([
    'GRAND TOTAL',
    '',
    '',
    '',
    sumTxCount,
    sumQtyOut,
    grandAvgQty,
    sumGross,
    sumDisc,
    sumNet,
    hasSkus ? 1 : 0
  ]);

  const wsSku = xlsx.utils.aoa_to_sheet(s1Aoa);
  styleBannerRows(wsSku, s1Cols);
  for (let c = 0; c < s1Cols; c++) {
    const hAlign = (c === 0 || c === 1 || c === 4) ? 'center' : (c === 2 ? 'left' : 'right');
    setCellStyle(wsSku, 4, c, makeHeaderStyle('1E3A8A', hAlign));
  }

  for (let r = s1StartRow; r < s1EndRow; r++) {
    const zebra = (r - s1StartRow) % 2 === 1;
    const rowArr = s1Aoa[r];
    for (let c = 0; c < s1Cols; c++) {
      const addr = xlsx.utils.encode_cell({ r, c });
      const cell = wsSku[addr];
      const val = rowArr[c];
      let st;
      if (c === 0 || c === 1) {
        st = makeDataStyle({ zebra, horiz: 'center', bold: c === 1 });
      } else if (c === 2) {
        st = makeDataStyle({ zebra, horiz: 'left', bold: true });
      } else if (c === 4) {
        if (cell && typeof cell.v === 'number') cell.z = FMT_INTEGER;
        st = makeDataStyle({ zebra, horiz: 'center' });
      } else if (c === 5) {
        if (cell && typeof cell.v === 'number') cell.z = Number.isInteger(val) ? FMT_INTEGER : FMT_DECIMAL_QTY;
        st = makeDataStyle({ zebra, horiz: 'right', bold: true, colorRgb: '1E3A8A' });
      } else if (c === 6) {
        if (cell && typeof cell.v === 'number') cell.z = FMT_AVG_QTY;
        st = makeDataStyle({ zebra, horiz: 'right' });
      } else if (c === 10) {
        if (cell && typeof cell.v === 'number') cell.z = FMT_PERCENT;
        st = makeDataStyle({ zebra, horiz: 'right', bold: true, colorRgb: '0F766E' });
      } else {
        if (cell && typeof cell.v === 'number') cell.z = FMT_CURRENCY;
        const colorRgb = (c === 8 && val > 0) ? 'BE123C' : '101828';
        st = makeDataStyle({ zebra, horiz: 'right', bold: c === 9, colorRgb });
      }
      setCellStyle(wsSku, r, c, st);
    }
  }

  const s1GrandIdx = s1EndRow;
  const s1GrandExcel = s1GrandIdx + 1;
  const s1FirstExcel = s1StartRow + 1;
  const s1LastExcel = s1EndRow;

  for (let c = 0; c < s1Cols; c++) {
    const colLetter = xlsx.utils.encode_col(c);
    const addr = `${colLetter}${s1GrandExcel}`;
    if (hasSkus && (c === 4 || c === 5 || c === 7 || c === 8 || c === 9)) {
      const zFmt = c === 4
        ? FMT_INTEGER
        : (c === 5 ? (Number.isInteger(sumQtyOut) ? FMT_INTEGER : FMT_DECIMAL_QTY) : FMT_CURRENCY);
      wsSku[addr] = {
        t: 'n',
        f: `SUM(${colLetter}${s1FirstExcel}:${colLetter}${s1LastExcel})`,
        v: c === 4 ? sumTxCount : (c === 5 ? sumQtyOut : (c === 7 ? sumGross : (c === 8 ? sumDisc : sumNet))),
        z: zFmt
      };
    } else if (c === 6 && wsSku[addr]) {
      wsSku[addr].z = FMT_AVG_QTY;
    } else if (c === 10 && wsSku[addr]) {
      wsSku[addr].z = FMT_PERCENT;
    }
    const hAlign = c <= 2 ? (c === 0 ? 'center' : 'left') : (c === 4 ? 'center' : 'right');
    const colorRgb = c === 0 ? '1E3A8A' : (c === 8 ? 'BE123C' : '0F172A');
    setCellStyle(wsSku, s1GrandIdx, c, makeTotalStyle({ horiz: hAlign, colorRgb }));
  }

  wsSku['!merges'] = [
    { s: { r: 0, c: 0 }, e: { r: 0, c: s1Cols - 1 } },
    { s: { r: 1, c: 0 }, e: { r: 1, c: s1Cols - 1 } },
    { s: { r: 2, c: 0 }, e: { r: 2, c: s1Cols - 1 } },
    { s: { r: s1GrandIdx, c: 0 }, e: { r: s1GrandIdx, c: 2 } }
  ];
  const s1RowHeights = [{ hpt: 28 }, { hpt: 22 }, { hpt: 18 }, { hpt: 8 }, { hpt: 28 }];
  for (let r = s1StartRow; r < s1EndRow; r++) s1RowHeights.push({ hpt: 20 });
  s1RowHeights.push({ hpt: 24 });
  wsSku['!rows'] = s1RowHeights;
  wsSku['!views'] = [{ showGridLines: true, state: 'frozen', ySplit: 5, activePane: 'bottomLeft' }];
  applyColumnWidths(wsSku);
  xlsx.utils.book_append_sheet(wb, wsSku, 'Rekap Barang TITAN (SKU)');

  // ====================================================
  // SHEET 2: Rekap Harian TITAN (9 cols: A..I)
  // ====================================================
  const s2Cols = 9;
  const s2Headers = [
    'Tanggal',
    'Shift',
    'SKU Terjual',
    'Qty Keluar',
    'Omzet Kotor',
    'Diskon',
    'Omzet Bersih TITAN',
    'Total Omzet Toko',
    '% Kontribusi Toko'
  ];

  const s2Aoa = [
    [`${storeName} — REKAP BARANG KELUAR TITAN / TTN (PLU 74*)`],
    ['REKAPITULASI PENJUALAN HARIAN BARANG TITAN'],
    [`Periode: ${periodText}  |  Dicetak: ${timestamp}`],
    [],
    s2Headers
  ];

  const hasDaily = daily.length > 0;
  const s2StartRow = 5;
  const s2Sums = new Array(s2Cols).fill(0);

  if (hasDaily) {
    for (const d of daily) {
      const shiftCount = Number(d.shiftCount) || 0;
      const skusSold = Number(d.totalSkusSold) || 0;
      const qtyOut = Number(d.totalQtyOut) || 0;
      const gross = Number(d.grossSales) || 0;
      const disc = Number(d.totalDiscount) || 0;
      const net = Number(d.netSales) || 0;
      const storeSales = Number(d.storeTotalSales) || 0;
      const shareRatio = storeSales > 0 ? net / storeSales : 0;

      const row = [d.tanggal || '', shiftCount, skusSold, qtyOut, gross, disc, net, storeSales, shareRatio];
      for (let c = 1; c <= 7; c++) s2Sums[c] += row[c];
      s2Aoa.push(row);
    }
  } else {
    s2Aoa.push(['Belum ada data', 0, 0, 0, 0, 0, 0, 0, 0]);
  }

  s2Sums[3] = Math.round(s2Sums[3] * 1000) / 1000;
  const s2EndRow = s2StartRow + (hasDaily ? daily.length : 1);
  const grandShareRatio = s2Sums[7] > 0 ? s2Sums[6] / s2Sums[7] : 0;
  s2Aoa.push([
    'GRAND TOTAL',
    s2Sums[1], s2Sums[2], s2Sums[3], s2Sums[4], s2Sums[5], s2Sums[6], s2Sums[7],
    grandShareRatio
  ]);

  const wsDaily = xlsx.utils.aoa_to_sheet(s2Aoa);
  styleBannerRows(wsDaily, s2Cols);
  for (let c = 0; c < s2Cols; c++) {
    const hAlign = (c === 0 || c === 1 || c === 2) ? 'center' : 'right';
    setCellStyle(wsDaily, 4, c, makeHeaderStyle('0F766E', hAlign));
  }

  for (let r = s2StartRow; r < s2EndRow; r++) {
    const zebra = (r - s2StartRow) % 2 === 1;
    const rowArr = s2Aoa[r];
    for (let c = 0; c < s2Cols; c++) {
      const addr = xlsx.utils.encode_cell({ r, c });
      const cell = wsDaily[addr];
      const val = rowArr[c];
      let st;
      if (c === 0) {
        st = makeDataStyle({ zebra, horiz: 'center', bold: true });
      } else if (c === 1 || c === 2) {
        if (cell && typeof cell.v === 'number') cell.z = FMT_INTEGER;
        st = makeDataStyle({ zebra, horiz: 'center' });
      } else if (c === 3) {
        if (cell && typeof cell.v === 'number') cell.z = Number.isInteger(val) ? FMT_INTEGER : FMT_DECIMAL_QTY;
        st = makeDataStyle({ zebra, horiz: 'right', bold: true, colorRgb: '1E3A8A' });
      } else if (c === 8) {
        if (cell && typeof cell.v === 'number') cell.z = FMT_PERCENT;
        st = makeDataStyle({ zebra, horiz: 'right', bold: true, colorRgb: '0F766E' });
      } else {
        if (cell && typeof cell.v === 'number') cell.z = FMT_CURRENCY;
        const colorRgb = (c === 5 && val > 0) ? 'BE123C' : '101828';
        st = makeDataStyle({ zebra, horiz: 'right', bold: c === 6, colorRgb });
      }
      setCellStyle(wsDaily, r, c, st);
    }
  }

  const s2GrandIdx = s2EndRow;
  const s2GrandExcel = s2GrandIdx + 1;
  const s2FirstExcel = s2StartRow + 1;
  const s2LastExcel = s2EndRow;

  for (let c = 0; c < s2Cols; c++) {
    const colLetter = xlsx.utils.encode_col(c);
    const addr = `${colLetter}${s2GrandExcel}`;
    if (hasDaily && c >= 1 && c <= 7) {
      const zFmt = (c === 1 || c === 2)
        ? FMT_INTEGER
        : (c === 3 ? (Number.isInteger(s2Sums[3]) ? FMT_INTEGER : FMT_DECIMAL_QTY) : FMT_CURRENCY);
      wsDaily[addr] = {
        t: 'n',
        f: `SUM(${colLetter}${s2FirstExcel}:${colLetter}${s2LastExcel})`,
        v: s2Sums[c],
        z: zFmt
      };
    } else if (hasDaily && c === 8) {
      wsDaily[addr] = {
        t: 'n',
        f: `IF(H${s2GrandExcel}>0,G${s2GrandExcel}/H${s2GrandExcel},0)`,
        v: grandShareRatio,
        z: FMT_PERCENT
      };
    } else if (c === 8 && wsDaily[addr]) {
      wsDaily[addr].z = FMT_PERCENT;
    }
    const hAlign = (c === 0 || c === 1 || c === 2) ? 'center' : 'right';
    const colorRgb = c === 0 ? '0F766E' : (c === 5 ? 'BE123C' : '0F172A');
    setCellStyle(wsDaily, s2GrandIdx, c, makeTotalStyle({ horiz: hAlign, colorRgb, fillRgb: 'CCFBF1' }));
  }

  wsDaily['!merges'] = [
    { s: { r: 0, c: 0 }, e: { r: 0, c: s2Cols - 1 } },
    { s: { r: 1, c: 0 }, e: { r: 1, c: s2Cols - 1 } },
    { s: { r: 2, c: 0 }, e: { r: 2, c: s2Cols - 1 } }
  ];
  const s2RowHeights = [{ hpt: 28 }, { hpt: 22 }, { hpt: 18 }, { hpt: 8 }, { hpt: 28 }];
  for (let r = s2StartRow; r < s2EndRow; r++) s2RowHeights.push({ hpt: 20 });
  s2RowHeights.push({ hpt: 24 });
  wsDaily['!rows'] = s2RowHeights;
  wsDaily['!views'] = [{ showGridLines: true, state: 'frozen', ySplit: 5, activePane: 'bottomLeft' }];
  applyColumnWidths(wsDaily);
  xlsx.utils.book_append_sheet(wb, wsDaily, 'Rekap Harian TITAN');

  // ====================================================
  // SHEET 3: Rekap Periodik TITAN (9 cols: A..I)
  // ====================================================
  const s3Cols = 9;
  const s3Headers = [
    'Tipe Periode',
    'Periode',
    'Hari',
    'SKU Terjual',
    'Qty Keluar',
    'Omzet Kotor',
    'Diskon',
    'Omzet Bersih TITAN',
    '% Kontribusi Toko'
  ];

  const s3Aoa = [
    [`${storeName} — REKAP BARANG KELUAR TITAN / TTN (PLU 74*)`],
    ['REKAPITULASI PERIODIK BARANG KELUAR TITAN (MINGGUAN S/D TAHUNAN)'],
    [`Periode: ${periodText}  |  Dicetak: ${timestamp}`],
    []
  ];

  const s3MetaRows = [];
  const appendTitanPeriodicBlock = (sectionTitle, typeLabel, totalLabel, rows, sectionStyle, headerBg, totalFillRgb) => {
    const safeRows = Array.isArray(rows) ? rows : [];
    const titleIdx = s3Aoa.length;
    s3Aoa.push([sectionTitle]);
    const headerIdx = s3Aoa.length;
    s3Aoa.push(s3Headers);
    const dataStart = s3Aoa.length;

    let sumDays = 0;
    let sumSkus = 0;
    let sumQty = 0;
    let sumGross = 0;
    let sumDisc = 0;
    let sumNet = 0;
    let sumStore = 0;

    if (safeRows.length > 0) {
      for (const r of safeRows) {
        const days = Number(r.days) || 0;
        const skusSold = Number(r.totalSkusSold) || 0;
        const qtyOut = Number(r.totalQtyOut) || 0;
        const gross = Number(r.grossSales) || 0;
        const disc = Number(r.totalDiscount) || 0;
        const net = Number(r.netSales) || 0;
        const storeSales = Number(r.storeTotalSales) || 0;
        const shareRatio = storeSales > 0
          ? net / storeSales
          : (r.titanSharePct != null ? (Number(r.titanSharePct) || 0) / 100 : 0);

        sumDays += days;
        sumSkus += skusSold;
        sumQty += qtyOut;
        sumGross += gross;
        sumDisc += disc;
        sumNet += net;
        sumStore += storeSales;

        s3Aoa.push([
          typeLabel,
          r.period || '-',
          days,
          skusSold,
          qtyOut,
          gross,
          disc,
          net,
          shareRatio
        ]);
      }
      sumQty = Math.round(sumQty * 1000) / 1000;
      const dataEnd = s3Aoa.length;
      const totalIdx = s3Aoa.length;
      const totalShare = sumStore > 0
        ? sumNet / sumStore
        : (totals.titanSharePct != null ? (Number(totals.titanSharePct) || 0) / 100 : 0);
      const uniqueSkusTotal = totals.totalSkus != null ? Number(totals.totalSkus) : sumSkus;

      s3Aoa.push([
        totalLabel,
        `Semua ${typeLabel}`,
        sumDays,
        uniqueSkusTotal,
        sumQty,
        sumGross,
        sumDisc,
        sumNet,
        totalShare
      ]);
      s3MetaRows.push({ titleIdx, headerIdx, dataStart, dataEnd, totalIdx, sectionStyle, headerBg, totalFillRgb });
    } else {
      s3Aoa.push([typeLabel, 'Belum ada data', 0, 0, 0, 0, 0, 0, 0]);
      s3MetaRows.push({ titleIdx, headerIdx, dataStart, dataEnd: dataStart + 1, totalIdx: -1, sectionStyle, headerBg, totalFillRgb });
    }
    s3Aoa.push([]);
  };

  appendTitanPeriodicBlock('TABEL 1: REKAP BARANG KELUAR MINGGUAN', 'Mingguan', 'TOTAL MINGGUAN', periodic.weekly, STYLES.sectionBlue, '1E3A8A', 'DBEAFE');
  appendTitanPeriodicBlock('TABEL 2: REKAP BARANG KELUAR BULANAN', 'Bulanan', 'TOTAL BULANAN', periodic.monthly, STYLES.sectionTeal, '0F766E', 'CCFBF1');
  appendTitanPeriodicBlock('TABEL 3: REKAP BARANG KELUAR 3 BULANAN (KUARTAL)', '3 Bulanan', 'TOTAL 3 BULANAN', periodic.quarterly, STYLES.sectionViolet, '5B21B6', 'EDE9FE');
  appendTitanPeriodicBlock('TABEL 4: REKAP BARANG KELUAR 6 BULANAN (SEMESTER)', '6 Bulanan', 'TOTAL 6 BULANAN', periodic.semiannual, STYLES.sectionAmber, 'B45309', 'FEF3C7');
  appendTitanPeriodicBlock('TABEL 5: REKAP BARANG KELUAR TAHUNAN', 'Tahunan', 'TOTAL TAHUNAN', periodic.yearly, STYLES.sectionSlate, '334155', 'E2E8F0');

  const wsPeriodic = xlsx.utils.aoa_to_sheet(s3Aoa);
  styleBannerRows(wsPeriodic, s3Cols);

  const s3Merges = [
    { s: { r: 0, c: 0 }, e: { r: 0, c: s3Cols - 1 } },
    { s: { r: 1, c: 0 }, e: { r: 1, c: s3Cols - 1 } },
    { s: { r: 2, c: 0 }, e: { r: 2, c: s3Cols - 1 } }
  ];

  for (const meta of s3MetaRows) {
    s3Merges.push({ s: { r: meta.titleIdx, c: 0 }, e: { r: meta.titleIdx, c: s3Cols - 1 } });
    styleRowRange(wsPeriodic, meta.titleIdx, s3Cols, meta.sectionStyle);
    for (let c = 0; c < s3Cols; c++) {
      const hAlign = c <= 1 ? 'left' : (c <= 3 ? 'center' : 'right');
      setCellStyle(wsPeriodic, meta.headerIdx, c, makeHeaderStyle(meta.headerBg, hAlign));
    }
    for (let r = meta.dataStart; r < meta.dataEnd; r++) {
      const zebra = (r - meta.dataStart) % 2 === 1;
      for (let c = 0; c < s3Cols; c++) {
        const cell = wsPeriodic[xlsx.utils.encode_cell({ r, c })];
        if (cell && typeof cell.v === 'number') {
          if (c === 2 || c === 3) cell.z = FMT_INTEGER;
          else if (c === 4) cell.z = Number.isInteger(cell.v) ? FMT_INTEGER : FMT_DECIMAL_QTY;
          else if (c >= 5 && c <= 7) cell.z = FMT_CURRENCY;
          else if (c === 8) cell.z = FMT_PERCENT;
        }
        const hAlign = c <= 1 ? 'left' : (c <= 3 ? 'center' : 'right');
        const bold = c === 1 || c === 7;
        const colorRgb = (c === 6 && cell && cell.v > 0) ? 'BE123C' : (c === 8 ? '0F766E' : '101828');
        setCellStyle(wsPeriodic, r, c, makeDataStyle({ zebra, horiz: hAlign, bold, colorRgb }));
      }
    }
    if (meta.totalIdx >= 0) {
      for (let c = 0; c < s3Cols; c++) {
        const cell = wsPeriodic[xlsx.utils.encode_cell({ r: meta.totalIdx, c })];
        if (cell && typeof cell.v === 'number') {
          if (c === 2 || c === 3) cell.z = FMT_INTEGER;
          else if (c === 4) cell.z = Number.isInteger(cell.v) ? FMT_INTEGER : FMT_DECIMAL_QTY;
          else if (c >= 5 && c <= 7) cell.z = FMT_CURRENCY;
          else if (c === 8) cell.z = FMT_PERCENT;
        }
        const hAlign = c <= 1 ? 'left' : (c <= 3 ? 'center' : 'right');
        setCellStyle(wsPeriodic, meta.totalIdx, c, makeTotalStyle({ horiz: hAlign, fillRgb: meta.totalFillRgb }));
      }
    }
  }

  wsPeriodic['!merges'] = s3Merges;
  wsPeriodic['!rows'] = s3Aoa.map((row, idx) => {
    if (idx === 0) return { hpt: 28 };
    if (idx === 1) return { hpt: 22 };
    if (idx === 2) return { hpt: 18 };
    if (row.length === 0) return { hpt: 10 };
    if (s3MetaRows.some(m => m.titleIdx === idx)) return { hpt: 22 };
    if (s3MetaRows.some(m => m.headerIdx === idx)) return { hpt: 26 };
    if (s3MetaRows.some(m => m.totalIdx === idx)) return { hpt: 24 };
    return { hpt: 20 };
  });
  wsPeriodic['!views'] = [{ showGridLines: true, state: 'frozen', ySplit: 6, activePane: 'bottomLeft' }];
  applyColumnWidths(wsPeriodic);
  xlsx.utils.book_append_sheet(wb, wsPeriodic, 'Rekap Periodik TITAN');

  xlsx.writeFile(wb, outputPath);
  return outputPath;
}

module.exports = {
  exportExcel,
  exportMultiSheetExcel: exportExcel,
  generateExcelWorkbook: exportExcel,
  exportTitanExcel
};
