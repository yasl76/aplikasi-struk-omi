# Aplikasi Struk OMI (`aplikasi-struk-omi`)

**OMI POS Log Analyzer & Shift Reconciliation** adalah aplikasi desktop Windows (**100% Offline & Strict Read-Only**) berbasis Electron untuk membaca, menganalisis, memverifikasi, dan merekap file log struk mesin kasir OMI (`XX-YYYYMMDD*.TXT`) secara otomatis dan akurat hingga selisih **Rp 0**.

---

## Fitur Utama

### 1. Dashboard Harian & Rekonsiliasi Shift
- **Dukungan Multi-Shift Dinamis (1..N Shift/Hari):** Mendukung 1, 2, 3, atau lebih shift dalam satu hari beserta tab **Grand Total Harian**.
- **Pemisahan Akurat Seluruh Kanal Pembayaran:**
  - Tunai Bersih (*Net Cash*, otomatis memotong `KEMBALI` termasuk pada *split payment*).
  - E-Money & QRIS.
  - Kartu EDC (`Credit Card` & `Debit Card`) lengkap dengan deteksi nomor kartu pendek (`<12 digit`).
  - Kredit Anggota / Karyawan (No. Anggota, Nama, Sisa Limit).
  - **Voucher Toko & Point Belanja** dipisahkan sebagai pos **Non-Kas** dari *Total Uang Masuk Riil*, namun tetap dihitung sesuai rumus resmi `Penjualan Bersih POS (Div 1–4)` pada `SLIP PENJUALAN` OMI.
- **Auto-Audit Cross-Check vs `SLIP PENJUALAN` Resmi:** Membandingkan seluruh pos hitung ulang aplikasi terhadap slip penutupan resmi mesin kasir OMI (`VERIFIED` / `LIVE_OK` / `DISCREPANCY`).
- **Diskon Besar & Multi-Stack Item:** Mendukung potongan produk besar, baris `Potongan :` bertumpuk per barang, `POT.GWP`, dan `Disc.Tot.Struk`, serta isolasi catatan struk (`--- KETERANGAN ---`).
- **Simulator Laci Kas & Kalkulator Pecahan Rupiah:** Menghitung fisik uang dari pecahan Rp 100.000 hingga Rp 100 dengan persistensi lokal (`sim_state.json`).
- **Reach Target Harian (Default Rp 4.725.000):** Menampilkan progress bar capaian penjualan bersih harian, selisih surplus (`+Rp`) atau kekurangan (`-Rp`), persentase capaian, serta kontribusi shift aktif — target dapat disesuaikan kapan saja dan tersimpan di `config.json`.
- **Pencarian Instan, Filter & Tab Audit Shift:** Filter `Semua`, `Tunai`, `QRIS/E-Money`, `Kartu EDC`, `Kredit`, `Voucher`, `Ada Diskon`, `Split`, pencarian lintas nomor struk/nama barang/anggota/kartu, serta inspeksi struk asli lengkap dengan **Ringkasan Alokasi Pembayaran**.

### 2. Rekap Periode, Performa SPD & Ekspor Laporan Sales Bulanan OMI
- **Panel Performa SPD & Reach Target:** Menghitung rata-rata penjualan per hari aktif (*Sales Per Day* / SPD) dibanding target harian (`+/- Rp`), rasio hari tembus target, *pace* periode, serta **Target Bulanan dinamis (`Target Harian × Total Hari Bulan`: 28/29/30/31 hari)** lengkap dengan sub-tab **Performa SPD Bulanan** dan estimasi SPD sisa hari.
- **Validasi Rentang Tanggal Real-Time:** Memunculkan peringatan bila tanggal terbalik (`Mulai > Sampai`) lengkap dengan tombol 1-klik **Tukar Tanggal** dan **Tampilkan Semua Riwayat**.
- **Grafik Tren Penjualan SVG 100% Offline:** Mendukung granularitas **Harian · Mingguan · Bulanan · Tahunan**, garis acuan **Target Harian** putus-putus pada tampilan harian, perbandingan kanal pembayaran, auto-granularitas cerdas untuk ratusan hari, serta hover crosshair & tooltip pertumbuhan + selisih target.
- **Pop-up Preview & Ekspor Excel Format Laporan Sales Bulanan OMI:**
  - **Sheet Bulanan Dinamis (`MEI-26`, `JUN-26`, `JUL-26`, dst.):** 1 sheet per bulan kalender penuh dikelompokkan per minggu **Senin–Minggu** dengan kolom `LPP` kosong (siap diisi manual kasir), `SHIFT 1` & `SHIFT 2` (`CASH | QRIS | DEBIT | KREDIT=CC`, Shift 3+ otomatis digabung ke Shift 2), blok `PERFORMA TARGET & SPD`, palet warna lembut nyaman dibaca/dicetak, serta rumus live `SUM` dan `AVERAGE (SPD)` berbasis hari aktif bebas error.
  - **3 Sheet Pendukung:** `Rincian Per Shift` (+ `% Target Harian`), `Ringkasan & Performa SPD` (Mingguan Senin–Minggu, Bulanan & Tahunan), dan `Audit Kredit & Kartu EDC` (Kredit Anggota, Kartu EDC & Voucher Toko).

