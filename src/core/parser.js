/**
 * src/core/parser.js
 * POS Log Parser for OMI POS System
 *
 * Handles byte-tolerant decoding (latin1), multi-stage ESC/POS sanitization,
 * shift boundary demarcation, metadata extraction, receipt tokenization,
 * line items with multi-stack discounts, flexible slip discounts, pulsa detection,
 * complete payment method classification (incl. VOUCHER & POINT_BELANJA),
 * KEMBALI-aware split payment allocation, full SLIP PENJUALAN extraction,
 * and per-receipt mathematical integrity auditing.
 */

const fs = require('fs');

/**
 * Parses an Indonesian formatted integer string (e.g. "1.826.550" or "-29.600")
 * into a safe JS integer.
 *
 * @param {string} val
 * @returns {number}
 */
function parseRupiahInt(val) {
  if (val == null) return 0;
  const cleaned = String(val).replace(/\./g, '').replace(/,/g, '').replace(/\s+/g, '').trim();
  const num = parseInt(cleaned, 10);
  return Number.isNaN(num) ? 0 : num;
}

/**
 * Strips ESC/POS binary control sequences and non-printable bytes
 * without corrupting words or leaving dangling parameter characters.
 *
 * @param {string} text - Raw input text (decoded via latin1)
 * @returns {string} Cleaned ASCII/Latin1 text
 */
function cleanEscPos(text) {
  if (!text) return '';
  return text
    // 1. Paper cut commands: GS V B \x00, GS V B \x20, GS V m n, GS V m
    .replace(/\x1dVB[\x00-\xff]?|\x1dV[\x00-\xff]{1,2}/g, '')
    // 2. NV bit image logo: FS p n m or ESC p n m
    .replace(/[\x1b\x1c]p[\x00-\xff]{2}/g, '')
    // 3. Set line spacing: ESC 3 n
    .replace(/\x1b3[\x00-\xff]/g, '')
    // 4. Print mode: ESC ! n
    .replace(/\x1b![\x00-\xff]/g, '')
    // 5. Printer initialization and standard 2-byte ESC commands: ESC @, etc.
    .replace(/\x1b[@a-zA-Z]/g, '')
    // 6. Any stray ESC/FS/GS prefix with trailing parameter byte
    .replace(/[\x1b\x1c\x1d][\x00-\xff]?/g, '')
    // 7. Non-printable control bytes except \t (9), \n (10), \r (13)
    .replace(/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/g, '');
}

/**
 * Isolates the receipt summary section (from Item/Qty or TOTAL BELANJA down to
 * TERIMAKASIH / footer) and separates any --- KETERANGAN --- modifier notes
 * (e.g. Yummy Choice Coffee orders) so discount/payment regexes and the unknown-line
 * auditor never collide with item lines or coffee notes.
 *
 * @param {string[]} lines
 * @returns {{ summaryLines: string[], summaryText: string, notes: string[] }}
 */
function extractSummaryAndNotes(lines) {
  let startIdx = -1;
  for (let i = 0; i < lines.length; i++) {
    const t = lines[i].trim();
    if (/^Item\/Qty\b/i.test(t) || /^TOTAL\s+BELANJA\b/i.test(t)) {
      startIdx = i;
      break;
    }
  }

  // Fallback for minimal synthetic snippets without Item/Qty or TOTAL BELANJA
  if (startIdx === -1) {
    for (let i = 0; i < lines.length; i++) {
      const t = lines[i].trim();
      if (/^(TOTAL\b|POTONGAN\s+PRODUK|POT\.|DISC|PEMBAYARAN\s+|CC\.|DC\.)/i.test(t)) {
        startIdx = i;
        break;
      }
    }
  }

  if (startIdx === -1) {
    return { summaryLines: [], summaryText: '', notes: [] };
  }

  const summaryLines = [];
  const notes = [];
  let inKeterangan = false;

  for (let i = startIdx; i < lines.length; i++) {
    const raw = lines[i];
    const t = raw.trim();
    if (!t) continue;

    // Stop at store thank-you footer or next store chrome header
    if (/TERIMAKASIH/i.test(t) || /OMI\s+EKSEKUTIF/i.test(t) || /TITAN\s+EKSEKUTIF/i.test(t)) {
      break;
    }

    // Handle --- KETERANGAN --- block (e.g. Yummy Choice Coffee notes)
    if (/^-{2,}\s*KETERANGAN\s*-{2,}$/i.test(t)) {
      inKeterangan = true;
      continue;
    }
    if (inKeterangan) {
      if (/^-{5,}$/.test(t)) {
        inKeterangan = false;
      } else {
        notes.push(t);
      }
      continue;
    }

    summaryLines.push(raw);
  }

  return {
    summaryLines,
    summaryText: summaryLines.join('\n'),
    notes
  };
}

