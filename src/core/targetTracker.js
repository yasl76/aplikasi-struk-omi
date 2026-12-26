'use strict';

/**
 * src/core/targetTracker.js
 * Central engine for:
 * 1. Daily Net Sales Target (default Rp 4.725.000/day) & Dynamic Monthly Target (target × days in month)
 * 2. SPD (Sales Per Day) performance evaluation (surplus/deficit vs daily target, pace, & monthly target)
 * 3. Indonesian calendar week grouping (Senin–Minggu) for Monthly OMI Sales Sheets & Periodic Recaps
 * 4. Shift 1 / Shift 2 (with Shift 3+ merged into Shift 2) Option A tender mapping:
 *    CASH = Tunai Bersih, QRIS = E-Money/QRIS, DEBIT = Debit Card (DC), KREDIT = Credit Card (CC)
 */

const DEFAULT_DAILY_TARGET = 4725000;

const MONTH_SHEET_SHORT = [
  'JAN', 'FEB', 'MAR', 'APR', 'MEI', 'JUN',
  'JUL', 'AGU', 'SEP', 'OKT', 'NOV', 'DES'
];

const MONTH_SHORT_ID = [
  'Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun',
  'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'
];

const MONTH_TITLE_ID = [
  'JANUARI', 'FEBRUARI', 'MARET', 'APRIL', 'MEI', 'JUNI',
  'JULI', 'AGUSTUS', 'SEPTEMBER', 'OKTOBER', 'NOVEMBER', 'DESEMBER'
];

const DAY_NAMES_ID = [
  'MINGGU', 'SENIN', 'SELASA', 'RABU', 'KAMIS', "JUM'AT", 'SABTU'
];

/**
 * Normalize any date string (YYYY-MM-DD, DD-MM-YYYY, DD/MM/YYYY, YYYYMMDD) to YYYYMMDD.
 * @param {string} dStr
 * @returns {string}
 */
function toStandardDateKey(dStr) {
  if (!dStr) return '';
  const s = String(dStr).trim();
  const parts = s.split(/[-/]/);
  if (parts.length === 3) {
    if (parts[0].length === 4) {
      return `${parts[0]}${parts[1].padStart(2, '0')}${parts[2].padStart(2, '0')}`;
    }
    if (parts[2].length === 4) {
      return `${parts[2]}${parts[1].padStart(2, '0')}${parts[0].padStart(2, '0')}`;
    }
  }
  const clean = s.replace(/[^0-9]/g, '');
  return clean.length === 8 ? clean : '';
}

/**
 * Validates and normalizes daily net sales target to a positive integer.
 * Falls back to DEFAULT_DAILY_TARGET (4.725.000) when unset or invalid.
 * @param {number|string|null|undefined} val
 * @returns {number}
 */
function normalizeDailyTarget(val) {
  if (val === null || val === undefined || val === '') return DEFAULT_DAILY_TARGET;
  const num = Number(val);
  if (!Number.isFinite(num) || num <= 0) return DEFAULT_DAILY_TARGET;
  return Math.round(num);
}

/**
 * Returns total calendar days in a given year & 1-indexed month (28, 29, 30, or 31).
 * @param {number} year
 * @param {number} month1To12
 * @returns {number}
 */
function getDaysInMonth(year, month1To12) {
  const y = Number(year);
  const m = Number(month1To12);
  if (!Number.isInteger(y) || !Number.isInteger(m) || m < 1 || m > 12) return 30;
  return new Date(y, m, 0).getDate();
}

/**
 * Computes Monthly Target = dailyTarget × total calendar days in that month.
 * @param {number} year
 * @param {number} month1To12
 * @param {number} [dailyTarget=DEFAULT_DAILY_TARGET]
 * @returns {number}
 */
function getMonthlyTarget(year, month1To12, dailyTarget = DEFAULT_DAILY_TARGET) {
  return normalizeDailyTarget(dailyTarget) * getDaysInMonth(year, month1To12);
}

/**
 * Formats Excel sheet tab name for a month, e.g. 'JUL-26', 'NOV-26'.
 * @param {number} year
 * @param {number} month1To12
 * @returns {string}
 */
function formatMonthSheetName(year, month1To12) {
  const mIdx = Math.max(0, Math.min(11, (Number(month1To12) || 1) - 1));
  const yy = String(year).slice(-2);
  return `${MONTH_SHEET_SHORT[mIdx]}-${yy}`;
}