### 3. Rekap Barang Keluar TITAN (`PLU 74*`)
- **Head Bar ke-3 Khusus Barang TITAN:** Mendeteksi otomatis item `PLU 74*` (serta fallback `TITAN`/`TTN`), 7 preset periode, grafik tren 6 granularitas (Omzet Bersih / Qty), drill-down struk asli per SKU, serta preview & ekspor Excel **TITAN 3-Sheet** berwarna.

### 4. Keamanan & Skala Komputer Toko (500–1.000+ File Log)
- **Strict Read-Only:** Tidak pernah menulis, memindahkan, atau menghapus file `.TXT` di folder kasir.
- **100% Offline Network Guard:** Seluruh koneksi internet diblokir pada level Electron `webRequest`.
- **Security Guard:** Memblokir folder sistem Windows dan file non-struk (`.exe`, `.pdf`, `.bat`, file tanpa header `INISIALISASI`) dengan deduplikasi audit log.
- **Incremental History Cache (`pos_history_cache.json`):** File lama tidak di-parse ulang selama `fileSize` dan `mtimeMs` tidak berubah; dilengkapi penanganan `try/catch` per file untuk ketahanan terhadap file aktif (`EBUSY`).

---

## Struktur Direktori

```text
aplikasi-struk-omi/
├── main.js                   # Electron main process, IPC, incremental cache & offline guard
├── preload.js                # ContextBridge IPC renderer <-> main
├── package.json              # Konfigurasi proyek, script & electron-builder portable
├── tailwind.config.js        # Konfigurasi Tailwind CSS lokal
├── test-qa.js                # Suite 96 pengujian otomatis (Tier 1 s/d Tier 8)
├── ARCHITECTURE.md           # Dokumen arsitektur sistem
├── MAINTENANCE.md            # Panduan perawatan, branching Git & rilis versi baru
├── CHANGELOG.md              # Catatan perubahan setiap rilis
├── src/
│   ├── core/
│   │   ├── parser.js         # Parser log POS OMI, split payment, voucher, diskon, closing slip
│   │   ├── reconciler.js     # Mesin rekonsiliasi shift/harian & Auto-Audit Slip POS
│   │   ├── targetTracker.js  # Kalender Senin-Minggu, model bulanan OMI & kalkulator Target/SPD
│   │   ├── titanTracker.js   # Deteksi & agregasi barang keluar TITAN/TTN (PLU 74*)
│   │   ├── excelExporter.js  # Generator Excel Laporan Sales Bulanan OMI & TITAN 3-sheet (xlsx-js-style)
│   │   ├── cache.js          # Incremental history cache, config & simulation state (atomic write)
│   │   ├── securityGuard.js  # Validasi nama file, header, path traversal & audit blokir
│   │   └── watcher.js        # Pemantau pasif folder log (fs.watch + 300ms debounce)
│   └── ui/
│       ├── index.html        # Struktur halaman Dashboard, Rekap Periode & 4 Modal
│       ├── input.css         # Sistem tema Modern Clean Light & Refined Dark + Tailwind
│       ├── style.css         # CSS hasil kompilasi lokal (100% offline)
│       └── app.js            # Kontroler UI, grafik SVG offline, validasi & preview Excel
├── sample-logs/              # Contoh log bawaan saat pertama kali dibuka
└── test/fixtures/            # Fixture pengujian otomatis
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

## Cara Pemasangan di Komputer Toko
1. Unduh file `OMI-POS-Log-Analyzer-Portable-<versi>.exe` dari halaman **GitHub Releases** (`releases/latest`) atau dari folder `dist/` hasil build lokal.
2. Letakkan di folder tersendiri di komputer toko (misalnya `D:\OMI-POS-Analyzer\`, terpisah dari folder log kasir).
3. Buat shortcut ke Desktop lalu klik dua kali untuk menjalankan (jika muncul Windows SmartScreen, pilih **More info** → **Run anyway**).
4. Klik **`Ganti`** di pojok kanan atas dan pilih folder log `.TXT` kasir OMI.

> **Catatan Privasi:** Seluruh file log struk `.TXT` tidak disertakan di repository Git (`.gitignore`) demi menjaga kerahasiaan data toko, kasir, dan pelanggan.

Untuk SOP pemeliharaan, strategi branch Git, dan proses update versi baru, lihat [MAINTENANCE.md](MAINTENANCE.md).
