'use strict';

// ============================================================================
// Pure Utility & Data Transformation Helpers (Exported for CommonJS QA Tests)
// ============================================================================

const GRAND_TOTAL_TAB = 'GRAND_TOTAL';
const DEFAULT_DAILY_TARGET = 4725000;

const MONTH_SHORT_ID = {
  '01': 'Jan', '02': 'Feb', '03': 'Mar', '04': 'Apr',
  '05': 'Mei', '06': 'Jun', '07': 'Jul', '08': 'Agu',
  '09': 'Sep', '10': 'Okt', '11': 'Nov', '12': 'Des'
};

const MONTH_SHEET_SHORT_ARR = [
  'JAN', 'FEB', 'MAR', 'APR', 'MEI', 'JUN',
  'JUL', 'AGU', 'SEP', 'OKT', 'NOV', 'DES'
];

const MONTH_TITLE_ID_ARR = [
  'JANUARI', 'FEBRUARI', 'MARET', 'APRIL', 'MEI', 'JUNI',
  'JULI', 'AGUSTUS', 'SEPTEMBER', 'OKTOBER', 'NOVEMBER', 'DESEMBER'
];

const DAY_NAMES_ID_ARR = [
  'MINGGU', 'SENIN', 'SELASA', 'RABU', 'KAMIS', "JUM'AT", 'SABTU'
];

function normalizeDailyTarget(val) {
  if (val === null || val === undefined || val === '') return DEFAULT_DAILY_TARGET;
  const num = Number(val);
  if (!Number.isFinite(num) || num <= 0) return DEFAULT_DAILY_TARGET;
  return Math.round(num);
}

function getDaysInMonth(year, month1To12) {
  const y = Number(year);
  const m = Number(month1To12);
  if (!Number.isInteger(y) || !Number.isInteger(m) || m < 1 || m > 12) return 30;
  return new Date(y, m, 0).getDate();
}

function getMonthlyTarget(year, month1To12, dailyTarget = DEFAULT_DAILY_TARGET) {
  return normalizeDailyTarget(dailyTarget) * getDaysInMonth(year, month1To12);
}

function formatMonthSheetName(year, month1To12) {
  const mIdx = Math.max(0, Math.min(11, (Number(month1To12) || 1) - 1));
  return `${MONTH_SHEET_SHORT_ARR[mIdx]}-${String(year).slice(-2)}`;
}

function formatMonthLabel(year, month1To12) {
  const mStr = String(Math.max(1, Math.min(12, Number(month1To12) || 1))).padStart(2, '0');
  return `${MONTH_SHORT_ID[mStr] || mStr} ${year}`;
}

function formatMonthTitle(year, month1To12) {
  const mIdx = Math.max(0, Math.min(11, (Number(month1To12) || 1) - 1));
  return `${MONTH_TITLE_ID_ARR[mIdx]} ${year}`;
}