/**
 * Formats short human label for a month, e.g. 'Jul 2026'.
 * @param {number} year
 * @param {number} month1To12
 * @returns {string}
 */
function formatMonthLabel(year, month1To12) {
  const mIdx = Math.max(0, Math.min(11, (Number(month1To12) || 1) - 1));
  return `${MONTH_SHORT_ID[mIdx]} ${year}`;
}

/**
 * Formats full uppercase Indonesian month title, e.g. 'JULI 2026'.
 * @param {number} year
 * @param {number} month1To12
 * @returns {string}
 */
function formatMonthTitle(year, month1To12) {
  const mIdx = Math.max(0, Math.min(11, (Number(month1To12) || 1) - 1));
  return `${MONTH_TITLE_ID[mIdx]} ${year}`;
}

/**
 * Builds complete calendar weeks (Senin–Minggu) for a given month.
 * Every week ends on Sunday (dow === 0) or on the last day of the month.
 *
 * @param {number} year
 * @param {number} month1To12
 * @returns {Array<{ weekNo: number, startDay: number, endDay: number, days: Array<object> }>}
 */
function getCalendarWeeksInMonth(year, month1To12) {
  const y = Number(year);
  const m = Number(month1To12);
  const daysInMonth = getDaysInMonth(y, m);
  const mm = String(m).padStart(2, '0');
  const weeks = [];
  let bucket = [];

  for (let day = 1; day <= daysInMonth; day++) {
    const dt = new Date(y, m - 1, day);
    const dow = dt.getDay(); // 0=Minggu, 1=Senin, ..., 6=Sabtu
    const dd = String(day).padStart(2, '0');
    bucket.push({
      year: y,
      month: m,
      day,
      dow,
      dayName: DAY_NAMES_ID[dow],
      isSaturday: dow === 6,
      isSunday: dow === 0,
      dateKey: `${y}${mm}${dd}`,
      displayDate: `${dd}/${mm}/${y}`
    });
    if (dow === 0 || day === daysInMonth) {
      weeks.push({
        weekNo: weeks.length + 1,
        startDay: bucket[0].day,
        endDay: bucket[bucket.length - 1].day,
        days: bucket
      });
      bucket = [];
    }
  }
  return weeks;
}

/**
 * Resolves the Senin–Minggu calendar week number within the month for any date string.
 * Synchronizes periodic weekly aggregations with Monthly OMI Sales Sheet weekly blocks.
 *
 * @param {string} dateStr
 * @returns {{ year: number, month: number, day: number, weekNo: number, monthKey: string, sortKey: string, label: string, shortLabel: string }}
 */
function getCalendarWeekInMonth(dateStr) {
  const std = toStandardDateKey(dateStr);
  const y = std.length === 8 ? parseInt(std.substring(0, 4), 10) : 2026;
  const m = std.length === 8 ? parseInt(std.substring(4, 6), 10) : 1;
  const day = std.length === 8 ? parseInt(std.substring(6, 8), 10) : 1;

  const firstDow = new Date(y, m - 1, 1).getDay(); // 0=Sun..6=Sat
  const mondayOffset = (firstDow + 6) % 7; // Mon=0..Sun=6
  const weekNo = Math.floor((day - 1 + mondayOffset) / 7) + 1;

  const mm = String(m).padStart(2, '0');
  const mShort = MONTH_SHORT_ID[Math.max(0, Math.min(11, m - 1))] || mm;
  return {
    year: y,
    month: m,
    day,
    weekNo,
    monthKey: `${y}-${mm}`,
    sortKey: `${y}-${mm}-W${weekNo}`,
    label: `Minggu ${weekNo} (${mShort} ${y})`,
    shortLabel: `M${weekNo} ${mShort}`
  };
}

/**
 * Evaluates a single day's net sales against the daily target.
 *
 * @param {number|null|undefined} netSales
 * @param {number} [dailyTarget=DEFAULT_DAILY_TARGET]
 * @param {boolean} [hasData=true]
 * @returns {{ actual: number, target: number, diff: number, pct: number, reached: boolean, status: string }}
 */
