'use strict';

/**
 * src/core/titanTracker.js
 * Pure CommonJS Outgoing Goods Aggregation Engine for TITAN / TTN (PLU 74*)
 * Zero Electron or DOM dependencies. Strictly read-only data transformation.
 */

const MONTH_SHORT_ID = {
  '01': 'Jan', '02': 'Feb', '03': 'Mar', '04': 'Apr',
  '05': 'Mei', '06': 'Jun', '07': 'Jul', '08': 'Agu',
  '09': 'Sep', '10': 'Okt', '11': 'Nov', '12': 'Des'
};

const QUARTER_RANGES = ['Jan-Mar', 'Apr-Jun', 'Jul-Sep', 'Okt-Des'];

/**
 * Rounds quantities to at most 3 decimal places (preserving exact integers).
 * @param {number} q
 * @returns {number}
 */
function roundQty(q) {
  return Math.round((Number(q) || 0) * 1000) / 1000;
}

/**
 * Standardizes date string (YYYY-MM-DD, DD-MM-YYYY, DD/MM/YYYY, YYYYMMDD) to YYYYMMDD.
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
 * Formats YYYYMMDD into DD-MM-YYYY.
 * @param {string} dateKey
 * @returns {string}
 */
function formatDateKeyDisplay(dateKey) {
  if (!dateKey || typeof dateKey !== 'string' || dateKey.length !== 8) return dateKey || '';
  return `${dateKey.substring(6, 8)}-${dateKey.substring(4, 6)}-${dateKey.substring(0, 4)}`;
}

/**
 * Identifies whether a receipt line item belongs to TITAN / TTN (PLU 74*).
 * Captures all PLU starting with 74 (including typo SKUs like
 * 7401910 PALETAS COCONUT PRESTIGE and 7400390 TITA PROTAPE)
 * plus fallback name matching TITAN / TTN, while rejecting non-74 OMI items.
 *
 * @param {{ plu?: string, name?: string } | null | undefined} item
 * @returns {boolean}
 */
function isTitanItem(item) {
  if (!item || typeof item !== 'object') return false;
  const plu = String(item.plu || '').trim();
  const name = String(item.name || '').trim();
  return /^74/.test(plu) || /(?:^|\b)(?:TITAN|TTN)\b/i.test(name);
}

/**
 * Extracts daily TITAN outgoing item statistics from parsed shift objects.
 *
 * @param {Array<object>} rawShifts
 * @param {string} [dateKey='']
 * @param {string} [formattedDate='']
 * @returns {{ summary: object, items: Array<object> }}
 */
