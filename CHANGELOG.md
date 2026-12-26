# Catatan Perubahan (Changelog) — Aplikasi Struk OMI

Seluruh perubahan penting pada **OMI POS Log Analyzer & Shift Reconciliation** dicatat di dokumen ini.

---

## [1.2.0] - 2026-12-26

### Fitur Baru
- **Format Baru Laporan Sales Bulanan OMI (Pengganti Format Rekap Harian Lama):**
  - Menambahkan modul murni `src/core/targetTracker.js` untuk pengelompokan minggu kalender **Senin–Minggu**, pemetaan Opsi A (`SHIFT 1` & `SHIFT 2` masing-masing `CASH | QRIS | DEBIT | KREDIT`, di mana `KREDIT` khusus Credit Card / `CC` sesuai format OMI; Shift 3+ otomatis digabung ke kolom Shift 2), serta kalkulasi Target & SPD.
  - Memperbarui ekspor Excel Rekap Periode (`src/core/excelExporter.js`) agar membuat **1 sheet per bulan kalender penuh** (`MEI-26`, `JUN-26`, `JUL-26`, `NOV-26`, dst.) lengkap dengan blok mingguan Senin–Minggu, baris Sabtu/Minggu lembut, kolom `LPP` kosong terformat `#,##0` untuk input manual kasir, baris `TOTAL MINGGU`, `AVERAGE MINGGU (SPD)`, `TOTAL BULAN`, `AVERAGE BULAN (SPD)`, serta kotak ringkasan target di bagian bawah.
  - Seluruh rumus Excel 100% live (`SUM` & `COUNTIF(..., ">0")` berbasis hari aktif saja) — bebas error `#NAME?`, `#REF!`, maupun `#DIV/0!`, sehingga akurat baik saat kasir merekap per minggu maupun per bulan penuh.
  - Menggunakan **palet warna lembut yang nyaman dibaca & dicetak** (kop slate, grup kolom amber/biru/teal/lavender lembut, hijau mint untuk total, biru langit untuk rata-rata SPD, abu-abu lembut untuk Sabtu, dan merah muda lembut untuk Minggu).
  - Tetap menyertakan & meningkatkan 3 sheet pendukung: **`Rincian Per Shift`** (ditambah kolom `% Target Harian`), **`Ringkasan & Performa SPD`** (Mingguan Senin–Minggu, Bulanan dengan `Target Bulanan = Target Harian × Total Hari Bulan`, dan Tahunan), serta **`Audit Kredit & Kartu EDC`** (Kredit Anggota, Kartu EDC + sorotan kartu pendek, dan Voucher Toko). Ekspor **TITAN 3-Sheet** tidak berubah.
- **Reach Target Harian & Performa SPD (*Sales Per Day*):**
  - Target penjualan bersih harian default **`Rp 4.725.000`** (`Penjualan Bersih POS` / Div 1–4), dapat diubah kasir/kepala toko kapan saja melalui modal **Atur Target Harian** (`pos:save-target`) dan tersimpan permanen di `config.json`.
  - Target bulanan dihitung dinamis berdasarkan kalender: **`Target Harian × Total Hari Bulan Tersebut`** (28/29/30/31 hari — mis. Juli 31 hari = `Rp 146.475.000`).
  - **Dashboard Harian:** Strip **Reach Target Harian** menampilkan progres bar, `% Capai`, nominal surplus (`+Rp ...`) atau kekurangan (`-Rp ...`), serta catatan kontribusi shift aktif.
  - **Rekap Periode:** Panel 4-kartu **Performa SPD & Reach Target** (*SPD Aktual vs Target*, *Hari Tembus Target*, *Pace Periode*, dan *Progres Target Bulanan + Estimasi SPD Sisa Hari*), garis target putus-putus pada grafik tren harian SVG + tooltip selisih target, kolom `Target (+/-)` di tabel harian, serta sub-tab baru **`Performa SPD Bulanan`**.
  - **Pop-up Preview Excel:** Menampilkan tab bulan dinamis (`JUL-26`, `NOV-26`, dst.) dengan pratinjau penuh tata letak OMI + kolom Target/SPD sebelum menyimpan file `Laporan_Sales_OMI_*.xlsx`.

### Pengujian
- **96/96 Automated QA Tests PASS** (menambahkan 8 pengujian otomatis **Tier 8**: `T8_M01`–`T8_M08` mencakup minggu kalender Senin–Minggu, Opsi A + penggabungan Shift 3+, akurasi SPD hari aktif, verifikasi benchmark `JUL-26` Rp 0 selisih, persistensi `dailyTarget`, dan integrasi UI/IPC).
- Memperbaiki `T1_F04_READONLY_ENFORCE` agar memiliki fallback fixture sintetis bila dijalankan di clone/worktree bersih tanpa log toko nyata.

---

