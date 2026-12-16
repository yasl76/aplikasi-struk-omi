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
- **Pencarian Instan, Filter & Tab Audit Shift:** Filter `Semua`, `Tunai`, `QRIS/E-Money`, `Kartu EDC`, `Kredit`, `Voucher`, `Ada Diskon`, `Split`, pencarian lintas nomor struk/nama barang/anggota/kartu, serta inspeksi struk asli lengkap dengan **Ringkasan Alokasi Pembayaran**.

### 2. Rekap Periode, Grafik Tren & Ekspor Excel Berwarna
- **Validasi Rentang Tanggal Real-Time:** Memunculkan peringatan bila tanggal terbalik (`Mulai > Sampai`) lengkap dengan tombol 1-klik **Tukar Tanggal** dan **Tampilkan Semua Riwayat**.
- **Grafik Tren Penjualan SVG 100% Offline:** Mendukung granularitas **Harian · Mingguan · Bulanan · Tahunan**, perbandingan kanal pembayaran, auto-granularitas cerdas untuk ratusan hari, serta hover crosshair & tooltip pertumbuhan.
- **Pop-up Preview Laporan Excel 4-Sheet Sebelum Disimpan:** Meninjau seluruh 4 sheet (`Rekap Harian`, `Rincian Per Shift`, `Mingguan/Bulanan/Tahunan`, `Audit Kredit, EDC & Voucher`) bergaya spreadsheet sebelum menyimpan file `.xlsx` berwarna (`xlsx-js-style`).

### 3. Keamanan & Skala Komputer Toko (500–1.000+ File Log)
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
├── test-qa.js                # Suite 81 pengujian otomatis (Tier 1 s/d Tier 6)
├── ARCHITECTURE.md           # Dokumen arsitektur sistem
├── MAINTENANCE.md            # Panduan perawatan, branching Git & rilis versi baru
├── CHANGELOG.md              # Catatan perubahan setiap rilis
├── src/
│   ├── core/
│   │   ├── parser.js         # Parser log POS OMI, split payment, voucher, diskon, closing slip
│   │   ├── reconciler.js     # Mesin rekonsiliasi shift/harian & Auto-Audit Slip POS
│   │   ├── excelExporter.js  # Generator Excel 4-sheet berwarna (xlsx-js-style)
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

# 4. Jalankan seluruh pengujian otomatis (81 QA tests termasuk benchmark 500 file)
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
