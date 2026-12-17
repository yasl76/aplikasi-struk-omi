'use strict';

// ============================================================================
// Pure Utility & Data Transformation Helpers (Exported for CommonJS QA Tests)
// ============================================================================

const GRAND_TOTAL_TAB = 'GRAND_TOTAL';

const MONTH_SHORT_ID = {
  '01': 'Jan', '02': 'Feb', '03': 'Mar', '04': 'Apr',
  '05': 'Mei', '06': 'Jun', '07': 'Jul', '08': 'Agu',
  '09': 'Sep', '10': 'Okt', '11': 'Nov', '12': 'Des'
};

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
    const y = key.length === 8 ? key.substring(0, 4) : '2026';
    const m = key.length === 8 ? key.substring(4, 6) : '01';
    const day = key.length === 8 ? key.substring(6, 8) : '01';
    const monthName = MONTH_SHORT_ID[m] || m;
    const weekNum = Math.min(Math.ceil((parseInt(day, 10) || 1) / 7), 5);

    let sortKey, label, shortLabel;
    if (gran === 'weekly') {
      sortKey = `${y}-${m}-W${weekNum}`;
      label = `Minggu ${weekNum} (${monthName} ${y})`;
      shortLabel = `M${weekNum} ${monthName}`;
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
 * Builds structured summary metadata across all 4 Excel workbook sheets for the preview popup & tests
 * @param {object} recapData
 * @returns {object}
 */
function buildExcelPreviewSummary(recapData) {
  const daily = Array.isArray(recapData?.daily) ? recapData.daily : [];
  const shifts = Array.isArray(recapData?.shifts) ? recapData.shifts : [];
  const weekly = Array.isArray(recapData?.periodic?.weekly) ? recapData.periodic.weekly : aggregateRecapForChart(recapData, 'weekly');
  const monthly = Array.isArray(recapData?.periodic?.monthly) ? recapData.periodic.monthly : aggregateRecapForChart(recapData, 'monthly');
  const yearly = Array.isArray(recapData?.periodic?.yearly) ? recapData.periodic.yearly : aggregateRecapForChart(recapData, 'yearly');
  const memberCredit = Array.isArray(recapData?.audit?.memberCredit) ? recapData.audit.memberCredit : [];
  const edcCards = Array.isArray(recapData?.audit?.edcCards) ? recapData.audit.edcCards : [];
  const vouchers = Array.isArray(recapData?.audit?.vouchers) ? recapData.audit.vouchers : [];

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
  let suggestedFilename = 'Rekap_POS_Semua_Riwayat.xlsx';

  if (normStart && normEnd) {
    periodText = `${formatStdDateDisplay(normStart)} s/d ${formatStdDateDisplay(normEnd)}`;
    suggestedFilename = `Rekap_POS_${normStart}_sd_${normEnd}.xlsx`;
  } else if (daily.length > 0) {
    const first = toStandardDateKey(daily[0].dateKey || daily[0].tanggal);
    const last = toStandardDateKey(daily[daily.length - 1].dateKey || daily[daily.length - 1].tanggal);
    if (first && last) {
      periodText = first === last
        ? formatStdDateDisplay(first)
        : `${formatStdDateDisplay(first)} s/d ${formatStdDateDisplay(last)}`;
      suggestedFilename = first === last ? `Rekap_POS_${first}.xlsx` : `Rekap_POS_${first}_sd_${last}.xlsx`;
    }
  }

  return {
    periodText,
    suggestedFilename,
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
let currentShifts = [];
let currentAvailableDates = [];
let currentActiveShift = 0; // numeric shift index (0..N-1) or GRAND_TOTAL_TAB
let currentReceiptFilter = 'semua';
let currentSearchQuery = '';
let currentRightTab = 'receipts'; // 'receipts' | 'audit'
let currentRecapData = null;
let currentChartGranularity = 'weekly'; // 'daily' | 'weekly' | 'monthly' | 'yearly'
let userSelectedChartGranularity = false;
let currentChartSeries = 'total'; // 'total' | 'channels'
let currentPreviewSheet = 'daily'; // 'daily' | 'shifts' | 'periodic' | 'audit' | 'titan_sku' | 'titan_daily' | 'titan_periodic'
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
    applyTheme(init.theme || 'light', false);
    updateFolderUI(init);
    if (init.availableDates && init.availableDates.length > 0) {
      loadDate(init.availableDates[0]);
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

  renderPeriodKpis(res);
  renderPeriodSalesChart();
  renderPeriodTable(res);
}

// ============================================================================
// MODAL 4: EXCEL 4-SHEET REPORT PREVIEW POPUP CONTROLLER
// ============================================================================

const PREVIEW_ROW_CAP = 200;

function openExcelPreviewModal(recapData) {
  const modal = document.getElementById('excelPreviewModal');
  if (!modal || !recapData) return;

  currentExcelPreviewMode = 'recap';
  currentPreviewSheet = 'daily';
  previewShowAllRows = false;

  document.getElementById('excelPreviewTabsRecap')?.classList.remove('hidden');
  document.getElementById('excelPreviewTabsTitan')?.classList.add('hidden');

  const summary = buildExcelPreviewSummary(recapData);

  const fnPill = document.getElementById('excelPreviewFilenamePill');
  if (fnPill) fnPill.textContent = summary.suggestedFilename;

  const sub = document.getElementById('excelPreviewSubtitle');
  if (sub) {
    sub.textContent = `Periode: ${summary.periodText} · ${summary.dailyCount} hari · ${summary.shiftCount} shift · ${summary.totalStruk.toLocaleString('id-ID')} struk`;
  }

  const setTxt = (id, t) => { const el = document.getElementById(id); if (el) el.textContent = t; };
  setTxt('xlsTabBadgeDaily', `(${summary.dailyCount})`);
  setTxt('xlsTabBadgeShifts', `(${summary.shiftCount})`);
  setTxt('xlsTabBadgeAudit', `(${summary.totalAuditCount})`);

  const statusEl = document.getElementById('excelPreviewStatus');
  if (statusEl) {
    statusEl.className = 'text-xs ui-text-muted font-medium';
    statusEl.textContent = summary.shortCardCount > 0
      ? `4 Sheet siap diekspor · Perhatian: ${summary.shortCardCount} transaksi kartu EDC pendek ditandai kuning pada Sheet 4.`
      : '4 Sheet siap diekspor dengan format warna, header beku, dan baris GRAND TOTAL.';
  }

  document.querySelectorAll('#excelPreviewTabsRecap .xls-sheet-tab').forEach(t => {
    t.classList.toggle('active', t.dataset.sheet === 'daily');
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

  const summary = buildExcelPreviewSummary(currentRecapData);
  const nowStr = new Date().toLocaleString('id-ID');

  const wrapSheetPaper = (sheetTitle, tableHtml, noteHtml = '') => `
    <div class="xls-sheet-paper">
      <div class="xls-banner font-bold text-sm tracking-tight">OMI POS — SISTEM REKONSILIASI KAS POS</div>
      <div class="xls-banner-sub">${escapeHtml(sheetTitle)}</div>
      <div class="xls-banner-meta font-mono">Periode: ${escapeHtml(summary.periodText)} &nbsp;|&nbsp; Preview: ${escapeHtml(nowStr)} &nbsp;|&nbsp; 100% Offline Read-Only</div>
      <div class="overflow-x-auto">${tableHtml}</div>
      ${noteHtml}
    </div>
  `;

  if (currentPreviewSheet === 'daily') {
    const allRows = [...(currentRecapData.daily || [])].sort((a, b) =>
      toStandardDateKey(a.dateKey || a.tanggal).localeCompare(toStandardDateKey(b.dateKey || b.tanggal))
    );
    const visible = previewShowAllRows ? allRows : allRows.slice(0, PREVIEW_ROW_CAP);
    const truncated = allRows.length > visible.length;

    let sumShift = 0, sumStruk = 0, sumBersih = 0, sumPulsa = 0, sumDiskon = 0;
    let sumTunai = 0, sumEmoney = 0, sumDC = 0, sumCC = 0, sumKredit = 0, sumVoucher = 0, sumBayar = 0, sumVar = 0;
    for (const d of allRows) {
      sumShift += d.shiftCount || 0;
      sumStruk += d.totalStruk || 0;
      sumBersih += d.penjBersihPOS || 0;
      sumPulsa += d.penjPulsa || 0;
      sumDiskon += d.totalDiskon || 0;
      sumTunai += d.tunai || 0;
      sumEmoney += d.emoneyQris || 0;
      sumDC += d.debitCard || 0;
      sumCC += d.creditCard || 0;
      sumKredit += d.kreditAnggota || 0;
      sumVoucher += d.voucher || 0;
      sumBayar += d.totalPembayaran || 0;
      sumVar += d.totalVariance || 0;
    }

    const bodyRows = visible.map(d => {
      const st = d.auditStatus || 'VERIFIED';
      const stCls = st === 'VERIFIED' ? 'pill-success' : (st === 'DISCREPANCY' ? 'pill-danger' : 'pill-primary');
      const v = d.totalVariance || 0;
      const vTxt = v > 0 ? `+${formatRupiah(v)}` : formatRupiah(v);
      const vStyle = v === 0 ? 'color:var(--success-text);' : (v > 0 ? 'color:var(--primary-text);font-weight:700;' : 'color:var(--danger-text);font-weight:700;');
      return `
        <tr class="font-mono">
          <td class="text-center font-semibold ui-text">${escapeHtml(d.tanggal)}</td>
          <td class="text-center">${d.shiftCount || 2}</td>
          <td class="text-center">${d.totalStruk || 0}</td>
          <td class="text-right font-semibold ui-text">${formatRupiah(d.penjBersihPOS)}</td>
          <td class="text-right ui-text-muted">${formatRupiah(d.penjPulsa)}</td>
          <td class="text-right" style="color:${d.totalDiskon > 0 ? 'var(--danger-text)' : 'var(--text-faint)'};">${formatRupiah(d.totalDiskon)}</td>
          <td class="text-right" style="color:var(--success-text);">${formatRupiah(d.tunai)}</td>
          <td class="text-right" style="color:var(--teal-text);">${formatRupiah(d.emoneyQris)}</td>
          <td class="text-right">${formatRupiah(d.debitCard)}</td>
          <td class="text-right">${formatRupiah(d.creditCard)}</td>
          <td class="text-right" style="color:${d.kreditAnggota > 0 ? 'var(--warning-text)' : 'var(--text-faint)'};">${formatRupiah(d.kreditAnggota)}</td>
          <td class="text-right font-semibold" style="color:${d.voucher > 0 ? 'var(--voucher-text)' : 'var(--text-faint)'};">${formatRupiah(d.voucher)}</td>
          <td class="text-right font-bold ui-text">${formatRupiah(d.totalPembayaran)}</td>
          <td class="text-right" style="${vStyle}">${vTxt}</td>
          <td class="text-center"><span class="${stCls} px-1.5 py-0.5 rounded text-[10px] font-semibold">${escapeHtml(st)}</span></td>
        </tr>
      `;
    }).join('');

    const capRow = truncated
      ? `<tr><td colspan="15" class="text-center py-2.5 ui-subtle"><span class="ui-text-muted">Menampilkan ${visible.length} dari ${allRows.length} hari (file Excel akan mengekspor 100% seluruh ${allRows.length} hari).</span> <button type="button" id="btnPreviewShowAll" class="ui-btn-secondary ml-2 px-2 py-0.5 rounded text-[11px] font-semibold">Tampilkan Semua</button></td></tr>`
      : '';

    const tableHtml = `
      <table class="xls-table">
        <thead>
          <tr>
            <th class="xls-th-navy text-center">Tanggal</th>
            <th class="xls-th-navy text-center">Shift</th>
            <th class="xls-th-navy text-center">Total Struk</th>
            <th class="xls-th-navy text-right">Penj. Bersih POS</th>
            <th class="xls-th-navy text-right">Penj. Pulsa</th>
            <th class="xls-th-navy text-right">Total Diskon</th>
            <th class="xls-th-navy text-right">Tunai Bersih</th>
            <th class="xls-th-navy text-right">E-Money &amp; QRIS</th>
            <th class="xls-th-navy text-right">Debit (DC)</th>
            <th class="xls-th-navy text-right">Kredit (CC)</th>
            <th class="xls-th-navy text-right">Kredit Angg.</th>
            <th class="xls-th-navy text-right">Voucher Toko</th>
            <th class="xls-th-navy text-right">Total Uang Masuk</th>
            <th class="xls-th-navy text-right">Total Variance</th>
            <th class="xls-th-navy text-center">Status Audit</th>
          </tr>
        </thead>
        <tbody>${bodyRows}${capRow}</tbody>
        <tfoot>
          <tr class="xls-total-row font-mono">
            <td class="text-center">GRAND TOTAL</td>
            <td class="text-center">${sumShift}</td>
            <td class="text-center">${sumStruk}</td>
            <td class="text-right">${formatRupiah(sumBersih)}</td>
            <td class="text-right">${formatRupiah(sumPulsa)}</td>
            <td class="text-right">${formatRupiah(sumDiskon)}</td>
            <td class="text-right">${formatRupiah(sumTunai)}</td>
            <td class="text-right">${formatRupiah(sumEmoney)}</td>
            <td class="text-right">${formatRupiah(sumDC)}</td>
            <td class="text-right">${formatRupiah(sumCC)}</td>
            <td class="text-right">${formatRupiah(sumKredit)}</td>
            <td class="text-right">${formatRupiah(sumVoucher)}</td>
            <td class="text-right">${formatRupiah(sumBayar)}</td>
            <td class="text-right">${sumVar > 0 ? `+${formatRupiah(sumVar)}` : formatRupiah(sumVar)}</td>
            <td class="text-center">100%</td>
          </tr>
        </tfoot>
      </table>
    `;
    const note = '<div class="px-4 py-2 text-[11px] ui-text-muted border-t ui-border">* Catatan: Voucher Toko dipisahkan dari Total Uang Masuk (kas/transfer riil) namun termasuk dalam Penj. Bersih POS sesuai SLIP PENJUALAN resmi OMI.</div>';
    container.innerHTML = wrapSheetPaper('SHEET 1 — LAPORAN REKAPITULASI PENJUALAN HARIAN', tableHtml, note);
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
        </tr>
      `;
    }).join('') : '<tr><td colspan="14" class="text-center py-6 ui-text-muted">Belum ada rincian shift.</td></tr>';

    const capRow = truncated
      ? `<tr><td colspan="14" class="text-center py-2.5 ui-subtle"><span class="ui-text-muted">Menampilkan ${visible.length} dari ${allRows.length} shift.</span> <button type="button" id="btnPreviewShowAll" class="ui-btn-secondary ml-2 px-2 py-0.5 rounded text-[11px] font-semibold">Tampilkan Semua</button></td></tr>`
      : '';

    const tableHtml = `
      <table class="xls-table">
        <thead>
          <tr>
            <th class="xls-th-navy text-center">Tanggal</th>
            <th class="xls-th-navy text-center">Shift</th>
            <th class="xls-th-navy text-left">Kasir</th>
            <th class="xls-th-navy text-center">Status</th>
            <th class="xls-th-navy text-center">Audit</th>
            <th class="xls-th-navy text-center">Struk</th>
            <th class="xls-th-navy text-right">Cash Awal</th>
            <th class="xls-th-navy text-right">Tunai Sistem</th>
            <th class="xls-th-navy text-right">Kas Aktual</th>
            <th class="xls-th-navy text-right">Variance</th>
            <th class="xls-th-navy text-center">Ket. Kas</th>
            <th class="xls-th-navy text-right">Voucher</th>
            <th class="xls-th-navy text-right">Diskon</th>
            <th class="xls-th-navy text-right">Penj. Bersih POS</th>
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
          </tr>
        </tfoot>
      </table>
    `;
    container.innerHTML = wrapSheetPaper('SHEET 2 — RINCIAN REKONSILIASI KAS & AUDIT PER SHIFT', tableHtml);
  } else if (currentPreviewSheet === 'periodic') {
    const buildPeriodicBlock = (title, rows, headerCls, badgeBgStyle) => {
      const list = Array.isArray(rows) ? rows : [];
      let sDays = 0, sStruk = 0, sBersih = 0, sMasuk = 0, sTunai = 0, sEmoney = 0, sEdc = 0, sVoucher = 0;
      const trs = list.map(item => {
        const denom = (item.totalPenjualan || 0) + (item.voucher || 0);
        const pct = (v) => denom > 0 ? `${(Math.round(((v || 0) / denom) * 1000) / 10)}%` : '0%';
        sDays += item.days || 0;
        sStruk += item.totalStruk || 0;
        sBersih += item.penjBersihPOS || 0;
        sMasuk += item.totalPenjualan || 0;
        sTunai += item.tunai || 0;
        sEmoney += item.emoneyQris || 0;
        sEdc += item.edc || 0;
        sVoucher += item.voucher || 0;
        return `
          <tr class="font-mono">
            <td class="font-semibold ui-text">${escapeHtml(item.period || item.label || '-')}</td>
            <td class="text-center">${item.days || 0}</td>
            <td class="text-center">${item.totalStruk || 0}</td>
            <td class="text-right font-semibold ui-text">${formatRupiah(item.penjBersihPOS)}</td>
            <td class="text-right font-semibold">${formatRupiah(item.totalPenjualan)}</td>
            <td class="text-right" style="color:var(--success-text);">${formatRupiah(item.tunai)} <span class="ui-text-muted text-[10px]">(${pct(item.tunai)})</span></td>
            <td class="text-right" style="color:var(--teal-text);">${formatRupiah(item.emoneyQris)} <span class="ui-text-muted text-[10px]">(${pct(item.emoneyQris)})</span></td>
            <td class="text-right">${formatRupiah(item.edc)} <span class="ui-text-muted text-[10px]">(${pct(item.edc)})</span></td>
            <td class="text-right" style="color:var(--voucher-text);">${formatRupiah(item.voucher)}</td>
          </tr>
        `;
      }).join('');
      return `
        <div class="xls-section-bar" style="${badgeBgStyle}">${escapeHtml(title)}</div>
        <table class="xls-table">
          <thead>
            <tr>
              <th class="${headerCls} text-left">Periode</th>
              <th class="${headerCls} text-center">Hari</th>
              <th class="${headerCls} text-center">Struk</th>
              <th class="${headerCls} text-right">Penj. Bersih POS</th>
              <th class="${headerCls} text-right">Uang Masuk Riil</th>
              <th class="${headerCls} text-right">Tunai (%)</th>
              <th class="${headerCls} text-right">E-Money / QRIS (%)</th>
              <th class="${headerCls} text-right">Kartu EDC (%)</th>
              <th class="${headerCls} text-right">Voucher Toko</th>
            </tr>
          </thead>
          <tbody>${trs || '<tr><td colspan="9" class="text-center py-4 ui-text-muted">Belum ada data.</td></tr>'}</tbody>
          <tfoot>
            <tr class="xls-total-row font-mono">
              <td>TOTAL</td>
              <td class="text-center">${sDays}</td>
              <td class="text-center">${sStruk}</td>
              <td class="text-right">${formatRupiah(sBersih)}</td>
              <td class="text-right">${formatRupiah(sMasuk)}</td>
              <td class="text-right">${formatRupiah(sTunai)}</td>
              <td class="text-right">${formatRupiah(sEmoney)}</td>
              <td class="text-right">${formatRupiah(sEdc)}</td>
              <td class="text-right">${formatRupiah(sVoucher)}</td>
            </tr>
          </tfoot>
        </table>
      `;
    };

    const weekly = currentRecapData.periodic?.weekly || aggregateRecapForChart(currentRecapData, 'weekly');
    const monthly = currentRecapData.periodic?.monthly || aggregateRecapForChart(currentRecapData, 'monthly');
    const yearly = currentRecapData.periodic?.yearly || aggregateRecapForChart(currentRecapData, 'yearly');

    const html = [
      buildPeriodicBlock('TABEL 1: RINGKASAN MINGGUAN', weekly, 'xls-th-navy', 'background:var(--primary-soft);color:var(--primary-text);'),
      buildPeriodicBlock('TABEL 2: RINGKASAN BULANAN', monthly, 'xls-th-teal', 'background:var(--teal-soft);color:var(--teal-text);'),
      buildPeriodicBlock('TABEL 3: RINGKASAN TAHUNAN', yearly, 'xls-th-violet', 'background:var(--voucher-soft);color:var(--voucher-text);')
    ].join('<div class="h-3"></div>');

    container.innerHTML = wrapSheetPaper('SHEET 3 — REKAPITULASI MINGGUAN, BULANAN & TAHUNAN', html);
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
      : await window.posAPI.exportExcel(currentRecapData);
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
  let rawMax = 0;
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
  if (daily.length === 0) {
    if (summaryEl) summaryEl.textContent = '0 hari';
    tbody.innerHTML = '<tr><td colspan="14" class="p-8 text-center ui-text-muted">Tidak ada transaksi dalam rentang tanggal yang dipilih.</td></tr>';
    return;
  }

  const sortedDaily = [...daily].sort((a, b) =>
    toStandardDateKey(a.dateKey || a.tanggal).localeCompare(toStandardDateKey(b.dateKey || b.tanggal))
  );

  let grandShift = 0;
  let grandStruk = 0;
  let grandPenjBersih = 0;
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
    grandShift += sCount;
    grandStruk += d.totalStruk || 0;
    grandPenjBersih += d.penjBersihPOS || 0;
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

    const varVal = d.totalVariance || 0;
    const varText = varVal > 0 ? `+${formatRupiah(varVal)}` : formatRupiah(varVal);
    const varStyle = varVal === 0
      ? 'color:var(--text-muted);'
      : (varVal > 0 ? 'color:var(--primary-text);font-weight:700;' : 'color:var(--danger-text);font-weight:700;');

    tr.innerHTML = `
      <td class="py-2 px-2.5 font-semibold ui-text whitespace-nowrap">${escapeHtml(d.tanggal)}</td>
      <td class="py-2 px-2 text-center ui-text-muted">${sCount || '-'}</td>
      <td class="py-2 px-2 text-center ui-text-secondary font-medium">${d.totalStruk || 0}</td>
      <td class="py-2 px-2.5 text-right font-semibold ui-text whitespace-nowrap">${formatRupiah(d.penjBersihPOS)}</td>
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
    calculatePaymentCardMetrics,
    calcCardMetrics: calculatePaymentCardMetrics,
    getPaymentMetrics: calculatePaymentCardMetrics,
    filterReceipts,
    cleanReceiptLines,
    formatRupiah,
    formatRupiahCompact,
    combineShifts,
    aggregateRecapForChart,
    validateRecapDateRange,
    buildExcelPreviewSummary,
    aggregateTitanChartData,
    computeTitanPresetRange
  };
}
