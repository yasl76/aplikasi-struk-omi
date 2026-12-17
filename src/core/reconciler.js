/**
 * src/core/reconciler.js
 * Reconciliation Engine, Auto-Audit Cross-Check & Cash Drawer Simulator Math
 *
 * Implements 100% precision KEMBALI-aware split payment allocation, Voucher & Point Belanja
 * separation, exact OMI SLIP PENJUALAN formulas, automated cross-check auditing against
 * official closing slips, operational anomaly detection (short EDC, Rp 25 units, large discounts),
 * cash drawer float calculations, denomination breakdown, and N-shift grand total aggregation.
 */

/**
 * Calculates Penjualan Bersih POS (Divisi 1-4 Retail Merchandise Net Sales)
 * Official OMI Formula:
 *   (Total Pembayaran Masuk + Voucher + Point Belanja - Penj. Pulsa) + Pot.Produk + Pot.GWP + Disc.Tot.Struk
 *
 * Backward compatible when invoked with 4 arguments (voucher/potGWP/pointBelanja default to 0).
 *
 * @param {number} totalPembayaranMasuk - Real tenders collected (Tunai + E-Money + CC + DC + Kredit)
 * @param {number} pulsa - Virtual pulsa sales amount
 * @param {number} potProduk - Item discounts
 * @param {number} discTotStruk - Slip promo discounts
 * @param {number} [voucher=0] - Store voucher amount
 * @param {number} [potGWP=0] - GWP promotion discount
 * @param {number} [pointBelanja=0] - Loyalty point tender
 * @returns {number} Penjualan Bersih POS
 */
function calculatePenjualanBersih(
  totalPembayaranMasuk,
  pulsa,
  potProduk,
  discTotStruk,
  voucher = 0,
  potGWP = 0,
  pointBelanja = 0
) {
  const tot = Number(totalPembayaranMasuk) || 0;
  const p = Number(pulsa) || 0;
  const pp = Number(potProduk) || 0;
  const dt = Number(discTotStruk) || 0;
  const v = Number(voucher) || 0;
  const gwp = Number(potGWP) || 0;
  const pt = Number(pointBelanja) || 0;
  return (tot + v + pt - p) + pp + gwp + dt;
}

/**
 * Calculates expected physical cash in the drawer
 * Formula: Cash Awal + Net TUNAI
 *
 * @param {number} cashAwal - Initial starting float
 * @param {number} tunai - Net cash collected from sales
 * @returns {number} Estimasi Uang Tunai di Laci
 */
function calculateDrawerEstimate(cashAwal, tunai) {
  return (Number(cashAwal) || 0) + (Number(tunai) || 0);
}

/**
 * Calculates cashier cash drawer variance
 * Formula: Kas Aktual - TUNAI
 *
 * @param {number|null} kasAktual - Physically counted cash
 * @param {number} tunai - System net cash receipts
 * @returns {number|null} Variance in Rupiah (null if unsimulated active shift)
 */
function calculateVariance(kasAktual, tunai) {
  if (kasAktual === null || kasAktual === undefined || kasAktual === '') return null;
  const numKas = Number(kasAktual);
  if (!Number.isFinite(numKas)) return null;
  return numKas - (Number(tunai) || 0);
}

/**
 * Computes total counted cash from cash denomination counts
 * Supports 10 denominations: Rp 100.000 down to Rp 100
 *
 * @param {Record<string, number>} counts - Key-value pair of denomination to piece count
 * @returns {number} Total counted cash in Rupiah
 */
function calculateDenominations(counts) {
  if (!counts || typeof counts !== 'object') return 0;
  let sum = 0;
  const denomMap = {
    rp100k: 100000,
    rp50k: 50000,
    rp20k: 20000,
    rp10k: 10000,
    rp5k: 5000,
    rp2k: 2000,
    rp1k: 1000,
    rp500: 500,
    rp200: 200,
    rp100: 100
  };

  for (const [key, val] of Object.entries(counts)) {
    let multiplier = 0;
    if (/^\d+$/.test(key)) {
      multiplier = parseInt(key, 10);
    } else if (denomMap[key]) {
      multiplier = denomMap[key];
    }
    const count = Number(val) || 0;
    sum += multiplier * count;
  }
  return sum;
}