function extractTitanDayFromShifts(rawShifts, dateKey = '', formattedDate = '') {
  const shifts = Array.isArray(rawShifts) ? rawShifts : [];
  const firstShift = shifts[0] || {};
  const normDateKey = toStandardDateKey(dateKey || firstShift.dateKey || firstShift.tanggal || '');
  let displayTanggal = formattedDate ? String(formattedDate).trim() : '';
  if (!displayTanggal) {
    displayTanggal = normDateKey.length === 8
      ? formatDateKeyDisplay(normDateKey)
      : (firstShift.tanggal || '');
  }

  let storeTotalSales = 0;
  let totalTxLines = 0;
  let totalQtyOut = 0;
  let grossSales = 0;
  let totalDiscount = 0;

  const skuMap = new Map();

  for (let sIdx = 0; sIdx < shifts.length; sIdx++) {
    const s = shifts[sIdx];
    if (!s || typeof s !== 'object') continue;
    const shiftNo = s.shift != null ? s.shift : (sIdx + 1);
    const receipts = Array.isArray(s.receipts) ? s.receipts : [];

    for (let rIdx = 0; rIdx < receipts.length; rIdx++) {
      const r = receipts[rIdx];
      if (!r || typeof r !== 'object') continue;

      const receiptItems = Array.isArray(r.items) ? r.items : [];
      if (r.finalTotal != null || r.totalBelanja != null) {
        storeTotalSales += Number(r.finalTotal ?? r.totalBelanja ?? 0) || 0;
      } else {
        for (const it of receiptItems) {
          if (!it || typeof it !== 'object') continue;
          const q = Number(it.qty) || 0;
          const up = Number(it.unitPrice) || 0;
          const g = it.total != null ? Number(it.total) : Math.round(q * up);
          const d = Math.abs(Number(it.discount) || 0);
          storeTotalSales += (g - d);
        }
      }

      const receiptNo = r.receiptNumber != null ? r.receiptNumber : (r.receiptIndex != null ? r.receiptIndex : (rIdx + 1));
      const time = r.time || '';
      const uniqueReceiptKey = `${shiftNo}_${receiptNo}_${rIdx}`;

      for (const item of receiptItems) {
        if (!isTitanItem(item)) continue;

        const qty = Number(item.qty) || 0;
        const unitPrice = Number(item.unitPrice) || 0;
        const gross = item.total != null ? (Number(item.total) || 0) : Math.round(qty * unitPrice);
        const disc = Math.abs(Number(item.discount) || 0);
        const net = gross - disc;

        const itemPlu = String(item.plu || '').trim();
        const itemName = String(item.name || '').trim();
        const skuKey = itemPlu || itemName.toUpperCase();

        totalTxLines += 1;
        totalQtyOut += qty;
        grossSales += gross;
        totalDiscount += disc;

        let entry = skuMap.get(skuKey);
        if (!entry) {
          entry = {
            plu: itemPlu,
            name: itemName,
            qtyOut: 0,
            _receiptKeys: new Set(),
            minPrice: unitPrice,
            maxPrice: unitPrice,
            lastPrice: unitPrice,
            grossSales: 0,
            itemDiscount: 0,
            netSales: 0,
            transactions: []
          };
          skuMap.set(skuKey, entry);
        } else {
          if (itemName && (!entry.name || itemName.length > entry.name.length)) {
            entry.name = itemName;
          }
          if (unitPrice > 0) {
            if (entry.minPrice === 0 || unitPrice < entry.minPrice) entry.minPrice = unitPrice;
            if (unitPrice > entry.maxPrice) entry.maxPrice = unitPrice;
            entry.lastPrice = unitPrice;
          }
        }

        entry.qtyOut = roundQty(entry.qtyOut + qty);
        entry._receiptKeys.add(uniqueReceiptKey);
        entry.grossSales += gross;
        entry.itemDiscount += disc;
        entry.netSales += net;
        entry.transactions.push({
          receiptNo,
          time,
          shift: shiftNo,
          qty,
          unitPrice,
          discount: disc,
          total: net,
          grossTotal: gross
        });
      }
    }
  }

  const items = Array.from(skuMap.values())
    .map(entry => ({
      plu: entry.plu,
      name: entry.name,
      qtyOut: roundQty(entry.qtyOut),
      txCount: entry._receiptKeys.size,
      minPrice: entry.minPrice,
      maxPrice: entry.maxPrice,
      lastPrice: entry.lastPrice,
      grossSales: entry.grossSales,
      itemDiscount: entry.itemDiscount,
      netSales: entry.netSales,
      transactions: entry.transactions
    }))
    .sort((a, b) => {
      if (b.netSales !== a.netSales) return b.netSales - a.netSales;
      if (b.qtyOut !== a.qtyOut) return b.qtyOut - a.qtyOut;
      return String(a.plu || '').localeCompare(String(b.plu || ''));
    });

  const netSales = grossSales - totalDiscount;
  const titanSharePct = storeTotalSales > 0
    ? Math.round((netSales / storeTotalSales) * 1000) / 10
    : 0;

  return {
    summary: {
      tanggal: displayTanggal,
      dateKey: normDateKey,
      shiftCount: shifts.length,
      totalSkusSold: items.length,
      totalTxLines,
      totalQtyOut: roundQty(totalQtyOut),
      grossSales,
      totalDiscount,
      netSales,
      storeTotalSales,
      titanSharePct
    },
    items
  };
}