/**
 * Parses a single receipt text block into a structured ReceiptItem
 *
 * @param {string} receiptText - Verbatim receipt text
 * @param {object} shiftContext - Inherited shift metadata (tanggal, station, shift, idKasir, etc.)
 * @returns {object} ReceiptItem object
 */
function parseReceiptBlock(receiptText, shiftContext = {}) {
  const lines = receiptText.split(/\r?\n/).map(l => l.trimEnd());

  // 1. Demarcation Header Regex: : YY-MM-DD/HH:mm:ss Station/ReceiptNo/Shift/CashierId
  const headerRegex = /^[ \t]*:[ \t]*(\d{2}-\d{2}-\d{2})\/(\d{2}:\d{2}:\d{2})[ \t]+([A-Z0-9]+)\/(\d+)\/(\d+)\/([A-Z0-9]+)/;
  let headerInfo = {
    date: shiftContext.tanggal || '',
    time: '',
    station: shiftContext.station || '02',
    receiptNumber: 0,
    shift: shiftContext.shift || 1,
    cashierId: shiftContext.idKasir || ''
  };

  for (const line of lines) {
    const m = line.match(headerRegex);
    if (m) {
      headerInfo = {
        date: m[1],
        time: m[2],
        station: m[3],
        receiptNumber: parseInt(m[4], 10),
        shift: parseInt(m[5], 10),
        cashierId: m[6]
      };
      break;
    }
  }

  // 2. Pulsa Virtual Product Detection
  const isPulsa = /SLIP\s+PULSA/i.test(receiptText);

  // Extract summary area & coffee/modifier notes cleanly
  const { summaryLines, summaryText, notes } = extractSummaryAndNotes(lines);
  const parseTarget = summaryText || receiptText;

  // 3. Totals
  let totalBelanja = 0;
  let finalTotal = 0;

  const totalBelanjaMatch = parseTarget.match(/^[ \t]*TOTAL\s+BELANJA\s*\.*:\s*(-?[\d.]+)/im);
  if (totalBelanjaMatch) {
    totalBelanja = parseRupiahInt(totalBelanjaMatch[1]);
  }

  // Net total line (e.g. TOTAL......................: 25.000)
  const netTotalMatch = parseTarget.match(/^[ \t]*TOTAL(?!\s+BELANJA|\s+STRUK|\s+ITEM|\s+QTY|\s+ACTUAL)\s*\.*:\s*(-?[\d.]+)/im);
  if (netTotalMatch) {
    finalTotal = parseRupiahInt(netTotalMatch[1]);
  } else if (totalBelanjaMatch) {
    finalTotal = totalBelanja;
  } else {
    // Check fallback for any TOTAL : amt
    const anyTotalMatch = receiptText.match(/^[ \t]*TOTAL\s*:\s*(-?[\d.]+)/im);
    if (anyTotalMatch) {
      finalTotal = parseRupiahInt(anyTotalMatch[1]);
      totalBelanja = finalTotal;
    }
  }

  const pulsaAmount = isPulsa ? finalTotal : 0;

  // 4. Discounts (isolated to summary section to prevent collision with item Potongan lines)
  // Item Discounts summary (POTONGAN PRODUK)
  let potProduk = 0;
  const potProdukRegex = /^[ \t]*POTONGAN\s+PRODUK\s*\.*:\s*-?\s*([\d.]+)/gim;
  let ppm;
  while ((ppm = potProdukRegex.exec(parseTarget)) !== null) {
    potProduk += parseRupiahInt(ppm[1]);
  }

  // GWP Promotion Discounts (POT.GWP ...)
  let potGWP = 0;
  const potGwpRegex = /^[ \t]*POT\.GWP[^\r\n:]*:\s*-?\s*([\d.]+)/gim;
  let gwpM;
  while ((gwpM = potGwpRegex.exec(parseTarget)) !== null) {
    potGWP += parseRupiahInt(gwpM[1]);
  }

  // Slip Promotion Discounts (POT.POT ..., POT.DISKON ..., DISC..., DISKON..., POTONGAN non-produk)
  let discTotStruk = 0;
  const discRegex = /^[ \t]*(?:POT\.(?!GWP\b)|DISC\.?|DISKON|DISCOUNT|POTONGAN(?!\s+PRODUK\b))[^\r\n:]*:\s*-?\s*([\d.]+)/gim;
  let dm;
  while ((dm = discRegex.exec(parseTarget)) !== null) {
    discTotStruk += parseRupiahInt(dm[1]);
  }

  // 5. Line items (including multi-stack per-item "Potongan : qty x -unit -total" lines)
  const items = [];
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (i + 1 < lines.length) {
      const nextLine = lines[i + 1];
      const qtyMatch = nextLine.match(/^\s*#\s+([\d.]+)\s+([\d.]+)\s+(-?[\d.]+)\s+(-?[\d.]+)/);
      if (qtyMatch) {
        let plu = '';
        const nameRaw = line.trim();
        let name = nameRaw;
        const pluMatch = nameRaw.match(/^(\d{5,14})\s+(.+)$/);
        if (pluMatch) {
          plu = pluMatch[1];
          name = pluMatch[2].trim();
        }
        name = name.replace(/\s*\*+$/, '').trim();

        let itemDiscountTotal = Math.abs(parseRupiahInt(qtyMatch[3]));
        const itemDiscounts = [];

        // Scan consecutive "Potongan : <qty> x -<unit> -<total>" lines immediately below item
        let j = i + 2;
        while (j < lines.length) {
          const pLine = lines[j];
          const pMatch = pLine.match(/^\s*Potongan\s*:\s*([\d.]+)\s*x\s*(-?[\d.]+)\s+(-?[\d.]+)/i);
          if (!pMatch) break;
          const dQty = parseFloat(pMatch[1]);
          const dUnit = Math.abs(parseRupiahInt(pMatch[2]));
          const dTotal = Math.abs(parseRupiahInt(pMatch[3]));
          itemDiscounts.push({ qty: dQty, unitDiscount: dUnit, totalDiscount: dTotal });
          itemDiscountTotal += dTotal;
          j++;
        }

        items.push({
          plu,
          name,
          qty: parseFloat(qtyMatch[1]),
          unitPrice: parseRupiahInt(qtyMatch[2]),
          discount: itemDiscountTotal,
          itemDiscounts,
          total: parseRupiahInt(qtyMatch[4])
        });

        i = j - 1;
      }
    }
  }

  // 6. Payments Classification (Global /gim matching preserving appearance order)
  const paymentMatches = [];

  // Helper to collect global matches with original string index
  const collectMatches = (source, regex, builder) => {
    regex.lastIndex = 0;
    let m;
    while ((m = regex.exec(source)) !== null) {
      const built = builder(m);
      if (built) {
        paymentMatches.push({ index: m.index, payment: built });
      }
    }
  };

  // Tunai
  collectMatches(parseTarget, /^[ \t]*PEMBAYARAN\s+TUNAI\s*\.*:\s*([\d.]+)/gim, (m) => ({
    type: 'TUNAI',
    rawAmount: parseRupiahInt(m[1])
  }));

  // E-Money / QRIS
  collectMatches(parseTarget, /^[ \t]*PEMBAYARAN\s+E-?MONEY\s*\.*:\s*([\d.]+)/gim, (m) => ({
    type: 'EMONEY_QRIS',
    rawAmount: parseRupiahInt(m[1])
  }));

  // Voucher Toko (PEMBAYARAN VOUCHER or standalone VOUCHER : in summary)
  collectMatches(parseTarget, /^[ \t]*(?:PEMBAYARAN\s+)?VOUCHER(?:\s+BELANJA)?\s*\.*:\s*([\d.]+)/gim, (m) => ({
    type: 'VOUCHER',
    rawAmount: parseRupiahInt(m[1])
  }));

  // Point Belanja
  collectMatches(parseTarget, /^[ \t]*PEMBAYARAN\s+POINT(?:\s+BELANJA)?\s*\.*:\s*([\d.]+)/gim, (m) => ({
    type: 'POINT_BELANJA',
    rawAmount: parseRupiahInt(m[1])
  }));

  // Credit Card (supports full 16-digit, 12-digit, and short manual inputs like CC.123)
  collectMatches(parseTarget, /^[ \t]*CC\.\s*([A-Za-z0-9\-\*]+)\s*:\s*([\d.]+)/gim, (m) => {
    const cardNo = m[1].trim();
    const digitCount = cardNo.replace(/[^0-9*]/g, '').length;
    const isShortCard = digitCount < 12;
    return {
      type: 'CREDIT_CARD',
      rawAmount: parseRupiahInt(m[2]),
      cardNumber: cardNo,
      isShortCard,
      details: {
        cardNumber: cardNo,
        cardNo,
        maskedCardNumber: cardNo,
        isShortCard
      }
    };
  });

  // Debit Card
  collectMatches(parseTarget, /^[ \t]*DC\.\s*([A-Za-z0-9\-\*]+)\s*:\s*([\d.]+)/gim, (m) => {
    const cardNo = m[1].trim();
    const digitCount = cardNo.replace(/[^0-9*]/g, '').length;
    const isShortCard = digitCount < 12;
    return {
      type: 'DEBIT_CARD',
      rawAmount: parseRupiahInt(m[2]),
      cardNumber: cardNo,
      isShortCard,
      details: {
        cardNumber: cardNo,
        cardNo,
        maskedCardNumber: cardNo,
        isShortCard
      }
    };
  });

  // Member Credit (PEMBAYARAN KREDIT) — details appear below TERIMAKASIH in full receiptText
  const memNoMatch = receiptText.match(/^[ \t]*No\.Anggota\s*:\s*(.+)/im);
  const memNameMatch = receiptText.match(/^[ \t]*Nama Anggota\s*:\s*(.+)/im);
  const contactMatch = receiptText.match(/^[ \t]*Contact\s*:\s*(.+)/im);
  const pemakaianMatch = receiptText.match(/^[ \t]*Pemakaian\s*:\s*([\d.]+)/im);
  const sisaMatch = receiptText.match(/^[ \t]*Sisa K\.Anggota\s*:\s*([\d.]+)/im);
  const memberName = memNameMatch ? memNameMatch[1].trim() : '';

  collectMatches(parseTarget, /^[ \t]*PEMBAYARAN\s+KREDIT\s*\.*:\s*([\d.]+)/gim, (m) => ({
    type: 'KREDIT',
    rawAmount: parseRupiahInt(m[1]),
    details: {
      noAnggota: memNoMatch ? memNoMatch[1].trim() : '',
      memberNo: memNoMatch ? memNoMatch[1].trim() : '',
      namaAnggota: memberName,
      memberName,
      contact: contactMatch ? contactMatch[1].trim() : '',
      pemakaian: pemakaianMatch ? parseRupiahInt(pemakaianMatch[1]) : 0,
      sisaLimit: sisaMatch ? parseRupiahInt(sisaMatch[1]) : 0,
      memberInfo: { name: memberName }
    }
  }));

  paymentMatches.sort((a, b) => a.index - b.index);
  const payments = paymentMatches.map(pm => pm.payment);

  // 7. Extract Change (KEMBALI) and compute precise allocatedAmount
  const kembaliMatch = parseTarget.match(/^[ \t]*KEMBALI\s*\.*:\s*([\d.]+)/im);
  const kembali = kembaliMatch ? parseRupiahInt(kembaliMatch[1]) : 0;

  const isSplitPayment = payments.length > 1;
  if (payments.length === 1) {
    // Single payment rule: allocate net total (finalTotal) so cash change never inflates net sales
    payments[0].allocatedAmount = finalTotal;
  } else if (payments.length > 1) {
    // Multi-payment rule: allocate exact line amounts, then deduct KEMBALI from TUNAI component
    for (const p of payments) {
      p.allocatedAmount = p.rawAmount;
    }
    let remainingChange = kembali;
    if (remainingChange > 0) {
      for (let i = payments.length - 1; i >= 0 && remainingChange > 0; i--) {
        if (payments[i].type === 'TUNAI') {
          const deduct = Math.min(payments[i].allocatedAmount, remainingChange);
          payments[i].allocatedAmount -= deduct;
          remainingChange -= deduct;
        }
      }
      // Fallback if change somehow remains without a TUNAI line
      if (remainingChange > 0) {
        for (let i = payments.length - 1; i >= 0 && remainingChange > 0; i--) {
          const deduct = Math.min(payments[i].allocatedAmount, remainingChange);
          payments[i].allocatedAmount -= deduct;
          remainingChange -= deduct;
        }
      }
    }
  }

  // 8. Per-Receipt Mathematical Integrity Audit
  const recognizedSummaryLineRe = /^(?:Item\/Qty\b|TOTAL\s+BELANJA\b|TOTAL\b|POTONGAN\s+PRODUK\b|POT\.|DISC\.?|DISKON|DISCOUNT|POTONGAN\b|PEMBAYARAN\s+(?:TUNAI|E-?MONEY|VOUCHER|POINT|KREDIT)|VOUCHER(?:\s+BELANJA)?\s*\.*:|CC\.|DC\.|KEMBALI\b|No\.Anggota|Nama Anggota|Contact|Pemakaian|Sisa K\.Anggota|Biaya Adm|Cash\/Kredit|Kredit Anggota|-{5,}|={5,})/i;
  const unknownSummaryLines = [];
  for (const sl of summaryLines) {
    const t = sl.trim();
    if (!t) continue;
    if (!recognizedSummaryLineRe.test(t)) {
      unknownSummaryLines.push(t);
    }
  }

  const expectedNet = totalBelanja - potProduk - potGWP - discTotStruk;
  const discountMathValid = totalBelanja === 0 ? true : expectedNet === finalTotal;
  const sumAllocated = payments.reduce((sum, p) => sum + (p.allocatedAmount || 0), 0);
  const paymentMathValid = (sumAllocated === finalTotal) && (finalTotal === 0 || payments.length > 0);

  const warnings = [];
  if (!discountMathValid) {
    warnings.push(`Selisih diskon: Belanja (${totalBelanja}) - Diskon (${potProduk + potGWP + discTotStruk}) != Total (${finalTotal})`);
  }
  if (!paymentMathValid) {
    warnings.push(`Selisih pembayaran: Alokasi (${sumAllocated}) != Total (${finalTotal})`);
  }
  if (unknownSummaryLines.length > 0) {
    warnings.push(`Baris ringkasan belum dikenali: ${unknownSummaryLines.join(' | ')}`);
  }

  const audit = {
    status: warnings.length === 0 ? 'OK' : 'WARNING',
    discountMathValid,
    paymentMathValid,
    unknownSummaryLines,
    warnings
  };

  return {
    ...headerInfo,
    items,
    notes,
    totalBelanja,
    potProduk,
    potGWP,
    discTotStruk,
    finalTotal,
    kembali,
    isPulsa,
    pulsaAmount,
    isSplitPayment,
    payments,
    audit,
    rawLines: lines
  };
}