/**
 * Determines variance status and UI badge properties
 *
 * @param {number|null} variance - Computed cash variance
 * @returns {{ status: string, label: string, cssClass: string }}
 */
function getVarianceStatus(variance) {
  if (variance === null || variance === undefined) {
    return { status: 'UNSIMULATED', label: 'BELUM DIHITUNG', cssClass: 'badge-gray' };
  }
  const v = Number(variance);
  if (v === 0) {
    return { status: 'PAS', label: 'PAS / BALANCE', cssClass: 'badge-green' };
  }
  if (v > 0) {
    return { status: 'LEBIH', label: 'LEBIH / SURPLUS', cssClass: 'badge-blue' };
  }
  return { status: 'KURANG', label: 'KURANG / MINUS', cssClass: 'badge-red' };
}

/**
 * Resolves exact net allocated amounts per payment line for a receipt,
 * respecting precomputed allocatedAmount or computing KEMBALI-aware split allocation
 * for synthetic receipt objects.
 *
 * @param {object} receipt
 * @returns {Array<{ type: string, amount: number, payment: object }>}
 */
function resolveReceiptAllocations(receipt) {
  const pays = receipt.payments || [];
  if (pays.length === 0) return [];

  if (pays.length === 1) {
    const p = pays[0];
    const amt = Number.isFinite(p.allocatedAmount) ? p.allocatedAmount : (Number(receipt.finalTotal) || 0);
    return [{ type: p.type, amount: amt, payment: p }];
  }

  // Multi-payment: use precomputed allocatedAmount if present on all lines
  if (pays.every(p => Number.isFinite(p.allocatedAmount))) {
    return pays.map(p => ({ type: p.type, amount: p.allocatedAmount, payment: p }));
  }

  // Fallback computation for synthetic multi-payment receipts
  const allocs = pays.map(p => ({ type: p.type, amount: Number(p.rawAmount) || 0, payment: p }));
  let remainingChange = Number(receipt.kembali) || 0;
  if (remainingChange > 0) {
    for (let i = allocs.length - 1; i >= 0 && remainingChange > 0; i--) {
      if (allocs[i].type === 'TUNAI') {
        const deduct = Math.min(allocs[i].amount, remainingChange);
        allocs[i].amount -= deduct;
        remainingChange -= deduct;
      }
    }
    if (remainingChange > 0) {
      for (let i = allocs.length - 1; i >= 0 && remainingChange > 0; i--) {
        const deduct = Math.min(allocs[i].amount, remainingChange);
        allocs[i].amount -= deduct;
        remainingChange -= deduct;
      }
    }
  }
  return allocs;
}

/**
 * Cross-checks computed shift totals against the official SLIP PENJUALAN printed by OMI POS
 * and aggregates any per-receipt integrity warnings.
 *
 * @param {object} shiftData
 * @param {object} metrics
 * @param {Array} flaggedReceipts
 * @returns {object} reconciliationAudit
 */