function evaluateDailyTarget(netSales, dailyTarget = DEFAULT_DAILY_TARGET, hasData = true) {
  const target = normalizeDailyTarget(dailyTarget);
  if (!hasData || netSales === null || netSales === undefined || Number.isNaN(Number(netSales))) {
    return {
      actual: 0,
      target,
      diff: 0,
      pct: 0,
      reached: false,
      status: 'NO_DATA'
    };
  }
  const actual = Number(netSales) || 0;
  const diff = actual - target;
  const pct = target > 0 ? Math.round((actual / target) * 1000) / 10 : 0;
  const reached = actual >= target;
  const status = diff > 0 ? 'SURPLUS' : (diff === 0 ? 'ON_TARGET' : 'DEFICIT');
  return { actual, target, diff, pct, reached, status };
}

function emptyTenderBucket() {
  return { cash: 0, qris: 0, debit: 0, kredit: 0, total: 0, hasShift: false };
}

function addToTenderBucket(bucket, cash, qris, debit, kredit) {
  bucket.cash += Number(cash) || 0;
  bucket.qris += Number(qris) || 0;
  bucket.debit += Number(debit) || 0;
  bucket.kredit += Number(kredit) || 0;
  bucket.total = bucket.cash + bucket.qris + bucket.debit + bucket.kredit;
  bucket.hasShift = true;
}

/**
 * Builds monthly OMI sales sheet models from recapData ({ daily, shifts, ... }).
 * Rules:
 * - 1 model per YYYY-MM present in recapData (sorted chronologically)
 * - Full calendar month grouped Monday–Sunday
 * - Option A mapping: CASH = tunai, QRIS = emoneyQris, DEBIT = debitCard, KREDIT = creditCard (CC only)
 * - Shift 3+ automatically merged into Shift 2
 * - Weekly & Monthly averages divide strictly by active days (> 0) for accurate weekly/mid-month recaps
 * - Monthly target = dailyTarget × calendar days in month (28/29/30/31)
 *
 * @param {object} recapData
 * @param {number} [dailyTarget]
 * @returns {Array<object>}
 */