/**
 * Extracts all official accounting fields from a SLIP PENJUALAN block.
 * Fields absent from the text return null so auto-audit compares only printed lines.
 *
 * @param {string} closingSection
 * @returns {object}
 */
function parseClosingSlip(closingSection) {
  const grabNum = (re) => {
    const m = closingSection.match(re);
    return m ? parseRupiahInt(m[1]) : null;
  };
  const tglClosingMatch = closingSection.match(/^Tgl Closing\s*:\s*(.+)/m);

  return {
    tglClosing: tglClosingMatch ? tglClosingMatch[1].trim() : '',
    penjBersih: grabNum(/^-\s*Penj\.\s*Bersih\s+(-?[\d.]+)/m),
    penjPulsa: grabNum(/^-\s*Penj\.\s*Pulsa\s+(-?[\d.]+)/m),
    dietPlastik: grabNum(/^-\s*Diet Kantong Plastik\s+(-?[\d.]+)/m),
    trxPaymentPoint: grabNum(/^-\s*Transaksi Payment Point\s+(-?[\d.]+)/m),
    voucher: grabNum(/^-\s*Voucher\s+(-?[\d.]+)/m),
    pointBelanja: grabNum(/^-\s*Point Belanja\s+(-?[\d.]+)/m),
    potProduk: grabNum(/^-\s*Pot\.Produk\s+(-?[\d.]+)/m),
    potGWP: grabNum(/^-\s*Pot\.GWP\s+(-?[\d.]+)/m),
    discTotStruk: grabNum(/^-\s*Disc\.Tot\.Struk\s+(-?[\d.]+)/m),
    kasAktual: grabNum(/^-\s*Kas Aktual\s+(-?[\d.]+)/m),
    tunai: grabNum(/^-\s*Tunai\s+(-?[\d.]+)/m),
    kredit: grabNum(/^-\s*Kredit\s+(-?[\d.]+)/m),
    debitCard: grabNum(/^-\s*Debit Card\s+(-?[\d.]+)/m),
    ambilTunai: grabNum(/^-\s*Ambil Tunai\s+(-?[\d.]+)/m),
    creditCard: grabNum(/^-\s*Credit Card\s+(-?[\d.]+)/m),
    ambilDrawer: grabNum(/^-\s*Ambil Drawer\s+(-?[\d.]+)/m),
    payOut: grabNum(/^-\s*Pay Out\s+(-?[\d.]+)/m),
    eMoney: grabNum(/^-\s*E-Money\s+(-?[\d.]+)/m),
    variance: grabNum(/^VARIANCE\s+(-?[\d.]+)/m),
    totalStruk: grabNum(/^TOTAL STRUK\s+(\d+)/m),
    totStrukBatal: grabNum(/^TOT\.\s*STRUK BATAL\s+(\d+)/m),
    totStrukKredit: grabNum(/^TOT\.\s*STRUK KREDIT\s+(\d+)/m)
  };
}