## [1.1.0] - 2026-12-17

### Fitur Baru
- **Rekap Barang TITAN (`PLU 74*`) — Fase 1 (100% Otomatis dari Struk):**
  - Menambahkan **Head Bar ke-3** **`Rekap Barang TITAN`** sejajar dengan `Dashboard Harian` dan `Rekap Periode` (rapi satu baris pada lebar 1280px & 1400px).
  - Menambahkan modul `src/core/titanTracker.js` untuk mendeteksi barang keluar berawalan `PLU 74*` (termasuk SKU dengan typo/tanpa prefiks nama) serta fallback kata utuh `TITAN`/`TTN`.
  - Menyediakan **7 preset periode** (`Hari Ini`, `7 Hari (Mingguan)`, `1 Bulan`, `3 Bulan`, `6 Bulan`, `1 Tahun`, `Semua Riwayat`) berbasis kalender lokal dari log terbaru, filter tanggal kustom, serta banner peringatan tanggal terbalik + tombol **Tukar Tanggal**.
  - Menampilkan KPI 6-kolom, **grafik tren SVG 100% offline dengan 6 granularitas** (`Harian`, `Mingguan`, `Bulanan`, `3 Bulan`, `6 Bulan`, `Tahunan`) dan sakelar **Omzet Bersih** vs **Qty Keluar**.
  - Menyediakan 2 sub-tab (`Rekap Per Barang (SKU)` dengan pencarian & pengurutan instan, serta `Rekap Harian`) lengkap dengan modal *drill-down* riwayat struk per SKU yang membuka inspektor struk asli (`.TXT`).
  - Memperluas **Pop-up Preview & Ekspor Excel** dengan mode **TITAN 3-Sheet** berwarna (`Rekap Barang TITAN (SKU)`, `Rekap Harian TITAN`, dan `Rekap Periodik TITAN` berisi 5 tabel bertumpuk: Mingguan, Bulanan, 3 Bulanan/Kuartal, 6 Bulanan/Semester, dan Tahunan).
  - Menaikkan `HISTORY_CACHE_VERSION` ke **v3** di `main.js` untuk menyimpan ringkasan ringan `titanDay` di `pos_history_cache.json` beserta IPC `pos:get-titan-recap`, `pos:export-titan-excel`, dan `pos:get-titan-sku-receipts`.

### Perbaikan Bug (Audit Menyeluruh)
- **Keamanan & Startup (`securityGuard.js`, `main.js`, `preload.js`):** Mengimplementasikan `validateDirectory()` untuk memvalidasi `watchedFolder` tersimpan saat startup, memperketat deteksi *path traversal* agar nama file berawalan `..` tidak terkena *false positive*, menambah guard jendela aktif (`!isDestroyed()`) pada dialog, validasi payload IPC, opsi `skipInitialScan` untuk mencegah scan ganda, serta validasi callback di `onFolderChanged`.
- **Ekspor Excel (`excelExporter.js`):** Memperbaiki perhitungan persentase periodik pada Sheet 3 agar nilai kecil (mis. `0.8%`) tidak terformat keliru menjadi `80%`.
- **Rekonsiliasi & Simulasi Kas (`reconciler.js`, `app.js`):** Membedakan input `Kas Aktual` kosong (`null`) dengan `0` agar tidak memunculkan selisih negatif palsu atau `NaN`, menambahkan debounce penyimpanan simulasi `250ms`, serta membatasi nilai input pecahan agar tidak negatif.
- **Parser & Cache (`parser.js`, `cache.js`, `watcher.js`):** Menambahkan `trim()` baris item sebelum ekstraksi PLU, dukungan format tanggal `DD/MM/YYYY` dan `YYYY-MM-DD` pada header `INISIALISASI`, penolakan ketidakcocokan tipe array/objek JSON pada `safeReadJsonSync`, pengecekan ekstensi `.json` *case-insensitive*, serta `recursive: true` (dengan fallback) pada `fs.watch` Windows/macOS.
- **Antarmuka (`app.js`, `index.html`):** Menambahkan ID request monotonik untuk mencegah *race condition* IPC saat berpindah tanggal/folder/filter cepat, reset state saat ganti folder, perbaikan label `100% Point` untuk transaksi `POINT_BELANJA` tunggal, pelebaran margin kanan grafik periode, serta isolasi selector preset dan tab preview Excel antara `Rekap Periode` dan `Rekap Barang TITAN`.

### Pengujian & Packaging
- **88/88 Automated QA Tests PASS** (menambahkan 7 pengujian otomatis **Tier 7**: `T7_T01`–`T7_T07` untuk TITAN `PLU 74*` dan regresi audit bug) dan **46/46 shift** log Google Drive terverifikasi Rp 0 selisih.
- Kemasan portable Windows `OMI-POS-Log-Analyzer-Portable-1.1.0.exe`.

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