function buildMonthlySalesModel(recapData, dailyTarget) {
  const target = normalizeDailyTarget(dailyTarget != null ? dailyTarget : recapData?.dailyTarget);
  const dailyRows = Array.isArray(recapData?.daily) ? recapData.daily : [];
  const shiftRows = Array.isArray(recapData?.shifts) ? recapData.shifts : [];

  const dayMap = new Map(); // dateKey -> aggregated day info
  const monthKeysSet = new Set();

  const ensureDay = (dateKey, fallbackTanggal) => {
    if (!dayMap.has(dateKey)) {
      dayMap.set(dateKey, {
        dateKey,
        tanggal: fallbackTanggal || '',
        shift1: emptyTenderBucket(),
        shift2: emptyTenderBucket(),
        shiftCount: 0,
        mergedExtraShifts: 0,
        hasShiftRows: false,
        penjBersihPOS: 0,
        totalPembayaran: 0,
        kreditAnggota: 0,
        voucher: 0,
        totalStruk: 0,
        totalDiskon: 0,
        totalVariance: 0,
        hasData: true
      });
    }
    monthKeysSet.add(`${dateKey.substring(0, 4)}-${dateKey.substring(4, 6)}`);
    return dayMap.get(dateKey);
  };

  // 1. Index daily summaries first (authoritative daily Penj. Bersih POS, Kredit Anggota, Voucher, etc.)
  for (const d of dailyRows) {
    const dk = toStandardDateKey(d.dateKey || d.tanggal);
    if (dk.length !== 8) continue;
    const entry = ensureDay(dk, d.tanggal);
    entry.dailyRow = d;
    entry.penjBersihPOS = Number(d.penjBersihPOS) || 0;
    entry.totalPembayaran = Number(d.totalPembayaran != null ? d.totalPembayaran : d.totalPembayaranMasuk) || 0;
    entry.kreditAnggota = Number(d.kreditAnggota) || 0;
    entry.voucher = Number(d.voucher) || 0;
    entry.totalStruk = Number(d.totalStruk) || 0;
    entry.totalDiskon = Number(d.totalDiskon) || 0;
    entry.totalVariance = Number(d.totalVariance) || 0;
    entry.shiftCount = Number(d.shiftCount) || entry.shiftCount;
  }

  // 2. Map per-shift rows into Shift 1 (shift === 1) and Shift 2 (shift >= 2, merging Shift 3+)
  for (const s of shiftRows) {
    const dk = toStandardDateKey(s.dateKey || s.tanggal);
    if (dk.length !== 8) continue;
    const entry = ensureDay(dk, s.tanggal);
    entry.hasShiftRows = true;

    const shiftNo = parseInt(s.shift, 10);
    const targetBucket = (!Number.isNaN(shiftNo) && shiftNo >= 2) ? entry.shift2 : entry.shift1;
    addToTenderBucket(targetBucket, s.tunai, s.emoneyQris, s.debitCard, s.creditCard);

    if (!Number.isNaN(shiftNo) && shiftNo >= 3) {
      entry.mergedExtraShifts += 1;
    }

    if (!entry.dailyRow) {
      entry.shiftCount += 1;
      entry.penjBersihPOS += Number(s.penjualanBersihPOS) || 0;
      entry.kreditAnggota += Number(s.kreditAnggota) || 0;
      entry.voucher += Number(s.voucher) || 0;
      entry.totalStruk += Number(s.totalStruk) || 0;
      entry.totalDiskon += Number(s.totalDiskon) || 0;
      entry.totalVariance += Number(s.variance) || 0;
    }
  }

  // 3. Fallback when synthetic daily data has no shifts array: place daily tenders into Shift 1
  for (const entry of dayMap.values()) {
    if (!entry.hasShiftRows && entry.dailyRow) {
      const d = entry.dailyRow;
      addToTenderBucket(entry.shift1, d.tunai, d.emoneyQris, d.debitCard, d.creditCard);
    }
    entry.totalSales = entry.shift1.total + entry.shift2.total;
    if (entry.penjBersihPOS === 0 && entry.totalSales > 0 && !entry.dailyRow) {
      entry.penjBersihPOS = entry.totalSales;
    }
  }

  const sortedMonthKeys = Array.from(monthKeysSet).sort();
  const models = [];

  for (const monthKey of sortedMonthKeys) {
    const [yStr, mStr] = monthKey.split('-');
    const year = parseInt(yStr, 10);
    const month = parseInt(mStr, 10);
    const daysInMonth = getDaysInMonth(year, month);
    const monthlyTarget = target * daysInMonth;
    const calWeeks = getCalendarWeeksInMonth(year, month);

    const monthTotals = {
      s1Cash: 0, s1Qris: 0, s1Debit: 0, s1Kredit: 0,
      s2Cash: 0, s2Qris: 0, s2Debit: 0, s2Kredit: 0,
      totalSales: 0,
      penjBersihPOS: 0,
      activeDays: 0,
      activeSalesDays: 0,
      activeNetDays: 0,
      daysReached: 0,
      kreditAnggota: 0,
      voucher: 0,
      totalStruk: 0,
      totalDiskon: 0,
      totalVariance: 0
    };
    const mergedShift3Dates = [];

    const weeks = calWeeks.map(w => {
      const wTotals = {
        s1Cash: 0, s1Qris: 0, s1Debit: 0, s1Kredit: 0,
        s2Cash: 0, s2Qris: 0, s2Debit: 0, s2Kredit: 0,
        totalSales: 0,
        penjBersihPOS: 0,
        targetActive: 0,
        activeDays: 0,
        activeSalesDays: 0,
        activeNetDays: 0,
        daysReached: 0
      };

      const days = w.days.map(calDay => {
        const found = dayMap.get(calDay.dateKey);
        if (!found) {
          return {
            ...calDay,
            hasData: false,
            lpp: null,
            shift1: null,
            shift2: null,
            totalSales: 0,
            penjBersihPOS: 0,
            target: 0,
            targetDiff: 0,
            targetPct: 0,
            targetStatus: 'NO_DATA',
            mergedExtraShifts: 0
          };
        }

        const evalRes = evaluateDailyTarget(found.penjBersihPOS, target, true);
        const s1 = found.shift1;
        const s2 = found.shift2;

        wTotals.s1Cash += s1.cash;
        wTotals.s1Qris += s1.qris;
        wTotals.s1Debit += s1.debit;
        wTotals.s1Kredit += s1.kredit;
        wTotals.s2Cash += s2.cash;
        wTotals.s2Qris += s2.qris;
        wTotals.s2Debit += s2.debit;
        wTotals.s2Kredit += s2.kredit;
        wTotals.totalSales += found.totalSales;
        wTotals.penjBersihPOS += found.penjBersihPOS;
        wTotals.activeDays += 1;
        if (found.totalSales > 0) wTotals.activeSalesDays += 1;
        if (found.penjBersihPOS > 0) {
          wTotals.activeNetDays += 1;
          wTotals.targetActive += target;
          if (evalRes.reached) wTotals.daysReached += 1;
        }

        monthTotals.kreditAnggota += found.kreditAnggota;
        monthTotals.voucher += found.voucher;
        monthTotals.totalStruk += found.totalStruk;
        monthTotals.totalDiskon += found.totalDiskon;
        monthTotals.totalVariance += found.totalVariance;

        if (found.mergedExtraShifts > 0) {
          mergedShift3Dates.push(calDay.displayDate);
        }

        return {
          ...calDay,
          hasData: true,
          lpp: null,
          shift1: { ...s1 },
          shift2: { ...s2 },
          totalSales: found.totalSales,
          penjBersihPOS: found.penjBersihPOS,
          target: found.penjBersihPOS > 0 ? target : 0,
          targetDiff: found.penjBersihPOS > 0 ? evalRes.diff : 0,
          targetPct: found.penjBersihPOS > 0 ? evalRes.pct : 0,
          targetStatus: found.penjBersihPOS > 0 ? evalRes.status : 'NO_DATA',
          mergedExtraShifts: found.mergedExtraShifts
        };
      });

      wTotals.diffActive = wTotals.penjBersihPOS - wTotals.targetActive;
      wTotals.pctActive = wTotals.targetActive > 0
        ? Math.round((wTotals.penjBersihPOS / wTotals.targetActive) * 1000) / 10
        : 0;

      const sDenom = wTotals.activeSalesDays;
      const nDenom = wTotals.activeNetDays;
      const divSales = (v) => (sDenom > 0 ? Math.round(v / sDenom) : 0);
      const avgPenjBersih = nDenom > 0 ? Math.round(wTotals.penjBersihPOS / nDenom) : 0;

      const averages = {
        s1Cash: divSales(wTotals.s1Cash),
        s1Qris: divSales(wTotals.s1Qris),
        s1Debit: divSales(wTotals.s1Debit),
        s1Kredit: divSales(wTotals.s1Kredit),
        s2Cash: divSales(wTotals.s2Cash),
        s2Qris: divSales(wTotals.s2Qris),
        s2Debit: divSales(wTotals.s2Debit),
        s2Kredit: divSales(wTotals.s2Kredit),
        totalSales: divSales(wTotals.totalSales),
        penjBersihPOS: avgPenjBersih,
        target,
        targetDiff: nDenom > 0 ? (avgPenjBersih - target) : 0,
        targetPct: (nDenom > 0 && target > 0) ? Math.round((avgPenjBersih / target) * 1000) / 10 : 0
      };

      monthTotals.s1Cash += wTotals.s1Cash;
      monthTotals.s1Qris += wTotals.s1Qris;
      monthTotals.s1Debit += wTotals.s1Debit;
      monthTotals.s1Kredit += wTotals.s1Kredit;
      monthTotals.s2Cash += wTotals.s2Cash;
      monthTotals.s2Qris += wTotals.s2Qris;
      monthTotals.s2Debit += wTotals.s2Debit;
      monthTotals.s2Kredit += wTotals.s2Kredit;
      monthTotals.totalSales += wTotals.totalSales;
      monthTotals.penjBersihPOS += wTotals.penjBersihPOS;
      monthTotals.activeDays += wTotals.activeDays;
      monthTotals.activeSalesDays += wTotals.activeSalesDays;
      monthTotals.activeNetDays += wTotals.activeNetDays;
      monthTotals.daysReached += wTotals.daysReached;

      return {
        weekNo: w.weekNo,
        startDay: w.startDay,
        endDay: w.endDay,
        days,
        totals: wTotals,
        averages
      };
    });

    const mSalesDenom = monthTotals.activeSalesDays;
    const mNetDenom = monthTotals.activeNetDays;
    const divMonthSales = (v) => (mSalesDenom > 0 ? Math.round(v / mSalesDenom) : 0);
    const spdActual = mNetDenom > 0 ? Math.round(monthTotals.penjBersihPOS / mNetDenom) : 0;

    const monthlyDiff = monthTotals.penjBersihPOS - monthlyTarget;
    const monthlyPct = monthlyTarget > 0 ? Math.round((monthTotals.penjBersihPOS / monthlyTarget) * 1000) / 10 : 0;

    const paceTarget = target * mNetDenom;
    const paceDiff = monthTotals.penjBersihPOS - paceTarget;
    const pacePct = paceTarget > 0 ? Math.round((monthTotals.penjBersihPOS / paceTarget) * 1000) / 10 : 0;

    const remainingDays = Math.max(0, daysInMonth - mNetDenom);
    const remainingTargetGap = Math.max(0, monthlyTarget - monthTotals.penjBersihPOS);
    const requiredSpdRemaining = (remainingDays > 0 && remainingTargetGap > 0)
      ? Math.ceil(remainingTargetGap / remainingDays)
      : 0;

    const averages = {
      s1Cash: divMonthSales(monthTotals.s1Cash),
      s1Qris: divMonthSales(monthTotals.s1Qris),
      s1Debit: divMonthSales(monthTotals.s1Debit),
      s1Kredit: divMonthSales(monthTotals.s1Kredit),
      s2Cash: divMonthSales(monthTotals.s2Cash),
      s2Qris: divMonthSales(monthTotals.s2Qris),
      s2Debit: divMonthSales(monthTotals.s2Debit),
      s2Kredit: divMonthSales(monthTotals.s2Kredit),
      totalSales: divMonthSales(monthTotals.totalSales),
      penjBersihPOS: spdActual,
      target,
      targetDiff: mNetDenom > 0 ? (spdActual - target) : 0,
      targetPct: (mNetDenom > 0 && target > 0) ? Math.round((spdActual / target) * 1000) / 10 : 0
    };

    models.push({
      monthKey,
      year,
      month,
      sheetName: formatMonthSheetName(year, month),
      monthLabel: formatMonthLabel(year, month),
      monthTitle: formatMonthTitle(year, month),
      daysInMonth,
      dailyTarget: target,
      monthlyTarget,
      monthlyDiff,
      monthlyPct,
      paceTarget,
      paceDiff,
      pacePct,
      remainingDays,
      requiredSpdRemaining,
      reachedPct: mNetDenom > 0 ? Math.round((monthTotals.daysReached / mNetDenom) * 1000) / 10 : 0,
      mergedShift3Dates,
      weeks,
      totals: monthTotals,
      averages
    });
  }

  return models;
}