function getCalendarWeeksInMonth(year, month1To12) {
  const y = Number(year);
  const m = Number(month1To12);
  const daysInMonth = getDaysInMonth(y, m);
  const mm = String(m).padStart(2, '0');
  const weeks = [];
  let bucket = [];

  for (let day = 1; day <= daysInMonth; day++) {
    const dt = new Date(y, m - 1, day);
    const dow = dt.getDay();
    const dd = String(day).padStart(2, '0');
    bucket.push({
      year: y,
      month: m,
      day,
      dow,
      dayName: DAY_NAMES_ID_ARR[dow],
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

function getCalendarWeekInMonth(dateStr) {
  const std = toStandardDateKey(dateStr);
  const y = std.length === 8 ? parseInt(std.substring(0, 4), 10) : 2026;
  const m = std.length === 8 ? parseInt(std.substring(4, 6), 10) : 1;
  const day = std.length === 8 ? parseInt(std.substring(6, 8), 10) : 1;
  const firstDow = new Date(y, m - 1, 1).getDay();
  const mondayOffset = (firstDow + 6) % 7;
  const weekNo = Math.floor((day - 1 + mondayOffset) / 7) + 1;
  const mm = String(m).padStart(2, '0');
  const mShort = MONTH_SHORT_ID[mm] || mm;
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

function evaluateDailyTarget(netSales, dailyTarget = DEFAULT_DAILY_TARGET, hasData = true) {
  const target = normalizeDailyTarget(dailyTarget);
  if (!hasData || netSales === null || netSales === undefined || Number.isNaN(Number(netSales))) {
    return { actual: 0, target, diff: 0, pct: 0, reached: false, status: 'NO_DATA' };
  }
  const actual = Number(netSales) || 0;
  const diff = actual - target;
  const pct = target > 0 ? Math.round((actual / target) * 1000) / 10 : 0;
  return {
    actual,
    target,
    diff,
    pct,
    reached: actual >= target,
    status: diff > 0 ? 'SURPLUS' : (diff === 0 ? 'ON_TARGET' : 'DEFICIT')
  };
}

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
      const requiredSpdRemaining = (remainingDays > 0 && remainingGap > 0) ? Math.ceil(remainingGap / remainingDays) : 0;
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

function buildMonthlySalesModel(recapData, dailyTarget) {
  const target = normalizeDailyTarget(dailyTarget != null ? dailyTarget : recapData?.dailyTarget);
  const dailyRows = Array.isArray(recapData?.daily) ? recapData.daily : [];
  const shiftRows = Array.isArray(recapData?.shifts) ? recapData.shifts : [];
  const dayMap = new Map();
  const monthKeysSet = new Set();

  const makeBucket = () => ({ cash: 0, qris: 0, debit: 0, kredit: 0, total: 0, hasShift: false });
  const addBucket = (b, cash, qris, debit, kredit) => {
    b.cash += Number(cash) || 0;
    b.qris += Number(qris) || 0;
    b.debit += Number(debit) || 0;
    b.kredit += Number(kredit) || 0;
    b.total = b.cash + b.qris + b.debit + b.kredit;
    b.hasShift = true;
  };

  const ensureDay = (dk, fallbackTanggal) => {
    if (!dayMap.has(dk)) {
      dayMap.set(dk, {
        dateKey: dk,
        tanggal: fallbackTanggal || '',
        shift1: makeBucket(),
        shift2: makeBucket(),
        shiftCount: 0,
        mergedExtraShifts: 0,
        hasShiftRows: false,
        penjBersihPOS: 0,
        kreditAnggota: 0,
        voucher: 0,
        totalStruk: 0
      });
    }
    monthKeysSet.add(`${dk.substring(0, 4)}-${dk.substring(4, 6)}`);
    return dayMap.get(dk);
  };

  for (const d of dailyRows) {
    const dk = toStandardDateKey(d.dateKey || d.tanggal);
    if (dk.length !== 8) continue;
    const entry = ensureDay(dk, d.tanggal);
    entry.dailyRow = d;
    entry.penjBersihPOS = Number(d.penjBersihPOS) || 0;
    entry.kreditAnggota = Number(d.kreditAnggota) || 0;
    entry.voucher = Number(d.voucher) || 0;
    entry.totalStruk = Number(d.totalStruk) || 0;
    entry.shiftCount = Number(d.shiftCount) || entry.shiftCount;
  }

  for (const s of shiftRows) {
    const dk = toStandardDateKey(s.dateKey || s.tanggal);
    if (dk.length !== 8) continue;
    const entry = ensureDay(dk, s.tanggal);
    entry.hasShiftRows = true;
    const shiftNo = parseInt(s.shift, 10);
    const bucket = (!Number.isNaN(shiftNo) && shiftNo >= 2) ? entry.shift2 : entry.shift1;
    addBucket(bucket, s.tunai, s.emoneyQris, s.debitCard, s.creditCard);
    if (!Number.isNaN(shiftNo) && shiftNo >= 3) entry.mergedExtraShifts += 1;
    if (!entry.dailyRow) {
      entry.penjBersihPOS += Number(s.penjualanBersihPOS) || 0;
      entry.kreditAnggota += Number(s.kreditAnggota) || 0;
      entry.voucher += Number(s.voucher) || 0;
      entry.totalStruk += Number(s.totalStruk) || 0;
    }
  }

  for (const entry of dayMap.values()) {
    if (!entry.hasShiftRows && entry.dailyRow) {
      const d = entry.dailyRow;
      addBucket(entry.shift1, d.tunai, d.emoneyQris, d.debitCard, d.creditCard);
    }
    entry.totalSales = entry.shift1.total + entry.shift2.total;
    if (entry.penjBersihPOS === 0 && entry.totalSales > 0 && !entry.dailyRow) {
      entry.penjBersihPOS = entry.totalSales;
    }
  }

  const models = [];
  for (const monthKey of Array.from(monthKeysSet).sort()) {
    const [yStr, mStr] = monthKey.split('-');
    const year = parseInt(yStr, 10);
    const month = parseInt(mStr, 10);
    const daysInMonth = getDaysInMonth(year, month);
    const monthlyTarget = target * daysInMonth;
    const calWeeks = getCalendarWeeksInMonth(year, month);

    const mTot = {
      s1Cash: 0, s1Qris: 0, s1Debit: 0, s1Kredit: 0,
      s2Cash: 0, s2Qris: 0, s2Debit: 0, s2Kredit: 0,
      totalSales: 0, penjBersihPOS: 0, activeDays: 0, activeSalesDays: 0, activeNetDays: 0,
      daysReached: 0, kreditAnggota: 0, voucher: 0, totalStruk: 0
    };
    const mergedShift3Dates = [];

    const weeks = calWeeks.map(w => {
      const wTot = {
        s1Cash: 0, s1Qris: 0, s1Debit: 0, s1Kredit: 0,
        s2Cash: 0, s2Qris: 0, s2Debit: 0, s2Kredit: 0,
        totalSales: 0, penjBersihPOS: 0, targetActive: 0,
        activeDays: 0, activeSalesDays: 0, activeNetDays: 0, daysReached: 0
      };
      const days = w.days.map(calDay => {
        const found = dayMap.get(calDay.dateKey);
        if (!found) {
          return {
            ...calDay, hasData: false, lpp: null, shift1: null, shift2: null,
            totalSales: 0, penjBersihPOS: 0, target: 0, targetDiff: 0, targetPct: 0, targetStatus: 'NO_DATA', mergedExtraShifts: 0
          };
        }
        const evalRes = evaluateDailyTarget(found.penjBersihPOS, target, true);
        wTot.s1Cash += found.shift1.cash;
        wTot.s1Qris += found.shift1.qris;
        wTot.s1Debit += found.shift1.debit;
        wTot.s1Kredit += found.shift1.kredit;
        wTot.s2Cash += found.shift2.cash;
        wTot.s2Qris += found.shift2.qris;
        wTot.s2Debit += found.shift2.debit;
        wTot.s2Kredit += found.shift2.kredit;
        wTot.totalSales += found.totalSales;
        wTot.penjBersihPOS += found.penjBersihPOS;
        wTot.activeDays += 1;
        if (found.totalSales > 0) wTot.activeSalesDays += 1;
        if (found.penjBersihPOS > 0) {
          wTot.activeNetDays += 1;
          wTot.targetActive += target;
          if (evalRes.reached) wTot.daysReached += 1;
        }
        mTot.kreditAnggota += found.kreditAnggota;
        mTot.voucher += found.voucher;
        mTot.totalStruk += found.totalStruk;
        if (found.mergedExtraShifts > 0) mergedShift3Dates.push(calDay.displayDate);

        return {
          ...calDay, hasData: true, lpp: null,
          shift1: { ...found.shift1 }, shift2: { ...found.shift2 },
          totalSales: found.totalSales, penjBersihPOS: found.penjBersihPOS,
          target: found.penjBersihPOS > 0 ? target : 0,
          targetDiff: found.penjBersihPOS > 0 ? evalRes.diff : 0,
          targetPct: found.penjBersihPOS > 0 ? evalRes.pct : 0,
          targetStatus: found.penjBersihPOS > 0 ? evalRes.status : 'NO_DATA',
          mergedExtraShifts: found.mergedExtraShifts
        };
      });

      wTot.diffActive = wTot.penjBersihPOS - wTot.targetActive;
      wTot.pctActive = wTot.targetActive > 0 ? Math.round((wTot.penjBersihPOS / wTot.targetActive) * 1000) / 10 : 0;
      const divS = (v) => (wTot.activeSalesDays > 0 ? Math.round(v / wTot.activeSalesDays) : 0);
      const avgNet = wTot.activeNetDays > 0 ? Math.round(wTot.penjBersihPOS / wTot.activeNetDays) : 0;
      const averages = {
        s1Cash: divS(wTot.s1Cash), s1Qris: divS(wTot.s1Qris), s1Debit: divS(wTot.s1Debit), s1Kredit: divS(wTot.s1Kredit),
        s2Cash: divS(wTot.s2Cash), s2Qris: divS(wTot.s2Qris), s2Debit: divS(wTot.s2Debit), s2Kredit: divS(wTot.s2Kredit),
        totalSales: divS(wTot.totalSales),
        penjBersihPOS: avgNet,
        target,
        targetDiff: wTot.activeNetDays > 0 ? (avgNet - target) : 0,
        targetPct: (wTot.activeNetDays > 0 && target > 0) ? Math.round((avgNet / target) * 1000) / 10 : 0
      };

      for (const k of ['s1Cash', 's1Qris', 's1Debit', 's1Kredit', 's2Cash', 's2Qris', 's2Debit', 's2Kredit', 'totalSales', 'penjBersihPOS', 'activeDays', 'activeSalesDays', 'activeNetDays', 'daysReached']) {
        mTot[k] += wTot[k];
      }
      return { weekNo: w.weekNo, startDay: w.startDay, endDay: w.endDay, days, totals: wTot, averages };
    });

    const divM = (v) => (mTot.activeSalesDays > 0 ? Math.round(v / mTot.activeSalesDays) : 0);
    const spdActual = mTot.activeNetDays > 0 ? Math.round(mTot.penjBersihPOS / mTot.activeNetDays) : 0;
    const monthlyDiff = mTot.penjBersihPOS - monthlyTarget;
    const monthlyPct = monthlyTarget > 0 ? Math.round((mTot.penjBersihPOS / monthlyTarget) * 1000) / 10 : 0;
    const paceTarget = target * mTot.activeNetDays;
    const paceDiff = mTot.penjBersihPOS - paceTarget;

    models.push({
      monthKey, year, month,
      sheetName: formatMonthSheetName(year, month),
      monthLabel: formatMonthLabel(year, month),
      monthTitle: formatMonthTitle(year, month),
      daysInMonth, dailyTarget: target, monthlyTarget, monthlyDiff, monthlyPct,
      paceTarget, paceDiff,
      reachedPct: mTot.activeNetDays > 0 ? Math.round((mTot.daysReached / mTot.activeNetDays) * 1000) / 10 : 0,
      mergedShift3Dates,
      weeks,
      totals: mTot,
      averages: {
        s1Cash: divM(mTot.s1Cash), s1Qris: divM(mTot.s1Qris), s1Debit: divM(mTot.s1Debit), s1Kredit: divM(mTot.s1Kredit),
        s2Cash: divM(mTot.s2Cash), s2Qris: divM(mTot.s2Qris), s2Debit: divM(mTot.s2Debit), s2Kredit: divM(mTot.s2Kredit),
        totalSales: divM(mTot.totalSales),
        penjBersihPOS: spdActual,
        target,
        targetDiff: mTot.activeNetDays > 0 ? (spdActual - target) : 0,
        targetPct: (mTot.activeNetDays > 0 && target > 0) ? Math.round((spdActual / target) * 1000) / 10 : 0
      }
    });
  }
  return models;
}

/**
 * Calculates payment summary card metrics (amount, count, percentage share)
 * @param {number} amount
 * @param {number} totalPayments
 * @param {number} [count=0]
 * @returns {{ amount: number, percentage: number, count: number }}
 */
function calculatePaymentCardMetrics(amount, totalPayments, count = 0) {
  const safeAmount = Number(amount) || 0;
  const safeTotal = totalPayments > 0 ? totalPayments : 1;
  const pct = totalPayments > 0 ? Math.round((safeAmount / safeTotal) * 1000) / 10 : 0;
  return {
    amount: safeAmount,
    percentage: pct,
    count: count || 0
  };
}

/**
 * Filter receipts by payment method category, discount, split, and optional search query.
 * Categories: 'semua'|'all', 'tunai', 'emoney'|'qris', 'kartu'|'card', 'kredit', 'voucher', 'diskon', 'split'
 * @param {Array} receipts
 * @param {string} filterType
 * @param {string} [searchQuery='']
 * @returns {Array}
 */
function filterReceipts(receipts, filterType, searchQuery = '') {
  if (!Array.isArray(receipts)) return [];
  const type = (filterType || 'semua').toLowerCase().trim();
  const q = (searchQuery || '').toLowerCase().trim();

  return receipts.filter(r => {
    const payments = r.payments || [];

    // 1. Category Filter
    let matchesCategory = true;
    if (type !== 'semua' && type !== 'all') {
      if (type === 'split') {
        matchesCategory = payments.length > 1;
      } else if (type === 'tunai') {
        matchesCategory = payments.some(p => p.type === 'TUNAI');
      } else if (type === 'emoney' || type === 'e-money' || type === 'qris') {
        matchesCategory = payments.some(p => p.type === 'EMONEY_QRIS');
      } else if (type === 'kartu' || type === 'card' || type === 'cc' || type === 'dc') {
        matchesCategory = payments.some(p => p.type === 'CREDIT_CARD' || p.type === 'DEBIT_CARD');
      } else if (type === 'kredit' || type === 'credit') {
        matchesCategory = payments.some(p => p.type === 'KREDIT');
      } else if (type === 'voucher' || type === 'vcr') {
        matchesCategory = payments.some(p => p.type === 'VOUCHER' || p.type === 'POINT_BELANJA');
      } else if (type === 'diskon' || type === 'discount' || type === 'potongan') {
        const disc = (r.potProduk || 0) + (r.potGWP || 0) + (r.discTotStruk || 0);
        matchesCategory = disc > 0;
      }
    }

    if (!matchesCategory) return false;
    if (!q) return true;

    // 2. Full-Text Instant Search across Receipt #, Items, Member Credit, Card No, Notes
    const cleanQ = q.replace(/^#/, '');
    const numStr = String(r.receiptNumber || r.receiptIndex || '');
    if (numStr.includes(cleanQ)) return true;

    const timeStr = String(r.time || r.jam || '').toLowerCase();
    if (timeStr.includes(q)) return true;

    if (Array.isArray(r.items)) {
      for (const item of r.items) {
        if ((item.name || '').toLowerCase().includes(q) || String(item.plu || '').toLowerCase().includes(q)) {
          return true;
        }
      }
    }

    for (const p of payments) {
      const details = p.details || p;
      if ((p.type || '').toLowerCase().includes(q)) return true;
      if ((details.namaAnggota || details.memberName || '').toLowerCase().includes(q)) return true;
      if (String(details.noAnggota || details.memberNo || '').toLowerCase().includes(q)) return true;
      if (String(p.cardNumber || details.cardNumber || details.cardNo || '').toLowerCase().includes(q)) return true;
    }

    if (Array.isArray(r.notes)) {
      for (const note of r.notes) {
        if (String(note || '').toLowerCase().includes(q)) return true;
      }
    }

    return false;
  });
}

/**
 * Format Rupiah currency string
 * @param {number} number
 * @returns {string}
 */
function formatRupiah(number) {
  return new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', maximumFractionDigits: 0 })
    .format(number || 0)
    .replace('IDR', 'Rp');
}

function formatSignedRupiah(number) {
  const n = Math.round(Number(number) || 0);
  if (n > 0) return `+${formatRupiah(n)}`;
  if (n < 0) return `-${formatRupiah(Math.abs(n))}`;
  return formatRupiah(0);
}

function formatNumberId(number) {
  return Math.round(Number(number) || 0).toLocaleString('id-ID');
}

function formatSignedNumberId(number) {
  const n = Math.round(Number(number) || 0);
  if (n > 0) return `+${n.toLocaleString('id-ID')}`;
  if (n < 0) return `-${Math.abs(n).toLocaleString('id-ID')}`;
  return '0';
}

/**
 * Compact Rupiah formatter for chart Y-axis labels (e.g. Rp 4,2 jt / Rp 850 rb)
 * @param {number} value
 * @returns {string}
 */
function formatRupiahCompact(value) {
  const n = Number(value) || 0;
  const abs = Math.abs(n);
  const sign = n < 0 ? '-' : '';
  if (abs >= 1000000000) {
    return `${sign}Rp ${(abs / 1000000000).toFixed(1).replace('.', ',')} M`;
  }
  if (abs >= 1000000) {
    const jt = abs / 1000000;
    return `${sign}Rp ${(jt >= 10 ? jt.toFixed(0) : jt.toFixed(1)).replace('.', ',')} jt`;
  }
  if (abs >= 1000) {
    return `${sign}Rp ${Math.round(abs / 1000)} rb`;
  }
  return `${sign}Rp ${abs}`;
}

/**
 * Strip ESC/POS control codes for verbatim clean receipt viewing
 * @param {Array<string>} rawLines
 * @returns {string}
 */
function cleanReceiptLines(rawLines) {
  if (!Array.isArray(rawLines)) return '';
  return rawLines
    .join('\n')
    .replace(/[\x00-\x09\x0B-\x1F\x7F]/g, '')
    .trim();
}

/**
 * Safe HTML escaping for dynamic user/log strings
 * @param {any} str
 * @returns {string}
 */
function escapeHtml(str) {
  return String(str == null ? '' : str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/**
 * Normalize DD-MM-YYYY / YYYY-MM-DD / YYYYMMDD date strings to YYYYMMDD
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
  return clean.length === 8 ? clean : s;
}

/**
 * Combines 1..N shifts dynamically into a Grand Total Harian object (supports 3+ shifts/day)
 * @param {Array} shifts
 * @returns {object}
 */
function combineShifts(shifts) {
  const list = Array.isArray(shifts) ? shifts : [];
  const allClosed = list.length > 0 && list.every(s => Boolean(s.isClosed));
  const allHaveKasAktual = list.length > 0 && list.every(s => s.kasAktual !== null && s.kasAktual !== undefined);

  const combined = {
    namaKasir: list.length > 0
      ? `Gabungan ${list.length} Shift (${list.map(s => `S${s.shift || '?'}`).join(' + ')})`
      : 'Grand Total Harian',
    status: 'GRAND TOTAL',
    shiftCount: list.length,
    isClosed: allClosed,
    cashAwal: 0,
    tunai: 0,
    emoneyQris: 0,
    creditCard: 0,
    debitCard: 0,
    kreditAnggota: 0,
    voucher: 0,
    pointBelanja: 0,
    totalPembayaranMasuk: 0,
    totalTenderSemua: 0,
    penjualanBersihPOS: 0,
    penjPulsa: 0,
    potProduk: 0,
    potGWP: 0,
    discTotStruk: 0,
    totalDiskon: 0,
    estimasiKasLaci: 0,
    kasAktual: allHaveKasAktual ? 0 : null,
    variance: allHaveKasAktual ? 0 : null,
    totalStruk: 0,
    totStrukBatal: 0,
    hasRp25Units: false,
    largeDiscountCount: 0,
    shortCardAlerts: [],
    receipts: [],
    paymentCounts: {
      tunai: 0,
      emoneyQris: 0,
      creditCard: 0,
      debitCard: 0,
      kreditAnggota: 0,
      voucher: 0,
      pointBelanja: 0,
      split: 0
    }
  };

  let anyDiscrepancy = false;
  let allVerified = list.length > 0;
  const combinedFlagged = [];
  const compMap = new Map();

  for (const s of list) {
    if (!s) continue;
    combined.cashAwal += s.cashAwal || 0;
    combined.tunai += s.tunai || 0;
    combined.emoneyQris += s.emoneyQris || 0;
    combined.creditCard += s.creditCard || 0;
    combined.debitCard += s.debitCard || 0;
    combined.kreditAnggota += s.kreditAnggota || 0;
    combined.voucher += s.voucher || 0;
    combined.pointBelanja += s.pointBelanja || 0;
    combined.totalPembayaranMasuk += s.totalPembayaranMasuk || 0;
    combined.totalTenderSemua += s.totalTenderSemua || ((s.totalPembayaranMasuk || 0) + (s.voucher || 0) + (s.pointBelanja || 0));
    combined.penjualanBersihPOS += s.penjualanBersihPOS || 0;
    combined.penjPulsa += s.penjPulsa || 0;
    combined.potProduk += s.potProduk || 0;
    combined.potGWP += s.potGWP || 0;
    combined.discTotStruk += s.discTotStruk || 0;
    combined.totalDiskon += s.totalDiskon || ((s.potProduk || 0) + (s.potGWP || 0) + (s.discTotStruk || 0));
    combined.estimasiKasLaci += (s.estimasiKasLaci != null ? s.estimasiKasLaci : ((s.cashAwal || 0) + (s.tunai || 0)));

    const recs = s.receipts || s.shiftMeta?.receipts || [];
    combined.totalStruk += s.totalStruk != null ? s.totalStruk : recs.length;
    combined.totStrukBatal += s.totStrukBatal || 0;
    if (s.hasRp25Units) combined.hasRp25Units = true;
    combined.largeDiscountCount += s.largeDiscountCount || 0;

    if (Array.isArray(s.shortCardAlerts)) {
      s.shortCardAlerts.forEach(a => combined.shortCardAlerts.push({ ...a, shift: s.shift }));
    }

    recs.forEach(r => {
      combined.receipts.push({ ...r, _shiftNo: s.shift });
    });

    if (allHaveKasAktual && s.kasAktual != null) {
      combined.kasAktual += s.kasAktual;
      combined.variance += s.variance || 0;
    }

    const pc = s.paymentCounts || {};
    combined.paymentCounts.tunai += pc.tunai || 0;
    combined.paymentCounts.emoneyQris += pc.emoneyQris || 0;
    combined.paymentCounts.creditCard += pc.creditCard || 0;
    combined.paymentCounts.debitCard += pc.debitCard || 0;
    combined.paymentCounts.kreditAnggota += pc.kreditAnggota || 0;
    combined.paymentCounts.voucher += pc.voucher || 0;
    combined.paymentCounts.pointBelanja += pc.pointBelanja || 0;
    combined.paymentCounts.split += pc.split || 0;

    const audit = s.reconciliationAudit;
    if (audit) {
      if (audit.status === 'DISCREPANCY') anyDiscrepancy = true;
      if (audit.status !== 'VERIFIED') allVerified = false;
      if (Array.isArray(audit.flaggedReceipts)) {
        audit.flaggedReceipts.forEach(f => combinedFlagged.push({ ...f, shift: s.shift }));
      }
      if (Array.isArray(audit.comparisonRows)) {
        for (const row of audit.comparisonRows) {
          if (!compMap.has(row.field)) {
            compMap.set(row.field, { ...row });
          } else {
            const acc = compMap.get(row.field);
            acc.calculated += row.calculated;
            acc.official += row.official;
            acc.delta = acc.calculated - acc.official;
            acc.matched = acc.delta === 0;
          }
        }
      }
    } else {
      allVerified = false;
    }
  }

  const comparisonRows = Array.from(compMap.values());
  const discrepancies = comparisonRows.filter(r => r.delta !== 0);
  const auditStatus = anyDiscrepancy || discrepancies.length > 0 || combinedFlagged.length > 0
    ? 'DISCREPANCY'
    : (allVerified ? 'VERIFIED' : 'LIVE_OK');

  combined.reconciliationAudit = {
    status: auditStatus,
    slipMatches: comparisonRows.length > 0 ? discrepancies.length === 0 : null,
    comparisonRows,
    discrepancies,
    flaggedReceipts: combinedFlagged
  };

  return combined;
}

/**
 * Aggregates period recap data into chart-ready chronological series for:
 * 'daily' (Harian), 'weekly' (Mingguan), 'monthly' (Bulanan), 'yearly' (Tahunan)
 *
 * @param {object} recapData - Payload from pos:get-period-recap
 * @param {'daily'|'weekly'|'monthly'|'yearly'} [granularity='weekly']
 * @returns {Array<object>}
 */
function aggregateRecapForChart(recapData, granularity = 'weekly') {
  if (!recapData) return [];
  const gran = (granularity || 'weekly').toLowerCase();
  const daily = Array.isArray(recapData.daily) ? recapData.daily : [];

  const sortedDaily = [...daily].sort((a, b) =>
    toStandardDateKey(a.dateKey || a.tanggal).localeCompare(toStandardDateKey(b.dateKey || b.tanggal))
  );

  if (gran === 'daily') {
    return sortedDaily.map(d => {
      const key = toStandardDateKey(d.dateKey || d.tanggal);
      const shortLabel = key.length === 8
        ? `${parseInt(key.substring(6, 8), 10)} ${MONTH_SHORT_ID[key.substring(4, 6)] || key.substring(4, 6)}`
        : (d.tanggal || '-');
      return {
        sortKey: key,
        shortLabel,
        label: d.tanggal || shortLabel,
        days: 1,
        totalStruk: d.totalStruk || 0,
        penjBersihPOS: d.penjBersihPOS || 0,
        totalPenjualan: d.totalPembayaran || 0,
        tunai: d.tunai || 0,
        emoneyQris: d.emoneyQris || 0,
        edc: (d.debitCard || 0) + (d.creditCard || 0),
        kreditAnggota: d.kreditAnggota || 0,
        voucher: d.voucher || 0,
        totalDiskon: d.totalDiskon || 0,
        totalVariance: d.totalVariance || 0
      };
    });
  }

  // Use pre-aggregated periodic buckets from main.js when available
  const prebuilt = recapData.periodic && Array.isArray(recapData.periodic[gran])
    ? recapData.periodic[gran]
    : null;

  if (prebuilt && prebuilt.length > 0) {
    return prebuilt.map(item => {
      let shortLabel = item.period || item.sortKey || '-';
      if (gran === 'weekly') {
        const m = String(item.period || '').match(/Minggu\s*(\d+)\s*\(([A-Za-z]+)\s*(\d{4})\)/i);
        if (m) shortLabel = `M${m[1]} ${m[2]}`;
      } else if (gran === 'yearly') {
        shortLabel = String(item.period || '').replace(/^Tahun\s+/i, '');
      }
      return {
        sortKey: item.sortKey || shortLabel,
        shortLabel,
        label: item.period || shortLabel,
        days: item.days || 0,
        totalStruk: item.totalStruk || 0,
        penjBersihPOS: item.penjBersihPOS || 0,
        totalPenjualan: item.totalPenjualan || 0,
        tunai: item.tunai || 0,
        emoneyQris: item.emoneyQris || 0,
        edc: item.edc || 0,
        kreditAnggota: item.kreditAnggota || 0,
        voucher: item.voucher || 0,
        totalDiskon: item.totalDiskon || 0,
        totalVariance: item.totalVariance || 0
      };
    });
  }

  // Fallback client-side aggregation from daily rows (e.g. unit tests with only { daily })
  const buckets = {};
  for (const d of sortedDaily) {
    const key = toStandardDateKey(d.dateKey || d.tanggal);
    const weekInfo = getCalendarWeekInMonth(key);
    const y = String(weekInfo.year);
    const m = String(weekInfo.month).padStart(2, '0');
    const monthName = MONTH_SHORT_ID[m] || m;

    let sortKey, label, shortLabel;
    if (gran === 'weekly') {
      sortKey = weekInfo.sortKey;
      label = weekInfo.label;
      shortLabel = weekInfo.shortLabel;
    } else if (gran === 'monthly') {
      sortKey = `${y}-${m}`;
      label = `${monthName} ${y}`;
      shortLabel = `${monthName} ${y}`;
    } else {
      sortKey = y;
      label = `Tahun ${y}`;
      shortLabel = y;
    }

    if (!buckets[sortKey]) {
      buckets[sortKey] = {
        sortKey,
        shortLabel,
        label,
        days: 0,
        totalStruk: 0,
        penjBersihPOS: 0,
        totalPenjualan: 0,
        tunai: 0,
        emoneyQris: 0,
        edc: 0,
        kreditAnggota: 0,
        voucher: 0,
        totalDiskon: 0,
        totalVariance: 0
      };
    }

    const b = buckets[sortKey];
    b.days += 1;
    b.totalStruk += d.totalStruk || 0;
    b.penjBersihPOS += d.penjBersihPOS || 0;
    b.totalPenjualan += d.totalPembayaran || 0;
    b.tunai += d.tunai || 0;
    b.emoneyQris += d.emoneyQris || 0;
    b.edc += (d.debitCard || 0) + (d.creditCard || 0);
    b.kreditAnggota += d.kreditAnggota || 0;
    b.voucher += d.voucher || 0;
    b.totalDiskon += d.totalDiskon || 0;
    b.totalVariance += d.totalVariance || 0;
  }

  return Object.values(buckets).sort((a, b) => a.sortKey.localeCompare(b.sortKey));
}

/**
 * Formats YYYY-MM-DD from local Date components (zero UTC shift)
 * @param {Date} d
 * @returns {string}
 */
function formatLocalYMD(d) {
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/**
 * Computes preset date range { startDate, endDate } (YYYY-MM-DD) for TITAN view
 * anchored backward from max available log date in folder (or today if empty),
 * using local calendar dates and month-end clamping.
 *
 * @param {'today'|'7d'|'1m'|'3m'|'6m'|'1y'|'all'} preset
 * @param {Array<string>} [availableDates=[]]
 * @returns {{ startDate: string, endDate: string }}
 */
function computeTitanPresetRange(preset, availableDates = []) {
  const key = String(preset || 'all').toLowerCase().trim();
  if (key === 'all') {
    return { startDate: '', endDate: '' };
  }

  const normalizedAvail = (Array.isArray(availableDates) ? availableDates : [])
    .map(toStandardDateKey)
    .filter(k => /^\d{8}$/.test(k))
    .sort();

  let maxDate;
  let minDate = null;
  let minKey = '';

  if (normalizedAvail.length > 0) {
    minKey = normalizedAvail[0];
    const maxKey = normalizedAvail[normalizedAvail.length - 1];
    minDate = new Date(
      parseInt(minKey.substring(0, 4), 10),
      parseInt(minKey.substring(4, 6), 10) - 1,
      parseInt(minKey.substring(6, 8), 10)
    );
    maxDate = new Date(
      parseInt(maxKey.substring(0, 4), 10),
      parseInt(maxKey.substring(4, 6), 10) - 1,
      parseInt(maxKey.substring(6, 8), 10)
    );
  } else {
    const now = new Date();
    maxDate = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  }

  const endYmd = formatLocalYMD(maxDate);
  if (key === 'today') {
    return { startDate: endYmd, endDate: endYmd };
  }

  const subtractMonthsClamped = (baseDate, months) => {
    const origYear = baseDate.getFullYear();
    const origMonth = baseDate.getMonth();
    const origDay = baseDate.getDate();
    const targetFirst = new Date(origYear, origMonth - months, 1);
    const daysInTarget = new Date(targetFirst.getFullYear(), targetFirst.getMonth() + 1, 0).getDate();
    return new Date(targetFirst.getFullYear(), targetFirst.getMonth(), Math.min(origDay, daysInTarget));
  };

  let startDateObj;
  if (key === '7d' || key === 'weekly') {
    startDateObj = new Date(maxDate.getFullYear(), maxDate.getMonth(), maxDate.getDate() - 6);
  } else if (key === '1m' || key === 'monthly') {
    startDateObj = subtractMonthsClamped(maxDate, 1);
  } else if (key === '3m' || key === 'quarterly') {
    startDateObj = subtractMonthsClamped(maxDate, 3);
  } else if (key === '6m' || key === 'semiannual') {
    startDateObj = subtractMonthsClamped(maxDate, 6);
  } else if (key === '1y' || key === 'yearly') {
    startDateObj = subtractMonthsClamped(maxDate, 12);
  } else {
    return { startDate: '', endDate: '' };
  }

  if (minDate && startDateObj < minDate) {
    startDateObj = minDate;
  }

  return {
    startDate: formatLocalYMD(startDateObj),
    endDate: endYmd
  };
}

/**
 * Aggregates TITAN recap payload into chart-ready series for all 6 granularities:
 * 'daily' | 'weekly' | 'monthly' | 'quarterly' | 'semiannual' | 'yearly'
 *
 * @param {object} titanData - Payload from pos:get-titan-recap
 * @param {'daily'|'weekly'|'monthly'|'quarterly'|'semiannual'|'yearly'} [granularity='weekly']
 * @returns {Array<object>}
 */
function aggregateTitanChartData(titanData, granularity = 'weekly') {
  if (!titanData) return [];
  const gran = String(granularity || 'weekly').toLowerCase().trim();
  const daily = Array.isArray(titanData.daily) ? titanData.daily : [];

  const sortedDaily = [...daily].sort((a, b) =>
    toStandardDateKey(a.dateKey || a.tanggal).localeCompare(toStandardDateKey(b.dateKey || b.tanggal))
  );

  const roundQty = (q) => Math.round((Number(q) || 0) * 1000) / 1000;

  if (gran === 'daily') {
    return sortedDaily.map(d => {
      const key = toStandardDateKey(d.dateKey || d.tanggal);
      const shortLabel = key.length === 8
        ? `${parseInt(key.substring(6, 8), 10)} ${MONTH_SHORT_ID[key.substring(4, 6)] || key.substring(4, 6)}`
        : (d.tanggal || '-');
      const net = Number(d.netSales) || 0;
      const store = Number(d.storeTotalSales) || 0;
      const qty = roundQty(d.totalQtyOut);
      return {
        sortKey: key,
        shortLabel,
        label: d.tanggal || shortLabel,
        days: 1,
        activeDays: (qty > 0 || net > 0) ? 1 : 0,
        totalSkusSold: d.totalSkusSold || 0,
        totalTxLines: d.totalTxLines || 0,
        totalQtyOut: qty,
        grossSales: Number(d.grossSales) || 0,
        totalDiscount: Number(d.totalDiscount) || 0,
        netSales: net,
        storeTotalSales: store,
        titanSharePct: d.titanSharePct != null ? d.titanSharePct : (store > 0 ? Math.round((net / store) * 1000) / 10 : 0)
      };
    });
  }

  const prebuilt = titanData.periodic && Array.isArray(titanData.periodic[gran])
    ? titanData.periodic[gran]
    : null;

  if (prebuilt && prebuilt.length > 0) {
    return [...prebuilt]
      .sort((a, b) => String(a.sortKey || '').localeCompare(String(b.sortKey || '')))
      .map(item => {
        let shortLabel = item.shortLabel || item.period || item.sortKey || '-';
        if (!item.shortLabel) {
          if (gran === 'weekly') {
            const m = String(item.period || '').match(/Minggu\s*(\d+)\s*\(([A-Za-z]+)\s*(\d{4})\)/i);
            if (m) shortLabel = `M${m[1]} ${m[2]}`;
          } else if (gran === 'yearly') {
            shortLabel = String(item.period || '').replace(/^Tahun\s+/i, '');
          }
        }
        const net = Number(item.netSales) || 0;
        const store = Number(item.storeTotalSales) || 0;
        return {
          sortKey: item.sortKey || shortLabel,
          shortLabel,
          label: item.period || shortLabel,
          days: item.days || 0,
          activeDays: item.activeDays || 0,
          totalSkusSold: item.totalSkusSold || 0,
          totalTxLines: item.totalTxLines || 0,
          totalQtyOut: roundQty(item.totalQtyOut),
          grossSales: Number(item.grossSales) || 0,
          totalDiscount: Number(item.totalDiscount) || 0,
          netSales: net,
          storeTotalSales: store,
          titanSharePct: item.titanSharePct != null ? item.titanSharePct : (store > 0 ? Math.round((net / store) * 1000) / 10 : 0)
        };
      });
  }

  // Fallback client-side aggregation from daily rows
  const quarterRanges = ['Jan-Mar', 'Apr-Jun', 'Jul-Sep', 'Okt-Des'];
  const buckets = {};
  for (const d of sortedDaily) {
    const key = toStandardDateKey(d.dateKey || d.tanggal);
    const y = key.length === 8 ? key.substring(0, 4) : '2026';
    const m = key.length === 8 ? key.substring(4, 6) : '01';
    const day = key.length === 8 ? key.substring(6, 8) : '01';
    const monthName = MONTH_SHORT_ID[m] || m;
    const dayNum = parseInt(day, 10) || 1;
    const monthNum = parseInt(m, 10) || 1;

    let sortKey, label, shortLabel;
    if (gran === 'weekly') {
      const weekNum = Math.min(Math.ceil(dayNum / 7), 5);
      sortKey = `${y}-${m}-W${weekNum}`;
      label = `Minggu ${weekNum} (${monthName} ${y})`;
      shortLabel = `M${weekNum} ${monthName}`;
    } else if (gran === 'monthly') {
      sortKey = `${y}-${m}`;
      label = `${monthName} ${y}`;
      shortLabel = `${monthName} ${y}`;
    } else if (gran === 'quarterly') {
      const q = Math.ceil(monthNum / 3);
      sortKey = `${y}-Q${q}`;
      label = `Q${q} ${y} (${quarterRanges[q - 1] || ''})`;
      shortLabel = `Q${q} ${y}`;
    } else if (gran === 'semiannual') {
      const s = monthNum <= 6 ? 1 : 2;
      sortKey = `${y}-S${s}`;
      label = `Semester ${s} ${y} (${s === 1 ? 'Jan-Jun' : 'Jul-Des'})`;
      shortLabel = `S${s} ${y}`;
    } else {
      sortKey = y;
      label = `Tahun ${y}`;
      shortLabel = y;
    }

    if (!buckets[sortKey]) {
      buckets[sortKey] = {
        sortKey,
        shortLabel,
        label,
        days: 0,
        activeDays: 0,
        totalSkusSold: 0,
        totalTxLines: 0,
        totalQtyOut: 0,
        grossSales: 0,
        totalDiscount: 0,
        netSales: 0,
        storeTotalSales: 0,
        titanSharePct: 0
      };
    }

    const b = buckets[sortKey];
    const qty = Number(d.totalQtyOut) || 0;
    const net = Number(d.netSales) || 0;
    b.days += 1;
    if (qty > 0 || net > 0) b.activeDays += 1;
    b.totalSkusSold = Math.max(b.totalSkusSold, Number(d.totalSkusSold) || 0);
    b.totalTxLines += Number(d.totalTxLines) || 0;
    b.totalQtyOut = roundQty(b.totalQtyOut + qty);
    b.grossSales += Number(d.grossSales) || 0;
    b.totalDiscount += Number(d.totalDiscount) || 0;
    b.netSales += net;
    b.storeTotalSales += Number(d.storeTotalSales) || 0;
  }

  return Object.values(buckets)
    .sort((a, b) => a.sortKey.localeCompare(b.sortKey))
    .map(b => ({
      ...b,
      titanSharePct: b.storeTotalSales > 0 ? Math.round((b.netSales / b.storeTotalSales) * 1000) / 10 : 0
    }));
}

/**
 * Formats YYYYMMDD standard date key into Indonesian DD-MM-YYYY display
 * @param {string} stdKey
 * @returns {string}
 */
function formatStdDateDisplay(stdKey) {
  const clean = toStandardDateKey(stdKey);
  if (clean.length === 8) {
    return `${clean.substring(6, 8)}-${clean.substring(4, 6)}-${clean.substring(0, 4)}`;
  }
  return String(stdKey || '-');
}

/**
 * Validates Period Recap date selection against reversed dates and available folder history
 * @param {string} startDate
 * @param {string} endDate
 * @param {Array<string>} [availableDates=[]]
 * @returns {{ valid: boolean, code: string, severity: string, title: string, message: string, canSwap: boolean }}
 */
function validateRecapDateRange(startDate, endDate, availableDates = []) {
  const normStart = toStandardDateKey(startDate);
  const normEnd = toStandardDateKey(endDate);

  if (normStart && normEnd && normStart > normEnd) {
    return {
      valid: false,
      code: 'REVERSED_RANGE',
      severity: 'danger',
      title: 'Pemilihan tanggal terbalik',
      message: `Tanggal Mulai (${formatStdDateDisplay(normStart)}) lebih besar daripada Tanggal Sampai (${formatStdDateDisplay(normEnd)}). Gunakan tombol "Tukar Tanggal" atau perbaiki pilihan tanggal.`,
      canSwap: true
    };
  }

  const normalizedAvail = (Array.isArray(availableDates) ? availableDates : [])
    .map(toStandardDateKey)
    .filter(k => k.length === 8)
    .sort();

  if (normalizedAvail.length > 0 && (normStart || normEnd)) {
    const minAvail = normalizedAvail[0];
    const maxAvail = normalizedAvail[normalizedAvail.length - 1];
    if ((normStart && normStart > maxAvail) || (normEnd && normEnd < minAvail)) {
      return {
        valid: true,
        code: 'OUT_OF_DATA_RANGE',
        severity: 'warning',
        title: 'Tidak ada file log di rentang tanggal ini',
        message: `Rentang yang dipilih berada di luar riwayat log folder ini. Data tersedia: ${formatStdDateDisplay(minAvail)} s/d ${formatStdDateDisplay(maxAvail)}.`,
        canSwap: false
      };
    }
  }

  return { valid: true, code: 'OK', severity: 'none', title: '', message: '', canSwap: false };
}

/**
 * Builds structured summary metadata across all Monthly OMI + 3 supporting workbook sheets for the preview popup & tests
 * @param {object} recapData
 * @param {number} [dailyTarget]
 * @returns {object}
 */
function buildExcelPreviewSummary(recapData, dailyTarget) {
  const target = normalizeDailyTarget(dailyTarget != null ? dailyTarget : recapData?.dailyTarget);
  const daily = Array.isArray(recapData?.daily) ? recapData.daily : [];
  const shifts = Array.isArray(recapData?.shifts) ? recapData.shifts : [];
  const weekly = Array.isArray(recapData?.periodic?.weekly) ? recapData.periodic.weekly : aggregateRecapForChart(recapData, 'weekly');
  const monthly = Array.isArray(recapData?.periodic?.monthly) ? recapData.periodic.monthly : aggregateRecapForChart(recapData, 'monthly');
  const yearly = Array.isArray(recapData?.periodic?.yearly) ? recapData.periodic.yearly : aggregateRecapForChart(recapData, 'yearly');
  const memberCredit = Array.isArray(recapData?.audit?.memberCredit) ? recapData.audit.memberCredit : [];
  const edcCards = Array.isArray(recapData?.audit?.edcCards) ? recapData.audit.edcCards : [];
  const vouchers = Array.isArray(recapData?.audit?.vouchers) ? recapData.audit.vouchers : [];

  const monthlyModels = buildMonthlySalesModel(recapData, target);
  const monthlySheetNames = monthlyModels.map(m => m.sheetName);
  const targetPerformance = computePeriodTargetPerformance(daily, target);

  let totalStruk = 0;
  let penjBersihPOS = 0;
  let totalPembayaran = 0;
  let voucher = 0;
  let totalDiskon = 0;
  let totalVariance = 0;

  for (const d of daily) {
    totalStruk += d.totalStruk || 0;
    penjBersihPOS += d.penjBersihPOS || 0;
    totalPembayaran += d.totalPembayaran || 0;
    voucher += d.voucher || 0;
    totalDiskon += d.totalDiskon || 0;
    totalVariance += d.totalVariance || 0;
  }

  const shortCardCount = edcCards.filter(c => {
    const num = String(c.cardNo || c.cardNumber || '');
    return Boolean(c.isShortCard || (num && num !== '-' && num.replace(/[^0-9*]/g, '').length < 12));
  }).length;

  const normStart = toStandardDateKey(recapData?.startDate);
  const normEnd = toStandardDateKey(recapData?.endDate);
  let periodText = 'Semua Riwayat';
  let suggestedFilename = 'Laporan_Sales_OMI_Semua_Riwayat.xlsx';

  if (normStart && normEnd) {
    periodText = `${formatStdDateDisplay(normStart)} s/d ${formatStdDateDisplay(normEnd)}`;
    if (monthlySheetNames.length === 1 && normStart.substring(0, 6) === normEnd.substring(0, 6)) {
      suggestedFilename = `Laporan_Sales_OMI_${monthlySheetNames[0]}.xlsx`;
    } else {
      suggestedFilename = normStart === normEnd
        ? `Laporan_Sales_OMI_${normStart}.xlsx`
        : `Laporan_Sales_OMI_${normStart}_sd_${normEnd}.xlsx`;
    }
  } else if (daily.length > 0) {
    const first = toStandardDateKey(daily[0].dateKey || daily[0].tanggal);
    const last = toStandardDateKey(daily[daily.length - 1].dateKey || daily[daily.length - 1].tanggal);
    if (first && last) {
      periodText = first === last
        ? formatStdDateDisplay(first)
        : `${formatStdDateDisplay(first)} s/d ${formatStdDateDisplay(last)}`;
      if (monthlySheetNames.length === 1) {
        suggestedFilename = `Laporan_Sales_OMI_${monthlySheetNames[0]}.xlsx`;
      } else {
        suggestedFilename = first === last
          ? `Laporan_Sales_OMI_${first}.xlsx`
          : `Laporan_Sales_OMI_${first}_sd_${last}.xlsx`;
      }
    }
  }

  return {
    periodText,
    suggestedFilename,
    dailyTarget: target,
    targetPerformance,
    monthlyModels,
    monthlySheetNames,
    sheetCount: Math.max(1, monthlySheetNames.length) + 3,
    dailyCount: daily.length,
    shiftCount: shifts.length,
    totalStruk,
    penjBersihPOS,
    totalPembayaran,
    voucher,
    totalDiskon,
    totalVariance,
    weeklyCount: weekly.length,
    monthlyCount: monthly.length,
    yearlyCount: yearly.length,
    memberCreditCount: memberCredit.length,
    edcCount: edcCards.length,
    shortCardCount,
    voucherAuditCount: vouchers.length,
    totalAuditCount: memberCredit.length + edcCards.length + vouchers.length
  };
}

// ============================================================================
// UI State & DOM Controller (Browser / Electron Renderer Execution)
// ============================================================================

let currentTheme = 'light';
let currentDailyTarget = DEFAULT_DAILY_TARGET;
let currentShifts = [];
let currentAvailableDates = [];
let currentActiveShift = 0; // numeric shift index (0..N-1) or GRAND_TOTAL_TAB
let currentReceiptFilter = 'semua';
let currentSearchQuery = '';
let currentRightTab = 'receipts'; // 'receipts' | 'audit'
let currentRecapData = null;
let currentRecapSubTab = 'daily'; // 'daily' | 'monthly'
let currentChartGranularity = 'weekly'; // 'daily' | 'weekly' | 'monthly' | 'yearly'
let userSelectedChartGranularity = false;
let currentChartSeries = 'total'; // 'total' | 'channels'
let currentPreviewSheet = 'shifts'; // 'month:YYYY-MM' | 'shifts' | 'periodic' | 'audit' | 'titan_sku' | 'titan_daily' | 'titan_periodic'
let currentExcelPreviewMode = 'recap'; // 'recap' | 'titan'
let previewShowAllRows = false;

// TITAN View State
let currentTitanRecapData = null;
let currentTitanGranularity = 'weekly'; // 'daily' | 'weekly' | 'monthly' | 'quarterly' | 'semiannual' | 'yearly'
let userSelectedTitanGranularity = false;
let currentTitanSeries = 'sales'; // 'sales' | 'qty'
let currentTitanSubTab = 'sku'; // 'sku' | 'daily'
let currentTitanSearch = '';
let currentTitanSort = 'omzet';

// Monotonic request IDs to prevent async IPC race conditions (B-10)
let dateLoadRequestId = 0;
let recapRequestId = 0;
let titanRequestId = 0;
let titanSkuModalRequestId = 0;

// Debounce timers per simulation key (B-09)
const simSaveTimers = new Map();

function formatQty(val) {
  return (Number(val) || 0).toLocaleString('id-ID', { maximumFractionDigits: 3 });
}

function formatQtyCompact(val) {
  const n = Number(val) || 0;
  if (Math.abs(n) >= 1000) {
    return `${(n / 1000).toFixed(1).replace('.', ',')} rb`;
  }
  return formatQty(Math.round(n));
}

function getActiveShiftData() {
  if (currentActiveShift === GRAND_TOTAL_TAB) {
    return combineShifts(currentShifts);
  }
  return currentShifts[currentActiveShift] || {};
}

function getActiveReceipts() {
  if (currentActiveShift === GRAND_TOTAL_TAB) {
    const all = [];
    currentShifts.forEach(s => {
      const recs = s.receipts || s.shiftMeta?.receipts || [];
      recs.forEach(r => all.push({ ...r, _shiftNo: s.shift }));
    });
    return all;
  }
  const active = currentShifts[currentActiveShift];
  return active?.receipts || active?.shiftMeta?.receipts || [];
}

function shortTokenForPayment(type) {
  switch (type) {
    case 'TUNAI': return 'Tunai';
    case 'EMONEY_QRIS': return 'QRIS';
    case 'CREDIT_CARD': return 'CC';
    case 'DEBIT_CARD': return 'DC';
    case 'KREDIT': return 'Kredit';
    case 'VOUCHER': return 'VCR';
    case 'POINT_BELANJA': return 'Point';
    default: return type || '?';
  }
}

function longLabelForPayment(type) {
  switch (type) {
    case 'TUNAI': return 'Tunai';
    case 'EMONEY_QRIS': return 'QRIS / E-Money';
    case 'CREDIT_CARD': return 'Kartu Kredit (CC)';
    case 'DEBIT_CARD': return 'Kartu Debit (DC)';
    case 'KREDIT': return 'Kredit Anggota';
    case 'VOUCHER': return 'Voucher Toko';
    case 'POINT_BELANJA': return 'Point Belanja';
    default: return type || 'Tidak Terbaca';
  }
}

function applyTheme(theme, persist = false) {
  currentTheme = theme === 'dark' ? 'dark' : 'light';
  if (typeof document !== 'undefined') {
    document.documentElement.setAttribute('data-theme', currentTheme);
    const sun = document.getElementById('iconThemeSun');
    const moon = document.getElementById('iconThemeMoon');
    if (currentTheme === 'dark') {
      sun?.classList.remove('hidden');
      moon?.classList.add('hidden');
    } else {
      sun?.classList.add('hidden');
      moon?.classList.remove('hidden');
    }
  }
  if (persist && typeof window !== 'undefined' && window.posAPI?.saveTheme) {
    window.posAPI.saveTheme(currentTheme).catch(() => {});
  }
  // Redraw SVG charts with fresh theme colors if loaded
  if (currentRecapData) {
    renderPeriodSalesChart();
  }
  if (currentTitanRecapData) {
    renderTitanTrendChart();
  }
}

function switchMainView(viewName) {
  const target = (viewName === 'recap' || viewName === 'titan') ? viewName : 'daily';
  const btnDaily = document.getElementById('btnViewDaily');
  const btnRecap = document.getElementById('btnViewRecap');
  const btnTitan = document.getElementById('btnViewTitan');
  const viewDaily = document.getElementById('viewDaily');
  const viewRecap = document.getElementById('viewRecap');
  const viewTitan = document.getElementById('viewTitan');

  btnDaily?.classList.toggle('active', target === 'daily');
  btnRecap?.classList.toggle('active', target === 'recap');
  btnTitan?.classList.toggle('active', target === 'titan');

  viewDaily?.classList.toggle('hidden', target !== 'daily');
  viewRecap?.classList.toggle('hidden', target !== 'recap');
  viewTitan?.classList.toggle('hidden', target !== 'titan');
}

function switchRightPanelTab(tabName) {
  currentRightTab = tabName === 'audit' ? 'audit' : 'receipts';
  const rTabReceipts = document.getElementById('rTabReceipts');
  const rTabAudit = document.getElementById('rTabAudit');
  const viewReceipts = document.getElementById('rightReceiptsView');
  const viewAudit = document.getElementById('rightAuditView');

  if (currentRightTab === 'audit') {
    rTabReceipts?.classList.remove('active');
    rTabAudit?.classList.add('active');
    viewReceipts?.classList.add('hidden');
    viewAudit?.classList.remove('hidden');
  } else {
    rTabAudit?.classList.remove('active');
    rTabReceipts?.classList.add('active');
    viewAudit?.classList.add('hidden');
    viewReceipts?.classList.remove('hidden');
  }
}

function closeAllModals() {
  document.getElementById('receiptRawModal')?.classList.add('hidden');
  document.getElementById('titanSkuReceiptsModal')?.classList.add('hidden');
  document.getElementById('auditDetailModal')?.classList.add('hidden');
  document.getElementById('securityBlockedModal')?.classList.add('hidden');
  document.getElementById('excelPreviewModal')?.classList.add('hidden');
  document.getElementById('targetConfigModal')?.classList.add('hidden');
}

function switchRecapSubTab(tabName) {
  currentRecapSubTab = tabName === 'monthly' ? 'monthly' : 'daily';
  const tDaily = document.getElementById('rpTabDaily');
  const tMonthly = document.getElementById('rpTabMonthly');
  const pDaily = document.getElementById('recapDailyTablePanel');
  const pMonthly = document.getElementById('recapMonthlyTablePanel');
  if (currentRecapSubTab === 'monthly') {
    tDaily?.classList.remove('active');
    tMonthly?.classList.add('active');
    pDaily?.classList.add('hidden');
    pMonthly?.classList.remove('hidden');
  } else {
    tMonthly?.classList.remove('active');
    tDaily?.classList.add('active');
    pMonthly?.classList.add('hidden');
    pDaily?.classList.remove('hidden');
  }
}

function updateTargetModalPreviews(val) {
  const n = Number(val);
  const valid = Number.isFinite(n) && n > 0 ? Math.round(n) : 0;
  const setT = (id, text) => { const el = document.getElementById(id); if (el) el.textContent = text; };
  setT('targetPreview28', formatRupiah(valid * 28));
  setT('targetPreview30', formatRupiah(valid * 30));
  setT('targetPreview31', formatRupiah(valid * 31));
}

function openTargetConfigModal() {
  const modal = document.getElementById('targetConfigModal');
  const input = document.getElementById('inputDailyTarget');
  const errEl = document.getElementById('targetConfigError');
  if (!modal || !input) return;
  input.value = currentDailyTarget;
  updateTargetModalPreviews(currentDailyTarget);
  errEl?.classList.add('hidden');
  modal.classList.remove('hidden');
  setTimeout(() => { input.focus(); input.select(); }, 30);
}

// Initialize UI when DOM is ready in Electron
if (typeof document !== 'undefined') {
  document.addEventListener('DOMContentLoaded', () => {
    initApp();
  });
}

async function initApp() {
  if (typeof window === 'undefined' || !window.posAPI) return;

  // Theme Toggle
  document.getElementById('btnToggleTheme')?.addEventListener('click', () => {
    applyTheme(currentTheme === 'dark' ? 'light' : 'dark', true);
  });

  // Top Navigation (3 Head Bars: Dashboard Harian | Rekap Periode | Rekap Barang TITAN)
  const viewRecap = document.getElementById('viewRecap');
  const viewTitan = document.getElementById('viewTitan');

  document.getElementById('btnViewDaily')?.addEventListener('click', () => {
    switchMainView('daily');
  });

  document.getElementById('btnViewRecap')?.addEventListener('click', () => {
    switchMainView('recap');
    loadRecap();
  });

  document.getElementById('btnViewTitan')?.addEventListener('click', () => {
    switchMainView('titan');
    loadTitanRecap();
  });

  // Select Folder Button
  document.getElementById('btnSelectFolder')?.addEventListener('click', async () => {
    const res = await window.posAPI.selectFolder();
    if (res && res.watchedFolder) {
      // Clear stale period & TITAN caches and invalidate in-flight requests (B-10)
      currentRecapData = null;
      currentTitanRecapData = null;
      recapRequestId++;
      titanRequestId++;
      titanSkuModalRequestId++;
      closeAllModals();

      updateFolderUI(res);
      if (res.availableDates && res.availableDates.length > 0) {
        loadDate(res.availableDates[0]);
      } else {
        currentShifts = [];
        updateSubTabs();
        renderShiftView();
      }
      if (viewRecap && !viewRecap.classList.contains('hidden')) {
        loadRecap();
      }
      if (viewTitan && !viewTitan.classList.contains('hidden')) {
        loadTitanRecap();
      }
    } else if (res && res.error) {
      alert(`Folder ditolak: ${res.error}`);
    }
  });

  // Date Selector Change
  document.getElementById('dateSelect')?.addEventListener('change', (e) => {
    loadDate(e.target.value);
  });

  // Security Guard Modal
  const securityModal = document.getElementById('securityBlockedModal');
  document.getElementById('badgeSecurity')?.addEventListener('click', () => {
    securityModal?.classList.remove('hidden');
  });
  document.getElementById('btnCloseSecurityModal')?.addEventListener('click', () => {
    securityModal?.classList.add('hidden');
  });
  securityModal?.addEventListener('click', (e) => {
    if (e.target === securityModal) securityModal.classList.add('hidden');
  });

  // Auto-Audit Cross-Check Modal
  const auditModal = document.getElementById('auditDetailModal');
  document.getElementById('badgeAuditStatus')?.addEventListener('click', () => {
    openAuditModal();
  });
  document.getElementById('btnCloseAuditModal')?.addEventListener('click', () => {
    auditModal?.classList.add('hidden');
  });
  auditModal?.addEventListener('click', (e) => {
    if (e.target === auditModal) auditModal.classList.add('hidden');
  });

  // Short EDC Warning Pill -> Jump to Audit Shift tab
  document.getElementById('badgeShortCardInfo')?.addEventListener('click', () => {
    switchRightPanelTab('audit');
  });

  // Raw Receipt Modal
  const receiptModal = document.getElementById('receiptRawModal');
  document.getElementById('btnCloseReceiptModal')?.addEventListener('click', () => {
    receiptModal?.classList.add('hidden');
  });
  receiptModal?.addEventListener('click', (e) => {
    if (e.target === receiptModal) receiptModal.classList.add('hidden');
  });

  // TITAN SKU Receipts Drill-Down Modal
  const titanSkuModal = document.getElementById('titanSkuReceiptsModal');
  document.getElementById('btnCloseTitanSkuModal')?.addEventListener('click', () => {
    titanSkuModal?.classList.add('hidden');
  });
  titanSkuModal?.addEventListener('click', (e) => {
    if (e.target === titanSkuModal) titanSkuModal.classList.add('hidden');
  });

  // Escape closes modals
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') closeAllModals();
  });

  // Daily Target Config Modal Controls
  const targetModal = document.getElementById('targetConfigModal');
  const closeTargetModal = () => targetModal?.classList.add('hidden');
  document.getElementById('btnEditDailyTarget')?.addEventListener('click', openTargetConfigModal);
  document.getElementById('btnEditRecapTarget')?.addEventListener('click', openTargetConfigModal);
  document.getElementById('btnCloseTargetModal')?.addEventListener('click', closeTargetModal);
  document.getElementById('btnCancelTargetModal')?.addEventListener('click', closeTargetModal);
  targetModal?.addEventListener('click', (e) => {
    if (e.target === targetModal) closeTargetModal();
  });
  document.getElementById('inputDailyTarget')?.addEventListener('input', (e) => {
    document.getElementById('targetConfigError')?.classList.add('hidden');
    updateTargetModalPreviews(e.target.value);
  });
  document.getElementById('btnResetDefaultTarget')?.addEventListener('click', () => {
    const inp = document.getElementById('inputDailyTarget');
    if (inp) {
      inp.value = DEFAULT_DAILY_TARGET;
      updateTargetModalPreviews(DEFAULT_DAILY_TARGET);
    }
    document.getElementById('targetConfigError')?.classList.add('hidden');
  });
  document.getElementById('btnSaveTargetModal')?.addEventListener('click', async () => {
    const inp = document.getElementById('inputDailyTarget');
    const errEl = document.getElementById('targetConfigError');
    const parsed = Number(inp?.value);
    if (!Number.isFinite(parsed) || parsed <= 0) {
      if (errEl) {
        errEl.textContent = 'Masukkan nominal target harian yang valid (lebih dari Rp 0).';
        errEl.classList.remove('hidden');
      }
      return;
    }
    const normalized = Math.round(parsed);
    if (window.posAPI?.saveTarget) {
      const res = await window.posAPI.saveTarget(normalized);
      if (res && res.success) {
        currentDailyTarget = res.dailyTarget || normalized;
      } else if (res && res.error) {
        if (errEl) {
          errEl.textContent = res.error;
          errEl.classList.remove('hidden');
        }
        return;
      }
    } else {
      currentDailyTarget = normalized;
    }
    closeTargetModal();
    renderDailyTargetStrip();
    if (currentRecapData) {
      currentRecapData.dailyTarget = currentDailyTarget;
      currentRecapData.targetPerformance = computePeriodTargetPerformance(currentRecapData.daily || [], currentDailyTarget);
      if (viewRecap && !viewRecap.classList.contains('hidden')) {
        loadRecap();
      } else {
        renderPeriodTargetPanel(currentRecapData);
        renderPeriodSalesChart();
        renderPeriodTable(currentRecapData);
      }
    }
  });

  // Recap Sub-Tabs (Rincian Harian vs Performa SPD Bulanan)
  document.getElementById('rpTabDaily')?.addEventListener('click', () => switchRecapSubTab('daily'));
  document.getElementById('rpTabMonthly')?.addEventListener('click', () => switchRecapSubTab('monthly'));

  // Copy Receipt Text Button
  document.getElementById('btnCopyReceipt')?.addEventListener('click', () => {
    const pre = document.getElementById('rawReceiptContent');
    if (pre && pre.textContent && navigator.clipboard) {
      navigator.clipboard.writeText(pre.textContent).then(() => {
        const btn = document.getElementById('btnCopyReceipt');
        if (btn) {
          const original = btn.textContent;
          btn.textContent = 'Disalin';
          setTimeout(() => { btn.textContent = original; }, 1400);
        }
      }).catch(() => {});
    }
  });

  // Static Shift Sub-Tabs (Shift 1, Shift 2, Grand Total; Shift 3+ created dynamically)
  document.getElementById('tabShift1')?.addEventListener('click', () => switchShiftTab(0));
  document.getElementById('tabShift2')?.addEventListener('click', () => switchShiftTab(1));
  document.getElementById('tabGrandTotal')?.addEventListener('click', () => switchShiftTab(GRAND_TOTAL_TAB));

  // Right Panel Sub-Tabs (Daftar Struk vs Audit Shift)
  document.getElementById('rTabReceipts')?.addEventListener('click', () => switchRightPanelTab('receipts'));
  document.getElementById('rTabAudit')?.addEventListener('click', () => switchRightPanelTab('audit'));

  // Search Input
  document.getElementById('searchReceiptsInput')?.addEventListener('input', (e) => {
    currentSearchQuery = e.target.value || '';
    renderReceiptTable();
  });

  // Receipt Filter Chips
  const filterBtns = document.querySelectorAll('.filter-btn');
  filterBtns.forEach(btn => {
    btn.addEventListener('click', (e) => {
      filterBtns.forEach(b => b.classList.remove('active'));
      const target = e.currentTarget || e.target;
      target.classList.add('active');
      currentReceiptFilter = target.dataset.filter || 'semua';
      renderReceiptTable();
    });
  });

  // Denomination Calculator Inputs
  document.querySelectorAll('.denom-input').forEach(input => {
    input.addEventListener('input', () => {
      calculateDenominationsTotal(true);
    });
  });

  document.getElementById('btnResetDenom')?.addEventListener('click', () => {
    document.querySelectorAll('.denom-input').forEach(input => {
      input.value = '';
    });
    calculateDenominationsTotal(false);
    const inputKasAktual = document.getElementById('inputKasAktual');
    if (inputKasAktual && !inputKasAktual.readOnly) {
      inputKasAktual.value = '';
      updateSimulationVariance(null);
    }
  });

  document.getElementById('btnApplyDenom')?.addEventListener('click', () => {
    const total = calculateDenominationsTotal(false);
    const inputKasAktual = document.getElementById('inputKasAktual');
    if (inputKasAktual && !inputKasAktual.readOnly) {
      inputKasAktual.value = total;
      updateSimulationVariance(total);
    }
  });

  // Copy Tunai Sistem into Kas Aktual (exact OMI Variance = Kas Aktual - Tunai)
  document.getElementById('btnCopyEstimasi')?.addEventListener('click', () => {
    const activeData = getActiveShiftData();
    const tunaiSistem = activeData.tunai || 0;
    const inputKasAktual = document.getElementById('inputKasAktual');
    if (inputKasAktual && !inputKasAktual.readOnly) {
      inputKasAktual.value = tunaiSistem;
      updateSimulationVariance(tunaiSistem);
    }
  });

  // Manual Kas Aktual Input (B-09: empty "" clears simulation to null, explicit "0" evaluates as 0)
  document.getElementById('inputKasAktual')?.addEventListener('input', (e) => {
    const raw = String(e.target.value || '').replace(/\D/g, '');
    if (raw === '') {
      updateSimulationVariance(null);
      return;
    }
    const val = parseInt(raw, 10);
    updateSimulationVariance(Number.isFinite(val) ? val : null);
  });

  // Preview & Export Excel Button (Opens 4-sheet Preview Popup before saving)
  document.getElementById('btnExportExcel')?.addEventListener('click', async () => {
    const validation = applyRecapDateValidationUI();
    if (!validation.valid) {
      document.getElementById('recapDateWarningBanner')?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      return;
    }
    if (!currentRecapData) {
      await loadRecap();
    }
    if (!currentRecapData || !currentRecapData.daily || currentRecapData.daily.length === 0) {
      renderRecapWarningBanner({
        severity: 'warning',
        title: 'Belum ada data untuk diekspor',
        message: 'Tidak ditemukan transaksi pada rentang tanggal yang dipilih. Ubah tanggal atau tampilkan semua riwayat terlebih dahulu.',
        canSwap: false
      });
      return;
    }
    openExcelPreviewModal(currentRecapData);
  });

  // Excel Preview Modal Controls
  const excelModal = document.getElementById('excelPreviewModal');
  const closeExcelPreview = () => excelModal?.classList.add('hidden');
  document.getElementById('btnCloseExcelPreview')?.addEventListener('click', closeExcelPreview);
  document.getElementById('btnCancelExcelPreview')?.addEventListener('click', closeExcelPreview);
  excelModal?.addEventListener('click', (e) => {
    if (e.target === excelModal) closeExcelPreview();
  });

  document.querySelectorAll('#excelPreviewTabs .xls-sheet-tab').forEach(tab => {
    tab.addEventListener('click', () => {
      const isTitanMode = currentExcelPreviewMode === 'titan';
      currentPreviewSheet = tab.dataset.sheet || (isTitanMode ? 'titan_sku' : 'daily');
      previewShowAllRows = false;
      const scopeSelector = isTitanMode
        ? '#excelPreviewTabsTitan .xls-sheet-tab'
        : '#excelPreviewTabsRecap .xls-sheet-tab';
      document.querySelectorAll(scopeSelector).forEach(t => {
        t.classList.toggle('active', t === tab);
      });
      renderExcelPreviewSheet();
    });
  });

  document.getElementById('btnConfirmExportExcel')?.addEventListener('click', executeConfirmedExcelExport);
  document.getElementById('btnConfirmExportExcelTop')?.addEventListener('click', executeConfirmedExcelExport);

  // Period Recap Date Presets (scoped to #viewRecap so View 3 presets remain isolated)
  const formatYMD = (d) => formatLocalYMD(d);

  const setActiveRecapPreset = (activeId) => {
    document.querySelectorAll('#viewRecap .preset-btn').forEach(btn => {
      btn.classList.toggle('active', btn.id === activeId);
    });
  };

  const applyPresetFilter = (activeId, startDateStr, endDateStr) => {
    setActiveRecapPreset(activeId);
    const inputStart = document.getElementById('startDate');
    const inputEnd = document.getElementById('endDate');
    if (inputStart) inputStart.value = startDateStr || '';
    if (inputEnd) inputEnd.value = endDateStr || '';
    loadRecap();
  };

  document.getElementById('btnPresetThisWeek')?.addEventListener('click', () => {
    const now = new Date();
    const day = now.getDay();
    const diffToMon = now.getDate() - day + (day === 0 ? -6 : 1);
    const mon = new Date(now.getFullYear(), now.getMonth(), diffToMon);
    const sun = new Date(mon.getFullYear(), mon.getMonth(), mon.getDate() + 6);
    applyPresetFilter('btnPresetThisWeek', formatYMD(mon), formatYMD(sun));
  });

  document.getElementById('btnPresetLastWeek')?.addEventListener('click', () => {
    const now = new Date();
    const day = now.getDay();
    const diffToMon = now.getDate() - day + (day === 0 ? -6 : 1) - 7;
    const mon = new Date(now.getFullYear(), now.getMonth(), diffToMon);
    const sun = new Date(mon.getFullYear(), mon.getMonth(), mon.getDate() + 6);
    applyPresetFilter('btnPresetLastWeek', formatYMD(mon), formatYMD(sun));
  });

  document.getElementById('btnPresetThisMonth')?.addEventListener('click', () => {
    const now = new Date();
    const start = new Date(now.getFullYear(), now.getMonth(), 1);
    const end = new Date(now.getFullYear(), now.getMonth() + 1, 0);
    applyPresetFilter('btnPresetThisMonth', formatYMD(start), formatYMD(end));
  });

  document.getElementById('btnPresetLastMonth')?.addEventListener('click', () => {
    const now = new Date();
    const start = new Date(now.getFullYear(), now.getMonth() - 1, 1);
    const end = new Date(now.getFullYear(), now.getMonth(), 0);
    applyPresetFilter('btnPresetLastMonth', formatYMD(start), formatYMD(end));
  });

  document.getElementById('btnPresetAll')?.addEventListener('click', () => {
    applyPresetFilter('btnPresetAll', '', '');
  });

  // Real-time Date Input Validation
  const onDateInputChanged = () => {
    setActiveRecapPreset('');
    applyRecapDateValidationUI();
  };
  document.getElementById('startDate')?.addEventListener('change', onDateInputChanged);
  document.getElementById('endDate')?.addEventListener('change', onDateInputChanged);

  // Swap Reversed Dates & Reset Quick Actions inside Warning Banner
  document.getElementById('btnSwapRecapDates')?.addEventListener('click', () => {
    const inputStart = document.getElementById('startDate');
    const inputEnd = document.getElementById('endDate');
    if (inputStart && inputEnd) {
      const tmp = inputStart.value;
      inputStart.value = inputEnd.value;
      inputEnd.value = tmp;
      setActiveRecapPreset('');
      loadRecap();
    }
  });

  document.getElementById('btnResetRecapDates')?.addEventListener('click', () => {
    applyPresetFilter('btnPresetAll', '', '');
  });

  document.getElementById('btnFilterPeriod')?.addEventListener('click', () => {
    setActiveRecapPreset('');
    loadRecap();
  });

  // Chart Series Mode Controls
  const bindSeriesBtn = (id, mode) => {
    document.getElementById(id)?.addEventListener('click', () => {
      currentChartSeries = mode;
      document.getElementById('btnChartSeriesTotal')?.classList.toggle('active', mode === 'total');
      document.getElementById('btnChartSeriesChannels')?.classList.toggle('active', mode === 'channels');
      renderPeriodSalesChart();
    });
  };
  bindSeriesBtn('btnChartSeriesTotal', 'total');
  bindSeriesBtn('btnChartSeriesChannels', 'channels');

  // Chart Granularity Controls (Harian | Mingguan | Bulanan | Tahunan)
  const granMap = {
    btnChartGranDaily: 'daily',
    btnChartGranWeekly: 'weekly',
    btnChartGranMonthly: 'monthly',
    btnChartGranYearly: 'yearly'
  };
  Object.entries(granMap).forEach(([id, gran]) => {
    document.getElementById(id)?.addEventListener('click', () => {
      userSelectedChartGranularity = true;
      setChartGranularityUI(gran);
      renderPeriodSalesChart();
    });
  });

  // ============================================================================
  // VIEW 3 (TITAN) Event Bindings
  // ============================================================================
  const setActiveTitanPreset = (activeId) => {
    document.querySelectorAll('#viewTitan .preset-btn').forEach(btn => {
      btn.classList.toggle('active', btn.id === activeId);
    });
  };

  const applyTitanPreset = (activeId, presetKey) => {
    setActiveTitanPreset(activeId);
    const range = computeTitanPresetRange(presetKey, currentAvailableDates);
    const inputStart = document.getElementById('titanStartDate');
    const inputEnd = document.getElementById('titanEndDate');
    if (inputStart) inputStart.value = range.startDate;
    if (inputEnd) inputEnd.value = range.endDate;
    loadTitanRecap();
  };

  const titanPresetBindings = [
    ['btnTitanPresetToday', 'today'],
    ['btnTitanPreset7D', '7d'],
    ['btnTitanPreset1M', '1m'],
    ['btnTitanPreset3M', '3m'],
    ['btnTitanPreset6M', '6m'],
    ['btnTitanPreset1Y', '1y'],
    ['btnTitanPresetAll', 'all']
  ];
  titanPresetBindings.forEach(([id, key]) => {
    document.getElementById(id)?.addEventListener('click', () => applyTitanPreset(id, key));
  });

  const onTitanDateInputChanged = () => {
    setActiveTitanPreset('');
    applyTitanDateValidationUI();
  };
  document.getElementById('titanStartDate')?.addEventListener('change', onTitanDateInputChanged);
  document.getElementById('titanEndDate')?.addEventListener('change', onTitanDateInputChanged);

  document.getElementById('btnFilterTitan')?.addEventListener('click', () => {
    setActiveTitanPreset('');
    loadTitanRecap();
  });

  document.getElementById('btnSwapTitanDates')?.addEventListener('click', () => {
    const inputStart = document.getElementById('titanStartDate');
    const inputEnd = document.getElementById('titanEndDate');
    if (inputStart && inputEnd) {
      const tmp = inputStart.value;
      inputStart.value = inputEnd.value;
      inputEnd.value = tmp;
      setActiveTitanPreset('');
      loadTitanRecap();
    }
  });

  document.getElementById('btnResetTitanDates')?.addEventListener('click', () => {
    applyTitanPreset('btnTitanPresetAll', 'all');
  });

  document.getElementById('btnTitanSeriesSales')?.addEventListener('click', () => {
    currentTitanSeries = 'sales';
    document.getElementById('btnTitanSeriesSales')?.classList.add('active');
    document.getElementById('btnTitanSeriesQty')?.classList.remove('active');
    renderTitanTrendChart();
  });
  document.getElementById('btnTitanSeriesQty')?.addEventListener('click', () => {
    currentTitanSeries = 'qty';
    document.getElementById('btnTitanSeriesQty')?.classList.add('active');
    document.getElementById('btnTitanSeriesSales')?.classList.remove('active');
    renderTitanTrendChart();
  });

  const titanGranMap = {
    btnTitanGranDaily: 'daily',
    btnTitanGranWeekly: 'weekly',
    btnTitanGranMonthly: 'monthly',
    btnTitanGranQuarterly: 'quarterly',
    btnTitanGranSemiannual: 'semiannual',
    btnTitanGranYearly: 'yearly'
  };
  Object.entries(titanGranMap).forEach(([id, gran]) => {
    document.getElementById(id)?.addEventListener('click', () => {
      userSelectedTitanGranularity = true;
      setTitanGranularityUI(gran);
      renderTitanTrendChart();
    });
  });

  document.getElementById('tTabSku')?.addEventListener('click', () => switchTitanSubTab('sku'));
  document.getElementById('tTabDaily')?.addEventListener('click', () => switchTitanSubTab('daily'));

  document.getElementById('searchTitanSkuInput')?.addEventListener('input', (e) => {
    currentTitanSearch = e.target.value || '';
    renderTitanSkuTable();
  });

  document.getElementById('sortTitanSkuSelect')?.addEventListener('change', (e) => {
    currentTitanSort = e.target.value || 'omzet';
    renderTitanSkuTable();
  });

  document.getElementById('btnExportTitanExcel')?.addEventListener('click', async () => {
    const validation = applyTitanDateValidationUI();
    if (!validation.valid) {
      document.getElementById('titanDateWarningBanner')?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      return;
    }
    if (!currentTitanRecapData) {
      await loadTitanRecap();
    }
    if (!currentTitanRecapData || !currentTitanRecapData.daily || currentTitanRecapData.daily.length === 0) {
      renderTitanWarningBanner({
        severity: 'warning',
        title: 'Belum ada data TITAN untuk diekspor',
        message: 'Tidak ditemukan transaksi pada rentang tanggal yang dipilih. Ubah tanggal atau tampilkan semua riwayat terlebih dahulu.',
        canSwap: false
      });
      return;
    }
    openTitanExcelPreviewModal(currentTitanRecapData);
  });

  // Folder Auto-Watch Live Refresh Listener (also refreshes date dropdown for new store-day logs)
  window.posAPI.onFolderChanged((payload) => {
    currentRecapData = null;
    currentTitanRecapData = null;
    recapRequestId++;
    titanRequestId++;

    if (payload && Array.isArray(payload.availableDates)) {
      updateFolderUI(payload);
    }
    const currentDate = document.getElementById('dateSelect')?.value;
    if (currentDate) {
      loadDate(currentDate, true);
    }
    if (viewRecap && !viewRecap.classList.contains('hidden')) {
      loadRecap();
    }
    if (viewTitan && !viewTitan.classList.contains('hidden')) {
      loadTitanRecap();
    }
  });

  // Initial State Load
  const init = await window.posAPI.getInitialState();
  if (init) {
    currentDailyTarget = normalizeDailyTarget(init.dailyTarget);
    applyTheme(init.theme || 'light', false);
    updateFolderUI(init);
    if (init.availableDates && init.availableDates.length > 0) {
      loadDate(init.availableDates[0]);
    } else {
      renderDailyTargetStrip();
    }
  }
}

function updateFolderUI(data) {
  currentAvailableDates = Array.isArray(data.availableDates) ? [...data.availableDates] : [];

  const lblPath = document.getElementById('lblWatchedPath');
  if (lblPath) {
    lblPath.textContent = data.watchedFolder || 'Belum memilih folder';
    lblPath.title = data.watchedFolder || '';
  }

  const select = document.getElementById('dateSelect');
  if (select) {
    const prevVal = select.value;
    select.innerHTML = '';
    const dates = data.availableDates || [];
    if (dates.length === 0) {
      const opt = document.createElement('option');
      opt.value = '';
      opt.textContent = 'Tidak ada log .TXT';
      select.appendChild(opt);
    } else {
      dates.forEach(d => {
        const opt = document.createElement('option');
        opt.value = d;
        const std = toStandardDateKey(d);
        opt.textContent = std.length === 8 ? `${std.substring(6, 8)}-${std.substring(4, 6)}-${std.substring(0, 4)}` : d;
        select.appendChild(opt);
      });
      if (prevVal && dates.includes(prevVal)) {
        select.value = prevVal;
      }
    }
  }

  // Update Security Guard Modal list
  const auditList = document.getElementById('blockedFilesList');
  if (auditList) {
    auditList.innerHTML = '';
    const files = data.blockedFiles || [];
    if (files.length === 0) {
      auditList.innerHTML = '<div class="p-4 text-center ui-text-muted ui-subtle">Tidak ada file mencurigakan yang diblokir. Folder 100% aman.</div>';
    } else {
      files.forEach(f => {
        const item = document.createElement('div');
        item.className = 'blocked-item flex items-center justify-between gap-3 px-3 py-2 text-xs font-mono';
        item.innerHTML = `
          <span class="truncate font-semibold" style="color:var(--danger-text);">${escapeHtml(f.file || f.filename)}</span>
          <span class="pill-danger px-2 py-0.5 rounded text-[10px] uppercase font-semibold flex-shrink-0">${escapeHtml(f.reason)}</span>
        `;
        auditList.appendChild(item);
      });
    }
  }

  const badgeSec = document.getElementById('badgeSecurityText');
  if (badgeSec) {
    const blockedCount = (data.blockedFiles || []).length;
    badgeSec.textContent = blockedCount > 0
      ? `Watch · ${data.validFilesCount || 0} Valid (${blockedCount} Diblokir)`
      : `Watch · ${data.validFilesCount || 0} Log Valid`;
  }
}

async function loadDate(dateKey, preserveActiveTab = false) {
  if (!dateKey) return;
  const reqId = ++dateLoadRequestId;
  const res = await window.posAPI.loadDate(dateKey);
  if (reqId !== dateLoadRequestId) return;
  if (res && Array.isArray(res.shifts)) {
    currentShifts = res.shifts;
    updateSubTabs();

    if (preserveActiveTab) {
      if (currentActiveShift === GRAND_TOTAL_TAB) {
        switchShiftTab(GRAND_TOTAL_TAB);
        return;
      }
      if (typeof currentActiveShift === 'number' && currentActiveShift < currentShifts.length) {
        switchShiftTab(currentActiveShift);
        return;
      }
    }
    switchShiftTab(0);
  }
}

function buildShiftTabInnerHtml(shiftObj, index) {
  const num = shiftObj.shift != null ? shiftObj.shift : (index + 1);
  const kasir = shiftObj.namaKasir || shiftObj.idKasir || 'Kasir';
  const isClosed = Boolean(shiftObj.isClosed);
  const dotColor = isClosed ? 'var(--text-faint)' : 'var(--success)';
  const statusWord = isClosed ? 'CLOSED' : 'ACTIVE';
  return `
    <span class="w-1.5 h-1.5 rounded-full flex-shrink-0" style="background:${dotColor};"></span>
    <span>Shift ${escapeHtml(num)}</span>
    <span class="opacity-75 font-normal">· ${escapeHtml(kasir)}</span>
    <span class="text-[10px] font-mono opacity-80">${statusWord}</span>
  `;
}

function updateSubTabs() {
  const tab1 = document.getElementById('tabShift1');
  const tab2 = document.getElementById('tabShift2');
  const extraContainer = document.getElementById('extraShiftTabs');
  const tabGrand = document.getElementById('tabGrandTotal');

  if (tab1) {
    if (currentShifts[0]) {
      tab1.classList.remove('hidden');
      tab1.dataset.shiftTarget = '0';
      tab1.innerHTML = buildShiftTabInnerHtml(currentShifts[0], 0);
    } else {
      tab1.classList.add('hidden');
    }
  }

  if (tab2) {
    if (currentShifts[1]) {
      tab2.classList.remove('hidden');
      tab2.dataset.shiftTarget = '1';
      tab2.innerHTML = buildShiftTabInnerHtml(currentShifts[1], 1);
    } else {
      tab2.classList.add('hidden');
    }
  }

  // Render Shift 3, 4, ... N dynamically
  if (extraContainer) {
    extraContainer.innerHTML = '';
    for (let i = 2; i < currentShifts.length; i++) {
      const btn = document.createElement('button');
      btn.id = `tabShift${i + 1}`;
      btn.type = 'button';
      btn.className = 'shift-tab px-3 py-1 text-xs font-semibold flex items-center gap-1.5';
      btn.dataset.shiftTarget = String(i);
      btn.innerHTML = buildShiftTabInnerHtml(currentShifts[i], i);
      btn.addEventListener('click', () => switchShiftTab(i));
      extraContainer.appendChild(btn);
    }
  }

  if (tabGrand) {
    tabGrand.dataset.shiftTarget = GRAND_TOTAL_TAB;
    const countLabel = currentShifts.length > 0 ? ` (${currentShifts.length} Shift)` : '';
    tabGrand.innerHTML = `<span>Grand Total Harian${countLabel}</span>`;
  }
}

function switchShiftTab(target) {
  currentActiveShift = target;
  const targetStr = String(target);
  document.querySelectorAll('#shiftTabsContainer .shift-tab').forEach(tab => {
    tab.classList.toggle('active', tab.dataset.shiftTarget === targetStr);
  });

  renderShiftView();
}

function renderShiftView() {
  const activeData = getActiveShiftData();
  const isGrandTotal = currentActiveShift === GRAND_TOTAL_TAB;
  const totalPayments = activeData.totalPembayaranMasuk || 0;

  // 1. Operational Pills & Auto-Audit Badge
  renderOperationalPills(activeData);

  // 2. Unified 6-Column KPI Metric Strip
  const emoneyMetrics = calculatePaymentCardMetrics(activeData.emoneyQris, totalPayments, activeData.paymentCounts?.emoneyQris);
  const tunaiMetrics = calculatePaymentCardMetrics(activeData.tunai, totalPayments, activeData.paymentCounts?.tunai);
  const cardAmt = (activeData.creditCard || 0) + (activeData.debitCard || 0);
  const cardCnt = (activeData.paymentCounts?.creditCard || 0) + (activeData.paymentCounts?.debitCard || 0);
  const cardMetrics = calculatePaymentCardMetrics(cardAmt, totalPayments, cardCnt);
  const creditMetrics = calculatePaymentCardMetrics(activeData.kreditAnggota, totalPayments, activeData.paymentCounts?.kreditAnggota);

  const setText = (id, text) => {
    const el = document.getElementById(id);
    if (el) el.textContent = text;
  };

  setText('cardTotalNominal', formatRupiah(totalPayments));
  const pulsaVal = activeData.penjPulsa || 0;
  setText('cardTotalSub', pulsaVal > 0
    ? `Bersih: ${formatRupiah(activeData.penjualanBersihPOS)} · Pulsa ${formatRupiah(pulsaVal)}`
    : `Penj. Bersih: ${formatRupiah(activeData.penjualanBersihPOS)}`
  );

  setText('cardTunaiNominal', formatRupiah(tunaiMetrics.amount));
  setText('cardTunaiPct', `${tunaiMetrics.percentage}%`);
  setText('cardTunaiSub', `${tunaiMetrics.count} struk`);

  setText('cardEmoneyNominal', formatRupiah(emoneyMetrics.amount));
  setText('cardEmoneyPct', `${emoneyMetrics.percentage}%`);
  setText('cardEmoneySub', `${emoneyMetrics.count} struk`);

  setText('cardKartuNominal', formatRupiah(cardMetrics.amount));
  setText('cardKartuPct', `${cardMetrics.percentage}%`);
  setText('cardKartuSub', `CC ${formatRupiah(activeData.creditCard)} · DC ${formatRupiah(activeData.debitCard)}`);

  setText('cardKreditNominal', formatRupiah(creditMetrics.amount));
  setText('cardKreditPct', `${creditMetrics.percentage}%`);
  setText('cardKreditSub', `${creditMetrics.count} transaksi`);

  const voucherAmt = activeData.voucher || 0;
  const voucherCnt = activeData.paymentCounts?.voucher || 0;
  const pointAmt = activeData.pointBelanja || 0;
  setText('cardVoucherNominal', formatRupiah(voucherAmt));
  setText('cardVoucherSub', pointAmt > 0
    ? `${voucherCnt} voucher · Point ${formatRupiah(pointAmt)}`
    : `${voucherCnt} struk voucher`
  );

  // 2.5 Reach Target Harian Strip (Always reflects Full Day Net Sales vs Daily Target)
  renderDailyTargetStrip();

  // 3. Left Panel: Slip Penjualan & Cash Drawer Ledger
  const slipMeta = isGrandTotal
    ? `${activeData.namaKasir || 'Grand Total'} · ${activeData.totalStruk || 0} struk`
    : `Shift ${activeData.shift || 1} · Kasir ${activeData.namaKasir || '-'} · ${activeData.isClosed ? 'CLOSED' : 'ACTIVE'} · ${activeData.totalStruk || 0} struk`;
  setText('lblSlipSubMeta', slipMeta);

  setText('lblPenjBersih', formatRupiah(activeData.penjualanBersihPOS));
  setText('lblPenjPulsa', formatRupiah(activeData.penjPulsa));
  setText('lblPotProduk', formatRupiah(activeData.potProduk));

  const rowPotGwp = document.getElementById('rowPotGwp');
  if (rowPotGwp) {
    rowPotGwp.classList.toggle('hidden', !(activeData.potGWP > 0));
  }
  setText('lblPotGwp', formatRupiah(activeData.potGWP));
  setText('lblDiscStruk', formatRupiah(activeData.discTotStruk));
  setText('lblVoucher', formatRupiah(voucherAmt));
  setText('lblCashAwal', formatRupiah(activeData.cashAwal));
  setText('lblTunaiSistem', formatRupiah(activeData.tunai));
  setText('lblEstimasiLaci', formatRupiah((activeData.cashAwal || 0) + (activeData.tunai || 0)));

  // Kas Aktual & Simulator lock state
  const inputKasAktual = document.getElementById('inputKasAktual');
  const kasStatus = document.getElementById('lblKasStatus');
  const btnCopyEstimasi = document.getElementById('btnCopyEstimasi');
  const btnApplyDenom = document.getElementById('btnApplyDenom');

  const isLocked = isGrandTotal || Boolean(activeData.isClosed);
  if (inputKasAktual) {
    inputKasAktual.value = activeData.kasAktual != null ? activeData.kasAktual : '';
    inputKasAktual.readOnly = isLocked;
  }
  if (btnCopyEstimasi) btnCopyEstimasi.disabled = isLocked;
  if (btnApplyDenom) btnApplyDenom.disabled = isLocked;

  if (kasStatus) {
    if (isGrandTotal) {
      kasStatus.textContent = 'Gabungan Shift';
      kasStatus.className = 'pill-neutral px-2 py-0.5 rounded text-[11px] font-mono font-medium';
    } else if (activeData.isClosed) {
      kasStatus.textContent = 'CLOSED · Terkunci';
      kasStatus.className = 'pill-neutral px-2 py-0.5 rounded text-[11px] font-mono font-medium';
    } else {
      kasStatus.textContent = 'ACTIVE · Simulasi';
      kasStatus.className = 'pill-success px-2 py-0.5 rounded text-[11px] font-mono font-medium';
    }
  }

  // Restore saved denomination inputs (if any) without mutating closed shift Kas Aktual
  const savedDenoms = (!isGrandTotal && activeData.simulatedDenominations) ? activeData.simulatedDenominations : {};
  document.querySelectorAll('.denom-input').forEach(input => {
    const nom = input.dataset.denom;
    const savedVal = savedDenoms[nom];
    input.value = savedVal && savedVal > 0 ? savedVal : '';
  });
  calculateDenominationsTotal(false);

  updateVarianceBadge(activeData.variance);

  // 4. Right Panel: Receipt Table & On-Screen Shift Audit Tab
  renderReceiptTable();
  renderShiftAuditPanel();
}

function renderDailyTargetStrip() {
  const dot = document.getElementById('dailyTargetDot');
  const bar = document.getElementById('dailyTargetBar');
  const pctEl = document.getElementById('dailyTargetPct');
  const ratioEl = document.getElementById('dailyTargetRatioText');
  const shiftNoteEl = document.getElementById('dailyTargetShiftNote');
  const badgeEl = document.getElementById('dailyTargetDeltaBadge');
  if (!ratioEl || !badgeEl) return;

  const target = normalizeDailyTarget(currentDailyTarget);
  const hasDayData = Array.isArray(currentShifts) && currentShifts.length > 0;
  const dayCombined = hasDayData ? combineShifts(currentShifts) : { penjualanBersihPOS: 0, shiftCount: 0 };
  const evalRes = evaluateDailyTarget(dayCombined.penjualanBersihPOS, target, hasDayData);

  ratioEl.textContent = `${formatRupiah(evalRes.actual)} / ${formatRupiah(target)}`;

  if (!hasDayData) {
    if (pctEl) pctEl.textContent = '0.0%';
    if (bar) { bar.style.width = '0%'; bar.style.background = 'var(--text-faint)'; }
    if (dot) dot.style.background = 'var(--text-faint)';
    badgeEl.className = 'pill-neutral px-2.5 py-0.5 rounded-md font-mono font-semibold tnum whitespace-nowrap';
    badgeEl.textContent = 'Belum ada data';
    if (shiftNoteEl) shiftNoteEl.textContent = '';
    return;
  }

  const clampedPct = Math.max(0, Math.min(100, evalRes.pct));
  if (pctEl) pctEl.textContent = `${evalRes.pct.toFixed(1)}%`;

  const colorVar = evalRes.reached
    ? 'var(--success)'
    : (evalRes.pct >= 75 ? 'var(--warning)' : 'var(--danger)');
  if (bar) {
    bar.style.width = `${clampedPct}%`;
    bar.style.background = colorVar;
  }
  if (dot) dot.style.background = colorVar;

  if (evalRes.diff > 0) {
    badgeEl.className = 'pill-success px-2.5 py-0.5 rounded-md font-mono font-semibold tnum whitespace-nowrap';
    badgeEl.textContent = `TERCAPAI · +${formatRupiah(evalRes.diff)}`;
  } else if (evalRes.diff === 0) {
    badgeEl.className = 'pill-success px-2.5 py-0.5 rounded-md font-mono font-semibold tnum whitespace-nowrap';
    badgeEl.textContent = 'PAS TARGET · Rp 0';
  } else {
    badgeEl.className = 'pill-danger px-2.5 py-0.5 rounded-md font-mono font-semibold tnum whitespace-nowrap';
    badgeEl.textContent = `KURANG · -${formatRupiah(Math.abs(evalRes.diff))}`;
  }

  if (shiftNoteEl) {
    if (currentActiveShift === GRAND_TOTAL_TAB) {
      shiftNoteEl.textContent = `Gabungan ${currentShifts.length} shift hari ini`;
    } else {
      const sObj = currentShifts[currentActiveShift];
      const sNet = sObj ? (sObj.penjualanBersihPOS || 0) : 0;
      const sPct = target > 0 ? Math.round((sNet / target) * 1000) / 10 : 0;
      shiftNoteEl.textContent = `Kontribusi Shift ${sObj?.shift || (currentActiveShift + 1)}: ${formatRupiah(sNet)} (${sPct.toFixed(1)}%)`;
    }
  }
}

function renderOperationalPills(activeData) {
  const badgeBatal = document.getElementById('badgeStrukBatal');
  if (badgeBatal) {
    const batalCount = activeData.totStrukBatal || 0;
    if (batalCount > 0) {
      badgeBatal.textContent = `${batalCount} Struk Batal`;
      badgeBatal.classList.remove('hidden');
    } else {
      badgeBatal.classList.add('hidden');
    }
  }

  const badgeRp25 = document.getElementById('badgeRp25Info');
  if (badgeRp25) {
    badgeRp25.classList.toggle('hidden', !activeData.hasRp25Units);
  }

  const badgeShortCard = document.getElementById('badgeShortCardInfo');
  if (badgeShortCard) {
    const count = (activeData.shortCardAlerts || []).length;
    if (count > 0) {
      badgeShortCard.textContent = `${count} Kartu EDC Pendek`;
      badgeShortCard.classList.remove('hidden');
    } else {
      badgeShortCard.classList.add('hidden');
    }
  }

  const badgeAudit = document.getElementById('badgeAuditStatus');
  const dotAudit = document.getElementById('badgeAuditDot');
  const textAudit = document.getElementById('badgeAuditText');
  const status = activeData.reconciliationAudit?.status || (activeData.isClosed ? 'VERIFIED' : 'LIVE_OK');

  if (badgeAudit && dotAudit && textAudit) {
    const baseCls = 'px-2.5 py-1 rounded-md font-semibold inline-flex items-center gap-1.5 hover:opacity-90 transition-opacity whitespace-nowrap';
    if (status === 'VERIFIED') {
      badgeAudit.className = `pill-success ${baseCls}`;
      dotAudit.style.background = 'var(--success)';
      textAudit.textContent = 'Cocok 100% dgn Slip POS';
    } else if (status === 'DISCREPANCY') {
      const discCount = (activeData.reconciliationAudit?.discrepancies || []).length
        + (activeData.reconciliationAudit?.flaggedReceipts || []).length;
      badgeAudit.className = `pill-danger ${baseCls}`;
      dotAudit.style.background = 'var(--danger)';
      textAudit.textContent = `Cek Audit (${discCount} Temuan)`;
    } else {
      badgeAudit.className = `pill-primary ${baseCls}`;
      dotAudit.style.background = 'var(--primary)';
      textAudit.textContent = 'Shift Aktif · Hitung Live';
    }
  }
}

function updateVarianceBadge(variance) {
  const badge = document.getElementById('badgeVarianceStatus');
  if (!badge) return;

  const baseCls = 'badge-variance px-2.5 py-1 rounded-md text-xs font-mono font-semibold tnum whitespace-nowrap';
  if (variance === null || variance === undefined) {
    badge.className = `${baseCls} pill-neutral`;
    badge.textContent = 'BELUM DIHITUNG';
  } else if (variance === 0) {
    badge.className = `${baseCls} pill-success`;
    badge.textContent = `PAS · ${formatRupiah(0)}`;
  } else if (variance > 0) {
    badge.className = `${baseCls} pill-primary`;
    badge.textContent = `LEBIH · +${formatRupiah(variance)}`;
  } else {
    badge.className = `${baseCls} pill-danger`;
    badge.textContent = `KURANG · ${formatRupiah(variance)}`;
  }
}

function scheduleSaveSimulation(simKey, payload) {
  if (!simKey || typeof window === 'undefined' || !window.posAPI?.saveSimulation) return;
  const prevTimer = simSaveTimers.get(simKey);
  if (prevTimer) clearTimeout(prevTimer);
  const timer = setTimeout(() => {
    simSaveTimers.delete(simKey);
    window.posAPI.saveSimulation(payload);
  }, 250);
  simSaveTimers.set(simKey, timer);
}

function updateSimulationVariance(kasAktual) {
  if (currentActiveShift === GRAND_TOTAL_TAB) return;
  const activeData = currentShifts[currentActiveShift];
  if (!activeData || activeData.isClosed) return;

  const tunai = activeData.tunai || 0;
  let normalizedKas = null;
  let variance = null;
  if (kasAktual !== null && kasAktual !== undefined && kasAktual !== '' && Number.isFinite(Number(kasAktual))) {
    normalizedKas = Math.max(0, Number(kasAktual));
    variance = normalizedKas - tunai;
  }

  activeData.kasAktual = normalizedKas;
  activeData.variance = variance;
  updateVarianceBadge(variance);

  const dateKey = document.getElementById('dateSelect')?.value;
  if (dateKey) {
    const simKey = `${dateKey}_${activeData.shift || (currentActiveShift + 1)}`;
    const denoms = getDenominationCounts();
    activeData.simulatedKasAktual = normalizedKas;
    activeData.simulatedDenominations = denoms;
    scheduleSaveSimulation(simKey, {
      simKey,
      kasAktual: normalizedKas,
      denominations: denoms
    });
  }
}

function calculateDenominationsTotal(syncToInput = false) {
  const counts = getDenominationCounts();
  let total = 0;
  for (const [nominal, count] of Object.entries(counts)) {
    const sub = parseInt(nominal, 10) * count;
    total += sub;
    const subEl = document.getElementById(`denomSub_${nominal}`);
    if (subEl) {
      subEl.textContent = sub > 0 ? formatRupiah(sub) : 'Rp 0';
      subEl.style.color = sub > 0 ? 'var(--success-text)' : 'var(--text-muted)';
      subEl.style.fontWeight = sub > 0 ? '700' : '400';
    }
  }
  const calcTotalEl = document.getElementById('denomCalculatedTotal');
  if (calcTotalEl) {
    calcTotalEl.textContent = formatRupiah(total);
  }
  if (syncToInput) {
    const inputKasAktual = document.getElementById('inputKasAktual');
    if (inputKasAktual && !inputKasAktual.readOnly) {
      const hasAnyDenomInput = Array.from(document.querySelectorAll('.denom-input')).some(inp => String(inp.value || '').trim() !== '');
      if (!hasAnyDenomInput) {
        inputKasAktual.value = '';
        updateSimulationVariance(null);
      } else {
        inputKasAktual.value = total;
        updateSimulationVariance(total);
      }
    }
  }
  return total;
}

function getDenominationCounts() {
  const counts = {};
  document.querySelectorAll('.denom-input').forEach(input => {
    const nom = input.dataset.denom;
    const parsed = parseInt(input.value, 10);
    counts[nom] = Number.isFinite(parsed) ? Math.max(0, parsed) : 0;
  });
  return counts;
}

function buildPaymentBadgeHtml(receipt) {
  const payments = receipt.payments || [];
  if (payments.length === 0) {
    return '<span class="pill-danger inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-semibold">TIDAK TERBACA</span>';
  }

  if (payments.length > 1) {
    const tokens = [];
    for (const p of payments) {
      const t = shortTokenForPayment(p.type);
      if (!tokens.includes(t)) tokens.push(t);
    }
    const hasVoucher = payments.some(p => p.type === 'VOUCHER' || p.type === 'POINT_BELANJA');
    const pillCls = hasVoucher ? 'pill-voucher' : 'pill-primary';
    return `<span class="${pillCls} inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-semibold">Split · ${escapeHtml(tokens.join(' + '))}</span>`;
  }

  const pType = payments[0].type;
  if (pType === 'TUNAI') {
    return '<span class="pill-success inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-semibold">Tunai</span>';
  }
  if (pType === 'EMONEY_QRIS') {
    return '<span class="pill-teal inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-semibold">QRIS / E-Money</span>';
  }
  if (pType === 'CREDIT_CARD') {
    return '<span class="pill-indigo inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-semibold">Kartu Kredit</span>';
  }
  if (pType === 'DEBIT_CARD') {
    return '<span class="pill-primary inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-semibold">Kartu Debit</span>';
  }
  if (pType === 'KREDIT') {
    return '<span class="pill-warning inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-semibold">Kredit Anggota</span>';
  }
  if (pType === 'VOUCHER') {
    return '<span class="pill-voucher inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-semibold">Voucher Toko</span>';
  }
  if (pType === 'POINT_BELANJA') {
    return '<span class="pill-voucher inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-semibold">Point Belanja</span>';
  }
  return `<span class="pill-neutral inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-semibold">${escapeHtml(pType)}</span>`;
}

function renderReceiptTable() {
  const tbody = document.getElementById('tbodyReceipts');
  const countEl = document.getElementById('lblReceiptTabCount');
  if (!tbody) return;
  tbody.innerHTML = '';

  const allReceipts = getActiveReceipts();
  const filtered = filterReceipts(allReceipts, currentReceiptFilter, currentSearchQuery);

  if (countEl) {
    countEl.textContent = filtered.length === allReceipts.length
      ? `(${allReceipts.length})`
      : `(${filtered.length}/${allReceipts.length})`;
  }

  if (filtered.length === 0) {
    tbody.innerHTML = `
      <tr>
        <td colspan="5" class="text-center py-10 ui-text-muted">
          <div class="space-y-1">
            <div class="text-xs font-semibold ui-text-secondary">Tidak ada struk yang cocok</div>
            <div class="text-[11px]">Coba ubah filter pembayaran atau kata kunci pencarian di atas.</div>
          </div>
        </td>
      </tr>`;
    return;
  }

  const isGrandTotal = currentActiveShift === GRAND_TOTAL_TAB;

  filtered.forEach(r => {
    const tr = document.createElement('tr');
    tr.className = 'receipt-row cursor-pointer';

    const payments = r.payments || [];
    const hasShortCard = payments.some(p => p.isShortCard || p.details?.isShortCard);
    const hasAuditWarn = r.audit && r.audit.status === 'WARNING';
    const diskonTotal = (r.potProduk || 0) + (r.potGWP || 0) + (r.discTotStruk || 0);
    const isLargeDiscount = diskonTotal >= 25000;

    let flagBadge = '';
    if (hasAuditWarn) {
      flagBadge = '<span class="pill-danger ml-1.5 px-1.5 py-0.5 rounded text-[10px] font-semibold" title="Perlu dicek: ada anomali perhitungan struk">Cek</span>';
    } else if (hasShortCard) {
      flagBadge = '<span class="pill-warning ml-1.5 px-1.5 py-0.5 rounded text-[10px] font-semibold" title="Nomor kartu EDC pendek (<12 digit)">EDC</span>';
    }

    const shiftPrefix = isGrandTotal && r._shiftNo
      ? `<span class="pill-neutral mr-1 px-1 py-0.5 rounded text-[10px]">S${escapeHtml(r._shiftNo)}</span>`
      : '';

    let diskonCell = '<span class="ui-text-faint">-</span>';
    if (isLargeDiscount) {
      diskonCell = `<span class="pill-danger px-1.5 py-0.5 rounded text-[11px] font-semibold" title="Potongan besar (>= Rp 25.000)">-${formatRupiah(diskonTotal)}</span>`;
    } else if (diskonTotal > 0) {
      diskonCell = `<span class="font-medium" style="color:var(--danger-text);">-${formatRupiah(diskonTotal)}</span>`;
    }

    tr.innerHTML = `
      <td class="py-2 px-3 font-semibold ui-text whitespace-nowrap">
        ${shiftPrefix}<span style="color:var(--primary-text);">#${escapeHtml(r.receiptNumber || r.receiptIndex || '-')}</span>${flagBadge}
      </td>
      <td class="py-2 px-3 ui-text-muted whitespace-nowrap">${escapeHtml(r.time || r.jam || '-')}</td>
      <td class="py-2 px-3 whitespace-nowrap">${buildPaymentBadgeHtml(r)}</td>
      <td class="py-2 px-3 text-right whitespace-nowrap">${diskonCell}</td>
      <td class="py-2 px-3 text-right font-bold ui-text whitespace-nowrap">${formatRupiah(r.finalTotal)}</td>
    `;

    tr.addEventListener('click', () => openReceiptModal(r));
    tbody.appendChild(tr);
  });
}

function renderShiftAuditPanel() {
  const receipts = getActiveReceipts();
  const vouchers = [];
  const edcs = [];
  const kredits = [];

  let voucherSum = 0;
  let edcSum = 0;
  let kreditSum = 0;

  for (const r of receipts) {
    const payments = r.payments || [];
    for (const p of payments) {
      const amt = p.allocatedAmount ?? p.rawAmount ?? r.finalTotal ?? 0;
      if (p.type === 'VOUCHER' || p.type === 'POINT_BELANJA') {
        voucherSum += amt;
        const standaloneLabel = p.type === 'POINT_BELANJA' ? '100% Point' : '100% Voucher';
        const paired = payments
          .filter(other => other !== p)
          .map(other => `${shortTokenForPayment(other.type)} ${formatRupiah(other.allocatedAmount ?? other.rawAmount ?? 0)}`)
          .join(' + ') || standaloneLabel;
        vouchers.push({ receipt: r, amount: amt, type: p.type, paired });
      } else if (p.type === 'CREDIT_CARD' || p.type === 'DEBIT_CARD') {
        edcSum += amt;
        const details = p.details || p;
        edcs.push({
          receipt: r,
          amount: amt,
          kind: p.type === 'DEBIT_CARD' ? 'DC' : 'CC',
          cardNo: p.cardNumber || details.cardNumber || details.cardNo || '-',
          isShortCard: Boolean(p.isShortCard || details.isShortCard)
        });
      } else if (p.type === 'KREDIT') {
        kreditSum += amt;
        const details = p.details || p;
        kredits.push({
          receipt: r,
          amount: amt,
          memberName: details.namaAnggota || details.memberName || '-',
          memberNo: details.noAnggota || details.memberNo || '-',
          sisaLimit: details.sisaLimit ?? details.sisaKAnggota ?? null
        });
      }
    }
  }

  const totalCount = vouchers.length + edcs.length + kredits.length;
  const tabCountEl = document.getElementById('lblAuditTabCount');
  if (tabCountEl) tabCountEl.textContent = `(${totalCount})`;

  const vTotalEl = document.getElementById('auditShiftVoucherTotal');
  if (vTotalEl) vTotalEl.textContent = formatRupiah(voucherSum);
  const eTotalEl = document.getElementById('auditShiftEdcTotal');
  if (eTotalEl) eTotalEl.textContent = formatRupiah(edcSum);
  const kTotalEl = document.getElementById('auditShiftKreditTotal');
  if (kTotalEl) kTotalEl.textContent = formatRupiah(kreditSum);

  const vList = document.getElementById('auditShiftVoucherList');
  if (vList) {
    vList.innerHTML = '';
    if (vouchers.length === 0) {
      vList.innerHTML = '<div class="px-3 py-2.5 ui-text-muted ui-subtle">Tidak ada transaksi voucher pada shift ini.</div>';
    } else {
      vouchers.forEach(item => {
        const div = document.createElement('div');
        div.className = 'receipt-row cursor-pointer px-3 py-2 flex items-center justify-between gap-2';
        div.innerHTML = `
          <div class="min-w-0">
            <span class="font-mono font-bold" style="color:var(--primary-text);">#${escapeHtml(item.receipt.receiptNumber || item.receipt.receiptIndex)}</span>
            <span class="ui-text-muted ml-1.5 font-mono">${escapeHtml(item.receipt.time || '-')}</span>
            <span class="ui-text-secondary ml-2">Pasangan: ${escapeHtml(item.paired)}</span>
          </div>
          <span class="font-mono font-bold tnum flex-shrink-0" style="color:var(--voucher-text);">${formatRupiah(item.amount)}</span>
        `;
        div.addEventListener('click', () => openReceiptModal(item.receipt));
        vList.appendChild(div);
      });
    }
  }

  const eList = document.getElementById('auditShiftEdcList');
  if (eList) {
    eList.innerHTML = '';
    if (edcs.length === 0) {
      eList.innerHTML = '<div class="px-3 py-2.5 ui-text-muted ui-subtle">Tidak ada transaksi Kartu EDC (CC/DC) pada shift ini.</div>';
    } else {
      edcs.forEach(item => {
        const div = document.createElement('div');
        div.className = 'receipt-row cursor-pointer px-3 py-2 flex items-center justify-between gap-2';
        if (item.isShortCard) {
          div.style.background = 'var(--warning-soft)';
        }
        const warnPill = item.isShortCard
          ? '<span class="pill-warning ml-1.5 px-1.5 py-0.5 rounded text-[10px] font-semibold">No. Pendek · Cek EDC</span>'
          : '';
        div.innerHTML = `
          <div class="min-w-0">
            <span class="font-mono font-bold" style="color:var(--primary-text);">#${escapeHtml(item.receipt.receiptNumber || item.receipt.receiptIndex)}</span>
            <span class="pill-indigo ml-1.5 px-1.5 py-0.5 rounded text-[10px] font-semibold">${escapeHtml(item.kind)}</span>
            <span class="font-mono ui-text-secondary ml-1.5">${escapeHtml(item.cardNo)}</span>${warnPill}
          </div>
          <span class="font-mono font-bold tnum ui-text flex-shrink-0">${formatRupiah(item.amount)}</span>
        `;
        div.addEventListener('click', () => openReceiptModal(item.receipt));
        eList.appendChild(div);
      });
    }
  }

  const kList = document.getElementById('auditShiftKreditList');
  if (kList) {
    kList.innerHTML = '';
    if (kredits.length === 0) {
      kList.innerHTML = '<div class="px-3 py-2.5 ui-text-muted ui-subtle">Tidak ada transaksi Kredit Anggota pada shift ini.</div>';
    } else {
      kredits.forEach(item => {
        const div = document.createElement('div');
        div.className = 'receipt-row cursor-pointer px-3 py-2 flex items-center justify-between gap-2';
        const limitText = item.sisaLimit != null ? ` · Sisa limit: ${formatRupiah(item.sisaLimit)}` : '';
        div.innerHTML = `
          <div class="min-w-0">
            <span class="font-mono font-bold" style="color:var(--primary-text);">#${escapeHtml(item.receipt.receiptNumber || item.receipt.receiptIndex)}</span>
            <span class="font-semibold ui-text ml-1.5">${escapeHtml(item.memberName)}</span>
            <span class="font-mono ui-text-muted ml-1">(${escapeHtml(item.memberNo)})${escapeHtml(limitText)}</span>
          </div>
          <span class="font-mono font-bold tnum flex-shrink-0" style="color:var(--warning-text);">${formatRupiah(item.amount)}</span>
        `;
        div.addEventListener('click', () => openReceiptModal(item.receipt));
        kList.appendChild(div);
      });
    }
  }
}

function openReceiptModal(receipt) {
  const modal = document.getElementById('receiptRawModal');
  const pre = document.getElementById('rawReceiptContent');
  const title = document.getElementById('receiptModalTitle');
  const allocBox = document.getElementById('receiptAllocationSummary');
  if (!modal || !pre) return;

  pre.textContent = cleanReceiptLines(receipt.rawLines || []);

  const num = receipt.receiptNumber || receipt.receiptIndex || '-';
  const time = receipt.time || receipt.jam || '-';
  const finalTot = receipt.finalTotal || 0;
  if (title) {
    title.textContent = `Inspeksi Struk #${num} · ${time} · ${formatRupiah(finalTot)}`;
  }

  if (allocBox) {
    const potProduk = receipt.potProduk || 0;
    const potGWP = receipt.potGWP || 0;
    const discStruk = receipt.discTotStruk || 0;
    const totalDisc = potProduk + potGWP + discStruk;
    const gross = receipt.totalBelanja || (finalTot + totalDisc);
    const kembali = receipt.kembali || 0;
    const payments = receipt.payments || [];

    const payLinesHtml = payments.length > 0
      ? payments.map(p => {
          const rawAmt = p.rawAmount != null ? p.rawAmount : finalTot;
          const allocAmt = p.allocatedAmount != null ? p.allocatedAmount : rawAmt;
          const deducted = rawAmt - allocAmt;
          const detailNote = deducted > 0
            ? `<span class="ui-text-muted font-normal"> (Bayar ${formatRupiah(rawAmt)} − Kembali ${formatRupiah(deducted)})</span>`
            : '';
          const cardWarn = (p.isShortCard || p.details?.isShortCard)
            ? ` <span class="pill-warning px-1.5 py-0.5 rounded text-[10px]">No. Kartu Pendek: ${escapeHtml(p.cardNumber || p.details?.cardNumber || '-')}</span>`
            : '';
          return `
            <div class="flex items-center justify-between gap-2">
              <span class="ui-text-secondary">${escapeHtml(longLabelForPayment(p.type))}${detailNote}${cardWarn}</span>
              <span class="font-mono font-semibold tnum ui-text">${formatRupiah(allocAmt)}</span>
            </div>
          `;
        }).join('')
      : '<div class="pill-danger px-2.5 py-1.5 rounded">Tidak ada baris pembayaran terbaca pada struk ini.</div>';

    const notesHtml = Array.isArray(receipt.notes) && receipt.notes.length > 0
      ? `<div class="pt-1.5 border-t ui-border ui-text-muted">Catatan Struk: <span class="ui-text-secondary font-medium">${escapeHtml(receipt.notes.join(' · '))}</span></div>`
      : '';

    const auditOk = !receipt.audit || receipt.audit.status === 'OK';
    const statusHtml = auditOk
      ? '<span class="pill-success px-2 py-0.5 rounded text-[11px] font-semibold">Seimbang 100%</span>'
      : `<span class="pill-danger px-2 py-0.5 rounded text-[11px] font-semibold">${escapeHtml((receipt.audit?.warnings || ['Perlu dicek']).join('; '))}</span>`;

    allocBox.innerHTML = `
      <div class="flex items-center justify-between gap-2">
        <span class="font-semibold ui-text">Ringkasan Alokasi Pembayaran</span>
        ${statusHtml}
      </div>
      <div class="flex flex-wrap items-center gap-x-3 gap-y-1 font-mono text-[11px] ui-text-muted">
        <span>Belanja: <strong class="ui-text">${formatRupiah(gross)}</strong></span>
        <span>Potongan: <strong style="color:${totalDisc > 0 ? 'var(--danger-text)' : 'var(--text-muted)'};">-${formatRupiah(totalDisc)}</strong></span>
        <span>Total Tagihan: <strong class="ui-text">${formatRupiah(finalTot)}</strong></span>
        ${kembali > 0 ? `<span>Kembali: <strong class="ui-text">${formatRupiah(kembali)}</strong></span>` : ''}
      </div>
      <div class="pt-1.5 border-t ui-border space-y-1">
        ${payLinesHtml}
      </div>
      ${notesHtml}
    `;
  }

  modal.classList.remove('hidden');
}

function openAuditModal() {
  const modal = document.getElementById('auditDetailModal');
  const subtitle = document.getElementById('auditModalSubtitle');
  const banner = document.getElementById('auditModalBanner');
  const tbody = document.getElementById('tbodyAuditComparison');
  const flaggedEl = document.getElementById('auditFlaggedList');
  if (!modal || !tbody) return;

  const activeData = getActiveShiftData();
  const audit = activeData.reconciliationAudit || { status: 'LIVE_OK', comparisonRows: [], discrepancies: [], flaggedReceipts: [] };

  if (subtitle) {
    subtitle.textContent = currentActiveShift === GRAND_TOTAL_TAB
      ? `${activeData.namaKasir || 'Grand Total Harian'} · ${activeData.totalStruk || 0} struk`
      : `Shift ${activeData.shift || 1} (${activeData.namaKasir || '-'}) · ${activeData.isClosed ? 'Shift CLOSED' : 'Shift ACTIVE'}`;
  }

  if (banner) {
    if (audit.status === 'VERIFIED') {
      banner.className = 'pill-success rounded-lg p-3 text-xs font-medium';
      banner.textContent = 'Terverifikasi 100%: Seluruh pos hitung ulang aplikasi cocok tepat (selisih Rp 0) terhadap SLIP PENJUALAN resmi mesin kasir OMI.';
    } else if (audit.status === 'DISCREPANCY') {
      banner.className = 'pill-danger rounded-lg p-3 text-xs font-medium';
      banner.textContent = 'Ditemukan selisih atau peringatan struk. Periksa baris yang ditandai merah di bawah ini untuk investigasi.';
    } else {
      banner.className = 'pill-primary rounded-lg p-3 text-xs font-medium';
      banner.textContent = 'Shift masih ACTIVE (belum mencetak SLIP PENJUALAN penutupan). Validasi matematika tiap struk berjalan normal (0 peringatan).';
    }
  }

  tbody.innerHTML = '';
  const rows = audit.comparisonRows || [];
  if (rows.length === 0) {
    tbody.innerHTML = '<tr><td colspan="4" class="py-6 px-3 text-center ui-text-muted">Belum ada SLIP PENJUALAN resmi (shift masih berjalan).</td></tr>';
  } else {
    rows.forEach(row => {
      const fmt = (v) => row.isCount ? String(v) : formatRupiah(v);
      const tr = document.createElement('tr');
      if (!row.matched) tr.style.background = 'var(--danger-soft)';
      const deltaText = row.delta === 0
        ? (row.isCount ? '0' : 'Rp 0')
        : (row.delta > 0 ? `+${fmt(row.delta)}` : fmt(row.delta));
      const deltaStyle = row.matched ? 'color:var(--success-text);' : 'color:var(--danger-text);font-weight:700;';
      tr.innerHTML = `
        <td class="py-1.5 px-3 ui-text-secondary">${escapeHtml(row.label)}</td>
        <td class="py-1.5 px-3 text-right ui-text">${escapeHtml(fmt(row.calculated))}</td>
        <td class="py-1.5 px-3 text-right ui-text">${escapeHtml(fmt(row.official))}</td>
        <td class="py-1.5 px-3 text-right" style="${deltaStyle}">${escapeHtml(deltaText)}</td>
      `;
      tbody.appendChild(tr);
    });
  }

  if (flaggedEl) {
    flaggedEl.innerHTML = '';
    const flagged = audit.flaggedReceipts || [];
    const shortCards = activeData.shortCardAlerts || [];

    if (flagged.length > 0) {
      const header = document.createElement('div');
      header.className = 'text-xs font-semibold pt-2';
      header.style.color = 'var(--danger-text)';
      header.textContent = `Struk Dengan Peringatan Matematika (${flagged.length}):`;
      flaggedEl.appendChild(header);

      flagged.forEach(f => {
        const div = document.createElement('div');
        div.className = 'pill-danger px-3 py-2 rounded-lg text-xs font-mono';
        const sPrefix = f.shift ? `S${f.shift} · ` : '';
        div.textContent = `${sPrefix}Struk #${f.receiptNumber} (${f.time || '-'}): ${(f.warnings || []).join('; ')}`;
        flaggedEl.appendChild(div);
      });
    }

    if (shortCards.length > 0) {
      const header = document.createElement('div');
      header.className = 'text-xs font-semibold pt-2';
      header.style.color = 'var(--warning-text)';
      header.textContent = `Catatan Operasional — Nomor Kartu EDC Pendek (${shortCards.length}):`;
      flaggedEl.appendChild(header);

      shortCards.forEach(c => {
        const div = document.createElement('div');
        div.className = 'pill-warning px-3 py-2 rounded-lg text-xs font-mono';
        const sPrefix = c.shift ? `S${c.shift} · ` : '';
        div.textContent = `${sPrefix}Struk #${c.receiptNumber} (${c.type} ${c.cardNumber}) · ${formatRupiah(c.amount)} — Pastikan nomor kartu cocok dengan slip fisik EDC.`;
        flaggedEl.appendChild(div);
      });
    }
  }

  modal.classList.remove('hidden');
}

// ============================================================================
// VIEW 2: PERIOD RECAP, OFFLINE SVG SALES LINE CHART & TABLE
// ============================================================================

function setChartGranularityUI(gran) {
  currentChartGranularity = gran;
  const granMap = {
    btnChartGranDaily: 'daily',
    btnChartGranWeekly: 'weekly',
    btnChartGranMonthly: 'monthly',
    btnChartGranYearly: 'yearly'
  };
  Object.entries(granMap).forEach(([id, value]) => {
    document.getElementById(id)?.classList.toggle('active', value === gran);
  });
}

function renderRecapWarningBanner(info) {
  const banner = document.getElementById('recapDateWarningBanner');
  const titleEl = document.getElementById('recapDateWarningTitle');
  const textEl = document.getElementById('recapDateWarningText');
  const btnSwap = document.getElementById('btnSwapRecapDates');
  const inputStart = document.getElementById('startDate');
  const inputEnd = document.getElementById('endDate');
  if (!banner) return;

  if (!info || info.severity === 'none') {
    banner.classList.add('hidden');
    inputStart?.classList.remove('ui-input-invalid');
    inputEnd?.classList.remove('ui-input-invalid');
    return;
  }

  const toneCls = info.severity === 'danger' ? 'pill-danger' : 'pill-warning';
  banner.className = `${toneCls} rounded-xl px-4 py-2.5 flex flex-wrap items-center justify-between gap-3 text-xs flex-shrink-0`;
  if (titleEl) titleEl.textContent = info.title || 'Periksa rentang tanggal';
  if (textEl) textEl.textContent = info.message || '';
  if (btnSwap) btnSwap.classList.toggle('hidden', !info.canSwap);

  const isInvalid = info.severity === 'danger';
  inputStart?.classList.toggle('ui-input-invalid', isInvalid);
  inputEnd?.classList.toggle('ui-input-invalid', isInvalid);
}

function applyRecapDateValidationUI() {
  const startDate = document.getElementById('startDate')?.value || '';
  const endDate = document.getElementById('endDate')?.value || '';
  const res = validateRecapDateRange(startDate, endDate, currentAvailableDates);
  renderRecapWarningBanner(res);
  return res;
}

async function loadRecap() {
  const startDate = document.getElementById('startDate')?.value || '';
  const endDate = document.getElementById('endDate')?.value || '';

  const validation = validateRecapDateRange(startDate, endDate, currentAvailableDates);
  renderRecapWarningBanner(validation);
  if (!validation.valid) {
    return;
  }

  const reqId = ++recapRequestId;
  const res = await window.posAPI?.getPeriodRecap({ startDate, endDate });
  if (reqId !== recapRequestId || !res) return;

  if (res.error === 'REVERSED_DATE_RANGE') {
    renderRecapWarningBanner({
      severity: 'danger',
      title: 'Pemilihan tanggal terbalik',
      message: res.message || 'Tanggal mulai tidak boleh lebih besar daripada tanggal sampai.',
      canSwap: true
    });
    return;
  }
  if (!Array.isArray(res.daily)) return;

  currentRecapData = res;
  if (res.dailyTarget != null) {
    currentDailyTarget = normalizeDailyTarget(res.dailyTarget);
  }
  if (!currentRecapData.targetPerformance) {
    currentRecapData.targetPerformance = computePeriodTargetPerformance(res.daily, currentDailyTarget);
  }

  // Smart default granularity for large store histories (> 90 days -> Bulanan unless manually chosen)
  if (!userSelectedChartGranularity) {
    setChartGranularityUI(res.daily.length > 90 ? 'monthly' : 'weekly');
  }

  // Informative warning if date range is valid yet empty, or if any live POS files were skipped (EBUSY)
  if (res.daily.length === 0 && (startDate || endDate)) {
    const availRange = res.meta?.availableRange;
    const rangeHint = availRange && availRange.minDate && availRange.maxDate
      ? ` Data log tersedia di folder ini: ${formatStdDateDisplay(availRange.minDate)} s/d ${formatStdDateDisplay(availRange.maxDate)}.`
      : '';
    renderRecapWarningBanner({
      severity: 'warning',
      title: 'Tidak ada transaksi di rentang tanggal ini',
      message: `Rentang ${startDate ? formatStdDateDisplay(startDate) : 'awal'} s/d ${endDate ? formatStdDateDisplay(endDate) : 'akhir'} tidak memiliki file log.${rangeHint}`,
      canSwap: false
    });
  } else if (res.meta && res.meta.skippedFiles > 0) {
    renderRecapWarningBanner({
      severity: 'warning',
      title: `${res.meta.skippedFiles} file log dilewati sementara`,
      message: 'Sebagian file sedang ditulis/dikunci oleh mesin kasir atau tidak terbaca. Klik "Tampilkan Rekap" lagi dalam beberapa detik.',
      canSwap: false
    });
  } else if (validation.severity === 'none') {
    renderRecapWarningBanner({ severity: 'none' });
  }

  renderPeriodTargetPanel(currentRecapData);
  renderPeriodKpis(currentRecapData);
  renderPeriodSalesChart();
  renderPeriodTable(currentRecapData);
}

function renderPeriodTargetPanel(res) {
  const perf = res?.targetPerformance || computePeriodTargetPerformance(res?.daily || [], currentDailyTarget);
  const target = normalizeDailyTarget(perf.dailyTarget || currentDailyTarget);

  const setText = (id, text) => {
    const el = document.getElementById(id);
    if (el) el.textContent = text;
  };

  setText('rpTargetBadgeDaily', `Target Harian: ${formatRupiah(target)}`);

  // 1. SPD Aktual vs Target Harian
  setText('rpTargetSpdActual', `${formatRupiah(perf.spdActual)} / hari`);
  setText('rpTargetSpdPct', `${perf.spdPct.toFixed(1)}%`);
  const spdDeltaEl = document.getElementById('rpTargetSpdDelta');
  if (spdDeltaEl) {
    if (perf.activeDays === 0) {
      spdDeltaEl.className = 'pill-neutral px-1.5 py-0.5 rounded text-[10.5px] font-mono font-semibold tnum truncate';
      spdDeltaEl.textContent = 'Belum ada data';
    } else if (perf.spdDiff >= 0) {
      spdDeltaEl.className = 'pill-success px-1.5 py-0.5 rounded text-[10.5px] font-mono font-semibold tnum truncate';
      spdDeltaEl.textContent = `Plus +${formatRupiah(perf.spdDiff)} / hari`;
    } else {
      spdDeltaEl.className = 'pill-danger px-1.5 py-0.5 rounded text-[10.5px] font-mono font-semibold tnum truncate';
      spdDeltaEl.textContent = `Kurang -${formatRupiah(Math.abs(perf.spdDiff))} / hari`;
    }
  }

  // 2. Target Bulanan (Target Harian x Total Hari Bulan)
  const mLabel = perf.monthlyCount === 1 && perf.months[0]
    ? `Target ${perf.months[0].monthLabel} (${perf.months[0].daysInMonth} hr)`
    : (perf.monthlyCount > 1 ? `Target ${perf.monthlyCount} Bulan (${perf.monthlyCalendarDays} hr)` : 'Target Bulanan');
  setText('rpTargetMonthlyLabel', mLabel);
  setText('rpTargetMonthlyVal', formatRupiah(perf.monthlyTargetTotal));
  setText('rpTargetMonthlyPct', `${perf.monthlyPct.toFixed(1)}%`);

  const mBar = document.getElementById('rpTargetMonthlyBar');
  if (mBar) {
    const clamped = Math.max(0, Math.min(100, perf.monthlyPct));
    mBar.style.width = `${clamped}%`;
    mBar.style.background = perf.monthlyDiff >= 0 ? 'var(--success)' : (perf.monthlyPct >= 75 ? 'var(--warning)' : 'var(--primary)');
  }
  const mSub = document.getElementById('rpTargetMonthlySub');
  if (mSub) {
    if (perf.monthlyCount === 0) {
      mSub.textContent = 'Belum ada data bulan';
      mSub.style.color = 'var(--text-muted)';
    } else if (perf.monthlyDiff >= 0) {
      mSub.textContent = `Plus +${formatRupiah(perf.monthlyDiff)} di atas target`;
      mSub.style.color = 'var(--success-text)';
    } else {
      mSub.textContent = `Kurang -${formatRupiah(Math.abs(perf.monthlyDiff))} dari target`;
      mSub.style.color = 'var(--danger-text)';
    }
  }

  // 3. Pace Hari Aktif (Ideal untuk Rekap Mingguan & Tengah Bulan)
  setText('rpTargetPaceLabel', `Pace (${perf.activeDays} Hari Aktif)`);
  setText('rpTargetPacePct', `${perf.pacePct.toFixed(1)}%`);
  const paceEl = document.getElementById('rpTargetPaceDelta');
  if (paceEl) {
    paceEl.textContent = perf.activeDays > 0 ? formatSignedRupiah(perf.paceDiff) : 'Rp 0';
    paceEl.style.color = perf.activeDays === 0
      ? 'var(--text-muted)'
      : (perf.paceDiff >= 0 ? 'var(--success-text)' : 'var(--danger-text)');
  }
  setText('rpTargetPaceSub', `Target pace: ${formatRupiah(perf.paceTarget)}`);

  // 4. Rasio Hari Tembus Target
  setText('rpTargetHitDays', `${perf.daysReached} / ${perf.activeDays} Hari`);
  setText('rpTargetHitPct', `${perf.reachedPct.toFixed(1)}%`);
  const hitSub = document.getElementById('rpTargetHitSub');
  if (hitSub) {
    if (perf.monthlyCount === 1 && perf.months[0] && perf.months[0].requiredSpdRemaining > 0) {
      const m0 = perf.months[0];
      hitSub.textContent = `Butuh ${formatRupiahCompact(m0.requiredSpdRemaining)}/hr (sisa ${m0.remainingDays} hr)`;
      hitSub.title = `Agar tembus target bulanan ${m0.monthLabel} (${formatRupiah(m0.monthlyTarget)}), butuh rata-rata ${formatRupiah(m0.requiredSpdRemaining)}/hari pada ${m0.remainingDays} hari tersisa.`;
    } else if (perf.bestDay) {
      hitSub.textContent = `Tertinggi: ${formatRupiahCompact(perf.bestDay.penjBersihPOS)} (${perf.bestDay.tanggal})`;
      hitSub.title = '';
    } else {
      hitSub.textContent = 'Belum ada hari aktif';
      hitSub.title = '';
    }
  }
}

// ============================================================================
// MODAL 4: EXCEL MONTHLY OMI + 3 SUPPORTING SHEETS PREVIEW POPUP CONTROLLER
// ============================================================================

const PREVIEW_ROW_CAP = 200;

function openExcelPreviewModal(recapData) {
  const modal = document.getElementById('excelPreviewModal');
  if (!modal || !recapData) return;

  currentExcelPreviewMode = 'recap';
  previewShowAllRows = false;

  document.getElementById('excelPreviewTabsRecap')?.classList.remove('hidden');
  document.getElementById('excelPreviewTabsTitan')?.classList.add('hidden');

  const summary = buildExcelPreviewSummary(recapData, currentDailyTarget);
  const firstMonthKey = summary.monthlyModels.length > 0 ? summary.monthlyModels[0].monthKey : null;
  currentPreviewSheet = firstMonthKey ? `month:${firstMonthKey}` : 'shifts';

  const fnPill = document.getElementById('excelPreviewFilenamePill');
  if (fnPill) fnPill.textContent = summary.suggestedFilename;

  const sub = document.getElementById('excelPreviewSubtitle');
  if (sub) {
    const mNames = summary.monthlySheetNames.length > 0 ? summary.monthlySheetNames.join(', ') : '-';
    sub.textContent = `Periode: ${summary.periodText} · ${summary.sheetCount} sheet (${mNames} + 3 pendukung) · Target ${formatRupiah(summary.dailyTarget)}/hr`;
  }

  const setTxt = (id, t) => { const el = document.getElementById(id); if (el) el.textContent = t; };
  setTxt('xlsTabBadgeShifts', `(${summary.shiftCount})`);
  setTxt('xlsTabBadgeAudit', `(${summary.totalAuditCount})`);

  // Dynamically populate 1 tab per month inside #excelPreviewMonthTabs
  const monthTabsContainer = document.getElementById('excelPreviewMonthTabs');
  if (monthTabsContainer) {
    monthTabsContainer.innerHTML = '';
    summary.monthlyModels.forEach((m, idx) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `xls-sheet-tab px-3 py-1.5 text-xs font-semibold${idx === 0 ? ' active' : ''}`;
      btn.dataset.sheet = `month:${m.monthKey}`;
      btn.innerHTML = `${escapeHtml(m.sheetName)} <span class="ml-1 font-mono text-[10.5px] opacity-75">(${m.totals.activeDays}/${m.daysInMonth})</span>`;
      btn.addEventListener('click', () => {
        currentPreviewSheet = btn.dataset.sheet;
        previewShowAllRows = false;
        document.querySelectorAll('#excelPreviewTabsRecap .xls-sheet-tab').forEach(t => {
          t.classList.toggle('active', t === btn);
        });
        renderExcelPreviewSheet();
      });
      monthTabsContainer.appendChild(btn);
    });
  }

  const statusEl = document.getElementById('excelPreviewStatus');
  if (statusEl) {
    statusEl.className = 'text-xs ui-text-muted font-medium';
    statusEl.textContent = summary.shortCardCount > 0
      ? `${summary.sheetCount} Sheet siap diekspor · Perhatian: ${summary.shortCardCount} transaksi kartu EDC pendek ditandai kuning pada sheet Audit.`
      : `${summary.sheetCount} Sheet siap diekspor (Format Bulanan OMI, kolom LPP kosong siap isi, rumus aktif bebas error, & performa SPD).`;
  }

  document.querySelectorAll('#excelPreviewTabsRecap .xls-sheet-tab').forEach(t => {
    t.classList.toggle('active', t.dataset.sheet === currentPreviewSheet);
  });

  renderExcelPreviewSheet();
  modal.classList.remove('hidden');
}

function renderExcelPreviewSheet() {
  if (currentExcelPreviewMode === 'titan') {
    renderTitanExcelPreviewSheet();
    return;
  }
  const container = document.getElementById('excelPreviewBody');
  if (!container || !currentRecapData) return;

  const summary = buildExcelPreviewSummary(currentRecapData, currentDailyTarget);
  const dailyTarget = summary.dailyTarget;
  const nowStr = new Date().toLocaleString('id-ID');

  const wrapSheetPaper = (sheetTitle, tableHtml, noteHtml = '') => `
    <div class="xls-sheet-paper">
      <div class="xls-banner font-bold text-sm tracking-tight">TITAN EKSEKUTIF MART (OMI POS) — LAPORAN SALES &amp; REKONSILIASI</div>
      <div class="xls-banner-sub">${escapeHtml(sheetTitle)}</div>
      <div class="xls-banner-meta font-mono">Periode: ${escapeHtml(summary.periodText)} &nbsp;|&nbsp; Target Harian: ${formatRupiah(dailyTarget)} &nbsp;|&nbsp; Preview: ${escapeHtml(nowStr)}</div>
      <div class="overflow-x-auto">${tableHtml}</div>
      ${noteHtml}
    </div>
  `;

  if (String(currentPreviewSheet || '').startsWith('month:')) {
    const mKey = String(currentPreviewSheet).slice('month:'.length);
    const model = summary.monthlyModels.find(m => m.monthKey === mKey) || summary.monthlyModels[0];
    if (!model) {
      container.innerHTML = wrapSheetPaper('LAPORAN SALES BULANAN', '<div class="p-8 text-center ui-text-muted">Belum ada data bulan untuk dipratinjau.</div>');
      return;
    }

    const bodyRows = [];
    for (const w of model.weeks) {
      for (const day of w.days) {
        const rowCls = day.isSunday ? 'xls-omi-sun' : (day.isSaturday ? 'xls-omi-sat' : '');
        const hasS1 = Boolean(day.hasData && day.shift1 && day.shift1.hasShift);
        const hasS2 = Boolean(day.hasData && day.shift2 && day.shift2.hasShift);
        const hasNet = Boolean(day.hasData && day.penjBersihPOS > 0);
        const diffCellStyle = hasNet
          ? (day.targetDiff >= 0 ? 'background:var(--success-soft);color:var(--success-text);font-weight:700;' : 'background:var(--danger-soft);color:var(--danger-text);font-weight:700;')
          : 'color:var(--text-faint);';

        bodyRows.push(`
          <tr class="font-mono ${rowCls}">
            <td class="text-center font-semibold">${escapeHtml(day.displayDate)}</td>
            <td class="text-center ${day.isSaturday || day.isSunday ? 'font-bold' : ''}">${escapeHtml(day.dayName)}</td>
            <td class="text-right ui-text-faint" title="Diisi manual oleh kasir di Excel">-</td>
            <td class="text-right">${hasS1 ? formatNumberId(day.shift1.cash) : ''}</td>
            <td class="text-right">${hasS1 ? formatNumberId(day.shift1.qris) : ''}</td>
            <td class="text-right">${hasS1 ? formatNumberId(day.shift1.debit) : ''}</td>
            <td class="text-right">${hasS1 ? formatNumberId(day.shift1.kredit) : ''}</td>
            <td class="text-right">${hasS2 ? formatNumberId(day.shift2.cash) : ''}</td>
            <td class="text-right">${hasS2 ? formatNumberId(day.shift2.qris) : ''}</td>
            <td class="text-right">${hasS2 ? formatNumberId(day.shift2.debit) : ''}</td>
            <td class="text-right">${hasS2 ? formatNumberId(day.shift2.kredit) : ''}</td>
            <td class="text-right font-semibold">${day.totalSales > 0 ? formatNumberId(day.totalSales) : '-'}</td>
            <td class="text-right font-semibold">${hasNet ? formatNumberId(day.penjBersihPOS) : '-'}</td>
            <td class="text-right">${hasNet ? formatNumberId(dailyTarget) : '-'}</td>
            <td class="text-right" style="${diffCellStyle}">${hasNet ? formatSignedNumberId(day.targetDiff) : '-'}</td>
            <td class="text-right" style="${diffCellStyle}">${hasNet ? `${day.targetPct.toFixed(1)}%` : '-'}</td>
          </tr>
        `);
      }

      // TOTAL MINGGU X
      const wDiffStyle = w.totals.activeNetDays > 0
        ? (w.totals.diffActive >= 0 ? 'color:var(--success-text);' : 'color:var(--danger-text);')
        : '';
      bodyRows.push(`
        <tr class="font-mono xls-omi-wtot">
          <td colspan="3" class="text-center">TOTAL MINGGU ${w.weekNo}</td>
          <td class="text-right">${formatNumberId(w.totals.s1Cash)}</td>
          <td class="text-right">${formatNumberId(w.totals.s1Qris)}</td>
          <td class="text-right">${formatNumberId(w.totals.s1Debit)}</td>
          <td class="text-right">${formatNumberId(w.totals.s1Kredit)}</td>
          <td class="text-right">${formatNumberId(w.totals.s2Cash)}</td>
          <td class="text-right">${formatNumberId(w.totals.s2Qris)}</td>
          <td class="text-right">${formatNumberId(w.totals.s2Debit)}</td>
          <td class="text-right">${formatNumberId(w.totals.s2Kredit)}</td>
          <td class="text-right">${formatNumberId(w.totals.totalSales)}</td>
          <td class="text-right">${formatNumberId(w.totals.penjBersihPOS)}</td>
          <td class="text-right">${formatNumberId(w.totals.targetActive)}</td>
          <td class="text-right" style="${wDiffStyle}">${w.totals.activeNetDays > 0 ? formatSignedNumberId(w.totals.diffActive) : '-'}</td>
          <td class="text-right" style="${wDiffStyle}">${w.totals.activeNetDays > 0 ? `${w.totals.pctActive.toFixed(1)}%` : '-'}</td>
        </tr>
      `);

      // AVERAGE MINGGU X (SPD)
      const wAvgStyle = w.totals.activeNetDays > 0
        ? (w.averages.targetDiff >= 0 ? 'color:var(--success-text);' : 'color:var(--danger-text);')
        : '';
      bodyRows.push(`
        <tr class="font-mono xls-omi-wavg">
          <td colspan="3" class="text-center italic">AVERAGE MINGGU ${w.weekNo} (SPD)</td>
          <td class="text-right">${formatNumberId(w.averages.s1Cash)}</td>
          <td class="text-right">${formatNumberId(w.averages.s1Qris)}</td>
          <td class="text-right">${formatNumberId(w.averages.s1Debit)}</td>
          <td class="text-right">${formatNumberId(w.averages.s1Kredit)}</td>
          <td class="text-right">${formatNumberId(w.averages.s2Cash)}</td>
          <td class="text-right">${formatNumberId(w.averages.s2Qris)}</td>
          <td class="text-right">${formatNumberId(w.averages.s2Debit)}</td>
          <td class="text-right">${formatNumberId(w.averages.s2Kredit)}</td>
          <td class="text-right">${formatNumberId(w.averages.totalSales)}</td>
          <td class="text-right">${formatNumberId(w.averages.penjBersihPOS)}</td>
          <td class="text-right">${formatNumberId(dailyTarget)}</td>
          <td class="text-right" style="${wAvgStyle}">${w.totals.activeNetDays > 0 ? formatSignedNumberId(w.averages.targetDiff) : '-'}</td>
          <td class="text-right" style="${wAvgStyle}">${w.totals.activeNetDays > 0 ? `${w.averages.targetPct.toFixed(1)}%` : '-'}</td>
        </tr>
      `);

      bodyRows.push('<tr class="xls-omi-spacer"><td colspan="16"></td></tr>');
    }

    // TOTAL BULAN & AVERAGE BULAN (SPD)
    const mDiffStyle = model.monthlyDiff >= 0 ? 'color:var(--success-text);' : 'color:var(--danger-text);';
    const mSpdStyle = model.totals.activeNetDays > 0
      ? (model.averages.targetDiff >= 0 ? 'color:var(--success-text);' : 'color:var(--danger-text);')
      : '';
    bodyRows.push(`
      <tr class="font-mono xls-omi-mtot">
        <td colspan="3" class="text-center">TOTAL BULAN ${escapeHtml(model.monthTitle)}</td>
        <td class="text-right">${formatNumberId(model.totals.s1Cash)}</td>
        <td class="text-right">${formatNumberId(model.totals.s1Qris)}</td>
        <td class="text-right">${formatNumberId(model.totals.s1Debit)}</td>
        <td class="text-right">${formatNumberId(model.totals.s1Kredit)}</td>
        <td class="text-right">${formatNumberId(model.totals.s2Cash)}</td>
        <td class="text-right">${formatNumberId(model.totals.s2Qris)}</td>
        <td class="text-right">${formatNumberId(model.totals.s2Debit)}</td>
        <td class="text-right">${formatNumberId(model.totals.s2Kredit)}</td>
        <td class="text-right">${formatNumberId(model.totals.totalSales)}</td>
        <td class="text-right">${formatNumberId(model.totals.penjBersihPOS)}</td>
        <td class="text-right">${formatNumberId(model.monthlyTarget)}</td>
        <td class="text-right" style="${mDiffStyle}">${formatSignedNumberId(model.monthlyDiff)}</td>
        <td class="text-right" style="${mDiffStyle}">${model.monthlyPct.toFixed(1)}%</td>
      </tr>
      <tr class="font-mono xls-omi-mavg">
        <td colspan="3" class="text-center italic">AVERAGE BULAN ${escapeHtml(model.monthTitle)} (SPD)</td>
        <td class="text-right">${formatNumberId(model.averages.s1Cash)}</td>
        <td class="text-right">${formatNumberId(model.averages.s1Qris)}</td>
        <td class="text-right">${formatNumberId(model.averages.s1Debit)}</td>
        <td class="text-right">${formatNumberId(model.averages.s1Kredit)}</td>
        <td class="text-right">${formatNumberId(model.averages.s2Cash)}</td>
        <td class="text-right">${formatNumberId(model.averages.s2Qris)}</td>
        <td class="text-right">${formatNumberId(model.averages.s2Debit)}</td>
        <td class="text-right">${formatNumberId(model.averages.s2Kredit)}</td>
        <td class="text-right">${formatNumberId(model.averages.totalSales)}</td>
        <td class="text-right">${formatNumberId(model.averages.penjBersihPOS)}</td>
        <td class="text-right">${formatNumberId(dailyTarget)}</td>
        <td class="text-right" style="${mSpdStyle}">${model.totals.activeNetDays > 0 ? formatSignedNumberId(model.averages.targetDiff) : '-'}</td>
        <td class="text-right" style="${mSpdStyle}">${model.totals.activeNetDays > 0 ? `${model.averages.targetPct.toFixed(1)}%` : '-'}</td>
      </tr>
    `);

    const tableHtml = `
      <table class="xls-table">
        <thead>
          <tr>
            <th rowspan="3" class="xls-omi-cream text-center">TGL</th>
            <th rowspan="3" class="xls-omi-cream text-center">HARI</th>
            <th rowspan="3" class="xls-omi-cream text-center">LPP</th>
            <th colspan="4" class="xls-omi-s1 text-center">S A L E S</th>
            <th colspan="4" class="xls-omi-s2 text-center">S A L E S</th>
            <th rowspan="3" class="xls-omi-cream text-center">TOTAL SALES</th>
            <th colspan="4" class="xls-omi-tgt text-center">PERFORMA TARGET &amp; SPD</th>
          </tr>
          <tr>
            <th colspan="4" class="xls-omi-s1 text-center">SHIFT 1</th>
            <th colspan="4" class="xls-omi-s2 text-center">SHIFT 2</th>
            <th colspan="4" class="xls-omi-tgt text-center">TARGET HARIAN: ${formatRupiah(dailyTarget)}</th>
          </tr>
          <tr>
            <th class="xls-omi-s1-sub text-right">CASH</th>
            <th class="xls-omi-s1-sub text-right">QRIS</th>
            <th class="xls-omi-s1-sub text-right">DEBIT</th>
            <th class="xls-omi-s1-sub text-right">KREDIT</th>
            <th class="xls-omi-s2-sub text-right">CASH</th>
            <th class="xls-omi-s2-sub text-right">QRIS</th>
            <th class="xls-omi-s2-sub text-right">DEBIT</th>
            <th class="xls-omi-s2-sub text-right">KREDIT</th>
            <th class="xls-omi-tgt-sub text-right">PENJ. BERSIH</th>
            <th class="xls-omi-tgt-sub text-right">TARGET</th>
            <th class="xls-omi-tgt-sub text-right">SELISIH (+/-)</th>
            <th class="xls-omi-tgt-sub text-right">% CAPAI</th>
          </tr>
        </thead>
        <tbody>${bodyRows.join('')}</tbody>
      </table>
    `;

    const extraNotes = [];
    if (model.mergedShift3Dates.length > 0) {
      extraNotes.push(`Shift 3+ digabung ke Shift 2 pada tgl ${model.mergedShift3Dates.join(', ')}`);
    }
    if (model.totals.kreditAnggota > 0) {
      extraNotes.push(`Kredit Anggota: ${formatRupiah(model.totals.kreditAnggota)}`);
    }
    if (model.totals.voucher > 0) {
      extraNotes.push(`Voucher Toko: ${formatRupiah(model.totals.voucher)}`);
    }
    const noteHtml = `
      <div class="px-4 py-2 text-[11px] ui-subtle border-t ui-border space-y-1 font-mono">
        <div class="font-semibold ui-text">
          Ringkasan ${escapeHtml(model.monthTitle)}: Hari Aktif ${model.totals.activeNetDays}/${model.daysInMonth} hr · Tembus Target ${model.totals.daysReached}/${model.totals.activeNetDays} (${model.reachedPct.toFixed(1)}%) · SPD ${formatRupiah(model.averages.penjBersihPOS)}/hr (${formatSignedRupiah(model.averages.targetDiff)}/hr) · Pace ${model.totals.activeNetDays} hr: ${formatSignedRupiah(model.paceDiff)} · Target Bulan (${model.daysInMonth} hr): ${formatRupiah(model.monthlyTarget)} (${formatSignedRupiah(model.monthlyDiff)})
        </div>
        <div class="ui-text-muted font-sans">
          * Kolom LPP kosong untuk diisi manual kasir. Kolom KREDIT berisi Credit Card (CC) sesuai format OMI; audit Kredit Anggota, EDC &amp; Voucher tersedia di sheet Audit.${extraNotes.length > 0 ? ` (${escapeHtml(extraNotes.join(' · '))})` : ''}
        </div>
      </div>
    `;

    container.innerHTML = wrapSheetPaper(`SHEET ${model.sheetName} — LAPORAN SALES BULANAN ${model.monthTitle}`, tableHtml, noteHtml);
  } else if (currentPreviewSheet === 'shifts') {
    const allRows = currentRecapData.shifts || [];
    const visible = previewShowAllRows ? allRows : allRows.slice(0, PREVIEW_ROW_CAP);
    const truncated = allRows.length > visible.length;

    let sumStruk = 0, sumCashAwal = 0, sumTunai = 0, sumAktual = 0, sumVar = 0, sumVoucher = 0, sumDiskon = 0, sumBersih = 0;
    for (const s of allRows) {
      sumStruk += s.totalStruk || 0;
      sumCashAwal += s.cashAwal || 0;
      sumTunai += s.tunai || 0;
      sumAktual += s.kasAktual || 0;
      sumVar += s.variance || 0;
      sumVoucher += s.voucher || 0;
      sumDiskon += s.totalDiskon || 0;
      sumBersih += s.penjualanBersihPOS || 0;
    }

    const bodyRows = visible.length > 0 ? visible.map(s => {
      const aud = s.auditStatus || (s.status === 'CLOSED' ? 'VERIFIED' : 'LIVE_OK');
      const audCls = aud === 'VERIFIED' ? 'pill-success' : (aud === 'DISCREPANCY' ? 'pill-danger' : 'pill-primary');
      const v = s.variance || 0;
      const ket = s.kasAktual == null ? 'BELUM' : (v === 0 ? 'PAS' : (v > 0 ? 'LEBIH' : 'KURANG'));
      const ketCls = ket === 'PAS' ? 'pill-success' : (ket === 'LEBIH' ? 'pill-primary' : (ket === 'KURANG' ? 'pill-danger' : 'pill-neutral'));
      const tPct = dailyTarget > 0 ? ((s.penjualanBersihPOS || 0) / dailyTarget) * 100 : 0;
      return `
        <tr class="font-mono">
          <td class="text-center font-semibold ui-text">${escapeHtml(s.tanggal)}</td>
          <td class="text-center">Shift ${escapeHtml(s.shift)}</td>
          <td class="text-left ui-text-secondary">${escapeHtml(s.namaKasir || s.idKasir || '-')}</td>
          <td class="text-center">${escapeHtml(s.status || '-')}</td>
          <td class="text-center"><span class="${audCls} px-1.5 py-0.5 rounded text-[10px] font-semibold">${escapeHtml(aud)}</span></td>
          <td class="text-center">${s.totalStruk || 0}</td>
          <td class="text-right">${formatRupiah(s.cashAwal)}</td>
          <td class="text-right" style="color:var(--success-text);">${formatRupiah(s.tunai)}</td>
          <td class="text-right">${s.kasAktual != null ? formatRupiah(s.kasAktual) : '-'}</td>
          <td class="text-right">${v > 0 ? `+${formatRupiah(v)}` : formatRupiah(v)}</td>
          <td class="text-center"><span class="${ketCls} px-1.5 py-0.5 rounded text-[10px] font-semibold">${ket}</span></td>
          <td class="text-right" style="color:${s.voucher > 0 ? 'var(--voucher-text)' : 'var(--text-faint)'};">${formatRupiah(s.voucher)}</td>
          <td class="text-right" style="color:${s.totalDiskon > 0 ? 'var(--danger-text)' : 'var(--text-faint)'};">${formatRupiah(s.totalDiskon)}</td>
          <td class="text-right font-semibold ui-text">${formatRupiah(s.penjualanBersihPOS)}</td>
          <td class="text-right font-semibold" style="color:var(--voucher-text);">${tPct.toFixed(1)}%</td>
        </tr>
      `;
    }).join('') : '<tr><td colspan="15" class="text-center py-6 ui-text-muted">Belum ada rincian shift.</td></tr>';

    const capRow = truncated
      ? `<tr><td colspan="15" class="text-center py-2.5 ui-subtle"><span class="ui-text-muted">Menampilkan ${visible.length} dari ${allRows.length} shift.</span> <button type="button" id="btnPreviewShowAll" class="ui-btn-secondary ml-2 px-2 py-0.5 rounded text-[11px] font-semibold">Tampilkan Semua</button></td></tr>`
      : '';

    const avgShiftPct = (allRows.length > 0 && dailyTarget > 0) ? ((sumBersih / allRows.length) / dailyTarget) * 100 : 0;
    const tableHtml = `
      <table class="xls-table">
        <thead>
          <tr>
            <th class="xls-th-teal text-center">Tanggal</th>
            <th class="xls-th-teal text-center">Shift</th>
            <th class="xls-th-teal text-left">Kasir</th>
            <th class="xls-th-teal text-center">Status</th>
            <th class="xls-th-teal text-center">Audit</th>
            <th class="xls-th-teal text-center">Struk</th>
            <th class="xls-th-teal text-right">Cash Awal</th>
            <th class="xls-th-teal text-right">Tunai Sistem</th>
            <th class="xls-th-teal text-right">Kas Aktual</th>
            <th class="xls-th-teal text-right">Variance</th>
            <th class="xls-th-teal text-center">Ket. Kas</th>
            <th class="xls-th-teal text-right">Voucher</th>
            <th class="xls-th-teal text-right">Diskon</th>
            <th class="xls-th-teal text-right">Penj. Bersih POS</th>
            <th class="xls-th-teal text-right">% Target Harian</th>
          </tr>
        </thead>
        <tbody>${bodyRows}${capRow}</tbody>
        <tfoot>
          <tr class="xls-total-row font-mono">
            <td colspan="5" class="text-center">TOTAL SEMUA SHIFT (${allRows.length} SHIFT)</td>
            <td class="text-center">${sumStruk}</td>
            <td class="text-right">${formatRupiah(sumCashAwal)}</td>
            <td class="text-right">${formatRupiah(sumTunai)}</td>
            <td class="text-right">${formatRupiah(sumAktual)}</td>
            <td class="text-right">${sumVar > 0 ? `+${formatRupiah(sumVar)}` : formatRupiah(sumVar)}</td>
            <td class="text-center">-</td>
            <td class="text-right">${formatRupiah(sumVoucher)}</td>
            <td class="text-right">${formatRupiah(sumDiskon)}</td>
            <td class="text-right">${formatRupiah(sumBersih)}</td>
            <td class="text-right">${avgShiftPct.toFixed(1)}%</td>
          </tr>
        </tfoot>
      </table>
    `;
    container.innerHTML = wrapSheetPaper('RINCIAN REKONSILIASI KAS & AUDIT PER SHIFT', tableHtml);
  } else if (currentPreviewSheet === 'periodic') {
    const buildPeriodicBlock = (title, type, rows, headerCls, badgeBgStyle) => {
      const list = Array.isArray(rows) ? rows : [];
      let sDays = 0, sStruk = 0, sBersih = 0, sTarget = 0;
      const trs = list.map(item => {
        const days = item.activeNetDays || item.days || 0;
        const bersih = item.penjBersihPOS || 0;
        const spd = item.spdActual != null ? item.spdActual : (days > 0 ? Math.round(bersih / days) : 0);
        const spdDiff = item.spdDiff != null ? item.spdDiff : (days > 0 ? (spd - dailyTarget) : 0);
        let pTarget = item.periodTarget;
        if (pTarget == null) {
          if (type === 'monthly') {
            const mMatch = String(item.sortKey || item.period || '').match(/(\d{4})-(\d{2})/);
            const dim = item.daysInMonth || (mMatch ? getDaysInMonth(parseInt(mMatch[1], 10), parseInt(mMatch[2], 10)) : 30);
            pTarget = dailyTarget * dim;
          } else {
            pTarget = dailyTarget * days;
          }
        }
        const pDiff = item.periodTargetDiff != null ? item.periodTargetDiff : (bersih - pTarget);
        const pPct = pTarget > 0 ? Math.round((bersih / pTarget) * 1000) / 10 : 0;
        const denom = (item.totalPenjualan || 0) + (item.voucher || 0);
        const pct = (v) => denom > 0 ? `${(Math.round(((v || 0) / denom) * 1000) / 10)}%` : '0%';
        sDays += days;
        sStruk += item.totalStruk || 0;
        sBersih += bersih;
        sTarget += pTarget;
        const spdCls = spdDiff >= 0 ? 'color:var(--success-text);font-weight:700;' : 'color:var(--danger-text);font-weight:700;';
        const tgtCls = pDiff >= 0 ? 'color:var(--success-text);font-weight:700;' : 'color:var(--danger-text);font-weight:700;';
        return `
          <tr class="font-mono">
            <td class="font-semibold ui-text">${escapeHtml(item.period || item.label || '-')}</td>
            <td class="text-center">${item.days || 0}</td>
            <td class="text-center">${item.totalStruk || 0}</td>
            <td class="text-right font-semibold ui-text">${formatRupiah(bersih)}</td>
            <td class="text-right font-semibold">${formatRupiah(spd)}</td>
            <td class="text-right" style="${spdCls}">${formatSignedRupiah(spdDiff)}</td>
            <td class="text-right ui-text-secondary">${formatRupiah(pTarget)}</td>
            <td class="text-right" style="${tgtCls}">${formatSignedRupiah(pDiff)}</td>
            <td class="text-right font-semibold" style="${tgtCls}">${pPct.toFixed(1)}%</td>
            <td class="text-right ui-text-muted">${pct(item.tunai)} · ${pct(item.emoneyQris)}</td>
          </tr>
        `;
      }).join('');

      const totSpd = sDays > 0 ? Math.round(sBersih / sDays) : 0;
      const totSpdDiff = sDays > 0 ? (totSpd - dailyTarget) : 0;
      const totDiff = sBersih - sTarget;
      const totPct = sTarget > 0 ? Math.round((sBersih / sTarget) * 1000) / 10 : 0;
      return `
        <div class="xls-section-bar" style="${badgeBgStyle}">${escapeHtml(title)}</div>
        <table class="xls-table">
          <thead>
            <tr>
              <th class="${headerCls} text-left">Periode</th>
              <th class="${headerCls} text-center">Hari</th>
              <th class="${headerCls} text-center">Struk</th>
              <th class="${headerCls} text-right">Penj. Bersih POS</th>
              <th class="${headerCls} text-right">SPD Aktual</th>
              <th class="${headerCls} text-right">Selisih SPD (+/-)</th>
              <th class="${headerCls} text-right">Target Periode/Bulan</th>
              <th class="${headerCls} text-right">Selisih Target (+/-)</th>
              <th class="${headerCls} text-right">% Capai</th>
              <th class="${headerCls} text-right">Tunai · QRIS</th>
            </tr>
          </thead>
          <tbody>${trs || '<tr><td colspan="10" class="text-center py-4 ui-text-muted">Belum ada data.</td></tr>'}</tbody>
          <tfoot>
            <tr class="xls-total-row font-mono">
              <td>TOTAL</td>
              <td class="text-center">${sDays}</td>
              <td class="text-center">${sStruk}</td>
              <td class="text-right">${formatRupiah(sBersih)}</td>
              <td class="text-right">${formatRupiah(totSpd)}</td>
              <td class="text-right">${formatSignedRupiah(totSpdDiff)}</td>
              <td class="text-right">${formatRupiah(sTarget)}</td>
              <td class="text-right">${formatSignedRupiah(totDiff)}</td>
              <td class="text-right">${totPct.toFixed(1)}%</td>
              <td class="text-right">-</td>
            </tr>
          </tfoot>
        </table>
      `;
    };

    const weekly = currentRecapData.periodic?.weekly || aggregateRecapForChart(currentRecapData, 'weekly');
    const monthly = currentRecapData.periodic?.monthly || aggregateRecapForChart(currentRecapData, 'monthly');
    const yearly = currentRecapData.periodic?.yearly || aggregateRecapForChart(currentRecapData, 'yearly');

    const html = [
      buildPeriodicBlock('TABEL 1: RINGKASAN & PERFORMA SPD MINGGUAN (SENIN–MINGGU)', 'weekly', weekly, 'xls-th-navy', 'background:var(--primary-soft);color:var(--primary-text);'),
      buildPeriodicBlock('TABEL 2: RINGKASAN & PERFORMA SPD BULANAN (TARGET = TARGET HARIAN × HARI BULAN)', 'monthly', monthly, 'xls-th-teal', 'background:var(--teal-soft);color:var(--teal-text);'),
      buildPeriodicBlock('TABEL 3: RINGKASAN & PERFORMA SPD TAHUNAN', 'yearly', yearly, 'xls-th-violet', 'background:var(--voucher-soft);color:var(--voucher-text);')
    ].join('<div class="h-3"></div>');

    container.innerHTML = wrapSheetPaper('RINGKASAN PENJUALAN & PERFORMA SPD (MINGGUAN, BULANAN & TAHUNAN)', html);
  } else {
    // Sheet 4: Audit Kredit Anggota, Kartu EDC, Voucher Toko
    const mc = currentRecapData.audit?.memberCredit || [];
    const edc = currentRecapData.audit?.edcCards || [];
    const vcr = currentRecapData.audit?.vouchers || [];

    const mcSum = mc.reduce((a, b) => a + (b.amount || 0), 0);
    const edcSum = edc.reduce((a, b) => a + (b.amount || 0), 0);
    const vcrSum = vcr.reduce((a, b) => a + (b.amount || 0), 0);

    const mcRows = mc.length > 0 ? mc.slice(0, previewShowAllRows ? mc.length : PREVIEW_ROW_CAP).map(item => `
      <tr class="font-mono">
        <td class="text-center">${escapeHtml(item.date || '-')}</td>
        <td class="text-center">S${escapeHtml(item.shift)}</td>
        <td>${escapeHtml(item.kasir || '-')}</td>
        <td class="text-center">#${escapeHtml(item.receiptNo)}</td>
        <td class="font-semibold ui-text">${escapeHtml(item.memberName || '-')}</td>
        <td class="text-center">${escapeHtml(item.memberNo || '-')}</td>
        <td class="text-right font-semibold" style="color:var(--warning-text);">${formatRupiah(item.amount)}</td>
        <td class="text-right ui-text-muted">${item.remainingLimit != null ? formatRupiah(item.remainingLimit) : '-'}</td>
      </tr>
    `).join('') : '<tr><td colspan="8" class="text-center py-3 ui-text-muted">Tidak ada transaksi Kredit Anggota pada periode ini.</td></tr>';

    const edcRows = edc.length > 0 ? edc.slice(0, previewShowAllRows ? edc.length : PREVIEW_ROW_CAP).map(item => {
      const cardNo = String(item.cardNo || item.cardNumber || '-');
      const isShort = Boolean(item.isShortCard || (cardNo !== '-' && cardNo.replace(/[^0-9*]/g, '').length < 12));
      const rowStyle = isShort ? 'background:var(--warning-soft);' : '';
      const ket = isShort
        ? '<span class="pill-warning px-1.5 py-0.5 rounded text-[10px] font-semibold">PERLU CEK EDC — No. pendek (&lt;12 digit)</span>'
        : '<span class="ui-text-muted">EDC Settlement</span>';
      return `
        <tr class="font-mono" style="${rowStyle}">
          <td class="text-center">${escapeHtml(item.date || '-')}</td>
          <td class="text-center">S${escapeHtml(item.shift)}</td>
          <td>${escapeHtml(item.kasir || '-')}</td>
          <td class="text-center">#${escapeHtml(item.receiptNo)}</td>
          <td class="text-center"><span class="pill-indigo px-1.5 py-0.5 rounded text-[10px] font-semibold">${escapeHtml(item.type || '-')}</span></td>
          <td class="${isShort ? 'font-bold' : ''}" style="${isShort ? 'color:var(--warning-text);' : ''}">${escapeHtml(cardNo)}</td>
          <td class="text-right font-semibold ui-text">${formatRupiah(item.amount)}</td>
          <td>${ket}</td>
        </tr>
      `;
    }).join('') : '<tr><td colspan="8" class="text-center py-3 ui-text-muted">Tidak ada transaksi Kartu EDC pada periode ini.</td></tr>';

    const vcrRows = vcr.length > 0 ? vcr.slice(0, previewShowAllRows ? vcr.length : PREVIEW_ROW_CAP).map(item => `
      <tr class="font-mono">
        <td class="text-center">${escapeHtml(item.date || '-')}</td>
        <td class="text-center">S${escapeHtml(item.shift)}</td>
        <td>${escapeHtml(item.kasir || '-')}</td>
        <td class="text-center">#${escapeHtml(item.receiptNo)}</td>
        <td>${escapeHtml(item.pairedMethods || '-')}</td>
        <td class="text-right ui-text-muted">${formatRupiah(item.receiptTotal)}</td>
        <td class="text-right font-bold" style="color:var(--voucher-text);">${formatRupiah(item.amount)}</td>
        <td class="ui-text-muted">Cek Lembar Fisik Voucher</td>
      </tr>
    `).join('') : '<tr><td colspan="8" class="text-center py-3 ui-text-muted">Tidak ada transaksi Voucher Toko pada periode ini.</td></tr>';

    const auditHtml = `
      <div class="xls-section-bar" style="background:var(--primary-soft);color:var(--primary-text);">BAGIAN 1: AUDIT KREDIT ANGGOTA (${mc.length} transaksi · ${formatRupiah(mcSum)})</div>
      <table class="xls-table">
        <thead>
          <tr>
            <th class="xls-th-navy text-center">Tanggal</th><th class="xls-th-navy text-center">Shift</th><th class="xls-th-navy text-left">Kasir</th>
            <th class="xls-th-navy text-center">Struk</th><th class="xls-th-navy text-left">Nama Anggota</th><th class="xls-th-navy text-center">No. ID</th>
            <th class="xls-th-navy text-right">Nominal</th><th class="xls-th-navy text-right">Sisa Limit</th>
          </tr>
        </thead>
        <tbody>${mcRows}</tbody>
      </table>
      <div class="h-3"></div>
      <div class="xls-section-bar" style="background:var(--teal-soft);color:var(--teal-text);">BAGIAN 2: AUDIT KARTU EDC — CC &amp; DC (${edc.length} transaksi · ${formatRupiah(edcSum)})</div>
      <table class="xls-table">
        <thead>
          <tr>
            <th class="xls-th-teal text-center">Tanggal</th><th class="xls-th-teal text-center">Shift</th><th class="xls-th-teal text-left">Kasir</th>
            <th class="xls-th-teal text-center">Struk</th><th class="xls-th-teal text-center">Tipe</th><th class="xls-th-teal text-left">Nomor Kartu</th>
            <th class="xls-th-teal text-right">Nominal</th><th class="xls-th-teal text-left">Keterangan</th>
          </tr>
        </thead>
        <tbody>${edcRows}</tbody>
      </table>
      <div class="h-3"></div>
      <div class="xls-section-bar" style="background:var(--voucher-soft);color:var(--voucher-text);">BAGIAN 3: AUDIT VOUCHER TOKO (${vcr.length} lembar · ${formatRupiah(vcrSum)})</div>
      <table class="xls-table">
        <thead>
          <tr>
            <th class="xls-th-violet text-center">Tanggal</th><th class="xls-th-violet text-center">Shift</th><th class="xls-th-violet text-left">Kasir</th>
            <th class="xls-th-violet text-center">Struk</th><th class="xls-th-violet text-left">Pasangan Metode Bayar</th><th class="xls-th-violet text-right">Total Struk</th>
            <th class="xls-th-violet text-right">Nominal Voucher</th><th class="xls-th-violet text-left">Keterangan</th>
          </tr>
        </thead>
        <tbody>${vcrRows}</tbody>
      </table>
    `;
    container.innerHTML = wrapSheetPaper('SHEET 4 — AUDIT KHUSUS KREDIT ANGGOTA, KARTU EDC & VOUCHER TOKO', auditHtml);
  }

  document.getElementById('btnPreviewShowAll')?.addEventListener('click', () => {
    previewShowAllRows = true;
    renderExcelPreviewSheet();
  });
}

async function executeConfirmedExcelExport() {
  const isTitan = currentExcelPreviewMode === 'titan';
  if (isTitan) {
    if (!currentTitanRecapData || !Array.isArray(currentTitanRecapData.daily) || currentTitanRecapData.daily.length === 0) return;
  } else {
    if (!currentRecapData || !Array.isArray(currentRecapData.daily) || currentRecapData.daily.length === 0) return;
  }

  const btnBottom = document.getElementById('btnConfirmExportExcel');
  const btnTop = document.getElementById('btnConfirmExportExcelTop');
  const statusEl = document.getElementById('excelPreviewStatus');

  if (btnBottom) { btnBottom.disabled = true; btnBottom.textContent = 'Menyimpan...'; }
  if (btnTop) btnTop.disabled = true;
  if (statusEl) {
    statusEl.className = 'text-xs font-medium';
    statusEl.style.color = 'var(--primary-text)';
    statusEl.textContent = isTitan
      ? 'Membuka dialog simpan & membuat workbook Excel TITAN 3-sheet berwarna...'
      : 'Membuka dialog simpan & membuat workbook Excel 4-sheet berwarna...';
  }

  try {
    const res = isTitan
      ? await window.posAPI.exportTitanExcel(currentTitanRecapData)
      : await window.posAPI.exportExcel({ ...currentRecapData, dailyTarget: currentDailyTarget });
    if (res && res.success) {
      if (statusEl) {
        statusEl.className = 'pill-success px-2.5 py-1 rounded-md text-xs font-semibold';
        statusEl.style.color = '';
        statusEl.textContent = `Berhasil disimpan: ${res.filePath}`;
      }
    } else if (res && res.canceled) {
      if (statusEl) {
        statusEl.className = 'text-xs ui-text-muted font-medium';
        statusEl.style.color = '';
        statusEl.textContent = 'Penyimpanan dibatalkan. Anda masih dapat meninjau atau menyimpan ulang kapan saja.';
      }
    } else if (res && res.error) {
      if (statusEl) {
        statusEl.className = 'pill-danger px-2.5 py-1 rounded-md text-xs font-semibold';
        statusEl.style.color = '';
        statusEl.textContent = `Gagal menyimpan Excel: ${res.error}`;
      }
    }
  } catch (err) {
    if (statusEl) {
      statusEl.className = 'pill-danger px-2.5 py-1 rounded-md text-xs font-semibold';
      statusEl.style.color = '';
      statusEl.textContent = `Terjadi kesalahan saat mengekspor: ${err.message || err}`;
    }
  } finally {
    if (btnBottom) { btnBottom.disabled = false; btnBottom.textContent = 'Simpan File Excel (.xlsx)'; }
    if (btnTop) btnTop.disabled = false;
  }
}

function renderPeriodKpis(res) {
  const daily = res.daily || [];
  let days = daily.length;
  let totalStruk = 0;
  let penjBersih = 0;
  let uangMasuk = 0;
  let emoney = 0;
  let tunai = 0;
  let voucher = 0;
  let diskon = 0;
  let variance = 0;

  for (const d of daily) {
    totalStruk += d.totalStruk || 0;
    penjBersih += d.penjBersihPOS || 0;
    uangMasuk += d.totalPembayaran || 0;
    emoney += d.emoneyQris || 0;
    tunai += d.tunai || 0;
    voucher += d.voucher || 0;
    diskon += d.totalDiskon || 0;
    variance += d.totalVariance || 0;
  }

  const avgDay = days > 0 ? Math.round(uangMasuk / days) : 0;
  const emoneyPct = uangMasuk > 0 ? Math.round((emoney / uangMasuk) * 1000) / 10 : 0;
  const tunaiPct = uangMasuk > 0 ? Math.round((tunai / uangMasuk) * 1000) / 10 : 0;

  const setText = (id, text) => {
    const el = document.getElementById(id);
    if (el) el.textContent = text;
  };

  setText('rpKpiBersih', formatRupiah(penjBersih));
  setText('rpKpiDaysStruk', `${totalStruk.toLocaleString('id-ID')} struk · ${days} hari`);
  setText('rpKpiMasuk', formatRupiah(uangMasuk));
  setText('rpKpiAvgDay', `Rata2 ${formatRupiah(avgDay)}/hari`);
  setText('rpKpiEmoney', formatRupiah(emoney));
  setText('rpKpiEmoneyPct', `${emoneyPct}% dari uang riil`);
  setText('rpKpiTunai', formatRupiah(tunai));
  setText('rpKpiTunaiPct', `${tunaiPct}% dari uang riil`);
  setText('rpKpiVoucher', formatRupiah(voucher));
  setText('rpKpiDiskon', formatRupiah(diskon));

  const varEl = document.getElementById('rpKpiVariance');
  if (varEl) {
    const vTxt = variance > 0 ? `+${formatRupiah(variance)}` : formatRupiah(variance);
    varEl.textContent = `Var: ${vTxt}`;
    varEl.style.color = variance === 0 ? 'var(--success-text)' : (variance > 0 ? 'var(--primary-text)' : 'var(--danger-text)');
  }
}

function getCssVar(name, fallback) {
  if (typeof window === 'undefined' || typeof document === 'undefined') return fallback;
  const v = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  return v || fallback;
}

function buildSmoothSvgPath(points) {
  if (!points || points.length === 0) return '';
  if (points.length === 1) return `M ${points[0].x.toFixed(1)} ${points[0].y.toFixed(1)}`;
  let d = `M ${points[0].x.toFixed(1)} ${points[0].y.toFixed(1)}`;
  for (let i = 0; i < points.length - 1; i++) {
    const p0 = points[i];
    const p1 = points[i + 1];
    const cpx = ((p0.x + p1.x) / 2).toFixed(1);
    d += ` C ${cpx} ${p0.y.toFixed(1)}, ${cpx} ${p1.y.toFixed(1)}, ${p1.x.toFixed(1)} ${p1.y.toFixed(1)}`;
  }
  return d;
}

function renderPeriodSalesChart() {
  const svg = document.getElementById('salesLineChartSvg');
  const legendRow = document.getElementById('chartLegendRow');
  const peakBadge = document.getElementById('chartPeakBadge');
  const tooltip = document.getElementById('salesChartTooltip');
  if (!svg) return;

  tooltip?.classList.add('hidden');
  const series = aggregateRecapForChart(currentRecapData, currentChartGranularity);

  const W = 920;
  const H = 230;
  const padL = 74;
  const padR = 40;
  const padT = 18;
  const padB = 34;
  const plotW = W - padL - padR;
  const plotH = H - padT - padB;

  const colGrid = getCssVar('--chart-grid', '#eaecf0');
  const colLabel = getCssVar('--chart-label', '#667085');
  const colCrosshair = getCssVar('--chart-crosshair', '#98a2b3');
  const colPrimary = getCssVar('--primary', '#2563eb');
  const colTeal = getCssVar('--teal', '#0d9488');
  const colSuccess = getCssVar('--success', '#059669');
  const colIndigo = getCssVar('--indigo', '#4f46e5');
  const colSurface = getCssVar('--surface', '#ffffff');

  if (series.length === 0) {
    if (peakBadge) peakBadge.textContent = 'Puncak: -';
    if (legendRow) legendRow.innerHTML = '';
    svg.innerHTML = `
      <text x="${W / 2}" y="${H / 2}" text-anchor="middle" fill="${colLabel}" font-size="12" font-family="system-ui, sans-serif">
        Belum ada data penjualan pada rentang tanggal ini.
      </text>
    `;
    return;
  }

  // Peak calculation
  let peak = series[0];
  for (const pt of series) {
    if ((pt.penjBersihPOS || 0) > (peak.penjBersihPOS || 0)) peak = pt;
  }
  if (peakBadge) {
    peakBadge.textContent = `Puncak: ${peak.label} (${formatRupiah(peak.penjBersihPOS)})`;
  }

  // Legend row
  const colWarning = getCssVar('--warning', '#d97706');
  const showTargetLine = currentChartSeries === 'total' && currentChartGranularity === 'daily' && currentDailyTarget > 0;
  if (legendRow) {
    if (currentChartSeries === 'total') {
      legendRow.innerHTML = `
        <span class="inline-flex items-center gap-1.5">
          <span class="w-2.5 h-0.5 rounded-full" style="background:${colPrimary};"></span>
          <span>Penjualan Bersih POS</span>
        </span>
        <span class="inline-flex items-center gap-1.5">
          <span class="w-2.5 h-0.5 rounded-full" style="background:${colTeal};border-top:1px dashed ${colTeal};"></span>
          <span>Total Uang Masuk Riil</span>
        </span>
        ${showTargetLine ? `
          <span class="inline-flex items-center gap-1.5">
            <span class="w-3 h-0 border-t-2 border-dashed" style="border-color:${colWarning};"></span>
            <span>Target Harian (${formatRupiah(currentDailyTarget)})</span>
          </span>` : ''}
      `;
    } else {
      legendRow.innerHTML = `
        <span class="inline-flex items-center gap-1.5"><span class="w-2.5 h-2.5 rounded-full" style="background:${colTeal};"></span><span>QRIS / E-Money</span></span>
        <span class="inline-flex items-center gap-1.5"><span class="w-2.5 h-2.5 rounded-full" style="background:${colSuccess};"></span><span>Tunai Bersih</span></span>
        <span class="inline-flex items-center gap-1.5"><span class="w-2.5 h-2.5 rounded-full" style="background:${colIndigo};"></span><span>Kartu EDC (CC + DC)</span></span>
      `;
    }
  }

  // Compute max Y nicely rounded
  let rawMax = showTargetLine ? currentDailyTarget : 0;
  for (const pt of series) {
    if (currentChartSeries === 'total') {
      rawMax = Math.max(rawMax, pt.penjBersihPOS || 0, pt.totalPenjualan || 0);
    } else {
      rawMax = Math.max(rawMax, pt.emoneyQris || 0, pt.tunai || 0, pt.edc || 0);
    }
  }
  if (rawMax <= 0) rawMax = 100000;
  const maxY = rawMax * 1.14;

  const getX = (i) => {
    if (series.length === 1) return padL + plotW / 2;
    return padL + (i / (series.length - 1)) * plotW;
  };
  const getY = (val) => padT + plotH - (Math.max(0, Number(val) || 0) / maxY) * plotH;

  // Build SVG markup
  const parts = [];
  parts.push(`
    <defs>
      <linearGradient id="omiAreaGrad" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="${colPrimary}" stop-opacity="0.18"></stop>
        <stop offset="100%" stop-color="${colPrimary}" stop-opacity="0.00"></stop>
      </linearGradient>
    </defs>
  `);

  // Horizontal Gridlines (4 ticks)
  const ticks = 4;
  for (let t = 0; t <= ticks; t++) {
    const ratio = t / ticks;
    const val = maxY * (1 - ratio);
    const y = padT + ratio * plotH;
    parts.push(`<line x1="${padL}" y1="${y.toFixed(1)}" x2="${W - padR}" y2="${y.toFixed(1)}" stroke="${colGrid}" stroke-width="1" stroke-dasharray="${t === ticks ? '' : '3 3'}"/>`);
    parts.push(`<text x="${padL - 10}" y="${(y + 3.5).toFixed(1)}" text-anchor="end" fill="${colLabel}" font-size="10.5" font-family="ui-monospace, Consolas, monospace">${escapeHtml(formatRupiahCompact(val))}</text>`);
  }

  // X-axis Labels (thin out automatically and avoid crowding the final tick)
  const maxLabels = 9;
  const step = Math.max(1, Math.ceil(series.length / maxLabels));
  series.forEach((pt, i) => {
    const isLast = i === series.length - 1;
    const tooCloseToLast = !isLast && series.length > maxLabels && (series.length - 1 - i) < Math.max(2, Math.ceil(step * 0.7));
    const show = isLast || ((i % step === 0) && !tooCloseToLast);
    if (!show) return;
    const x = getX(i);
    parts.push(`<text x="${x.toFixed(1)}" y="${H - 10}" text-anchor="middle" fill="${colLabel}" font-size="10.5" font-family="ui-monospace, Consolas, monospace">${escapeHtml(pt.shortLabel)}</text>`);
  });

  // Series Curves
  if (currentChartSeries === 'total') {
    const ptsMain = series.map((pt, i) => ({ x: getX(i), y: getY(pt.penjBersihPOS) }));
    const ptsRiil = series.map((pt, i) => ({ x: getX(i), y: getY(pt.totalPenjualan) }));

    if (series.length > 1) {
      const linePath = buildSmoothSvgPath(ptsMain);
      const areaPath = `${linePath} L ${ptsMain[ptsMain.length - 1].x.toFixed(1)} ${(padT + plotH).toFixed(1)} L ${ptsMain[0].x.toFixed(1)} ${(padT + plotH).toFixed(1)} Z`;
      parts.push(`<path d="${areaPath}" fill="url(#omiAreaGrad)"/>`);
      parts.push(`<path d="${linePath}" fill="none" stroke="${colPrimary}" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>`);

      const riilPath = buildSmoothSvgPath(ptsRiil);
      parts.push(`<path d="${riilPath}" fill="none" stroke="${colTeal}" stroke-width="1.6" stroke-dasharray="4 3" opacity="0.85"/>`);
    } else {
      // Single-point view (e.g. 1 year): draw subtle reference bar & centered anchor
      const p0 = ptsMain[0];
      parts.push(`<line x1="${padL}" y1="${p0.y.toFixed(1)}" x2="${W - padR}" y2="${p0.y.toFixed(1)}" stroke="${colPrimary}" stroke-width="1.4" stroke-dasharray="5 4" opacity="0.5"/>`);
      parts.push(`<rect x="${(p0.x - 28).toFixed(1)}" y="${p0.y.toFixed(1)}" width="56" height="${(padT + plotH - p0.y).toFixed(1)}" rx="6" fill="url(#omiAreaGrad)"/>`);
    }

    ptsMain.forEach((p, i) => {
      parts.push(`<circle class="chart-dot" data-idx="${i}" cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="${series.length === 1 ? 5.5 : 3.5}" fill="${colSurface}" stroke="${colPrimary}" stroke-width="2.2"/>`);
    });

    if (showTargetLine) {
      const yT = getY(currentDailyTarget);
      parts.push(`<line x1="${padL}" y1="${yT.toFixed(1)}" x2="${W - padR}" y2="${yT.toFixed(1)}" stroke="${colWarning}" stroke-width="1.5" stroke-dasharray="6 4" opacity="0.9"/>`);
      parts.push(`<text x="${(W - padR - 4).toFixed(1)}" y="${(yT - 5).toFixed(1)}" text-anchor="end" fill="${colWarning}" font-size="10" font-weight="700" font-family="ui-monospace, Consolas, monospace">Target ${escapeHtml(formatRupiahCompact(currentDailyTarget))}</text>`);
    }
  } else {
    const channelDefs = [
      { key: 'emoneyQris', color: colTeal },
      { key: 'tunai', color: colSuccess },
      { key: 'edc', color: colIndigo }
    ];
    channelDefs.forEach(ch => {
      const pts = series.map((pt, i) => ({ x: getX(i), y: getY(pt[ch.key]) }));
      if (series.length > 1) {
        parts.push(`<path d="${buildSmoothSvgPath(pts)}" fill="none" stroke="${ch.color}" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>`);
      }
      pts.forEach((p, i) => {
        parts.push(`<circle class="chart-dot" data-idx="${i}" cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="3.2" fill="${colSurface}" stroke="${ch.color}" stroke-width="2"/>`);
      });
    });
  }

  // Hover Crosshair Line (hidden until hovered)
  parts.push(`<line id="chartCrosshairLine" x1="0" y1="${padT}" x2="0" y2="${padT + plotH}" stroke="${colCrosshair}" stroke-width="1" stroke-dasharray="3 3" visibility="hidden"/>`);

  // Invisible Hit Zones for effortless column hover
  const colW = series.length > 1 ? plotW / (series.length - 1) : plotW;
  series.forEach((pt, i) => {
    const x = getX(i);
    const rx = Math.max(padL, x - colW / 2);
    const rw = Math.min(W - padR, x + colW / 2) - rx;
    parts.push(`<rect class="chart-hit-zone" data-idx="${i}" x="${rx.toFixed(1)}" y="${padT}" width="${Math.max(12, rw).toFixed(1)}" height="${plotH}" fill="transparent" style="cursor:crosshair;"/>`);
  });

  svg.innerHTML = parts.join('');

  // Bind Hover Tooltip & Crosshair
  const crosshair = svg.querySelector('#chartCrosshairLine');
  const hitZones = svg.querySelectorAll('.chart-hit-zone');

  const showPoint = (idx) => {
    const pt = series[idx];
    if (!pt || !tooltip) return;
    const prev = idx > 0 ? series[idx - 1] : null;
    const x = getX(idx);

    if (crosshair) {
      crosshair.setAttribute('x1', x.toFixed(1));
      crosshair.setAttribute('x2', x.toFixed(1));
      crosshair.setAttribute('visibility', 'visible');
    }

    let deltaHtml = '';
    if (prev && prev.penjBersihPOS > 0) {
      const diffPct = Math.round(((pt.penjBersihPOS - prev.penjBersihPOS) / prev.penjBersihPOS) * 1000) / 10;
      const isUp = diffPct >= 0;
      const cls = isUp ? 'pill-success' : 'pill-danger';
      deltaHtml = `<span class="${cls} px-1.5 py-0.5 rounded text-[10px] font-mono font-semibold">${isUp ? '+' : ''}${diffPct}%</span>`;
    }

    const ptSpd = pt.days > 0 ? Math.round((pt.penjBersihPOS || 0) / pt.days) : (pt.penjBersihPOS || 0);
    const ptSpdDiff = ptSpd - currentDailyTarget;
    const ptSpdPct = currentDailyTarget > 0 ? Math.round((ptSpd / currentDailyTarget) * 1000) / 10 : 0;
    const spdColor = ptSpdDiff >= 0 ? 'var(--success-text)' : 'var(--danger-text)';

    tooltip.innerHTML = `
      <div class="flex items-center justify-between gap-2 pb-1.5 border-b ui-border">
        <div>
          <div class="font-bold ui-text">${escapeHtml(pt.label)}</div>
          <div class="text-[11px] ui-text-muted font-mono">${pt.days} hari · ${pt.totalStruk.toLocaleString('id-ID')} struk</div>
        </div>
        ${deltaHtml}
      </div>
      <div class="space-y-1 font-mono text-[11px] tnum">
        <div class="flex justify-between"><span class="ui-text-secondary">Penj. Bersih POS</span><strong class="ui-text">${formatRupiah(pt.penjBersihPOS)}</strong></div>
        <div class="flex justify-between"><span class="ui-text-secondary">${pt.days > 1 ? 'SPD / Hari' : 'vs Target'}</span><strong style="color:${spdColor};">${formatSignedRupiah(ptSpdDiff)} (${ptSpdPct.toFixed(1)}%)</strong></div>
        <div class="flex justify-between"><span class="ui-text-muted">Uang Masuk Riil</span><span class="ui-text">${formatRupiah(pt.totalPenjualan)}</span></div>
        <div class="flex justify-between"><span style="color:var(--teal-text);">QRIS / E-Money</span><span>${formatRupiah(pt.emoneyQris)}</span></div>
        <div class="flex justify-between"><span style="color:var(--success-text);">Tunai Bersih</span><span>${formatRupiah(pt.tunai)}</span></div>
        <div class="flex justify-between"><span style="color:var(--indigo-text);">Kartu EDC</span><span>${formatRupiah(pt.edc)}</span></div>
        ${pt.voucher > 0 ? `<div class="flex justify-between"><span style="color:var(--voucher-text);">Voucher Toko</span><span>${formatRupiah(pt.voucher)}</span></div>` : ''}
      </div>
    `;

    // Place tooltip on opposite side of hovered point so it never covers the point
    if (x > W * 0.58) {
      tooltip.style.right = 'auto';
      tooltip.style.left = '82px';
    } else {
      tooltip.style.left = 'auto';
      tooltip.style.right = '14px';
    }
    tooltip.classList.remove('hidden');
  };

  hitZones.forEach(zone => {
    zone.addEventListener('mouseenter', () => {
      const idx = parseInt(zone.getAttribute('data-idx'), 10);
      if (!Number.isNaN(idx)) showPoint(idx);
    });
  });

  svg.onmouseleave = () => {
    if (crosshair) crosshair.setAttribute('visibility', 'hidden');
    tooltip?.classList.add('hidden');
  };
}

function renderPeriodTable(res) {
  const tbody = document.getElementById('tbodyPeriodRecap');
  const tfoot = document.getElementById('tfootPeriodRecap');
  const summaryEl = document.getElementById('lblRecapRowSummary');
  if (!tbody) return;

  tbody.innerHTML = '';
  if (tfoot) tfoot.innerHTML = '';

  const daily = res.daily || [];
  renderPeriodMonthlySpdTable(res);
  if (daily.length === 0) {
    if (summaryEl) summaryEl.textContent = '0 hari';
    tbody.innerHTML = '<tr><td colspan="15" class="p-8 text-center ui-text-muted">Tidak ada transaksi dalam rentang tanggal yang dipilih.</td></tr>';
    return;
  }

  const target = normalizeDailyTarget(res.dailyTarget || currentDailyTarget);
  const sortedDaily = [...daily].sort((a, b) =>
    toStandardDateKey(a.dateKey || a.tanggal).localeCompare(toStandardDateKey(b.dateKey || b.tanggal))
  );

  let grandShift = 0;
  let grandStruk = 0;
  let grandPenjBersih = 0;
  let grandTargetPace = 0;
  let grandPenjPulsa = 0;
  let grandDiskon = 0;
  let grandTunai = 0;
  let grandEmoney = 0;
  let grandDC = 0;
  let grandCC = 0;
  let grandKredit = 0;
  let grandVoucher = 0;
  let grandBayar = 0;
  let grandVar = 0;

  sortedDaily.forEach(d => {
    const sCount = d.shiftCount || 0;
    const netVal = d.penjBersihPOS || 0;
    grandShift += sCount;
    grandStruk += d.totalStruk || 0;
    grandPenjBersih += netVal;
    if (netVal > 0) grandTargetPace += target;
    grandPenjPulsa += d.penjPulsa || 0;
    grandDiskon += d.totalDiskon || 0;
    grandTunai += d.tunai || 0;
    grandEmoney += d.emoneyQris || 0;
    grandDC += d.debitCard || 0;
    grandCC += d.creditCard || 0;
    grandKredit += d.kreditAnggota || 0;
    grandVoucher += d.voucher || 0;
    grandBayar += d.totalPembayaran || 0;
    grandVar += d.totalVariance || 0;

    const tr = document.createElement('tr');
    tr.className = 'recap-row cursor-pointer text-xs';
    tr.title = `Klik untuk membuka Dashboard Harian tanggal ${d.tanggal}`;

    const tEval = evaluateDailyTarget(netVal, target, netVal > 0);
    const tText = netVal > 0 ? formatSignedRupiah(tEval.diff) : '-';
    const tStyle = netVal === 0
      ? 'color:var(--text-faint);'
      : (tEval.diff >= 0 ? 'color:var(--success-text);font-weight:700;' : 'color:var(--danger-text);font-weight:700;');

    const varVal = d.totalVariance || 0;
    const varText = varVal > 0 ? `+${formatRupiah(varVal)}` : formatRupiah(varVal);
    const varStyle = varVal === 0
      ? 'color:var(--text-muted);'
      : (varVal > 0 ? 'color:var(--primary-text);font-weight:700;' : 'color:var(--danger-text);font-weight:700;');

    tr.innerHTML = `
      <td class="py-2 px-2.5 font-semibold ui-text whitespace-nowrap">${escapeHtml(d.tanggal)}</td>
      <td class="py-2 px-2 text-center ui-text-muted">${sCount || '-'}</td>
      <td class="py-2 px-2 text-center ui-text-secondary font-medium">${d.totalStruk || 0}</td>
      <td class="py-2 px-2.5 text-right font-semibold ui-text whitespace-nowrap">${formatRupiah(netVal)}</td>
      <td class="py-2 px-2.5 text-right whitespace-nowrap" style="${tStyle}" title="${netVal > 0 ? `${tEval.pct.toFixed(1)}% dari target ${formatRupiah(target)}` : ''}">${tText}</td>
      <td class="py-2 px-2.5 text-right ui-text-muted whitespace-nowrap">${formatRupiah(d.penjPulsa)}</td>
      <td class="py-2 px-2.5 text-right whitespace-nowrap" style="color:${d.totalDiskon > 0 ? 'var(--danger-text)' : 'var(--text-faint)'};">${formatRupiah(d.totalDiskon)}</td>
      <td class="py-2 px-2.5 text-right whitespace-nowrap" style="color:var(--success-text);">${formatRupiah(d.tunai)}</td>
      <td class="py-2 px-2.5 text-right whitespace-nowrap" style="color:var(--teal-text);">${formatRupiah(d.emoneyQris)}</td>
      <td class="py-2 px-2.5 text-right ui-text-secondary whitespace-nowrap">${formatRupiah(d.debitCard)}</td>
      <td class="py-2 px-2.5 text-right ui-text-secondary whitespace-nowrap">${formatRupiah(d.creditCard)}</td>
      <td class="py-2 px-2.5 text-right whitespace-nowrap" style="color:${d.kreditAnggota > 0 ? 'var(--warning-text)' : 'var(--text-faint)'};">${formatRupiah(d.kreditAnggota)}</td>
      <td class="py-2 px-2.5 text-right font-medium whitespace-nowrap" style="color:${d.voucher > 0 ? 'var(--voucher-text)' : 'var(--text-faint)'};">${formatRupiah(d.voucher)}</td>
      <td class="py-2 px-2.5 text-right font-bold ui-text whitespace-nowrap">${formatRupiah(d.totalPembayaran)}</td>
      <td class="py-2 px-2.5 text-right whitespace-nowrap" style="${varStyle}">${varText}</td>
    `;

    // Click row to jump straight to that day's Dashboard Harian
    tr.addEventListener('click', () => {
      const key = toStandardDateKey(d.dateKey || d.tanggal);
      const select = document.getElementById('dateSelect');
      if (select && key) {
        const matchedOpt = Array.from(select.options).find(o => toStandardDateKey(o.value) === key);
        if (matchedOpt) {
          select.value = matchedOpt.value;
          loadDate(matchedOpt.value);
          switchMainView('daily');
        }
      }
    });

    tbody.appendChild(tr);
  });

  if (summaryEl) {
    summaryEl.textContent = `${sortedDaily.length} hari · ${grandShift} shift · ${grandStruk.toLocaleString('id-ID')} struk`;
  }

  const grandTargetDiff = grandPenjBersih - grandTargetPace;
  const grandTargetStyle = grandTargetDiff >= 0 ? 'color:var(--success-text);' : 'color:var(--danger-text);';
  const grandVarText = grandVar > 0 ? `+${formatRupiah(grandVar)}` : formatRupiah(grandVar);
  const grandVarStyle = grandVar === 0
    ? 'color:var(--success-text);'
    : (grandVar > 0 ? 'color:var(--primary-text);' : 'color:var(--danger-text);');

  const footerRowHtml = `
    <tr class="text-xs">
      <td class="py-2.5 px-2.5 uppercase tracking-wider whitespace-nowrap" style="color:var(--primary-text);">GRAND TOTAL</td>
      <td class="py-2.5 px-2 text-center ui-text">${grandShift}</td>
      <td class="py-2.5 px-2 text-center ui-text">${grandStruk}</td>
      <td class="py-2.5 px-2.5 text-right ui-text whitespace-nowrap">${formatRupiah(grandPenjBersih)}</td>
      <td class="py-2.5 px-2.5 text-right whitespace-nowrap" style="${grandTargetStyle}">${formatSignedRupiah(grandTargetDiff)}</td>
      <td class="py-2.5 px-2.5 text-right ui-text-muted whitespace-nowrap">${formatRupiah(grandPenjPulsa)}</td>
      <td class="py-2.5 px-2.5 text-right whitespace-nowrap" style="color:var(--danger-text);">${formatRupiah(grandDiskon)}</td>
      <td class="py-2.5 px-2.5 text-right whitespace-nowrap" style="color:var(--success-text);">${formatRupiah(grandTunai)}</td>
      <td class="py-2.5 px-2.5 text-right whitespace-nowrap" style="color:var(--teal-text);">${formatRupiah(grandEmoney)}</td>
      <td class="py-2.5 px-2.5 text-right ui-text whitespace-nowrap">${formatRupiah(grandDC)}</td>
      <td class="py-2.5 px-2.5 text-right ui-text whitespace-nowrap">${formatRupiah(grandCC)}</td>
      <td class="py-2.5 px-2.5 text-right whitespace-nowrap" style="color:var(--warning-text);">${formatRupiah(grandKredit)}</td>
      <td class="py-2.5 px-2.5 text-right whitespace-nowrap" style="color:var(--voucher-text);">${formatRupiah(grandVoucher)}</td>
      <td class="py-2.5 px-2.5 text-right ui-text whitespace-nowrap">${formatRupiah(grandBayar)}</td>
      <td class="py-2.5 px-2.5 text-right whitespace-nowrap" style="${grandVarStyle}">${grandVarText}</td>
    </tr>
  `;

  if (tfoot) {
    tfoot.innerHTML = footerRowHtml;
  } else {
    const trFoot = document.createElement('tr');
    trFoot.innerHTML = footerRowHtml;
    tbody.appendChild(trFoot);
  }
}

function renderPeriodMonthlySpdTable(res) {
  const tbody = document.getElementById('tbodyPeriodMonthlySpd');
  const tfoot = document.getElementById('tfootPeriodMonthlySpd');
  const countEl = document.getElementById('lblRecapMonthlyTabCount');
  if (!tbody) return;

  tbody.innerHTML = '';
  if (tfoot) tfoot.innerHTML = '';

  const perf = res?.targetPerformance || computePeriodTargetPerformance(res?.daily || [], currentDailyTarget);
  const months = Array.isArray(perf.months) ? perf.months : [];
  if (countEl) countEl.textContent = `(${months.length})`;

  if (months.length === 0) {
    tbody.innerHTML = '<tr><td colspan="10" class="p-8 text-center ui-text-muted">Belum ada data bulanan pada rentang ini.</td></tr>';
    return;
  }

  let sumStruk = 0;
  months.forEach(m => {
    sumStruk += m.totalStruk || 0;
    const spdStyle = m.spdDiff >= 0 ? 'color:var(--success-text);font-weight:700;' : 'color:var(--danger-text);font-weight:700;';
    const mStyle = m.monthlyDiff >= 0 ? 'color:var(--success-text);font-weight:700;' : 'color:var(--danger-text);font-weight:700;';
    const tr = document.createElement('tr');
    tr.className = 'recap-row text-xs';
    tr.innerHTML = `
      <td class="py-2 px-3 font-semibold ui-text whitespace-nowrap">${escapeHtml(m.monthLabel)} <span class="pill-neutral ml-1 px-1.5 py-0.5 rounded text-[10px]">${escapeHtml(m.sheetName)}</span></td>
      <td class="py-2 px-2.5 text-center ui-text-secondary whitespace-nowrap">${m.activeDays} / ${m.daysInMonth} hr</td>
      <td class="py-2 px-2.5 text-center ui-text-secondary">${(m.totalStruk || 0).toLocaleString('id-ID')}</td>
      <td class="py-2 px-2.5 text-right font-semibold ui-text whitespace-nowrap">${formatRupiah(m.totalNetSales)}</td>
      <td class="py-2 px-2.5 text-right font-semibold ui-text whitespace-nowrap">${formatRupiah(m.spdActual)}</td>
      <td class="py-2 px-2.5 text-right whitespace-nowrap" style="${spdStyle}">${formatSignedRupiah(m.spdDiff)}</td>
      <td class="py-2 px-2.5 text-right ui-text-secondary whitespace-nowrap">${formatRupiah(m.monthlyTarget)}</td>
      <td class="py-2 px-2.5 text-right whitespace-nowrap" style="${mStyle}">${formatSignedRupiah(m.monthlyDiff)}</td>
      <td class="py-2 px-2.5 text-right whitespace-nowrap" style="${mStyle}">${m.monthlyPct.toFixed(1)}%</td>
      <td class="py-2 px-2.5 text-center ui-text-secondary whitespace-nowrap">${m.daysReached}/${m.activeDays} (${m.reachedPct.toFixed(0)}%)</td>
    `;
    tbody.appendChild(tr);
  });

  if (tfoot) {
    const spdStyle = perf.spdDiff >= 0 ? 'color:var(--success-text);' : 'color:var(--danger-text);';
    const mStyle = perf.monthlyDiff >= 0 ? 'color:var(--success-text);' : 'color:var(--danger-text);';
    tfoot.innerHTML = `
      <tr class="text-xs">
        <td class="py-2.5 px-3 uppercase tracking-wider whitespace-nowrap" style="color:var(--primary-text);">TOTAL (${months.length} BULAN)</td>
        <td class="py-2.5 px-2.5 text-center ui-text whitespace-nowrap">${perf.activeDays} / ${perf.monthlyCalendarDays} hr</td>
        <td class="py-2.5 px-2.5 text-center ui-text">${sumStruk.toLocaleString('id-ID')}</td>
        <td class="py-2.5 px-2.5 text-right ui-text whitespace-nowrap">${formatRupiah(perf.totalNetSales)}</td>
        <td class="py-2.5 px-2.5 text-right ui-text whitespace-nowrap">${formatRupiah(perf.spdActual)}</td>
        <td class="py-2.5 px-2.5 text-right whitespace-nowrap" style="${spdStyle}">${formatSignedRupiah(perf.spdDiff)}</td>
        <td class="py-2.5 px-2.5 text-right ui-text whitespace-nowrap">${formatRupiah(perf.monthlyTargetTotal)}</td>
        <td class="py-2.5 px-2.5 text-right whitespace-nowrap" style="${mStyle}">${formatSignedRupiah(perf.monthlyDiff)}</td>
        <td class="py-2.5 px-2.5 text-right whitespace-nowrap" style="${mStyle}">${perf.monthlyPct.toFixed(1)}%</td>
        <td class="py-2.5 px-2.5 text-center ui-text whitespace-nowrap">${perf.daysReached}/${perf.activeDays} (${perf.reachedPct.toFixed(0)}%)</td>
      </tr>
    `;
  }
}

// ============================================================================
// VIEW 3: REKAP BARANG KELUAR TITAN / TTN (PLU 74*) CONTROLLER
// ============================================================================

function setTitanGranularityUI(gran) {
  currentTitanGranularity = gran;
  const granMap = {
    btnTitanGranDaily: 'daily',
    btnTitanGranWeekly: 'weekly',
    btnTitanGranMonthly: 'monthly',
    btnTitanGranQuarterly: 'quarterly',
    btnTitanGranSemiannual: 'semiannual',
    btnTitanGranYearly: 'yearly'
  };
  Object.entries(granMap).forEach(([id, value]) => {
    document.getElementById(id)?.classList.toggle('active', value === gran);
  });
}

function switchTitanSubTab(tabName) {
  currentTitanSubTab = tabName === 'daily' ? 'daily' : 'sku';
  const tTabSku = document.getElementById('tTabSku');
  const tTabDaily = document.getElementById('tTabDaily');
  const skuPanel = document.getElementById('titanSkuPanel');
  const dailyPanel = document.getElementById('titanDailyPanel');

  if (currentTitanSubTab === 'daily') {
    tTabSku?.classList.remove('active');
    tTabDaily?.classList.add('active');
    skuPanel?.classList.add('hidden');
    dailyPanel?.classList.remove('hidden');
  } else {
    tTabDaily?.classList.remove('active');
    tTabSku?.classList.add('active');
    dailyPanel?.classList.add('hidden');
    skuPanel?.classList.remove('hidden');
  }
}

function renderTitanWarningBanner(info) {
  const banner = document.getElementById('titanDateWarningBanner');
  const titleEl = document.getElementById('titanDateWarningTitle');
  const textEl = document.getElementById('titanDateWarningText');
  const btnSwap = document.getElementById('btnSwapTitanDates');
  const inputStart = document.getElementById('titanStartDate');
  const inputEnd = document.getElementById('titanEndDate');
  if (!banner) return;

  if (!info || info.severity === 'none') {
    banner.classList.add('hidden');
    inputStart?.classList.remove('ui-input-invalid');
    inputEnd?.classList.remove('ui-input-invalid');
    return;
  }

  const toneCls = info.severity === 'danger' ? 'pill-danger' : 'pill-warning';
  banner.className = `${toneCls} rounded-xl px-4 py-2.5 flex flex-wrap items-center justify-between gap-3 text-xs flex-shrink-0`;
  if (titleEl) titleEl.textContent = info.title || 'Periksa rentang tanggal';
  if (textEl) textEl.textContent = info.message || '';
  if (btnSwap) btnSwap.classList.toggle('hidden', !info.canSwap);

  const isInvalid = info.severity === 'danger';
  inputStart?.classList.toggle('ui-input-invalid', isInvalid);
  inputEnd?.classList.toggle('ui-input-invalid', isInvalid);
}

function applyTitanDateValidationUI() {
  const startDate = document.getElementById('titanStartDate')?.value || '';
  const endDate = document.getElementById('titanEndDate')?.value || '';
  const res = validateRecapDateRange(startDate, endDate, currentAvailableDates);
  renderTitanWarningBanner(res);
  return res;
}

async function loadTitanRecap() {
  const startDate = document.getElementById('titanStartDate')?.value || '';
  const endDate = document.getElementById('titanEndDate')?.value || '';

  const validation = validateRecapDateRange(startDate, endDate, currentAvailableDates);
  renderTitanWarningBanner(validation);
  if (!validation.valid) {
    return;
  }

  if (!window.posAPI?.getTitanRecap) return;

  const reqId = ++titanRequestId;
  const res = await window.posAPI.getTitanRecap({ startDate, endDate });
  if (reqId !== titanRequestId || !res) return;

  if (res.error === 'REVERSED_DATE_RANGE') {
    renderTitanWarningBanner({
      severity: 'danger',
      title: 'Pemilihan tanggal terbalik',
      message: res.message || 'Tanggal mulai tidak boleh lebih besar daripada tanggal sampai.',
      canSwap: true
    });
    return;
  }
  if (!Array.isArray(res.daily)) return;

  currentTitanRecapData = res;

  if (!userSelectedTitanGranularity) {
    const dayCount = res.daily.length;
    setTitanGranularityUI(dayCount > 365 ? 'quarterly' : (dayCount > 90 ? 'monthly' : 'weekly'));
  }

  if (res.daily.length === 0 && (startDate || endDate)) {
    const availRange = res.meta?.availableRange;
    const rangeHint = availRange && availRange.minDate && availRange.maxDate
      ? ` Data log tersedia di folder ini: ${formatStdDateDisplay(availRange.minDate)} s/d ${formatStdDateDisplay(availRange.maxDate)}.`
      : '';
    renderTitanWarningBanner({
      severity: 'warning',
      title: 'Tidak ada transaksi di rentang tanggal ini',
      message: `Rentang ${startDate ? formatStdDateDisplay(startDate) : 'awal'} s/d ${endDate ? formatStdDateDisplay(endDate) : 'akhir'} tidak memiliki file log.${rangeHint}`,
      canSwap: false
    });
  } else if (res.meta && res.meta.skippedFiles > 0) {
    renderTitanWarningBanner({
      severity: 'warning',
      title: `${res.meta.skippedFiles} file log dilewati sementara`,
      message: 'Sebagian file sedang ditulis/dikunci oleh mesin kasir atau tidak terbaca. Klik "Tampilkan" lagi dalam beberapa detik.',
      canSwap: false
    });
  } else if (validation.severity === 'none') {
    renderTitanWarningBanner({ severity: 'none' });
  }

  renderTitanKpis(res);
  renderTitanTrendChart();
  renderTitanSkuTable();
  renderTitanDailyTable(res);
}

function renderTitanKpis(res) {
  const totals = res?.totals || {};
  const setText = (id, text) => {
    const el = document.getElementById(id);
    if (el) el.textContent = text;
  };

  setText('titanKpiNetSales', formatRupiah(totals.netSales || 0));
  setText('titanKpiSharePct', `${totals.titanSharePct || 0}% dari Omzet Toko`);

  setText('titanKpiQtyOut', `${formatQty(totals.totalQtyOut || 0)} pcs`);
  setText('titanKpiAvgQtyDay', `Rata2 ${formatQty(totals.avgQtyPerDay || 0)} pcs/hari`);

  setText('titanKpiUniqueSkus', `${totals.totalSkus || 0} SKU`);
  setText('titanKpiTxLines', `${(totals.totalTxLines || 0).toLocaleString('id-ID')} baris item`);

  setText('titanKpiAvgSalesDay', formatRupiah(totals.avgNetSalesPerDay || 0));
  setText('titanKpiActiveDays', `${totals.activeDays || 0} / ${totals.totalDays || 0} hari aktif`);

  setText('titanKpiGrossSales', formatRupiah(totals.grossSales || 0));
  setText('titanKpiDiscount', `Diskon: ${formatRupiah(totals.totalDiscount || 0)}`);

  const topSku = totals.topSku || null;
  const topNameEl = document.getElementById('titanKpiTopSkuName');
  if (topNameEl) {
    topNameEl.textContent = topSku ? (topSku.name || topSku.plu || '-') : '-';
    topNameEl.title = topSku ? `${topSku.plu ? topSku.plu + ' · ' : ''}${topSku.name || ''}` : '';
  }
  setText(
    'titanKpiTopSkuMeta',
    topSku ? `${formatQty(topSku.qtyOut || 0)} pcs · ${formatRupiah(topSku.netSales || 0)}` : '0 pcs · Rp 0'
  );
}

function renderTitanTrendChart() {
  const svg = document.getElementById('titanTrendChartSvg');
  const legendRow = document.getElementById('titanChartLegendRow');
  const peakBadge = document.getElementById('titanChartPeakBadge');
  const tooltip = document.getElementById('titanChartTooltip');
  if (!svg) return;

  tooltip?.classList.add('hidden');
  const series = aggregateTitanChartData(currentTitanRecapData, currentTitanGranularity);

  const W = 920;
  const H = 230;
  const padL = 74;
  const padR = 40;
  const padT = 18;
  const padB = 34;
  const plotW = W - padL - padR;
  const plotH = H - padT - padB;

  const colGrid = getCssVar('--chart-grid', '#eaecf0');
  const colLabel = getCssVar('--chart-label', '#667085');
  const colCrosshair = getCssVar('--chart-crosshair', '#98a2b3');
  const colTeal = getCssVar('--teal', '#0d9488');
  const colPrimary = getCssVar('--primary', '#2563eb');
  const colIndigo = getCssVar('--indigo', '#4f46e5');
  const colSurface = getCssVar('--surface', '#ffffff');

  if (series.length === 0) {
    if (peakBadge) peakBadge.textContent = 'Puncak: -';
    if (legendRow) legendRow.innerHTML = '';
    svg.innerHTML = `
      <text x="${W / 2}" y="${H / 2}" text-anchor="middle" fill="${colLabel}" font-size="12" font-family="system-ui, sans-serif">
        Belum ada data barang keluar TITAN pada rentang tanggal ini.
      </text>
    `;
    return;
  }

  const isQtyMode = currentTitanSeries === 'qty';
  const mainColor = isQtyMode ? colIndigo : colTeal;

  let peak = series[0];
  for (const pt of series) {
    const curVal = isQtyMode ? (pt.totalQtyOut || 0) : (pt.netSales || 0);
    const peakVal = isQtyMode ? (peak.totalQtyOut || 0) : (peak.netSales || 0);
    if (curVal > peakVal) peak = pt;
  }
  if (peakBadge) {
    peakBadge.textContent = isQtyMode
      ? `Puncak: ${peak.label} (${formatQty(peak.totalQtyOut)} pcs)`
      : `Puncak: ${peak.label} (${formatRupiah(peak.netSales)})`;
  }

  if (legendRow) {
    if (isQtyMode) {
      legendRow.innerHTML = `
        <span class="inline-flex items-center gap-1.5">
          <span class="w-2.5 h-0.5 rounded-full" style="background:${colIndigo};"></span>
          <span>Qty Barang Keluar (Pcs)</span>
        </span>
      `;
    } else {
      legendRow.innerHTML = `
        <span class="inline-flex items-center gap-1.5">
          <span class="w-2.5 h-0.5 rounded-full" style="background:${colTeal};"></span>
          <span>Omzet Bersih TITAN</span>
        </span>
        <span class="inline-flex items-center gap-1.5">
          <span class="w-2.5 h-0.5 rounded-full" style="background:${colPrimary};border-top:1px dashed ${colPrimary};"></span>
          <span>Omzet Kotor (Sebelum Diskon)</span>
        </span>
      `;
    }
  }

  let rawMax = 0;
  for (const pt of series) {
    if (isQtyMode) {
      rawMax = Math.max(rawMax, pt.totalQtyOut || 0);
    } else {
      rawMax = Math.max(rawMax, pt.netSales || 0, pt.grossSales || 0);
    }
  }
  if (rawMax <= 0) rawMax = isQtyMode ? 10 : 100000;
  const maxY = rawMax * 1.14;

  const getX = (i) => {
    if (series.length === 1) return padL + plotW / 2;
    return padL + (i / (series.length - 1)) * plotW;
  };
  const getY = (val) => padT + plotH - (Math.max(0, Number(val) || 0) / maxY) * plotH;

  const parts = [];
  parts.push(`
    <defs>
      <linearGradient id="titanAreaGrad" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="${mainColor}" stop-opacity="0.20"></stop>
        <stop offset="100%" stop-color="${mainColor}" stop-opacity="0.00"></stop>
      </linearGradient>
    </defs>
  `);

  const ticks = 4;
  for (let t = 0; t <= ticks; t++) {
    const ratio = t / ticks;
    const val = maxY * (1 - ratio);
    const y = padT + ratio * plotH;
    const yLabel = isQtyMode ? `${formatQtyCompact(val)} pcs` : formatRupiahCompact(val);
    parts.push(`<line x1="${padL}" y1="${y.toFixed(1)}" x2="${W - padR}" y2="${y.toFixed(1)}" stroke="${colGrid}" stroke-width="1" stroke-dasharray="${t === ticks ? '' : '3 3'}"/>`);
    parts.push(`<text x="${padL - 10}" y="${(y + 3.5).toFixed(1)}" text-anchor="end" fill="${colLabel}" font-size="10.5" font-family="ui-monospace, Consolas, monospace">${escapeHtml(yLabel)}</text>`);
  }

  const maxLabels = 9;
  const step = Math.max(1, Math.ceil(series.length / maxLabels));
  series.forEach((pt, i) => {
    const isLast = i === series.length - 1;
    const tooCloseToLast = !isLast && series.length > maxLabels && (series.length - 1 - i) < Math.max(2, Math.ceil(step * 0.7));
    const show = isLast || ((i % step === 0) && !tooCloseToLast);
    if (!show) return;
    const x = getX(i);
    parts.push(`<text x="${x.toFixed(1)}" y="${H - 10}" text-anchor="middle" fill="${colLabel}" font-size="10.5" font-family="ui-monospace, Consolas, monospace">${escapeHtml(pt.shortLabel)}</text>`);
  });

  const ptsMain = series.map((pt, i) => ({
    x: getX(i),
    y: getY(isQtyMode ? pt.totalQtyOut : pt.netSales)
  }));

  if (series.length > 1) {
    const linePath = buildSmoothSvgPath(ptsMain);
    const areaPath = `${linePath} L ${ptsMain[ptsMain.length - 1].x.toFixed(1)} ${(padT + plotH).toFixed(1)} L ${ptsMain[0].x.toFixed(1)} ${(padT + plotH).toFixed(1)} Z`;
    parts.push(`<path d="${areaPath}" fill="url(#titanAreaGrad)"/>`);
    parts.push(`<path d="${linePath}" fill="none" stroke="${mainColor}" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>`);

    if (!isQtyMode) {
      const ptsGross = series.map((pt, i) => ({ x: getX(i), y: getY(pt.grossSales) }));
      parts.push(`<path d="${buildSmoothSvgPath(ptsGross)}" fill="none" stroke="${colPrimary}" stroke-width="1.5" stroke-dasharray="4 3" opacity="0.75"/>`);
    }
  } else {
    const p0 = ptsMain[0];
    parts.push(`<line x1="${padL}" y1="${p0.y.toFixed(1)}" x2="${W - padR}" y2="${p0.y.toFixed(1)}" stroke="${mainColor}" stroke-width="1.4" stroke-dasharray="5 4" opacity="0.5"/>`);
    parts.push(`<rect x="${(p0.x - 28).toFixed(1)}" y="${p0.y.toFixed(1)}" width="56" height="${(padT + plotH - p0.y).toFixed(1)}" rx="6" fill="url(#titanAreaGrad)"/>`);
  }

  ptsMain.forEach((p, i) => {
    parts.push(`<circle class="chart-dot" data-idx="${i}" cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="${series.length === 1 ? 5.5 : 3.5}" fill="${colSurface}" stroke="${mainColor}" stroke-width="2.2"/>`);
  });

  parts.push(`<line id="titanChartCrosshairLine" x1="0" y1="${padT}" x2="0" y2="${padT + plotH}" stroke="${colCrosshair}" stroke-width="1" stroke-dasharray="3 3" visibility="hidden"/>`);

  const colW = series.length > 1 ? plotW / (series.length - 1) : plotW;
  series.forEach((pt, i) => {
    const x = getX(i);
    const rx = Math.max(padL, x - colW / 2);
    const rw = Math.min(W - padR, x + colW / 2) - rx;
    parts.push(`<rect class="titan-hit-zone" data-idx="${i}" x="${rx.toFixed(1)}" y="${padT}" width="${Math.max(12, rw).toFixed(1)}" height="${plotH}" fill="transparent" style="cursor:crosshair;"/>`);
  });

  svg.innerHTML = parts.join('');

  const crosshair = svg.querySelector('#titanChartCrosshairLine');
  const hitZones = svg.querySelectorAll('.titan-hit-zone');

  const showPoint = (idx) => {
    const pt = series[idx];
    if (!pt || !tooltip) return;
    const prev = idx > 0 ? series[idx - 1] : null;
    const x = getX(idx);

    if (crosshair) {
      crosshair.setAttribute('x1', x.toFixed(1));
      crosshair.setAttribute('x2', x.toFixed(1));
      crosshair.setAttribute('visibility', 'visible');
    }

    let deltaHtml = '';
    const metricCur = isQtyMode ? (pt.totalQtyOut || 0) : (pt.netSales || 0);
    const metricPrev = prev ? (isQtyMode ? (prev.totalQtyOut || 0) : (prev.netSales || 0)) : 0;
    if (prev && metricPrev > 0) {
      const diffPct = Math.round(((metricCur - metricPrev) / metricPrev) * 1000) / 10;
      const isUp = diffPct >= 0;
      const cls = isUp ? 'pill-success' : 'pill-danger';
      deltaHtml = `<span class="${cls} px-1.5 py-0.5 rounded text-[10px] font-mono font-semibold">${isUp ? '+' : ''}${diffPct}%</span>`;
    }

    tooltip.innerHTML = `
      <div class="flex items-center justify-between gap-2 pb-1.5 border-b ui-border">
        <div>
          <div class="font-bold ui-text">${escapeHtml(pt.label)}</div>
          <div class="text-[11px] ui-text-muted font-mono">${pt.days} hari · ${pt.totalSkusSold} SKU terjual</div>
        </div>
        ${deltaHtml}
      </div>
      <div class="space-y-1 font-mono text-[11px] tnum">
        <div class="flex justify-between"><span style="color:var(--teal-text);">Omzet Bersih TITAN</span><strong class="ui-text">${formatRupiah(pt.netSales)}</strong></div>
        <div class="flex justify-between"><span style="color:var(--indigo-text);">Qty Keluar</span><strong>${formatQty(pt.totalQtyOut)} pcs</strong></div>
        <div class="flex justify-between"><span class="ui-text-muted">Omzet Kotor</span><span>${formatRupiah(pt.grossSales)}</span></div>
        <div class="flex justify-between"><span style="color:var(--danger-text);">Diskon Item</span><span>${formatRupiah(pt.totalDiscount)}</span></div>
        <div class="flex justify-between"><span class="ui-text-muted">Total Omzet Toko</span><span>${formatRupiah(pt.storeTotalSales)}</span></div>
        <div class="flex justify-between"><span class="ui-text-secondary">Kontribusi Toko</span><strong>${pt.titanSharePct || 0}%</strong></div>
      </div>
    `;

    if (x > W * 0.58) {
      tooltip.style.right = 'auto';
      tooltip.style.left = '82px';
    } else {
      tooltip.style.left = 'auto';
      tooltip.style.right = '14px';
    }
    tooltip.classList.remove('hidden');
  };

  hitZones.forEach(zone => {
    zone.addEventListener('mouseenter', () => {
      const idx = parseInt(zone.getAttribute('data-idx'), 10);
      if (!Number.isNaN(idx)) showPoint(idx);
    });
  });

  svg.onmouseleave = () => {
    if (crosshair) crosshair.setAttribute('visibility', 'hidden');
    tooltip?.classList.add('hidden');
  };
}

function renderTitanSkuTable() {
  const tbody = document.getElementById('tbodyTitanSkus');
  const tfoot = document.getElementById('tfootTitanSkus');
  const tabCountEl = document.getElementById('lblTitanSkuTabCount');
  if (!tbody) return;

  tbody.innerHTML = '';
  if (tfoot) tfoot.innerHTML = '';

  const allSkus = Array.isArray(currentTitanRecapData?.skus) ? currentTitanRecapData.skus : [];
  const q = (currentTitanSearch || '').toLowerCase().trim();

  let filtered = q
    ? allSkus.filter(s =>
        String(s.plu || '').toLowerCase().includes(q) ||
        String(s.name || '').toLowerCase().includes(q)
      )
    : [...allSkus];

  const sortMode = currentTitanSort || 'omzet';
  filtered.sort((a, b) => {
    if (sortMode === 'qty') {
      return (b.qtyOut - a.qtyOut) || (b.netSales - a.netSales) || String(a.plu || '').localeCompare(String(b.plu || ''));
    }
    if (sortMode === 'plu') {
      return String(a.plu || '').localeCompare(String(b.plu || '')) || (b.netSales - a.netSales);
    }
    if (sortMode === 'name') {
      return String(a.name || '').localeCompare(String(b.name || '')) || (b.netSales - a.netSales);
    }
    return (b.netSales - a.netSales) || (b.qtyOut - a.qtyOut) || String(a.plu || '').localeCompare(String(b.plu || ''));
  });

  if (tabCountEl) {
    tabCountEl.textContent = filtered.length === allSkus.length
      ? `(${allSkus.length})`
      : `(${filtered.length}/${allSkus.length})`;
  }

  if (filtered.length === 0) {
    tbody.innerHTML = `
      <tr>
        <td colspan="11" class="p-8 text-center ui-text-muted">
          ${allSkus.length === 0 ? 'Tidak ada barang keluar TITAN pada rentang tanggal ini.' : 'Tidak ada SKU TITAN yang cocok dengan pencarian Anda.'}
        </td>
      </tr>`;
    return;
  }

  let sumTx = 0;
  let sumQty = 0;
  let sumGross = 0;
  let sumDisc = 0;
  let sumNet = 0;
  let sumShare = 0;

  filtered.forEach((sku, idx) => {
    sumTx += sku.txCount || 0;
    sumQty += sku.qtyOut || 0;
    sumGross += sku.grossSales || 0;
    sumDisc += sku.itemDiscount || 0;
    sumNet += sku.netSales || 0;
    sumShare += sku.shareOfTitanPct || 0;

    const tr = document.createElement('tr');
    tr.className = 'titan-row cursor-pointer text-xs';
    tr.title = `Klik untuk melihat seluruh struk penjualan ${sku.name || sku.plu}`;

    const avgDay = Number(sku.avgQtyPerDay || 0).toLocaleString('id-ID', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    const discVal = sku.itemDiscount || 0;

    tr.innerHTML = `
      <td class="py-2 px-2.5 text-center ui-text-muted">${idx + 1}</td>
      <td class="py-2 px-2.5 font-semibold whitespace-nowrap" style="color:var(--primary-text);">${escapeHtml(sku.plu || '-')}</td>
      <td class="py-2 px-2.5 font-sans font-medium ui-text">${escapeHtml(sku.name || '-')}</td>
      <td class="py-2 px-2.5 text-right ui-text-secondary whitespace-nowrap">${formatRupiah(sku.lastPrice || 0)}</td>
      <td class="py-2 px-2.5 text-center ui-text-secondary">${sku.txCount || 0}</td>
      <td class="py-2 px-2.5 text-right font-bold whitespace-nowrap" style="color:var(--indigo-text);">${formatQty(sku.qtyOut || 0)}</td>
      <td class="py-2 px-2.5 text-right ui-text-muted whitespace-nowrap">${avgDay}</td>
      <td class="py-2 px-2.5 text-right ui-text-secondary whitespace-nowrap">${formatRupiah(sku.grossSales || 0)}</td>
      <td class="py-2 px-2.5 text-right whitespace-nowrap" style="color:${discVal > 0 ? 'var(--danger-text)' : 'var(--text-faint)'};">${formatRupiah(discVal)}</td>
      <td class="py-2 px-2.5 text-right font-bold ui-text whitespace-nowrap">${formatRupiah(sku.netSales || 0)}</td>
      <td class="py-2 px-2.5 text-right whitespace-nowrap" style="color:var(--teal-text);">${Number(sku.shareOfTitanPct || 0).toFixed(1)}%</td>
    `;

    tr.addEventListener('click', () => openTitanSkuReceiptsModal(sku));
    tbody.appendChild(tr);
  });

  const avgTotalPerDay = Number(currentTitanRecapData?.totals?.avgQtyPerDay || 0).toLocaleString('id-ID', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const shareDisplay = filtered.length === allSkus.length && allSkus.length > 0 ? '100.0%' : `${(Math.round(sumShare * 10) / 10).toFixed(1)}%`;

  if (tfoot) {
    tfoot.innerHTML = `
      <tr class="text-xs">
        <td colspan="3" class="py-2.5 px-2.5 uppercase tracking-wider whitespace-nowrap" style="color:var(--primary-text);">GRAND TOTAL (${filtered.length} SKU)</td>
        <td class="py-2.5 px-2.5 text-right ui-text-muted">-</td>
        <td class="py-2.5 px-2.5 text-center ui-text">${sumTx}</td>
        <td class="py-2.5 px-2.5 text-right whitespace-nowrap" style="color:var(--indigo-text);">${formatQty(Math.round(sumQty * 1000) / 1000)}</td>
        <td class="py-2.5 px-2.5 text-right ui-text-muted whitespace-nowrap">${avgTotalPerDay}</td>
        <td class="py-2.5 px-2.5 text-right ui-text whitespace-nowrap">${formatRupiah(sumGross)}</td>
        <td class="py-2.5 px-2.5 text-right whitespace-nowrap" style="color:var(--danger-text);">${formatRupiah(sumDisc)}</td>
        <td class="py-2.5 px-2.5 text-right ui-text whitespace-nowrap">${formatRupiah(sumNet)}</td>
        <td class="py-2.5 px-2.5 text-right whitespace-nowrap" style="color:var(--teal-text);">${shareDisplay}</td>
      </tr>
    `;
  }
}

function renderTitanDailyTable(res) {
  const tbody = document.getElementById('tbodyTitanDaily');
  const tfoot = document.getElementById('tfootTitanDaily');
  const tabCountEl = document.getElementById('lblTitanDailyTabCount');
  if (!tbody) return;

  tbody.innerHTML = '';
  if (tfoot) tfoot.innerHTML = '';

  const daily = Array.isArray(res?.daily) ? res.daily : [];
  if (tabCountEl) tabCountEl.textContent = `(${daily.length})`;

  if (daily.length === 0) {
    tbody.innerHTML = '<tr><td colspan="9" class="p-8 text-center ui-text-muted">Tidak ada data harian TITAN pada rentang tanggal yang dipilih.</td></tr>';
    return;
  }

  const sortedDaily = [...daily].sort((a, b) =>
    toStandardDateKey(a.dateKey || a.tanggal).localeCompare(toStandardDateKey(b.dateKey || b.tanggal))
  );

  let sumShift = 0;
  let sumSkus = 0;
  let sumQty = 0;
  let sumGross = 0;
  let sumDisc = 0;
  let sumNet = 0;
  let sumStore = 0;

  sortedDaily.forEach(d => {
    sumShift += d.shiftCount || 0;
    sumSkus += d.totalSkusSold || 0;
    sumQty += d.totalQtyOut || 0;
    sumGross += d.grossSales || 0;
    sumDisc += d.totalDiscount || 0;
    sumNet += d.netSales || 0;
    sumStore += d.storeTotalSales || 0;

    const tr = document.createElement('tr');
    tr.className = 'titan-row cursor-pointer text-xs';
    tr.title = `Klik untuk membuka Dashboard Harian tanggal ${d.tanggal}`;

    const share = d.storeTotalSales > 0 ? Math.round(((d.netSales || 0) / d.storeTotalSales) * 1000) / 10 : (d.titanSharePct || 0);
    const discVal = d.totalDiscount || 0;

    tr.innerHTML = `
      <td class="py-2 px-2.5 font-semibold ui-text whitespace-nowrap">${escapeHtml(d.tanggal || '-')}</td>
      <td class="py-2 px-2 text-center ui-text-muted">${d.shiftCount || '-'}</td>
      <td class="py-2 px-2 text-center ui-text-secondary">${d.totalSkusSold || 0}</td>
      <td class="py-2 px-2.5 text-right font-bold whitespace-nowrap" style="color:var(--indigo-text);">${formatQty(d.totalQtyOut || 0)}</td>
      <td class="py-2 px-2.5 text-right ui-text-secondary whitespace-nowrap">${formatRupiah(d.grossSales || 0)}</td>
      <td class="py-2 px-2.5 text-right whitespace-nowrap" style="color:${discVal > 0 ? 'var(--danger-text)' : 'var(--text-faint)'};">${formatRupiah(discVal)}</td>
      <td class="py-2 px-2.5 text-right font-bold whitespace-nowrap" style="color:var(--teal-text);">${formatRupiah(d.netSales || 0)}</td>
      <td class="py-2 px-2.5 text-right ui-text-muted whitespace-nowrap">${formatRupiah(d.storeTotalSales || 0)}</td>
      <td class="py-2 px-2.5 text-right font-semibold ui-text whitespace-nowrap">${share.toFixed(1)}%</td>
    `;

    tr.addEventListener('click', () => {
      const key = toStandardDateKey(d.dateKey || d.tanggal);
      const select = document.getElementById('dateSelect');
      if (select && key) {
        const matchedOpt = Array.from(select.options).find(o => toStandardDateKey(o.value) === key);
        if (matchedOpt) {
          select.value = matchedOpt.value;
          loadDate(matchedOpt.value);
          switchMainView('daily');
        }
      }
    });

    tbody.appendChild(tr);
  });

  const weightedShare = sumStore > 0 ? Math.round((sumNet / sumStore) * 1000) / 10 : 0;
  const totalUniqueSkus = res?.totals?.totalSkus ?? sumSkus;

  if (tfoot) {
    tfoot.innerHTML = `
      <tr class="text-xs">
        <td class="py-2.5 px-2.5 uppercase tracking-wider whitespace-nowrap" style="color:var(--primary-text);">GRAND TOTAL (${sortedDaily.length} Hari)</td>
        <td class="py-2.5 px-2 text-center ui-text">${sumShift}</td>
        <td class="py-2.5 px-2 text-center ui-text" title="Total SKU unik">${totalUniqueSkus}</td>
        <td class="py-2.5 px-2.5 text-right whitespace-nowrap" style="color:var(--indigo-text);">${formatQty(Math.round(sumQty * 1000) / 1000)}</td>
        <td class="py-2.5 px-2.5 text-right ui-text whitespace-nowrap">${formatRupiah(sumGross)}</td>
        <td class="py-2.5 px-2.5 text-right whitespace-nowrap" style="color:var(--danger-text);">${formatRupiah(sumDisc)}</td>
        <td class="py-2.5 px-2.5 text-right whitespace-nowrap" style="color:var(--teal-text);">${formatRupiah(sumNet)}</td>
        <td class="py-2.5 px-2.5 text-right ui-text-muted whitespace-nowrap">${formatRupiah(sumStore)}</td>
        <td class="py-2.5 px-2.5 text-right ui-text whitespace-nowrap">${weightedShare.toFixed(1)}%</td>
      </tr>
    `;
  }
}

async function openTitanSkuReceiptsModal(sku) {
  const modal = document.getElementById('titanSkuReceiptsModal');
  const titleEl = document.getElementById('titanSkuModalTitle');
  const subEl = document.getElementById('titanSkuModalSubtitle');
  const listEl = document.getElementById('titanSkuModalList');
  if (!modal || !listEl || !sku) return;

  if (titleEl) {
    titleEl.textContent = `${sku.plu ? sku.plu + ' · ' : ''}${sku.name || 'Produk TITAN'}`;
  }
  if (subEl) {
    subEl.textContent = `${formatQty(sku.qtyOut || 0)} pcs · ${sku.txCount || 0} struk · Omzet Bersih ${formatRupiah(sku.netSales || 0)}`;
  }
  listEl.innerHTML = '<div class="p-6 text-center ui-text-muted">Memuat riwayat struk asli dari log POS...</div>';
  modal.classList.remove('hidden');

  if (!window.posAPI?.getTitanSkuReceipts) {
    listEl.innerHTML = '<div class="p-6 text-center ui-text-muted">API drill-down struk tidak tersedia.</div>';
    return;
  }

  const reqId = ++titanSkuModalRequestId;
  const startDate = document.getElementById('titanStartDate')?.value || '';
  const endDate = document.getElementById('titanEndDate')?.value || '';
  const res = await window.posAPI.getTitanSkuReceipts({
    plu: sku.plu || '',
    name: sku.name || '',
    startDate,
    endDate
  });
  if (reqId !== titanSkuModalRequestId) return;

  if (!res || res.error) {
    listEl.innerHTML = `<div class="p-6 text-center" style="color:var(--danger-text);">${escapeHtml(res?.error || 'Gagal memuat riwayat struk.')}</div>`;
    return;
  }

  const receipts = Array.isArray(res.receipts) ? res.receipts : [];
  if (subEl) {
    subEl.textContent = `${receipts.length} struk ditemukan · ${formatQty(sku.qtyOut || 0)} pcs · Klik baris untuk inspeksi struk asli (.TXT)`;
  }

  if (receipts.length === 0) {
    listEl.innerHTML = '<div class="p-6 text-center ui-text-muted">Tidak ada struk ditemukan pada rentang tanggal ini.</div>';
    return;
  }

  listEl.innerHTML = '';
  receipts.forEach(r => {
    const row = document.createElement('div');
    row.className = 'receipt-row cursor-pointer px-4 py-2.5 flex items-center justify-between gap-3';
    const discNote = (r.discount || 0) > 0
      ? ` <span class="pill-danger px-1.5 py-0.5 rounded text-[10px]">Disc -${formatRupiah(r.discount)}</span>`
      : '';
    row.innerHTML = `
      <div class="min-w-0">
        <div class="flex items-center gap-2 flex-wrap font-mono">
          <span class="font-bold" style="color:var(--primary-text);">#${escapeHtml(r.receiptNumber || r.receiptIndex || '-')}</span>
          <span class="ui-text-secondary">${escapeHtml(r.tanggal || '-')}</span>
          <span class="pill-neutral px-1.5 py-0.5 rounded text-[10px]">Shift ${escapeHtml(r.shift != null ? r.shift : '-')}</span>
          <span class="ui-text-muted">${escapeHtml(r.time || '-')}</span>
          ${discNote}
        </div>
        <div class="text-[11px] ui-text-muted mt-0.5 font-mono">
          Qty: <strong class="ui-text">${formatQty(r.qty || 0)} pcs</strong> @ ${formatRupiah(r.unitPrice || 0)} · Total Struk: ${formatRupiah(r.finalTotal || 0)}
        </div>
      </div>
      <div class="text-right flex-shrink-0 font-mono">
        <div class="font-bold" style="color:var(--teal-text);">${formatRupiah(r.itemTotal || 0)}</div>
        <div class="text-[10px] ui-text-muted">Lihat Struk &rarr;</div>
      </div>
    `;
    row.addEventListener('click', () => openReceiptModal(r));
    listEl.appendChild(row);
  });
}

function buildTitanExcelPreviewSummary(titanData) {
  const daily = Array.isArray(titanData?.daily) ? titanData.daily : [];
  const skus = Array.isArray(titanData?.skus) ? titanData.skus : [];
  const totals = titanData?.totals || {};
  const normStart = toStandardDateKey(titanData?.startDate);
  const normEnd = toStandardDateKey(titanData?.endDate);

  let periodText = 'Semua Riwayat';
  let suggestedFilename = 'Rekap_TITAN_Semua_Riwayat.xlsx';

  if (normStart && normEnd) {
    periodText = `${formatStdDateDisplay(normStart)} s/d ${formatStdDateDisplay(normEnd)}`;
    suggestedFilename = normStart === normEnd
      ? `Rekap_TITAN_${normStart}.xlsx`
      : `Rekap_TITAN_${normStart}_sd_${normEnd}.xlsx`;
  } else if (daily.length > 0) {
    const first = toStandardDateKey(daily[0].dateKey || daily[0].tanggal);
    const last = toStandardDateKey(daily[daily.length - 1].dateKey || daily[daily.length - 1].tanggal);
    if (first && last) {
      periodText = first === last
        ? formatStdDateDisplay(first)
        : `${formatStdDateDisplay(first)} s/d ${formatStdDateDisplay(last)}`;
      suggestedFilename = first === last
        ? `Rekap_TITAN_${first}.xlsx`
        : `Rekap_TITAN_${first}_sd_${last}.xlsx`;
    }
  }

  return {
    periodText,
    suggestedFilename,
    skuCount: skus.length,
    dailyCount: daily.length,
    totalQtyOut: totals.totalQtyOut || 0,
    netSales: totals.netSales || 0
  };
}

function openTitanExcelPreviewModal(titanData) {
  const modal = document.getElementById('excelPreviewModal');
  if (!modal || !titanData) return;

  currentExcelPreviewMode = 'titan';
  currentPreviewSheet = 'titan_sku';
  previewShowAllRows = false;

  document.getElementById('excelPreviewTabsRecap')?.classList.add('hidden');
  document.getElementById('excelPreviewTabsTitan')?.classList.remove('hidden');

  const summary = buildTitanExcelPreviewSummary(titanData);

  const fnPill = document.getElementById('excelPreviewFilenamePill');
  if (fnPill) fnPill.textContent = summary.suggestedFilename;

  const sub = document.getElementById('excelPreviewSubtitle');
  if (sub) {
    sub.textContent = `TITAN (PLU 74*) · Periode: ${summary.periodText} · ${summary.skuCount} SKU · ${formatQty(summary.totalQtyOut)} pcs · ${formatRupiah(summary.netSales)}`;
  }

  const setTxt = (id, t) => { const el = document.getElementById(id); if (el) el.textContent = t; };
  setTxt('xlsTabBadgeTitanSku', `(${summary.skuCount})`);
  setTxt('xlsTabBadgeTitanDaily', `(${summary.dailyCount})`);

  const statusEl = document.getElementById('excelPreviewStatus');
  if (statusEl) {
    statusEl.className = 'text-xs ui-text-muted font-medium';
    statusEl.textContent = '3 Sheet TITAN siap diekspor dengan format warna, header beku, dan baris GRAND TOTAL.';
  }

  document.querySelectorAll('#excelPreviewTabsTitan .xls-sheet-tab').forEach(t => {
    t.classList.toggle('active', t.dataset.sheet === 'titan_sku');
  });

  renderTitanExcelPreviewSheet();
  modal.classList.remove('hidden');
}

function renderTitanExcelPreviewSheet() {
  const container = document.getElementById('excelPreviewBody');
  if (!container || !currentTitanRecapData) return;

  const summary = buildTitanExcelPreviewSummary(currentTitanRecapData);
  const totals = currentTitanRecapData.totals || {};
  const nowStr = new Date().toLocaleString('id-ID');

  const wrapTitanSheetPaper = (sheetTitle, tableHtml) => `
    <div class="xls-sheet-paper">
      <div class="xls-banner font-bold text-sm tracking-tight">OMI POS — REKAP BARANG KELUAR TITAN / TTN (PLU 74*)</div>
      <div class="xls-banner-sub">${escapeHtml(sheetTitle)}</div>
      <div class="xls-banner-meta font-mono">Periode: ${escapeHtml(summary.periodText)} &nbsp;|&nbsp; Preview: ${escapeHtml(nowStr)} &nbsp;|&nbsp; 100% Offline Read-Only</div>
      <div class="overflow-x-auto">${tableHtml}</div>
    </div>
  `;

  if (currentPreviewSheet === 'titan_sku') {
    const allSkus = Array.isArray(currentTitanRecapData.skus) ? currentTitanRecapData.skus : [];
    const visible = previewShowAllRows ? allSkus : allSkus.slice(0, PREVIEW_ROW_CAP);
    const truncated = allSkus.length > visible.length;

    let sumTx = 0, sumQty = 0, sumGross = 0, sumDisc = 0, sumNet = 0;
    for (const s of allSkus) {
      sumTx += s.txCount || 0;
      sumQty += s.qtyOut || 0;
      sumGross += s.grossSales || 0;
      sumDisc += s.itemDiscount || 0;
      sumNet += s.netSales || 0;
    }

    const bodyRows = visible.map((s, idx) => `
      <tr class="font-mono">
        <td class="text-center ui-text-muted">${idx + 1}</td>
        <td class="font-semibold" style="color:var(--primary-text);">${escapeHtml(s.plu || '-')}</td>
        <td class="font-sans font-medium ui-text">${escapeHtml(s.name || '-')}</td>
        <td class="text-right">${formatRupiah(s.lastPrice || 0)}</td>
        <td class="text-center">${s.txCount || 0}</td>
        <td class="text-right font-bold" style="color:var(--indigo-text);">${formatQty(s.qtyOut || 0)}</td>
        <td class="text-right ui-text-muted">${Number(s.avgQtyPerDay || 0).toFixed(2)}</td>
        <td class="text-right">${formatRupiah(s.grossSales || 0)}</td>
        <td class="text-right" style="color:${(s.itemDiscount || 0) > 0 ? 'var(--danger-text)' : 'var(--text-faint)'};">${formatRupiah(s.itemDiscount || 0)}</td>
        <td class="text-right font-bold ui-text">${formatRupiah(s.netSales || 0)}</td>
        <td class="text-right" style="color:var(--teal-text);">${Number(s.shareOfTitanPct || 0).toFixed(1)}%</td>
      </tr>
    `).join('') || '<tr><td colspan="11" class="text-center py-6 ui-text-muted">Belum ada data SKU TITAN.</td></tr>';

    const capRow = truncated
      ? `<tr><td colspan="11" class="text-center py-2.5 ui-subtle"><span class="ui-text-muted">Menampilkan ${visible.length} dari ${allSkus.length} SKU (file Excel akan mengekspor seluruh ${allSkus.length} SKU).</span> <button type="button" id="btnPreviewShowAll" class="ui-btn-secondary ml-2 px-2 py-0.5 rounded text-[11px] font-semibold">Tampilkan Semua</button></td></tr>`
      : '';

    const tableHtml = `
      <table class="xls-table">
        <thead>
          <tr>
            <th class="xls-th-navy text-center">No</th>
            <th class="xls-th-navy text-left">PLU</th>
            <th class="xls-th-navy text-left">Nama Barang TITAN</th>
            <th class="xls-th-navy text-right">Harga Jual</th>
            <th class="xls-th-navy text-center">Jml Struk</th>
            <th class="xls-th-navy text-right">Total Qty Keluar</th>
            <th class="xls-th-navy text-right">Rata2/Hari</th>
            <th class="xls-th-navy text-right">Omzet Kotor</th>
            <th class="xls-th-navy text-right">Diskon</th>
            <th class="xls-th-navy text-right">Omzet Bersih</th>
            <th class="xls-th-navy text-right">% Porsi TITAN</th>
          </tr>
        </thead>
        <tbody>${bodyRows}${capRow}</tbody>
        <tfoot>
          <tr class="xls-total-row font-mono">
            <td colspan="3" class="text-center">GRAND TOTAL (${allSkus.length} SKU)</td>
            <td class="text-right">-</td>
            <td class="text-center">${sumTx}</td>
            <td class="text-right">${formatQty(Math.round(sumQty * 1000) / 1000)}</td>
            <td class="text-right">${Number(totals.avgQtyPerDay || 0).toFixed(2)}</td>
            <td class="text-right">${formatRupiah(sumGross)}</td>
            <td class="text-right">${formatRupiah(sumDisc)}</td>
            <td class="text-right">${formatRupiah(sumNet)}</td>
            <td class="text-right">${allSkus.length > 0 ? '100.0%' : '0.0%'}</td>
          </tr>
        </tfoot>
      </table>
    `;
    container.innerHTML = wrapTitanSheetPaper('SHEET 1 — REKAP BARANG KELUAR TITAN PER SKU (PLU 74*)', tableHtml);
  } else if (currentPreviewSheet === 'titan_daily') {
    const allDaily = [...(currentTitanRecapData.daily || [])].sort((a, b) =>
      toStandardDateKey(a.dateKey || a.tanggal).localeCompare(toStandardDateKey(b.dateKey || b.tanggal))
    );
    const visible = previewShowAllRows ? allDaily : allDaily.slice(0, PREVIEW_ROW_CAP);
    const truncated = allDaily.length > visible.length;

    let sumShift = 0, sumSkus = 0, sumQty = 0, sumGross = 0, sumDisc = 0, sumNet = 0, sumStore = 0;
    for (const d of allDaily) {
      sumShift += d.shiftCount || 0;
      sumSkus += d.totalSkusSold || 0;
      sumQty += d.totalQtyOut || 0;
      sumGross += d.grossSales || 0;
      sumDisc += d.totalDiscount || 0;
      sumNet += d.netSales || 0;
      sumStore += d.storeTotalSales || 0;
    }

    const bodyRows = visible.map(d => {
      const share = d.storeTotalSales > 0 ? Math.round(((d.netSales || 0) / d.storeTotalSales) * 1000) / 10 : (d.titanSharePct || 0);
      return `
        <tr class="font-mono">
          <td class="text-center font-semibold ui-text">${escapeHtml(d.tanggal || '-')}</td>
          <td class="text-center">${d.shiftCount || 0}</td>
          <td class="text-center">${d.totalSkusSold || 0}</td>
          <td class="text-right font-bold" style="color:var(--indigo-text);">${formatQty(d.totalQtyOut || 0)}</td>
          <td class="text-right">${formatRupiah(d.grossSales || 0)}</td>
          <td class="text-right" style="color:${(d.totalDiscount || 0) > 0 ? 'var(--danger-text)' : 'var(--text-faint)'};">${formatRupiah(d.totalDiscount || 0)}</td>
          <td class="text-right font-bold" style="color:var(--teal-text);">${formatRupiah(d.netSales || 0)}</td>
          <td class="text-right ui-text-muted">${formatRupiah(d.storeTotalSales || 0)}</td>
          <td class="text-right font-semibold">${share.toFixed(1)}%</td>
        </tr>
      `;
    }).join('') || '<tr><td colspan="9" class="text-center py-6 ui-text-muted">Belum ada data harian TITAN.</td></tr>';

    const capRow = truncated
      ? `<tr><td colspan="9" class="text-center py-2.5 ui-subtle"><span class="ui-text-muted">Menampilkan ${visible.length} dari ${allDaily.length} hari.</span> <button type="button" id="btnPreviewShowAll" class="ui-btn-secondary ml-2 px-2 py-0.5 rounded text-[11px] font-semibold">Tampilkan Semua</button></td></tr>`
      : '';

    const weightedShare = sumStore > 0 ? Math.round((sumNet / sumStore) * 1000) / 10 : 0;
    const tableHtml = `
      <table class="xls-table">
        <thead>
          <tr>
            <th class="xls-th-navy text-center">Tanggal</th>
            <th class="xls-th-navy text-center">Shift</th>
            <th class="xls-th-navy text-center">SKU Terjual</th>
            <th class="xls-th-navy text-right">Qty Keluar</th>
            <th class="xls-th-navy text-right">Omzet Kotor</th>
            <th class="xls-th-navy text-right">Diskon</th>
            <th class="xls-th-navy text-right">Omzet Bersih TITAN</th>
            <th class="xls-th-navy text-right">Total Omzet Toko</th>
            <th class="xls-th-navy text-right">% Kontribusi Toko</th>
          </tr>
        </thead>
        <tbody>${bodyRows}${capRow}</tbody>
        <tfoot>
          <tr class="xls-total-row font-mono">
            <td class="text-center">GRAND TOTAL</td>
            <td class="text-center">${sumShift}</td>
            <td class="text-center">${totals.totalSkus ?? sumSkus}</td>
            <td class="text-right">${formatQty(Math.round(sumQty * 1000) / 1000)}</td>
            <td class="text-right">${formatRupiah(sumGross)}</td>
            <td class="text-right">${formatRupiah(sumDisc)}</td>
            <td class="text-right">${formatRupiah(sumNet)}</td>
            <td class="text-right">${formatRupiah(sumStore)}</td>
            <td class="text-right">${weightedShare.toFixed(1)}%</td>
          </tr>
        </tfoot>
      </table>
    `;
    container.innerHTML = wrapTitanSheetPaper('SHEET 2 — REKAP HARIAN BARANG KELUAR TITAN', tableHtml);
  } else {
    const buildPeriodicTitanBlock = (title, typeLabel, rows, headerCls, badgeStyle) => {
      const list = Array.isArray(rows) ? rows : [];
      let sDays = 0, sQty = 0, sGross = 0, sDisc = 0, sNet = 0, sStore = 0;
      const trs = list.map(item => {
        sDays += item.days || 0;
        sQty += item.totalQtyOut || 0;
        sGross += item.grossSales || 0;
        sDisc += item.totalDiscount || 0;
        sNet += item.netSales || 0;
        sStore += item.storeTotalSales || 0;
        const pct = item.storeTotalSales > 0 ? Math.round(((item.netSales || 0) / item.storeTotalSales) * 1000) / 10 : (item.titanSharePct || 0);
        return `
          <tr class="font-mono">
            <td class="ui-text-muted">${escapeHtml(typeLabel)}</td>
            <td class="font-semibold ui-text">${escapeHtml(item.period || item.label || '-')}</td>
            <td class="text-center">${item.days || 0}</td>
            <td class="text-center">${item.totalSkusSold || 0}</td>
            <td class="text-right font-bold" style="color:var(--indigo-text);">${formatQty(item.totalQtyOut || 0)}</td>
            <td class="text-right">${formatRupiah(item.grossSales || 0)}</td>
            <td class="text-right" style="color:${(item.totalDiscount || 0) > 0 ? 'var(--danger-text)' : 'var(--text-faint)'};">${formatRupiah(item.totalDiscount || 0)}</td>
            <td class="text-right font-bold" style="color:var(--teal-text);">${formatRupiah(item.netSales || 0)}</td>
            <td class="text-right font-semibold">${pct.toFixed(1)}%</td>
          </tr>
        `;
      }).join('');
      const totPct = sStore > 0 ? Math.round((sNet / sStore) * 1000) / 10 : 0;
      return `
        <div class="xls-section-bar" style="${badgeStyle}">${escapeHtml(title)}</div>
        <table class="xls-table">
          <thead>
            <tr>
              <th class="${headerCls} text-left">Tipe Periode</th>
              <th class="${headerCls} text-left">Periode</th>
              <th class="${headerCls} text-center">Hari</th>
              <th class="${headerCls} text-center">SKU Terjual</th>
              <th class="${headerCls} text-right">Qty Keluar</th>
              <th class="${headerCls} text-right">Omzet Kotor</th>
              <th class="${headerCls} text-right">Diskon</th>
              <th class="${headerCls} text-right">Omzet Bersih TITAN</th>
              <th class="${headerCls} text-right">% Kontribusi Toko</th>
            </tr>
          </thead>
          <tbody>${trs || '<tr><td colspan="9" class="text-center py-4 ui-text-muted">Belum ada data.</td></tr>'}</tbody>
          <tfoot>
            <tr class="xls-total-row font-mono">
              <td colspan="2">TOTAL</td>
              <td class="text-center">${sDays}</td>
              <td class="text-center">-</td>
              <td class="text-right">${formatQty(Math.round(sQty * 1000) / 1000)}</td>
              <td class="text-right">${formatRupiah(sGross)}</td>
              <td class="text-right">${formatRupiah(sDisc)}</td>
              <td class="text-right">${formatRupiah(sNet)}</td>
              <td class="text-right">${totPct.toFixed(1)}%</td>
            </tr>
          </tfoot>
        </table>
      `;
    };

    const weekly = aggregateTitanChartData(currentTitanRecapData, 'weekly');
    const monthly = aggregateTitanChartData(currentTitanRecapData, 'monthly');
    const quarterly = aggregateTitanChartData(currentTitanRecapData, 'quarterly');
    const semiannual = aggregateTitanChartData(currentTitanRecapData, 'semiannual');
    const yearly = aggregateTitanChartData(currentTitanRecapData, 'yearly');

    const html = [
      buildPeriodicTitanBlock('TABEL 1: REKAP BARANG KELUAR MINGGUAN', 'Mingguan', weekly, 'xls-th-navy', 'background:var(--primary-soft);color:var(--primary-text);'),
      buildPeriodicTitanBlock('TABEL 2: REKAP BARANG KELUAR BULANAN', 'Bulanan', monthly, 'xls-th-teal', 'background:var(--teal-soft);color:var(--teal-text);'),
      buildPeriodicTitanBlock('TABEL 3: REKAP BARANG KELUAR 3 BULANAN (KUARTAL)', '3 Bulanan', quarterly, 'xls-th-violet', 'background:var(--voucher-soft);color:var(--voucher-text);'),
      buildPeriodicTitanBlock('TABEL 4: REKAP BARANG KELUAR 6 BULANAN (SEMESTER)', '6 Bulanan', semiannual, 'xls-th-amber', 'background:var(--amber-soft);color:var(--amber-text);'),
      buildPeriodicTitanBlock('TABEL 5: REKAP BARANG KELUAR TAHUNAN', 'Tahunan', yearly, 'xls-th-slate', 'background:var(--slate-soft);color:var(--slate-text);')
    ].join('<div class="h-3"></div>');

    container.innerHTML = wrapTitanSheetPaper('SHEET 3 — REKAP PERIODIK TITAN (MINGGUAN, BULANAN, 3 BULAN, 6 BULAN, TAHUNAN)', html);
  }

  document.getElementById('btnPreviewShowAll')?.addEventListener('click', () => {
    previewShowAllRows = true;
    renderTitanExcelPreviewSheet();
  });
}

// ============================================================================
// CommonJS Exports for Automated QA & Regression Testing
// ============================================================================
if (typeof module !== 'undefined' && module.exports) {
  module.exports = {
    DEFAULT_DAILY_TARGET,
    calculatePaymentCardMetrics,
    calcCardMetrics: calculatePaymentCardMetrics,
    getPaymentMetrics: calculatePaymentCardMetrics,
    filterReceipts,
    cleanReceiptLines,
    formatRupiah,
    formatSignedRupiah,
    formatRupiahCompact,
    combineShifts,
    aggregateRecapForChart,
    validateRecapDateRange,
    buildExcelPreviewSummary,
    aggregateTitanChartData,
    computeTitanPresetRange,
    normalizeDailyTarget,
    getDaysInMonth,
    getMonthlyTarget,
    formatMonthSheetName,
    getCalendarWeeksInMonth,
    getCalendarWeekInMonth,
    evaluateDailyTarget,
    buildMonthlySalesModel,
    computePeriodTargetPerformance
  };
}