/**
 * Parses a shift text block into a structured ShiftRawData object
 *
 * @param {string} shiftText - Raw shift text
 * @param {string} stationFallback - Default station code (defaults to '02')
 * @returns {object} ShiftRawData object
 */
function parseShiftBlock(shiftText, stationFallback = '02') {
  // Extract shift initialization metadata
  const stationMatch = shiftText.match(/^Station\s*:\s*(\d+)\s+Tanggal\s*:\s*([\d/-]+)/m);
  const shiftMatch = shiftText.match(/^Shift\s*:\s*(\d+)\s+Jam\s*:\s*([\d:]+)/m);
  const cashierIdMatch = shiftText.match(/^ID Kasir\s*:\s*(.+)/m);
  const cashierNameMatch = shiftText.match(/^Nama Kasir\s*:\s*(.+)/m);
  const cashAwalMatch = shiftText.match(/^Cash Awal\s*:\s*Rp\.\s*([\d.]+)/m);

  const station = stationMatch ? stationMatch[1].trim() : stationFallback;
  const tanggal = stationMatch ? stationMatch[2].trim() : '';
  let dateKey = '';
  if (tanggal) {
    const parts = tanggal.split(/[-/]/);
    if (parts.length === 3) {
      if (parts[0].length === 4) {
        dateKey = parts[0] + parts[1].padStart(2, '0') + parts[2].padStart(2, '0');
      } else {
        dateKey = parts[2] + parts[1].padStart(2, '0') + parts[0].padStart(2, '0');
      }
    }
  }

  const shiftNo = shiftMatch ? parseInt(shiftMatch[1], 10) : 1;
  const jamBuka = shiftMatch ? shiftMatch[2].trim() : '';
  const idKasir = cashierIdMatch ? cashierIdMatch[1].trim() : '';
  const namaKasir = cashierNameMatch ? cashierNameMatch[1].trim() : '';
  const cashAwal = cashAwalMatch ? parseRupiahInt(cashAwalMatch[1]) : 0;

  // Lifecycle status detection: SLIP PENJUALAN check
  const slipMatch = shiftText.match(/^={10,14}\s*SLIP PENJUALAN\s*={12,16}/m);
  let isClosed = false;
  let trxSection = shiftText;
  let closingSlip = null;

  if (slipMatch) {
    isClosed = true;
    trxSection = shiftText.substring(0, slipMatch.index);
    const closingSection = shiftText.substring(slipMatch.index);
    closingSlip = parseClosingSlip(closingSection);
  }

  // Tokenize receipts within transaction section
  const headerRegex = /^[ \t]*:[ \t]*(\d{2}-\d{2}-\d{2})\/(\d{2}:\d{2}:\d{2})[ \t]+([A-Z0-9]+)\/(\d+)\/(\d+)\/([A-Z0-9]+)/gm;
  const headerIndices = [];
  let hMatch;
  while ((hMatch = headerRegex.exec(trxSection)) !== null) {
    headerIndices.push({ index: hMatch.index });
  }

  const shiftContext = { station, tanggal, shift: shiftNo, idKasir, namaKasir };
  const receipts = [];

  if (headerIndices.length > 0) {
    for (let i = 0; i < headerIndices.length; i++) {
      const start = headerIndices[i].index;
      const end = (i + 1 < headerIndices.length) ? headerIndices[i + 1].index : trxSection.length;
      const receiptRawText = trxSection.substring(start, end);
      const receipt = parseReceiptBlock(receiptRawText, shiftContext);
      receipt.receiptIndex = i + 1;
      receipts.push(receipt);
    }
  } else {
    // If no explicit : YY-MM-DD header found, check if trxSection contains transaction lines (e.g. synthetic test snippets)
    if (/TOTAL|PEMBAYARAN|SLIP\s+PULSA/i.test(trxSection)) {
      // Check if it's not just an empty initialization block
      const linesWithoutInit = trxSection
        .replace(/={10,14}\s*INISIALISASI\s*={12,16}[\s\S]*?={10,14}\s*INISIALISASI\s*={12,16}/g, '')
        .trim();
      if (linesWithoutInit.length > 0 && /TOTAL|PEMBAYARAN|SLIP\s+PULSA/i.test(linesWithoutInit)) {
        const singleReceipt = parseReceiptBlock(linesWithoutInit, shiftContext);
        singleReceipt.receiptIndex = 1;
        receipts.push(singleReceipt);
      }
    }
  }

  return {
    station,
    tanggal,
    dateKey,
    shift: shiftNo,
    jamBuka,
    idKasir,
    namaKasir,
    cashAwal,
    isClosed,
    closingSlip,
    receipts
  };
}