/**
 * Sorts aggregated TITAN SKU records by the specified sort criterion.
 * @param {Array<object>} skus
 * @param {'omzet'|'qty'|'plu'|'name'} [sortBy='omzet']
 * @returns {Array<object>}
 */
function sortTitanSkus(skus, sortBy = 'omzet') {
  const list = Array.isArray(skus) ? [...skus] : [];
  list.sort((a, b) => {
    if (sortBy === 'qty') {
      if (b.qtyOut !== a.qtyOut) return b.qtyOut - a.qtyOut;
      if (b.netSales !== a.netSales) return b.netSales - a.netSales;
      return String(a.plu || '').localeCompare(String(b.plu || ''));
    }
    if (sortBy === 'plu') {
      const cmp = String(a.plu || '').localeCompare(String(b.plu || ''));
      return cmp !== 0 ? cmp : String(a.name || '').localeCompare(String(b.name || ''));
    }
    if (sortBy === 'name') {
      const cmp = String(a.name || '').localeCompare(String(b.name || ''));
      return cmp !== 0 ? cmp : String(a.plu || '').localeCompare(String(b.plu || ''));
    }
    // Default: 'omzet'
    if (b.netSales !== a.netSales) return b.netSales - a.netSales;
    if (b.qtyOut !== a.qtyOut) return b.qtyOut - a.qtyOut;
    return String(a.plu || '').localeCompare(String(b.plu || ''));
  });
  return list;
}

/**
 * Aggregates multiple daily TITAN entries into totals, SKU breakdown,
 * chronological daily rows, and 5 periodic buckets (weekly, monthly,
 * quarterly, semiannual, yearly).
 *
 * @param {Array<{ summary: object, items: Array<object> }>} dayEntries
 * @param {{ startDate?: string, endDate?: string }} [options={}]
 * @returns {object}
 */