function buildShiftAudit(shiftData, metrics, flaggedReceipts) {
  const slip = shiftData.isClosed && shiftData.closingSlip ? shiftData.closingSlip : null;
  const comparisonRows = [];
  const discrepancies = [];

  if (slip) {
    const checks = [
      ['totalStruk', 'Total Struk', metrics.totalStruk, slip.totalStruk, true],
      ['penjualanBersihPOS', 'Penj. Bersih POS (Div 1–4)', metrics.penjualanBersihPOS, slip.penjBersih, false],
      ['penjPulsa', 'Penj. Pulsa', metrics.penjPulsa, slip.penjPulsa, false],
      ['voucher', 'Voucher Toko', metrics.voucher, slip.voucher, false],
      ['pointBelanja', 'Point Belanja', metrics.pointBelanja, slip.pointBelanja, false],
      ['potProduk', 'Potongan Produk', metrics.potProduk, slip.potProduk, false],
      ['potGWP', 'Potongan GWP', metrics.potGWP, slip.potGWP, false],
      ['discTotStruk', 'Diskon Total Struk', metrics.discTotStruk, slip.discTotStruk, false],
      ['tunai', 'Tunai (Net Cash)', metrics.tunai, slip.tunai, false],
      ['emoneyQris', 'E-Money / QRIS', metrics.emoneyQris, slip.eMoney, false],
      ['debitCard', 'Debit Card (DC)', metrics.debitCard, slip.debitCard, false],
      ['creditCard', 'Credit Card (CC)', metrics.creditCard, slip.creditCard, false],
      ['kreditAnggota', 'Kredit Anggota', metrics.kreditAnggota, slip.kredit, false],
      ['variance', 'Variance Kas', metrics.variance, slip.variance, false]
    ];

    for (const [field, label, calculated, official, isCount] of checks) {
      if (official === null || official === undefined) continue;
      const calcVal = calculated == null ? 0 : calculated;
      const delta = calcVal - official;
      const row = { field, label, calculated: calcVal, official, delta, isCount, matched: delta === 0 };
      comparisonRows.push(row);
      if (delta !== 0) {
        discrepancies.push(row);
      }
    }
  }

  let status = 'LIVE_OK';
  if (discrepancies.length > 0 || flaggedReceipts.length > 0) {
    status = 'DISCREPANCY';
  } else if (slip) {
    status = 'VERIFIED';
  }

  return {
    status,
    slipMatches: slip ? discrepancies.length === 0 : null,
    comparisonRows,
    discrepancies,
    flaggedReceipts
  };
}

/**
 * Reconciles a single ShiftRawData object according to official POS formulas
 *
 * @param {object} shiftData - Output of parseShiftBlock
 * @param {number|null} [customKasAktual=null] - Optional simulated cash input for active/closed shifts
 * @returns {object} ShiftReconciliation object
 */
