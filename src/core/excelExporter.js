'use strict';

const path = require('path');
const fs = require('fs');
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
const FMT_INTEGER = '#,##0';
const FMT_PERCENT = '0.0%';

const MONTH_SHORT_ID = {
  '01': 'Jan', '02': 'Feb', '03': 'Mar', '04': 'Apr',
  '05': 'Mei', '06': 'Jun', '07': 'Jul', '08': 'Agu',
  '09': 'Sep', '10': 'Okt', '11': 'Nov', '12': 'Des'
};

/**
 * Reusable Professional Accounting Cell Styles
 */
const THIN_BORDER = {
  top: { style: 'thin', color: { rgb: 'CBD5E1' } },
  bottom: { style: 'thin', color: { rgb: 'CBD5E1' } },
  left: { style: 'thin', color: { rgb: 'CBD5E1' } },
  right: { style: 'thin', color: { rgb: 'CBD5E1' } }
};

const TOTAL_BORDER = {
  top: { style: 'medium', color: { rgb: '1E3A8A' } },
  bottom: { style: 'double', color: { rgb: '1E3A8A' } },
  left: { style: 'thin', color: { rgb: '93C5FD' } },
  right: { style: 'thin', color: { rgb: '93C5FD' } }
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
    font: { name: 'Calibri', sz: 9, italic: true, color: { rgb: '64748B' } },
    alignment: { horizontal: 'left', vertical: 'center' }
  }
};

function makeHeaderStyle(bgRgb = '1E3A8A', horiz = 'center') {
  return {
    font: { name: 'Calibri', sz: 10, bold: true, color: { rgb: 'FFFFFF' } },
    fill: { patternType: 'solid', fgColor: { rgb: bgRgb } },
    alignment: { horizontal: horiz, vertical: 'center', wrapText: true },
    border: HEADER_BORDER
  };
}

function makeDataStyle({ zebra = false, horiz = 'left', bold = false, colorRgb = '101828', fillRgb = null } = {}) {
  return {
    font: { name: 'Calibri', sz: 10, bold, color: { rgb: colorRgb } },
    fill: { patternType: 'solid', fgColor: { rgb: fillRgb || (zebra ? 'F8FAFC' : 'FFFFFF') } },
    alignment: { horizontal: horiz, vertical: 'center' },
    border: THIN_BORDER
  };
}