function aggregateTitanRecap(dayEntries, { startDate = '', endDate = '' } = {}) {
  const entries = Array.isArray(dayEntries) ? dayEntries : [];
  const normStart = toStandardDateKey(startDate);
  const normEnd = toStandardDateKey(endDate);

  const filteredDays = [];
  for (const entry of entries) {
    if (!entry || typeof entry !== 'object' || !entry.summary || typeof entry.summary !== 'object') {
      continue;
    }
    const dk = toStandardDateKey(entry.summary.dateKey || entry.summary.tanggal || '');
    if (normStart && dk && dk < normStart) continue;
    if (normEnd && dk && dk > normEnd) continue;
    filteredDays.push({
      _dk: dk,
      summary: {
        ...entry.summary,
        dateKey: dk || entry.summary.dateKey || '',
        tanggal: entry.summary.tanggal || (dk.length === 8 ? formatDateKeyDisplay(dk) : '')
      },
      items: Array.isArray(entry.items) ? entry.items : []
    });
  }

  filteredDays.sort((a, b) => a._dk.localeCompare(b._dk));

  let activeDays = 0;
  let totalTxLines = 0;
  let totalQtyOut = 0;
  let grossSales = 0;
  let totalDiscount = 0;
  let netSales = 0;
  let storeTotalSales = 0;

  const skuMap = new Map();
  const daily = [];

  const weeklyMap = {};
  const monthlyMap = {};
  const quarterlyMap = {};
  const semiannualMap = {};
  const yearlyMap = {};

  const accumulateBucket = (map, sortKey, period, shortLabel, daySum, dayItems) => {
    if (!map[sortKey]) {
      map[sortKey] = {
        sortKey,
        period,
        shortLabel,
        days: 0,
        activeDays: 0,
        _skuSet: new Set(),
        totalTxLines: 0,
        totalQtyOut: 0,
        grossSales: 0,
        totalDiscount: 0,
        netSales: 0,
        storeTotalSales: 0
      };
    }
    const b = map[sortKey];
    b.days += 1;
    if ((daySum.totalQtyOut || 0) > 0 || (daySum.netSales || 0) > 0) {
      b.activeDays += 1;
    }
    b.totalTxLines += Number(daySum.totalTxLines) || 0;
    b.totalQtyOut = roundQty(b.totalQtyOut + (Number(daySum.totalQtyOut) || 0));
    b.grossSales += Number(daySum.grossSales) || 0;
    b.totalDiscount += Number(daySum.totalDiscount) || 0;
    b.netSales += Number(daySum.netSales) || 0;
    b.storeTotalSales += Number(daySum.storeTotalSales) || 0;

    for (const it of dayItems) {
      if (!it || typeof it !== 'object') continue;
      const key = String(it.plu || '').trim() || String(it.name || '').trim().toUpperCase();
      if (key) b._skuSet.add(key);
    }
  };

  for (const entry of filteredDays) {
    const d = entry.summary;
    const dk = entry._dk;
    const dayItems = entry.items;

    daily.push(d);

    if ((d.totalQtyOut || 0) > 0 || (d.netSales || 0) > 0) {
      activeDays += 1;
    }
    totalTxLines += Number(d.totalTxLines) || 0;
    totalQtyOut = roundQty(totalQtyOut + (Number(d.totalQtyOut) || 0));
    grossSales += Number(d.grossSales) || 0;
    totalDiscount += Number(d.totalDiscount) || 0;
    netSales += Number(d.netSales) || 0;
    storeTotalSales += Number(d.storeTotalSales) || 0;

    for (const it of dayItems) {
      if (!it || typeof it !== 'object') continue;
      const plu = String(it.plu || '').trim();
      const name = String(it.name || '').trim();
      const skuKey = plu || name.toUpperCase();
      if (!skuKey) continue;

      const qtyOut = Number(it.qtyOut) || 0;
      const txCount = Number(it.txCount) || 0;
      const itemGross = Number(it.grossSales) || 0;
      const itemDisc = Number(it.itemDiscount) || 0;
      const itemNet = Number(it.netSales) || 0;
      const minP = Number(it.minPrice) || 0;
      const maxP = Number(it.maxPrice) || 0;
      const lastP = Number(it.lastPrice) || 0;

      let acc = skuMap.get(skuKey);
      if (!acc) {
        acc = {
          plu,
          name,
          minPrice: minP,
          maxPrice: maxP,
          lastPrice: lastP,
          txCount: 0,
          qtyOut: 0,
          daysSold: 0,
          grossSales: 0,
          itemDiscount: 0,
          netSales: 0,
          dailyHistory: []
        };
        skuMap.set(skuKey, acc);
      } else {
        if (name && (!acc.name || name.length > acc.name.length)) {
          acc.name = name;
        }
        if (minP > 0 && (acc.minPrice === 0 || minP < acc.minPrice)) {
          acc.minPrice = minP;
        }
        if (maxP > acc.maxPrice) {
          acc.maxPrice = maxP;
        }
        if (lastP > 0) {
          acc.lastPrice = lastP;
        }
      }

      acc.txCount += txCount;
      acc.qtyOut = roundQty(acc.qtyOut + qtyOut);
      if (qtyOut > 0 || itemNet > 0 || txCount > 0) {
        acc.daysSold += 1;
      }
      acc.grossSales += itemGross;
      acc.itemDiscount += itemDisc;
      acc.netSales += itemNet;
      acc.dailyHistory.push({
        dateKey: d.dateKey,
        tanggal: d.tanggal,
        qtyOut: roundQty(qtyOut),
        netSales: itemNet,
        txCount
      });
    }

    if (dk.length === 8) {
      const y = dk.substring(0, 4);
      const m = dk.substring(4, 6);
      const day = dk.substring(6, 8);
      const mName = MONTH_SHORT_ID[m] || m;
      const monthNum = parseInt(m, 10) || 1;
      const dayNum = parseInt(day, 10) || 1;
      const weekNum = Math.min(Math.ceil(dayNum / 7), 5);
      const q = Math.ceil(monthNum / 3);
      const qRange = QUARTER_RANGES[q - 1] || '';
      const s = monthNum <= 6 ? 1 : 2;
      const sRange = s === 1 ? 'Jan-Jun' : 'Jul-Des';

      accumulateBucket(
        weeklyMap,
        `${y}-${m}-W${weekNum}`,
        `Minggu ${weekNum} (${mName} ${y})`,
        `M${weekNum} ${mName}`,
        d,
        dayItems
      );
      accumulateBucket(
        monthlyMap,
        `${y}-${m}`,
        `${mName} ${y}`,
        `${mName} ${y}`,
        d,
        dayItems
      );
      accumulateBucket(
        quarterlyMap,
        `${y}-Q${q}`,
        `Q${q} ${y} (${qRange})`,
        `Q${q} ${y}`,
        d,
        dayItems
      );
      accumulateBucket(
        semiannualMap,
        `${y}-S${s}`,
        `Semester ${s} ${y} (${sRange})`,
        `S${s} ${y}`,
        d,
        dayItems
      );
      accumulateBucket(
        yearlyMap,
        y,
        `Tahun ${y}`,
        y,
        d,
        dayItems
      );
    }
  }

  const totalDays = filteredDays.length;
  const totalNetSales = netSales;

  const skus = sortTitanSkus(
    Array.from(skuMap.values()).map(acc => ({
      ...acc,
      qtyOut: roundQty(acc.qtyOut),
      avgQtyPerDay: totalDays > 0 ? Math.round((acc.qtyOut / totalDays) * 100) / 100 : 0,
      shareOfTitanPct: totalNetSales > 0 ? Math.round((acc.netSales / totalNetSales) * 1000) / 10 : 0
    })),
    'omzet'
  );

  const finalizeBuckets = (map) => Object.values(map)
    .sort((a, b) => a.sortKey.localeCompare(b.sortKey))
    .map(b => ({
      sortKey: b.sortKey,
      period: b.period,
      shortLabel: b.shortLabel,
      days: b.days,
      activeDays: b.activeDays,
      totalSkusSold: b._skuSet.size,
      totalTxLines: b.totalTxLines,
      totalQtyOut: roundQty(b.totalQtyOut),
      grossSales: b.grossSales,
      totalDiscount: b.totalDiscount,
      netSales: b.netSales,
      storeTotalSales: b.storeTotalSales,
      titanSharePct: b.storeTotalSales > 0 ? Math.round((b.netSales / b.storeTotalSales) * 1000) / 10 : 0
    }));

  const totals = {
    totalDays,
    activeDays,
    totalSkus: skus.length,
    totalTxLines,
    totalQtyOut: roundQty(totalQtyOut),
    avgQtyPerDay: totalDays > 0 ? Math.round((totalQtyOut / totalDays) * 10) / 10 : 0,
    grossSales,
    totalDiscount,
    netSales,
    storeTotalSales,
    titanSharePct: storeTotalSales > 0 ? Math.round((netSales / storeTotalSales) * 1000) / 10 : 0,
    avgNetSalesPerDay: totalDays > 0 ? Math.round(netSales / totalDays) : 0,
    topSku: skus.length > 0
      ? {
          plu: skus[0].plu,
          name: skus[0].name,
          qtyOut: skus[0].qtyOut,
          netSales: skus[0].netSales
        }
      : null
  };

  return {
    startDate: startDate || '',
    endDate: endDate || '',
    totals,
    skus,
    daily,
    periodic: {
      weekly: finalizeBuckets(weeklyMap),
      monthly: finalizeBuckets(monthlyMap),
      quarterly: finalizeBuckets(quarterlyMap),
      semiannual: finalizeBuckets(semiannualMap),
      yearly: finalizeBuckets(yearlyMap)
    }
  };
}

module.exports = {
  isTitanItem,
  extractTitanDayFromShifts,
  aggregateTitanRecap,
  sortTitanSkus,
  toStandardDateKey,
  formatDateKeyDisplay,
  roundQty
};
