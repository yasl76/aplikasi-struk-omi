# Catatan Perubahan (Changelog) — Aplikasi Struk OMI

Seluruh perubahan penting pada **OMI POS Log Analyzer & Shift Reconciliation** dicatat di dokumen ini.

---

## [1.0.0] - 2026-12-17

### Fitur Baru
- **Mesin Parser & Rekonsiliasi POS OMI Akurat:**
  - Mendukung seluruh kanal pembayaran: `Tunai`, `E-Money/QRIS`, `Credit Card (CC)`, `Debit Card (DC)`, `Kredit Anggota`, `Voucher Toko`, dan `Point Belanja`.
  - Alokasi *split payment* berbasis `KEMBALI` dan global `/gim` matching untuk beberapa baris metode pembayaran yang sama dalam satu struk.
  - Penanganan diskon besar (`>= Rp 25.000`), baris `Potongan :` bertumpuk per barang, `POT.GWP`, variasi diskon struk, pecahan Rp 25, serta isolasi catatan `--- KETERANGAN ---`.
  - **Auto-Audit Cross-Check** otomatis terhadap `SLIP PENJUALAN` resmi mesin kasir OMI (`VERIFIED`, `LIVE_OK`, `DISCREPANCY`).
  - Dukungan dinamis **1..N Shift per hari** (termasuk hari dengan 3 shift atau lebih) dan agregasi **Grand Total Harian**.
  - Deteksi nomor kartu EDC pendek (`<12 digit`, mendukung format *masked* `4000-****-****-0001`).
- **Antarmuka Modern Clean Light & Refined Dark:**
  - Desain profesional bersih tanpa efek berlebih, lengkap dengan tombol ganti tema Light/Dark persisten.
  - KPI 6-kolom terpadu dengan pos `Voucher Toko (Non-Kas)` tersendiri.
  - Pencarian instan, filter kategori (`Voucher`, `Ada Diskon`, `Split`, dll.), tab **Audit Shift (Voucher · EDC · Kredit)**, dan **Ringkasan Alokasi Pembayaran** pada modal inspeksi struk.
  - Simulator Laci Kas & Kalkulator Pecahan Rupiah (Rp 100.000 s/d Rp 100) dengan penyimpanan lokal.
- **Rekap Periode, Grafik Tren & Preview Excel 4-Sheet:**
  - Validasi rentang tanggal real-time (peringatan tanggal terbalik + tombol 1-klik **Tukar Tanggal** & **Tampilkan Semua Riwayat**).
  - **Grafik Tren Penjualan SVG 100% Offline** dengan granularitas `Harian`, `Mingguan`, `Bulanan`, dan `Tahunan`, perbandingan kanal, dan hover tooltip pertumbuhan.
  - **Pop-up Preview Laporan Rekap Excel 4-Sheet** sebelum menyimpan ke disk.
  - Ekspor Excel 4-sheet berwarna (`xlsx-js-style`) dengan kop laporan navy, zebra striping, badge audit, tabel Tahunan, dan bagian Audit Voucher Toko + sorotan kartu EDC pendek.
- **Keamanan & Kesiapan Skala Komputer Toko (500–1.000+ File Log):**
  - *Strict Read-Only*, pemblokiran internet 100% offline, dan `Security Guard` dengan deduplikasi audit log.
  - **Incremental History Cache (`pos_history_cache.json`)**, memoization hasil scan folder, dan resiliensi `try/catch` per-file.
- **Pengujian & Packaging:**
  - **81/81 Automated QA Tests PASS** (Tier 1–6 termasuk simulasi 500 file log harian) dan **46/46 shift** terverifikasi Rp 0 selisih.
  - Kemasan portable Windows `OMI-POS-Log-Analyzer-Portable-1.0.0.exe`.