/**
 * Main parser entry point: parses raw POS log file, string, or Buffer into ShiftRawData[]
 *
 * @param {string|Buffer} input - File path, raw string content, or Buffer
 * @param {string} [fileName=''] - Optional filename for context
 * @returns {Array<object>} Array of ShiftRawData objects
 */
function parsePOSLogContent(input, fileName = '') {
  let content = '';

  if (Buffer.isBuffer(input)) {
    content = input.toString('latin1');
  } else if (typeof input === 'string') {
    // Check if input is a filesystem path
    if (!input.includes('\n') && !input.includes('\r') && fs.existsSync(input)) {
      try {
        const stat = fs.statSync(input);
        if (stat.isFile()) {
          if (stat.size === 0) return [];
          content = fs.readFileSync(input, 'latin1');
        } else {
          content = input;
        }
      } catch (err) {
        content = input;
      }
    } else {
      content = input;
    }
  } else {
    return [];
  }

  if (!content || !content.trim()) return [];

  // Sanitize binary ESC/POS sequences
  const cleaned = cleanEscPos(content);

  // Demarcate shifts using lookahead regex anchoring on Station line
  const shiftRegex = /(?=^={10,14}\s*INISIALISASI\s*={12,16}\r?\n\s*Station\s*:)/gm;
  const shiftChunks = cleaned.split(shiftRegex).filter(chunk => {
    return chunk.trim().length > 0 && /={10,14}\s*INISIALISASI\s*={12,16}/.test(chunk);
  });

  if (shiftChunks.length === 0) {
    // Fallback: single shift block without lookahead boundary
    if (/={10,14}\s*INISIALISASI\s*={12,16}/.test(cleaned)) {
      return [parseShiftBlock(cleaned)];
    }
    return [];
  }

  return shiftChunks.map(chunk => parseShiftBlock(chunk));
}

module.exports = {
  // Helpers
  parseRupiahInt,

  // ESC/POS Sanitizers
  cleanEscPos,
  sanitizeEscPos: cleanEscPos,
  sanitize: cleanEscPos,
  stripEscPos: cleanEscPos,

  // Log Parsers
  parsePOSLogContent,
  parsePOSLog: parsePOSLogContent,
  parseLog: parsePOSLogContent,
  parse: parsePOSLogContent,

  // Shift & Metadata Parsers
  parseShiftBlock,
  parseClosingSlip,
  parseShiftMetadata: (text) => {
    const res = parsePOSLogContent(text);
    return Array.isArray(res) ? (res[0] || {}) : res;
  },

  // Receipt Parsers
  parseReceiptBlock,
  parseReceipt: parseReceiptBlock
};