function reconcileShift(shiftData, customKasAktual = null) {
  let tunai = 0;
  let emoneyQris = 0;
  let creditCard = 0;
  let debitCard = 0;
  let kreditAnggota = 0;
  let voucher = 0;
  let pointBelanja = 0;

  let tunaiCount = 0;
  let emoneyCount = 0;
  let ccCount = 0;
  let dcCount = 0;
  let kreditCount = 0;
  let voucherCount = 0;
  let pointBelanjaCount = 0;
  let splitCount = 0;

  let potProduk = 0;
  let potGWP = 0;
  let discTotStruk = 0;
  let penjPulsa = 0;

  let hasRp25Units = false;
  let largeDiscountCount = 0;
  const shortCardAlerts = [];
  const flaggedReceipts = [];

  const receipts = shiftData.receipts || [];

  for (const r of receipts) {
    const rPotProduk = r.potProduk || 0;
    const rPotGWP = r.potGWP || 0;
    const rDiscStruk = r.discTotStruk || 0;
    const rTotalDisc = rPotProduk + rPotGWP + rDiscStruk;

    potProduk += rPotProduk;
    potGWP += rPotGWP;
    discTotStruk += rDiscStruk;

    if (rTotalDisc >= 25000) {
      largeDiscountCount++;
    }
    if ((r.finalTotal && r.finalTotal % 50 !== 0) || (rPotProduk && rPotProduk % 50 !== 0) || (r.totalBelanja && r.totalBelanja % 50 !== 0)) {
      hasRp25Units = true;
    }

    if (r.isPulsa) {
      penjPulsa += (r.pulsaAmount || r.finalTotal || 0);
    }

    if (r.audit && r.audit.status === 'WARNING') {
      flaggedReceipts.push({
        receiptNumber: r.receiptNumber || r.receiptIndex || 0,
        time: r.time || '',
        warnings: r.audit.warnings || []
      });
    }

    const allocs = resolveReceiptAllocations(r);
    if (allocs.length > 1) {
      splitCount++;
    }

    const seenTypesInReceipt = new Set();
    for (const { type, amount, payment } of allocs) {
      switch (type) {
        case 'TUNAI':
          tunai += amount;
          if (!seenTypesInReceipt.has('TUNAI')) { tunaiCount++; seenTypesInReceipt.add('TUNAI'); }
          break;
        case 'EMONEY_QRIS':
          emoneyQris += amount;
          if (!seenTypesInReceipt.has('EMONEY_QRIS')) { emoneyCount++; seenTypesInReceipt.add('EMONEY_QRIS'); }
          break;
        case 'CREDIT_CARD':
          creditCard += amount;
          if (!seenTypesInReceipt.has('CREDIT_CARD')) { ccCount++; seenTypesInReceipt.add('CREDIT_CARD'); }
          if (payment && (payment.isShortCard || payment.details?.isShortCard)) {
            shortCardAlerts.push({
              receiptNumber: r.receiptNumber || r.receiptIndex || 0,
              time: r.time || '',
              type: 'CC',
              cardNumber: payment.cardNumber || payment.details?.cardNumber || '-',
              amount
            });
          }
          break;
        case 'DEBIT_CARD':
          debitCard += amount;
          if (!seenTypesInReceipt.has('DEBIT_CARD')) { dcCount++; seenTypesInReceipt.add('DEBIT_CARD'); }
          if (payment && (payment.isShortCard || payment.details?.isShortCard)) {
            shortCardAlerts.push({
              receiptNumber: r.receiptNumber || r.receiptIndex || 0,
              time: r.time || '',
              type: 'DC',
              cardNumber: payment.cardNumber || payment.details?.cardNumber || '-',
              amount
            });
          }
          break;
        case 'KREDIT':
          kreditAnggota += amount;
          if (!seenTypesInReceipt.has('KREDIT')) { kreditCount++; seenTypesInReceipt.add('KREDIT'); }
          break;
        case 'VOUCHER':
          voucher += amount;
          if (!seenTypesInReceipt.has('VOUCHER')) { voucherCount++; seenTypesInReceipt.add('VOUCHER'); }
          break;
        case 'POINT_BELANJA':
          pointBelanja += amount;
          if (!seenTypesInReceipt.has('POINT_BELANJA')) { pointBelanjaCount++; seenTypesInReceipt.add('POINT_BELANJA'); }
          break;
      }
    }
  }

  // Core Reconciliation Formulas matching SLIP PENJUALAN OMI
  // Real money collected (excludes non-cash store vouchers / points)
  const totalPembayaranMasuk = tunai + emoneyQris + creditCard + debitCard + kreditAnggota;
  const totalTenderSemua = totalPembayaranMasuk + voucher + pointBelanja;
  const totalDiskon = potProduk + potGWP + discTotStruk;
  const penjualanBersihPOS = calculatePenjualanBersih(
    totalPembayaranMasuk,
    penjPulsa,
    potProduk,
    discTotStruk,
    voucher,
    potGWP,
    pointBelanja
  );
  const estimasiKasLaci = calculateDrawerEstimate(shiftData.cashAwal || 0, tunai);

  // Kas Aktual: User simulation input overrides official closing slip
  let kasAktual = null;
  if (
    customKasAktual !== null &&
    customKasAktual !== undefined &&
    customKasAktual !== '' &&
    Number.isFinite(Number(customKasAktual))
  ) {
    kasAktual = Number(customKasAktual);
  } else if (
    shiftData.isClosed &&
    shiftData.closingSlip &&
    shiftData.closingSlip.kasAktual !== null &&
    shiftData.closingSlip.kasAktual !== undefined &&
    shiftData.closingSlip.kasAktual !== '' &&
    Number.isFinite(Number(shiftData.closingSlip.kasAktual))
  ) {
    kasAktual = Number(shiftData.closingSlip.kasAktual);
  }

  // Cash Variance: Kas Aktual - TUNAI (null if Kas Aktual is not provided)
  const variance = calculateVariance(kasAktual, tunai);
  const totStrukBatal = (shiftData.closingSlip && shiftData.closingSlip.totStrukBatal != null)
    ? shiftData.closingSlip.totStrukBatal
    : 0;

  // Build automated cross-check audit against official SLIP PENJUALAN
  const reconciliationAudit = buildShiftAudit(
    shiftData,
    {
      totalStruk: receipts.length,
      penjualanBersihPOS,
      penjPulsa,
      voucher,
      pointBelanja,
      potProduk,
      potGWP,
      discTotStruk,
      tunai,
      emoneyQris,
      debitCard,
      creditCard,
      kreditAnggota,
      variance
    },
    flaggedReceipts
  );

  return {
    shiftMeta: shiftData,
    tanggal: shiftData.tanggal || '',
    dateKey: shiftData.dateKey || '',
    shift: shiftData.shift,
    idKasir: shiftData.idKasir || '',
    namaKasir: shiftData.namaKasir || '',
    cashier: `${shiftData.idKasir || ''} - ${shiftData.namaKasir || ''}`.trim(),
    cashAwal: shiftData.cashAwal || 0,
    tunai,
    emoneyQris,
    creditCard,
    debitCard,
    kreditAnggota,
    voucher,
    pointBelanja,
    totalPembayaranMasuk,
    totalTenderSemua,
    penjPulsa,
    potProduk,
    potGWP,
    discTotStruk,
    totalDiskon,
    penjualanBersihPOS,
    estimasiKasLaci,
    kasAktual,
    variance,
    totalStruk: receipts.length,
    totStrukBatal,
    isClosed: Boolean(shiftData.isClosed),
    hasRp25Units,
    largeDiscountCount,
    shortCardAlerts,
    reconciliationAudit,
    paymentCounts: {
      tunai: tunaiCount,
      emoneyQris: emoneyCount,
      creditCard: ccCount,
      debitCard: dcCount,
      kreditAnggota: kreditCount,
      voucher: voucherCount,
      pointBelanja: pointBelanjaCount,
      split: splitCount
    }
  };
}