function makeTotalStyle({ horiz = 'right', colorRgb = '0F172A', fillRgb = 'DBEAFE' } = {}) {
  return {
    font: { name: 'Calibri', sz: 10, bold: true, color: { rgb: colorRgb } },
    fill: { patternType: 'solid', fgColor: { rgb: fillRgb } },
    alignment: { horizontal: horiz, vertical: 'center' },
    border: TOTAL_BORDER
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
  if (!dStr) return '';
  const s = String(dStr).trim();
  const parts = s.split(/[-/]/);
  if (parts.length === 3) {
    if (parts[0].length === 4) {
      return `${parts[0]}${parts[1].padStart(2, '0')}${parts[2].padStart(2, '0')}`;
    } else if (parts[2].length === 4) {
      return `${parts[2]}${parts[1].padStart(2, '0')}${parts[0].padStart(2, '0')}`;
    }
  }
  const clean = s.replace(/[^0-9]/g, '');
  return clean.length === 8 ? clean : s;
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

function applyColumnWidths(ws, padding = 4) {
  if (!ws || !ws['!ref']) return;
  const range = xlsx.utils.decode_range(ws['!ref']);
  const colWidths = [];

  for (let C = range.s.c; C <= range.e.c; ++C) {
    let maxLen = 13;
    for (let R = range.s.r; R <= range.e.r; ++R) {
      // Skip merged top banners and section titles
      if (R <= 2) continue;
      const cellAddress = xlsx.utils.encode_cell({ r: R, c: C });
      const cell = ws[cellAddress];
      if (!cell || cell.v == null) continue;

      let valStr = '';
      if (typeof cell.v === 'number') {
        if (cell.z === FMT_PERCENT) {
          valStr = '100.0%';
        } else if (cell.z === FMT_INTEGER) {
          valStr = Math.abs(cell.v).toLocaleString('id-ID');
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
 * Extracts and dynamically computes weekly, monthly, and yearly breakdowns.
 */
function extractPeriodicData(recapData) {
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
      let y = '2026', m = '01', day = '01';
      if (sDate.length === 8) {
        y = sDate.substring(0, 4);
        m = sDate.substring(4, 6);
        day = sDate.substring(6, 8);
      }
      const mName = MONTH_SHORT_ID[m] || m;
      const dayNum = parseInt(day, 10) || 1;
      const weekNum = Math.min(Math.ceil(dayNum / 7), 5);

      const accumulate = (map, sortKey, label) => {
        if (!map[sortKey]) {
          map[sortKey] = {
            sortKey,
            period: label,
            days: 0,
            totalStruk: 0,
            penjBersihPOS: 0,
            totalPenjualan: 0,
            tunai: 0,
            emoneyQris: 0,
            edc: 0,
            kreditAnggota: 0,
            voucher: 0
          };
        }
        map[sortKey].days += 1;
        map[sortKey].totalStruk += d.totalStruk || 0;
        map[sortKey].penjBersihPOS += d.penjBersihPOS || 0;
        map[sortKey].totalPenjualan += d.totalPembayaran != null ? d.totalPembayaran : (d.totalPembayaranMasuk || 0);
        map[sortKey].tunai += d.tunai || 0;
        map[sortKey].emoneyQris += d.emoneyQris || 0;
        map[sortKey].edc += (d.debitCard || 0) + (d.creditCard || 0);
        map[sortKey].kreditAnggota += d.kreditAnggota || 0;
        map[sortKey].voucher += d.voucher || 0;
      };

      accumulate(weeklyMap, `${y}-${m}-W${weekNum}`, `Minggu ${weekNum} (${mName} ${y})`);
      accumulate(monthlyMap, `${y}-${m}`, `${mName} ${y}`);
      accumulate(yearlyMap, y, `Tahun ${y}`);
    }

    if (weekly.length === 0) weekly = Object.values(weeklyMap).sort((a, b) => a.sortKey.localeCompare(b.sortKey));
    if (monthly.length === 0) monthly = Object.values(monthlyMap).sort((a, b) => a.sortKey.localeCompare(b.sortKey));
    if (yearly.length === 0) yearly = Object.values(yearlyMap).sort((a, b) => a.sortKey.localeCompare(b.sortKey));
  }

  const normalizeRow = (item) => {
    const sales = item.totalPenjualan != null ? item.totalPenjualan : (item.totalSales || 0);
    const voucher = item.voucher != null ? item.voucher : 0;
    const denom = (sales + voucher) > 0 ? (sales + voucher) : (sales > 0 ? sales : 0);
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

    return {
      period: item.period || item.minggu || item.bulan || 'Periode 1',
      days: item.days || 0,
      totalStruk: item.totalStruk || 0,
      penjBersihPOS: item.penjBersihPOS != null ? item.penjBersihPOS : sales,
      totalPenjualan: sales,
      voucher,
      tunaiPct: parsePct(item.tunaiPct, item.tunai),
      emoneyPct: parsePct(item.emoneyPct, item.emoneyQris),
      edcPct: parsePct(item.edcPct, item.edc),
      kreditPct: parsePct(item.kreditPct, item.kreditAnggota),
      voucherPct: parsePct(item.voucherPct, item.voucher)
    };
  };

  return {
    weekly: weekly.map(normalizeRow),
    monthly: monthly.map(normalizeRow),
    yearly: yearly.map(normalizeRow)
  };
}

/**
 * Multi-Sheet Styled Excel Exporter for POS Reconciliation Reports
 * Generates a professionally styled .xlsx workbook with 4 worksheets:
 * 1. Rekap Harian
 * 2. Rincian Per Shift
 * 3. Rekap Mingguan & Bulanan (Mingguan, Bulanan & Tahunan)
 * 4. Audit Kredit & Kartu EDC (Kredit Anggota, Kartu EDC & Voucher Toko)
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

  const wb = xlsx.utils.book_new();
  wb.Props = {
    Title: 'Laporan Rekapitulasi POS & Rekonsiliasi Kas',
    Subject: 'OMI POS Reconciliation Report',
    Author: 'Titan Eksekutif Mart / OMI POS',
    Company: 'Titan Eksekutif Mart',
    CreatedDate: new Date()
  };

  const timestamp = getReportTimestamp();
  const periodText = getPeriodString(recapData);
  const storeName = recapData.storeName || 'TITAN EKSEKUTIF MART (OMI POS)';

  // ====================================================
  // SHEET 1: Rekap Harian (15 cols: A..O)
  // ====================================================
  const s1Cols = 15;
  const s1Headers = [
    'Tanggal',
    'Shift',
    'Total Struk',
    'Penj. Bersih POS (Div 1-4)',
    'Penj. Pulsa',
    'Total Diskon',
    'Tunai Bersih',
    'E-Money & QRIS',
    'Debit Card (DC)',
    'Credit Card (CC)',
    'Kredit Anggota',
    'Voucher Toko',
    'Total Uang Masuk',
    'Total Variance (Semua Shift)',
    'Status Audit'
  ];

  const s1Aoa = [
    [`${storeName} — SISTEM REKONSILIASI KAS POS`],
    ['LAPORAN REKAPITULASI PENJUALAN HARIAN'],
    [`Periode: ${periodText}  |  Dicetak: ${timestamp}  |  Mode: 100% Offline Read-Only`],
    [],
    s1Headers
  ];

  const hasDaily = Array.isArray(recapData.daily) && recapData.daily.length > 0;
  const s1StartRow = 5; // 0-indexed -> Excel row 6
  const s1Sums = new Array(s1Cols).fill(0);

  if (hasDaily) {
    for (const d of recapData.daily) {
      const shiftCount = d.shiftCount != null ? d.shiftCount : 2;
      const struk = d.totalStruk != null ? d.totalStruk : 0;
      const bersih = d.penjBersihPOS != null ? d.penjBersihPOS : 0;
      const pulsa = d.penjPulsa != null ? d.penjPulsa : 0;
      const diskon = d.totalDiskon != null ? d.totalDiskon : 0;
      const tunai = d.tunai != null ? d.tunai : 0;
      const emoney = d.emoneyQris != null ? d.emoneyQris : 0;
      const dc = d.debitCard != null ? d.debitCard : 0;
      const cc = d.creditCard != null ? d.creditCard : 0;
      const kredit = d.kreditAnggota != null ? d.kreditAnggota : 0;
      const voucher = d.voucher != null ? d.voucher : 0;
      const bayar = d.totalPembayaran != null ? d.totalPembayaran : (d.totalPembayaranMasuk != null ? d.totalPembayaranMasuk : 0);
      const variance = d.totalVariance != null ? d.totalVariance : 0;
      const auditSt = d.auditStatus || 'VERIFIED';

      const row = [d.tanggal || '', shiftCount, struk, bersih, pulsa, diskon, tunai, emoney, dc, cc, kredit, voucher, bayar, variance, auditSt];
      for (let c = 1; c <= 13; c++) s1Sums[c] += row[c];
      s1Aoa.push(row);
    }
  } else {
    s1Aoa.push(['Belum ada data', 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, '-']);
  }

  const s1EndRow = s1StartRow + (hasDaily ? recapData.daily.length : 1);
  s1Aoa.push([
    'GRAND TOTAL',
    s1Sums[1], s1Sums[2], s1Sums[3], s1Sums[4], s1Sums[5], s1Sums[6],
    s1Sums[7], s1Sums[8], s1Sums[9], s1Sums[10], s1Sums[11], s1Sums[12], s1Sums[13],
    hasDaily ? '100%' : '-'
  ]);
  s1Aoa.push([]);
  s1Aoa.push(['* Catatan: Voucher Toko dipisahkan dari Total Uang Masuk (kas/transfer riil) namun termasuk dalam Penj. Bersih POS sesuai SLIP PENJUALAN resmi OMI.']);

  const wsDaily = xlsx.utils.aoa_to_sheet(s1Aoa);
  styleBannerRows(wsDaily, s1Cols);
  for (let c = 0; c < s1Cols; c++) {
    const hAlign = (c === 0 || c === 1 || c === 2 || c === 14) ? 'center' : 'right';
    setCellStyle(wsDaily, 4, c, makeHeaderStyle('1E3A8A', hAlign));
  }

  for (let r = s1StartRow; r < s1EndRow; r++) {
    const zebra = (r - s1StartRow) % 2 === 1;
    const rowArr = s1Aoa[r];
    for (let c = 0; c < s1Cols; c++) {
      const addr = xlsx.utils.encode_cell({ r, c });
      const cell = wsDaily[addr];
      const val = rowArr[c];
      let st;
      if (c === 0) {
        st = makeDataStyle({ zebra, horiz: 'center', bold: true });
      } else if (c === 1 || c === 2) {
        if (cell) cell.z = FMT_INTEGER;
        st = makeDataStyle({ zebra, horiz: 'center', bold: c === 1 && val > 2, colorRgb: (c === 1 && val > 2) ? '1D4ED8' : '101828' });
      } else if (c === 14) {
        const isVer = val === 'VERIFIED';
        const isDisc = val === 'DISCREPANCY';
        st = makeDataStyle({
          horiz: 'center',
          bold: true,
          colorRgb: isVer ? '15803D' : isDisc ? 'B91C1C' : '0369A1',
          fillRgb: isVer ? 'DCFCE7' : isDisc ? 'FEE2E2' : 'E0F2FE'
        });
      } else {
        if (cell) cell.z = FMT_CURRENCY;
        let colorRgb = '101828';
        let fillRgb = null;
        let bold = c === 3 || c === 12;
        if (c === 5 && val > 0) colorRgb = 'BE123C';
        if (c === 11 && val > 0) { colorRgb = '6D28D9'; bold = true; }
        if (c === 13) {
          bold = true;
          if (val < 0) { colorRgb = 'B91C1C'; fillRgb = 'FEE2E2'; }
          else if (val > 0) colorRgb = '0369A1';
          else colorRgb = '15803D';
        }
        st = makeDataStyle({ zebra, horiz: 'right', bold, colorRgb, fillRgb });
      }
      setCellStyle(wsDaily, r, c, st);
    }
  }

  // Grand Total row formulas & styling
  const s1GrandIdx = s1EndRow;
  const s1GrandExcel = s1GrandIdx + 1;
  const s1FirstExcel = s1StartRow + 1;
  const s1LastExcel = s1EndRow;

  for (let c = 0; c < s1Cols; c++) {
    const colLetter = xlsx.utils.encode_col(c);
    const addr = `${colLetter}${s1GrandExcel}`;
    if (hasDaily && c >= 1 && c <= 13) {
      wsDaily[addr] = {
        t: 'n',
        f: `SUM(${colLetter}${s1FirstExcel}:${colLetter}${s1LastExcel})`,
        v: s1Sums[c],
        z: (c === 1 || c === 2) ? FMT_INTEGER : FMT_CURRENCY
      };
    } else if (c >= 1 && c <= 13 && wsDaily[addr]) {
      wsDaily[addr].z = (c === 1 || c === 2) ? FMT_INTEGER : FMT_CURRENCY;
    }
    const hAlign = (c === 0 || c === 1 || c === 2 || c === 14) ? 'center' : 'right';
    let colorRgb = '0F172A';
    if (c === 0) colorRgb = '1E3A8A';
    if (c === 5) colorRgb = 'BE123C';
    if (c === 11) colorRgb = '6D28D9';
    if (c === 13) colorRgb = s1Sums[13] < 0 ? 'B91C1C' : s1Sums[13] > 0 ? '0369A1' : '15803D';
    setCellStyle(wsDaily, s1GrandIdx, c, makeTotalStyle({ horiz: hAlign, colorRgb }));
  }
  setCellStyle(wsDaily, s1GrandIdx + 2, 0, STYLES.noteRow);

  wsDaily['!merges'] = [
    { s: { r: 0, c: 0 }, e: { r: 0, c: s1Cols - 1 } },
    { s: { r: 1, c: 0 }, e: { r: 1, c: s1Cols - 1 } },
    { s: { r: 2, c: 0 }, e: { r: 2, c: s1Cols - 1 } },
    { s: { r: s1GrandIdx + 2, c: 0 }, e: { r: s1GrandIdx + 2, c: s1Cols - 1 } }
  ];
  const s1RowHeights = [{ hpt: 28 }, { hpt: 22 }, { hpt: 18 }, { hpt: 8 }, { hpt: 28 }];
  for (let r = s1StartRow; r < s1EndRow; r++) s1RowHeights.push({ hpt: 20 });
  s1RowHeights.push({ hpt: 24 });
  wsDaily['!rows'] = s1RowHeights;
  wsDaily['!views'] = [{ showGridLines: true, state: 'frozen', ySplit: 5, activePane: 'bottomLeft' }];
  applyColumnWidths(wsDaily);
  xlsx.utils.book_append_sheet(wb, wsDaily, 'Rekap Harian');

  // ====================================================
  // SHEET 2: Rincian Per Shift (18 cols: A..R)
  // ====================================================
  const s2Cols = 18;
  const s2Headers = [
    'Tanggal', 'Shift', 'ID Kasir', 'Nama Kasir', 'Status Shift', 'Status Audit',
    'Cash Awal', 'Tunai Sistem', 'Kas Aktual', 'Variance Kas', 'Total Struk',
    'E-Money & QRIS', 'Credit Card (CC)', 'Debit Card (DC)', 'Kredit Anggota',
    'Voucher Toko', 'Total Diskon', 'Penj. Bersih POS'
  ];

  const s2Aoa = [
    [`${storeName} — SISTEM REKONSILIASI KAS POS`],
    ['LAPORAN RINCIAN TRANSAKSI PER SHIFT KASIR'],
    [`Periode: ${periodText}  |  Dicetak: ${timestamp}`],
    [],
    s2Headers
  ];

  const hasShifts = Array.isArray(recapData.shifts) && recapData.shifts.length > 0;
  const s2StartRow = 5;
  const s2Sums = new Array(s2Cols).fill(0);

  if (hasShifts) {
    for (const s of recapData.shifts) {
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
        s.penjualanBersihPOS != null ? s.penjualanBersihPOS : 0
      ];
      for (let c = 6; c < s2Cols; c++) s2Sums[c] += row[c];
      s2Aoa.push(row);
    }
    s2Aoa.push([
      'TOTAL PERIODE', '', '', '', '', '',
      s2Sums[6], s2Sums[7], s2Sums[8], s2Sums[9], s2Sums[10],
      s2Sums[11], s2Sums[12], s2Sums[13], s2Sums[14], s2Sums[15], s2Sums[16], s2Sums[17]
    ]);
  } else {
    s2Aoa.push(['Belum ada data', '-', '-', '-', '-', '-', 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]);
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
      if (c >= 6) {
        const colLetter = xlsx.utils.encode_col(c);
        const addr = `${colLetter}${s2GrandExcel}`;
        wsShifts[addr] = {
          t: 'n',
          f: `SUM(${colLetter}${s2FirstExcel}:${colLetter}${s2LastExcel})`,
          v: s2Sums[c],
          z: c === 10 ? FMT_INTEGER : FMT_CURRENCY
        };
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
  // SHEET 3: Rekap Mingguan & Bulanan (incl. Tahunan! 11 cols: A..K)
  // ====================================================
  const s3Cols = 11;
  const periodicData = extractPeriodicData(recapData);
  const s3Headers = [
    'Tipe Periode', 'Periode', 'Hari Aktif', 'Total Struk', 'Penj. Bersih POS',
    'Total Uang Masuk', 'Voucher Toko', 'Tunai (%)', 'E-Money (%)', 'Kartu EDC (%)', 'Kredit (%)'
  ];

  const s3Aoa = [
    [`${storeName} — SISTEM REKONSILIASI KAS POS`],
    ['REKAPITULASI PENJUALAN BERKALA (MINGGUAN, BULANAN & TAHUNAN)'],
    [`Periode: ${periodText}  |  Dicetak: ${timestamp}`],
    []
  ];

  const s3MetaRows = []; // track title/header/data/total rows for clean styling
  const appendPeriodicTable = (sectionTitle, typeLabel, totalLabel, rows, sectionStyle, headerBg) => {
    const titleIdx = s3Aoa.length;
    s3Aoa.push([sectionTitle]);
    const headerIdx = s3Aoa.length;
    s3Aoa.push(s3Headers);
    const dataStart = s3Aoa.length;

    let sumDays = 0, sumStruk = 0, sumBersih = 0, sumSales = 0, sumVcr = 0;
    if (rows.length > 0) {
      for (const r of rows) {
        sumDays += r.days || 0;
        sumStruk += r.totalStruk || 0;
        sumBersih += r.penjBersihPOS || 0;
        sumSales += r.totalPenjualan || 0;
        sumVcr += r.voucher || 0;
        s3Aoa.push([
          typeLabel, r.period, r.days || 0, r.totalStruk || 0,
          r.penjBersihPOS || 0, r.totalPenjualan || 0, r.voucher || 0,
          r.tunaiPct, r.emoneyPct, r.edcPct, r.kreditPct
        ]);
      }
      const dataEnd = s3Aoa.length;
      const denom = rows.reduce((acc, r) => acc + (r.totalPenjualan + r.voucher), 0);
      const wAvg = (field) => denom > 0 ? rows.reduce((acc, r) => acc + r[field] * (r.totalPenjualan + r.voucher), 0) / denom : 0;
      const totalIdx = s3Aoa.length;
      s3Aoa.push([
        totalLabel, `Semua ${typeLabel}`, sumDays, sumStruk, sumBersih, sumSales, sumVcr,
        wAvg('tunaiPct'), wAvg('emoneyPct'), wAvg('edcPct'), wAvg('kreditPct')
      ]);
      s3MetaRows.push({ titleIdx, headerIdx, dataStart, dataEnd, totalIdx, sectionStyle, headerBg });
    } else {
      s3Aoa.push([typeLabel, 'Belum ada data', 0, 0, 0, 0, 0, 0, 0, 0, 0]);
      s3MetaRows.push({ titleIdx, headerIdx, dataStart, dataEnd: dataStart + 1, totalIdx: -1, sectionStyle, headerBg });
    }
    s3Aoa.push([]);
  };

  appendPeriodicTable('TABEL 1: REKAPITULASI PENJUALAN MINGGUAN', 'Mingguan', 'TOTAL MINGGUAN', periodicData.weekly, STYLES.sectionBlue, '1E3A8A');
  appendPeriodicTable('TABEL 2: REKAPITULASI PENJUALAN BULANAN', 'Bulanan', 'TOTAL BULANAN', periodicData.monthly, STYLES.sectionTeal, '0F766E');
  appendPeriodicTable('TABEL 3: REKAPITULASI PENJUALAN TAHUNAN', 'Tahunan', 'TOTAL TAHUNAN', periodicData.yearly, STYLES.sectionViolet, '5B21B6');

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
          else if (c >= 4 && c <= 6) cell.z = FMT_CURRENCY;
          else if (c >= 7) cell.z = FMT_PERCENT;
        }
        const hAlign = c <= 1 ? 'left' : (c <= 3 ? 'center' : 'right');
        const bold = c === 1 || c === 4;
        const colorRgb = (c === 6 && cell && cell.v > 0) ? '6D28D9' : '101828';
        setCellStyle(wsPeriodic, r, c, makeDataStyle({ zebra, horiz: hAlign, bold, colorRgb }));
      }
    }
    if (meta.totalIdx >= 0) {
      for (let c = 0; c < s3Cols; c++) {
        const cell = wsPeriodic[xlsx.utils.encode_cell({ r: meta.totalIdx, c })];
        if (cell && typeof cell.v === 'number') {
          if (c === 2 || c === 3) cell.z = FMT_INTEGER;
          else if (c >= 4 && c <= 6) cell.z = FMT_CURRENCY;
          else if (c >= 7) cell.z = FMT_PERCENT;
        }
        const hAlign = c <= 1 ? 'left' : (c <= 3 ? 'center' : 'right');
        setCellStyle(wsPeriodic, meta.totalIdx, c, makeTotalStyle({ horiz: hAlign }));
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
  xlsx.utils.book_append_sheet(wb, wsPeriodic, 'Rekap Mingguan & Bulanan');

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
