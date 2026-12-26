# Aplikasi Struk OMI (`aplikasi-struk-omi`)

[![Release Terbaru](https://img.shields.io/github/v/release/yasl76/aplikasi-struk-omi?label=Rilis%20Terbaru&color=2563eb)](https://github.com/yasl76/aplikasi-struk-omi/releases/latest)
[![CI QA Suite](https://github.com/yasl76/aplikasi-struk-omi/actions/workflows/ci.yml/badge.svg)](https://github.com/yasl76/aplikasi-struk-omi/actions/workflows/ci.yml)
![QA Tests](https://img.shields.io/badge/QA%20Tests-96%2F96%20Passed-16a34a)
![Mode](https://img.shields.io/badge/Mode-100%25%20Offline%20%26%20Read--Only-0f766e)
![Platform](https://img.shields.io/badge/Platform-Windows%20x64%20Portable-475569)

**OMI POS Log Analyzer & Shift Reconciliation** adalah aplikasi desktop Windows (**100% Offline & Strict Read-Only**) berbasis Electron untuk membaca, menganalisis, memverifikasi, memantau performa target harian/bulanan (SPD), dan merekap file log struk mesin kasir OMI (`XX-YYYYMMDD*.TXT`) secara otomatis hingga selisih **Rp 0**.

---

## Unduh Cepat (Untuk Komputer Toko)

> **Tidak perlu instal Node.js atau Git di komputer kasir/toko.**
> 1. Buka halaman rilis terbaru: **[Download `OMI-POS-Log-Analyzer-Portable` (Latest Release)](https://github.com/yasl76/aplikasi-struk-omi/releases/latest)**
> 2. Unduh file `.exe` di bagian **Assets**, lalu simpan di folder tersendiri (mis. `D:\OMI-POS-Analyzer\`, terpisah dari folder log `.TXT` kasir).
> 3. Klik dua kali file `.exe` (jika muncul Windows SmartScreen, pilih **More info** → **Run anyway**), lalu klik **`Ganti`** di pojok kanan atas untuk memilih folder log kasir OMI.

---

## Peta Dokumentasi

Pilih dokumen sesuai kebutuhan Anda:

| Untuk Siapa? | Dokumen | Isi Utama |
| :--- | :--- | :--- |
| **Kasir / Kepala Toko** | [Panduan Pengguna (`docs/PANDUAN_PENGGUNA.md`)](docs/PANDUAN_PENGGUNA.md) | Cara pakai aplikasi sehari-hari: pasang `.exe`, atur Target Harian `Rp 4.725.000`, cek SPD, rekap TITAN, ekspor Excel & isi manual kolom `LPP`. |
| **Ingin Belajar GitHub** | [Panduan Belajar GitHub (`docs/BELAJAR_GITHUB.md`)](docs/BELAJAR_GITHUB.md) | Penjelasan detail Git & GitHub dari dasar (Branch, Commit, PR, Release, `.gitignore`, CI) memakai proyek ini sebagai contoh nyata. |
| **Developer (Teknis)** | [Arsitektur Sistem (`ARCHITECTURE.md`)](ARCHITECTURE.md) | Desain teknis parser ESC/POS, rekonsiliasi, IPC sandbox, incremental cache v3, security guard, dan evolusi v1.0.0 → v1.2.0. |
| **Pengelola Rilis** | [Panduan Maintenance (`MAINTENANCE.md`)](MAINTENANCE.md) | Strategi branch Gitflow (`main` & `develop`), SOP update format struk OMI baru, serta langkah rilis versi `.exe` baru. |
| **Cek Riwayat Versi** | [Catatan Perubahan (`CHANGELOG.md`)](CHANGELOG.md) | Daftar lengkap fitur baru dan perbaikan bug per versi (`v1.0.0`, `v1.1.0`, `v1.2.0`). |

---

## Daftar Isi

- [Fitur Utama](#fitur-utama)
- [Struktur Direktori](#struktur-direktori)
- [Panduan Pengembangan Lokal](#panduan-pengembangan-lokal)
- [Privasi & Keamanan Data Toko](#privasi--keamanan-data-toko)

---

## Fitur Utama

### 1. Dashboard Harian, Rekonsiliasi Shift & Reach Target
- **Dukungan Multi-Shift Dinamis (1..N Shift/Hari):** Mendukung 1, 2, 3, atau lebih shift dalam satu hari beserta tab **Grand Total Harian**.
- **Pemisahan Akurat Seluruh Kanal Pembayaran:**
  - Tunai Bersih (*Net Cash*, otomatis memotong `KEMBALI` termasuk pada *split payment*).
  - E-Money & QRIS.
  - Kartu EDC (`Credit Card` & `Debit Card`) lengkap dengan deteksi nomor kartu pendek (`<12 digit`).
  - Kredit Anggota / Karyawan (No. Anggota, Nama, Sisa Limit).
  - **Voucher Toko & Point Belanja** dipisahkan sebagai pos **Non-Kas** dari *Total Uang Masuk Riil*, namun tetap dihitung sesuai rumus resmi `Penjualan Bersih POS (Div 1–4)` pada `SLIP PENJUALAN` OMI.
- **Auto-Audit Cross-Check vs `SLIP PENJUALAN` Resmi:** Membandingkan seluruh pos hitung ulang aplikasi terhadap slip penutupan resmi mesin kasir OMI (`VERIFIED` / `LIVE_OK` / `DISCREPANCY`).
- **Reach Target Harian (Default `Rp 4.725.000`):** Menampilkan progress bar capaian penjualan bersih harian, selisih surplus (`+Rp`) atau kekurangan (`-Rp`), persentase capaian, serta kontribusi shift aktif — target dapat disesuaikan kapan saja dan tersimpan persisten di `config.json`.
- **Simulator Laci Kas & Kalkulator Pecahan Rupiah:** Menghitung fisik uang dari pecahan Rp 100.000 hingga Rp 100 dengan penyimpanan lokal (`sim_state.json`).
- **Pencarian Instan, Filter & Tab Audit Shift:** Filter `Semua`, `Tunai`, `QRIS/E-Money`, `Kartu EDC`, `Kredit`, `Voucher`, `Ada Diskon`, `Split`, pencarian lintas nomor struk/barang/anggota/kartu, serta inspeksi struk asli lengkap dengan **Ringkasan Alokasi Pembayaran**.

### 2. Rekap Periode, Performa SPD & Ekspor Laporan Sales Bulanan OMI
- **Panel Performa SPD & Reach Target:** Menghitung rata-rata penjualan per hari aktif (*Sales Per Day* / SPD) dibanding target harian (`+/- Rp`), rasio hari tembus target, *pace* periode, serta **Target Bulanan dinamis (`Target Harian × Total Hari Bulan`: 28/29/30/31 hari)** lengkap dengan sub-tab **Performa SPD Bulanan** dan estimasi SPD sisa hari.
- **Validasi Rentang Tanggal Real-Time:** Peringatan otomatis bila tanggal terbalik (`Mulai > Sampai`) beserta tombol 1-klik **Tukar Tanggal** dan **Tampilkan Semua Riwayat**.
- **Grafik Tren Penjualan SVG 100% Offline:** Granularitas **Harian · Mingguan · Bulanan · Tahunan**, garis acuan **Target Harian** putus-putus pada tampilan harian, perbandingan kanal pembayaran, dan hover tooltip pertumbuhan + selisih target.
- **Pop-up Preview & Ekspor Excel Format Laporan Sales Bulanan OMI:**
  - **Sheet Bulanan Dinamis (`MEI-26`, `JUN-26`, `JUL-26`, dst.):** 1 sheet per bulan kalender penuh dikelompokkan per minggu **Senin–Minggu** dengan kolom `LPP` kosong (siap diisi manual kasir), `SHIFT 1` & `SHIFT 2` (`CASH | QRIS | DEBIT | KREDIT=CC`, Shift 3+ otomatis digabung ke Shift 2), blok `PERFORMA TARGET & SPD`, palet warna lembut nyaman dibaca/dicetak, serta rumus live `SUM` dan `AVERAGE (SPD)` berbasis hari aktif bebas error.
  - **3 Sheet Pendukung:** `Rincian Per Shift` (+ `% Target Harian`), `Ringkasan & Performa SPD` (Mingguan Senin–Minggu, Bulanan & Tahunan), dan `Audit Kredit & Kartu EDC` (Kredit Anggota, Kartu EDC & Voucher Toko).

### 3. Rekap Barang Keluar TITAN (`PLU 74*`)
- **Head Bar ke-3 Khusus Barang TITAN:** Mendeteksi otomatis item `PLU 74*` (serta fallback `TITAN`/`TTN`), 7 preset periode, grafik tren 6 granularitas (Omzet Bersih / Qty), *drill-down* struk asli per SKU, serta preview & ekspor Excel **TITAN 3-Sheet** berwarna.

### 4. Keamanan & Skala Komputer Toko (500–1.000+ File Log)
- **Strict Read-Only:** Tidak pernah menulis, memindahkan, atau menghapus file `.TXT` di folder kasir.
- **100% Offline Network Guard:** Seluruh koneksi internet diblokir pada level Electron `webRequest`.
- **Security Guard:** Memblokir folder sistem Windows dan file non-struk (`.exe`, `.pdf`, `.bat`, file tanpa header `INISIALISASI`) dengan deduplikasi audit log.
- **Incremental History Cache (`pos_history_cache.json` v3):** File lama tidak di-parse ulang selama `fileSize` dan `mtimeMs` tidak berubah; dilengkapi penanganan `try/catch` per file untuk ketahanan terhadap file aktif (`EBUSY`).

---

## Struktur Direktori

```text
aplikasi-struk-omi/
├── .github/
│   ├── ISSUE_TEMPLATE/
│   │   ├── bug_report.md         # Template laporan bug (Bahasa Indonesia)
│   │   └── feature_request.md    # Template usulan fitur baru
│   ├── PULL_REQUEST_TEMPLATE.md  # Checklist wajib sebelum merge Pull Request
│   └── workflows/
│       └── ci.yml                # GitHub Actions CI: build CSS & 96 QA tests (Windows)
├── docs/
│   ├── PANDUAN_PENGGUNA.md       # Panduan praktis untuk kasir & kepala toko
│   └── BELAJAR_GITHUB.md         # Panduan belajar Git & GitHub berbasis proyek ini
├── src/
│   ├── core/
│   │   ├── parser.js             # Parser log POS OMI, split payment, voucher, diskon, closing slip
│   │   ├── reconciler.js         # Mesin rekonsiliasi shift/harian & Auto-Audit Slip POS
│   │   ├── targetTracker.js      # Kalender Senin-Minggu, model bulanan OMI & kalkulator Target/SPD
│   │   ├── titanTracker.js       # Deteksi & agregasi barang keluar TITAN/TTN (PLU 74*)
│   │   ├── excelExporter.js      # Generator Excel Laporan Sales Bulanan OMI & TITAN 3-sheet
│   │   ├── cache.js              # Incremental history cache v3, config & simulation state
│   │   ├── securityGuard.js      # Validasi nama file, header, path traversal & audit blokir
│   │   └── watcher.js            # Pemantau pasif folder log (fs.watch + 300ms debounce)
│   └── ui/
│       ├── index.html            # Struktur halaman Dashboard, Rekap Periode, TITAN & Modal
│       ├── input.css             # Sistem tema Modern Clean Light & Refined Dark + Tailwind
│       ├── style.css             # CSS hasil kompilasi lokal (100% offline)
│       └── app.js                # Kontroler UI, grafik SVG offline, validasi & preview Excel
├── main.js                       # Electron main process, IPC, incremental cache & offline guard
├── preload.js                    # ContextBridge IPC renderer <-> main (window.posAPI)
├── package.json                  # Konfigurasi proyek, script & electron-builder portable
├── tailwind.config.js            # Konfigurasi Tailwind CSS lokal
├── test-qa.js                    # Suite 96 pengujian otomatis (Tier 1 s/d Tier 8)
├── ARCHITECTURE.md               # Dokumen arsitektur teknis sistem
├── MAINTENANCE.md                # Panduan perawatan, branching Git & rilis versi baru
├── CHANGELOG.md                  # Catatan perubahan setiap rilis
└── test/fixtures/                # Fixture pengujian otomatis (tanpa data toko asli)
```

---

## Panduan Pengembangan Lokal

### Prasyarat
- Node.js v20+ dan npm
- Windows 10/11 (untuk build `.exe` portable)

### Perintah Penting
```powershell
# 1. Pasang dependensi
npm install

# 2. Kompilasi Tailwind CSS (jalankan setiap mengubah input.css / index.html / app.js)
npm run build:css

# 3. Jalankan aplikasi dalam mode development
npm start

# 4. Jalankan seluruh pengujian otomatis (96 QA tests termasuk benchmark 500 file & Tier 8 SPD)
npm test

# 5. Bangun aplikasi Windows Portable (.exe) ke folder dist/
npm run dist
```

---

## Privasi & Keamanan Data Toko

- Seluruh file log struk `.TXT`, file ekspor `.xlsx`, cache lokal (`config.json`, `pos_history_cache.json`, `sim_state.json`), dan hasil build `dist/*.exe` dikecualikan melalui [`.gitignore`](.gitignore).
- Repository ini aman bersifat **Public** karena tidak mengandung data transaksi, nomor kartu, maupun identitas kasir/pelanggan.
- Untuk SOP pelaporan bug, branching Git, dan rilis versi baru, lihat [MAINTENANCE.md](MAINTENANCE.md) atau pelajari alurnya dari awal di [docs/BELAJAR_GITHUB.md](docs/BELAJAR_GITHUB.md).