/**
 * Reconciles all shifts in a day (supports 1, 2, 3, or N shifts) and produces Grand Total aggregation
 *
 * @param {object|Array} dayRawDataOrShifts - Output of parsePOSLogContent or array of ShiftRawData
 * @param {object} [customSimulationStateOrOptions={}] - Persisted simulation map or options
 * @returns {object} DaySummary object
 */
function reconcileDay(dayRawDataOrShifts, customSimulationStateOrOptions = {}) {
  let shifts = [];
  let meta = {};
  let simState = {};

  if (Array.isArray(dayRawDataOrShifts)) {
    shifts = dayRawDataOrShifts;
    if (shifts.length > 0) {
      meta.dateKey = shifts[0].dateKey || '';
      meta.formattedDate = shifts[0].tanggal || '';
    }
  } else if (dayRawDataOrShifts && typeof dayRawDataOrShifts === 'object') {
    if (Array.isArray(dayRawDataOrShifts.shifts)) {
      shifts = dayRawDataOrShifts.shifts;
      meta = dayRawDataOrShifts;
    } else {
      shifts = [dayRawDataOrShifts];
      meta.dateKey = dayRawDataOrShifts.dateKey || '';
      meta.formattedDate = dayRawDataOrShifts.tanggal || '';
    }
  }

  if (customSimulationStateOrOptions) {
    if (customSimulationStateOrOptions.simulationState) {
      simState = customSimulationStateOrOptions.simulationState;
    } else {
      simState = customSimulationStateOrOptions;
    }
  }

  const reconciledShifts = shifts.map(shiftData => {
    const key1 = `${shiftData.dateKey}_${shiftData.shift}`;
    const key2 = `${shiftData.dateKey}_shift${shiftData.shift}`;
    let customKas = null;
    if (simState[key1] && simState[key1].kasAktual !== undefined) {
      customKas = simState[key1].kasAktual;
    } else if (simState[key2] && simState[key2].kasAktual !== undefined) {
      customKas = simState[key2].kasAktual;
    }
    return reconcileShift(shiftData, customKas);
  });

  const allClosed = reconciledShifts.length > 0 && reconciledShifts.every(s => s.isClosed);
  const allHaveKasAktual = reconciledShifts.length > 0 && reconciledShifts.every(
    s => s.kasAktual !== null && s.kasAktual !== undefined && Number.isFinite(Number(s.kasAktual))
  );

  const grandTotal = {
    shiftCount: reconciledShifts.length,
    totalStruk: 0,
    totStrukBatal: 0,
    penjualanBersihPOS: 0,
    penjPulsa: 0,
    potProduk: 0,
    potGWP: 0,
    discTotStruk: 0,
    totalDiskon: 0,
    totalPembayaranMasuk: 0,
    totalTenderSemua: 0,
    tunai: 0,
    emoneyQris: 0,
    creditCard: 0,
    debitCard: 0,
    kreditAnggota: 0,
    voucher: 0,
    pointBelanja: 0,
    cashAwal: 0,
    estimasiKasLaci: 0,
    kasAktual: allHaveKasAktual ? 0 : null,
    variance: allHaveKasAktual ? 0 : null,
    hasRp25Units: false,
    largeDiscountCount: 0,
    shortCardAlerts: [],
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
  let allVerified = reconciledShifts.length > 0;

  for (const s of reconciledShifts) {
    grandTotal.totalStruk += s.totalStruk;
    grandTotal.totStrukBatal += s.totStrukBatal || 0;
    grandTotal.penjualanBersihPOS += s.penjualanBersihPOS;
    grandTotal.penjPulsa += s.penjPulsa;
    grandTotal.potProduk += s.potProduk;
    grandTotal.potGWP += s.potGWP || 0;
    grandTotal.discTotStruk += s.discTotStruk;
    grandTotal.totalDiskon += s.totalDiskon;
    grandTotal.totalPembayaranMasuk += s.totalPembayaranMasuk;
    grandTotal.totalTenderSemua += s.totalTenderSemua || s.totalPembayaranMasuk;
    grandTotal.tunai += s.tunai;
    grandTotal.emoneyQris += s.emoneyQris;
    grandTotal.creditCard += s.creditCard;
    grandTotal.debitCard += s.debitCard;
    grandTotal.kreditAnggota += s.kreditAnggota;
    grandTotal.voucher += s.voucher || 0;
    grandTotal.pointBelanja += s.pointBelanja || 0;
    grandTotal.cashAwal += (s.cashAwal || 0);
    grandTotal.estimasiKasLaci += s.estimasiKasLaci;
    if (s.hasRp25Units) grandTotal.hasRp25Units = true;
    grandTotal.largeDiscountCount += s.largeDiscountCount || 0;
    if (Array.isArray(s.shortCardAlerts)) {
      grandTotal.shortCardAlerts.push(...s.shortCardAlerts);
    }

    if (allHaveKasAktual && s.kasAktual !== null && s.kasAktual !== undefined && Number.isFinite(Number(s.kasAktual))) {
      grandTotal.kasAktual += Number(s.kasAktual);
      grandTotal.variance += Number(s.variance) || 0;
    }

    grandTotal.paymentCounts.tunai += s.paymentCounts.tunai;
    grandTotal.paymentCounts.emoneyQris += s.paymentCounts.emoneyQris;
    grandTotal.paymentCounts.creditCard += s.paymentCounts.creditCard;
    grandTotal.paymentCounts.debitCard += s.paymentCounts.debitCard;
    grandTotal.paymentCounts.kreditAnggota += s.paymentCounts.kreditAnggota;
    grandTotal.paymentCounts.voucher += s.paymentCounts.voucher || 0;
    grandTotal.paymentCounts.pointBelanja += s.paymentCounts.pointBelanja || 0;
    grandTotal.paymentCounts.split += s.paymentCounts.split;

    if (s.reconciliationAudit) {
      if (s.reconciliationAudit.status === 'DISCREPANCY') anyDiscrepancy = true;
      if (s.reconciliationAudit.status !== 'VERIFIED') allVerified = false;
    } else {
      allVerified = false;
    }
  }

  grandTotal.auditStatus = anyDiscrepancy ? 'DISCREPANCY' : (allVerified ? 'VERIFIED' : 'LIVE_OK');

  return {
    dateKey: meta.dateKey || (shifts[0] && shifts[0].dateKey) || '',
    formattedDate: meta.formattedDate || (shifts[0] && shifts[0].tanggal) || '',
    fileName: meta.fileName || '',
    filePath: meta.filePath || '',
    fileSize: meta.fileSize || 0,
    mtimeMs: meta.mtimeMs || 0,
    isClosed: allClosed,
    shifts: reconciledShifts,
    grandTotal
  };
}

module.exports = {
  reconcileShift,
  reconcile: reconcileShift,
  reconcileDay,
  resolveReceiptAllocations,
  calculatePenjualanBersih,
  calculateDrawerEstimate,
  calculateVariance,
  calculateDenominations,
  getVarianceStatus
};