/**
 * Computes period-wide SPD & Target performance metrics from daily recap rows.
 * Used by both main.js IPC responses and app.js UI rendering.
 *
 * @param {Array<object>} dailyRows
 * @param {number} [dailyTarget=DEFAULT_DAILY_TARGET]
 * @returns {object}
 */
function computePeriodTargetPerformance(dailyRows, dailyTarget = DEFAULT_DAILY_TARGET) {
  const target = normalizeDailyTarget(dailyTarget);
  const rows = Array.isArray(dailyRows) ? dailyRows : [];

  let activeDays = 0;
  let daysReached = 0;
  let totalNetSales = 0;
  let bestDay = null;
  let worstDay = null;
  const monthMap = new Map();

  for (const d of rows) {
    const dk = toStandardDateKey(d.dateKey || d.tanggal);
    const net = Number(d.penjBersihPOS) || 0;
    if (net > 0) {
      activeDays += 1;
      totalNetSales += net;
      if (net >= target) daysReached += 1;
      if (!bestDay || net > bestDay.penjBersihPOS) {
        bestDay = { tanggal: d.tanggal || dk, dateKey: dk, penjBersihPOS: net, diff: net - target };
      }
      if (!worstDay || net < worstDay.penjBersihPOS) {
        worstDay = { tanggal: d.tanggal || dk, dateKey: dk, penjBersihPOS: net, diff: net - target };
      }
    }

    if (dk.length === 8) {
      const y = parseInt(dk.substring(0, 4), 10);
      const m = parseInt(dk.substring(4, 6), 10);
      const mKey = `${dk.substring(0, 4)}-${dk.substring(4, 6)}`;
      if (!monthMap.has(mKey)) {
        const dim = getDaysInMonth(y, m);
        monthMap.set(mKey, {
          monthKey: mKey,
          year: y,
          month: m,
          sheetName: formatMonthSheetName(y, m),
          monthLabel: formatMonthLabel(y, m),
          monthTitle: formatMonthTitle(y, m),
          daysInMonth: dim,
          monthlyTarget: target * dim,
          activeDays: 0,
          daysReached: 0,
          totalNetSales: 0,
          totalStruk: 0
        });
      }
      const mb = monthMap.get(mKey);
      if (net > 0) {
        mb.activeDays += 1;
        mb.totalNetSales += net;
        if (net >= target) mb.daysReached += 1;
      }
      mb.totalStruk += Number(d.totalStruk) || 0;
    }
  }

  const months = Array.from(monthMap.values())
    .sort((a, b) => a.monthKey.localeCompare(b.monthKey))
    .map(mb => {
      const spdActual = mb.activeDays > 0 ? Math.round(mb.totalNetSales / mb.activeDays) : 0;
      const spdDiff = mb.activeDays > 0 ? (spdActual - target) : 0;
      const spdPct = (mb.activeDays > 0 && target > 0) ? Math.round((spdActual / target) * 1000) / 10 : 0;
      const monthlyDiff = mb.totalNetSales - mb.monthlyTarget;
      const monthlyPct = mb.monthlyTarget > 0 ? Math.round((mb.totalNetSales / mb.monthlyTarget) * 1000) / 10 : 0;
      const paceTarget = target * mb.activeDays;
      const paceDiff = mb.totalNetSales - paceTarget;
      const remainingDays = Math.max(0, mb.daysInMonth - mb.activeDays);
      const remainingGap = Math.max(0, mb.monthlyTarget - mb.totalNetSales);
      const requiredSpdRemaining = (remainingDays > 0 && remainingGap > 0)
        ? Math.ceil(remainingGap / remainingDays)
        : 0;
      return {
        ...mb,
        dailyTarget: target,
        spdActual,
        spdDiff,
        spdPct,
        monthlyDiff,
        monthlyPct,
        paceTarget,
        paceDiff,
        remainingDays,
        requiredSpdRemaining,
        reachedPct: mb.activeDays > 0 ? Math.round((mb.daysReached / mb.activeDays) * 1000) / 10 : 0
      };
    });

  const spdActual = activeDays > 0 ? Math.round(totalNetSales / activeDays) : 0;
  const spdDiff = activeDays > 0 ? (spdActual - target) : 0;
  const spdPct = (activeDays > 0 && target > 0) ? Math.round((spdActual / target) * 1000) / 10 : 0;

  const paceTarget = target * activeDays;
  const paceDiff = totalNetSales - paceTarget;
  const pacePct = paceTarget > 0 ? Math.round((totalNetSales / paceTarget) * 1000) / 10 : 0;

  const monthlyCalendarDays = months.reduce((acc, m) => acc + m.daysInMonth, 0);
  const monthlyTargetTotal = months.reduce((acc, m) => acc + m.monthlyTarget, 0);
  const monthlyDiff = totalNetSales - monthlyTargetTotal;
  const monthlyPct = monthlyTargetTotal > 0 ? Math.round((totalNetSales / monthlyTargetTotal) * 1000) / 10 : 0;
  const reachedPct = activeDays > 0 ? Math.round((daysReached / activeDays) * 1000) / 10 : 0;

  return {
    dailyTarget: target,
    activeDays,
    daysReached,
    reachedPct,
    totalNetSales,
    spdActual,
    spdDiff,
    spdPct,
    paceTarget,
    paceDiff,
    pacePct,
    monthlyCount: months.length,
    monthlyCalendarDays,
    monthlyTargetTotal,
    monthlyDiff,
    monthlyPct,
    bestDay,
    worstDay,
    months
  };
}

module.exports = {
  DEFAULT_DAILY_TARGET,
  MONTH_SHEET_SHORT,
  MONTH_SHORT_ID,
  MONTH_TITLE_ID,
  DAY_NAMES_ID,
  toStandardDateKey,
  normalizeDailyTarget,
  getDaysInMonth,
  getMonthlyTarget,
  formatMonthSheetName,
  formatMonthLabel,
  formatMonthTitle,
  getCalendarWeeksInMonth,
  getCalendarWeekInMonth,
  evaluateDailyTarget,
  buildMonthlySalesModel,
  computePeriodTargetPerformance
};
