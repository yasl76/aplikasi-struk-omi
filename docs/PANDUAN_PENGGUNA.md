# Panduan Pengguna — Aplikasi Struk OMI (v1.2.0)

Panduan ringkas ini ditujukan untuk **kasir, kepala toko, dan admin operasional** agar bisa langsung memakai aplikasi tanpa perlu memahami kode pemrograman.

---

## 1. Cara Pemasangan di Komputer Toko (Portable `.exe`)

1. Buka halaman unduhan terbaru:
   **https://github.com/yasl76/aplikasi-struk-omi/releases/latest**
2. Pada bagian **Assets**, klik file **`OMI-POS-Log-Analyzer-Portable-1.2.0.exe`** untuk mengunduh.
3. Buat folder terpisah di komputer toko, misalnya `D:\OMI-POS-Analyzer\` (**jangan** ditaruh di dalam folder log `.TXT` mesin kasir).
4. Pindahkan file `.exe` ke folder tersebut, lalu klik dua kali untuk menjalankan.
   - Jika muncul peringatan **Windows SmartScreen**, klik **More info** → **Run anyway**.
   - Aplikasi berjalan **100% Offline** (tidak memakai internet) dan **Read-Only** (tidak akan mengubah, memindahkan, atau menghapus file struk asli kasir).

---

## 2. Memilih Folder Log Struk OMI

1. Saat pertama kali dibuka, klik tombol **`Ganti`** (atau **`Pilih Folder`**) di pojok kanan atas.
2. Arahkan ke folder tempat mesin kasir OMI menyimpan file log harian (`02-YYYYMMDD*.TXT`).
3. Folder pilihan otomatis tersimpan—saat aplikasi dibuka kembali besoknya, folder langsung terbaca otomatis dengan pemantauan langsung (**Auto-Watch**).
4. Jika di folder tersebut ada file selain struk OMI (misalnya `.pdf`, `.xlsx`, `.exe`), **Security Guard** otomatis mengabaikannya agar data tetap aman.

---

## 3. Menggunakan Dashboard Harian & Reach Target

### A. Memantau Shift & Kas Laci
- Pilih tanggal pada dropdown **Tanggal** di atas, lalu pindah antar tab **`Shift 1`**, **`Shift 2`** (hingga Shift 3+ bila ada), atau **`Grand Total Harian`**.
- **6 Kartu KPI** memisahkan otomatis:
  - *Total Uang Masuk Riil*, *Tunai Bersih* (sudah dipotong kembalian), *E-Money / QRIS*, *Kartu EDC (CC & DC)*, *Kredit Anggota*, dan *Voucher Toko (Non-Kas)*.
- **Badge Status Audit (pojok kanan):**
  - **Hijau (`Cocok 100% dgn Slip POS`)** → seluruh angka hitung ulang aplikasi cocok Rp 0 dengan `SLIP PENJUALAN` mesin kasir.
  - **Biru (`Shift Aktif · Hitung Live`)** → shift masih berjalan (belum closing).
  - **Merah (`Cek Audit`)** → ada selisih/catatan yang perlu dicek; klik badge untuk melihat detail pos yang berbeda.
- **Simulator Laci Kas (saat shift masih aktif):** Masukkan jumlah lembar pecahan uang (Rp 100.000 s/d Rp 100) untuk mengecek apakah uang laci **PAS**, **LEBIH**, atau **KURANG** sebelum closing.

### B. Memantau & Mengubah Target Penjualan Harian
- Di bawah kartu KPI terdapat strip **Reach Target Harian** (bawaan: **`Rp 4.725.000`** dari *Penjualan Bersih POS*).
- Strip ini menampilkan progress bar, `% Capai`, dan selisih:
  - **Hijau (`TERCAPAI · +Rp ...`)** → penjualan hari ini melebihi target.
  - **Merah (`KURANG · -Rp ...`)** → masih kurang sekian rupiah dari target harian.
- Untuk mengganti nominal target harian, klik tombol **`Atur Target`**, masukkan nominal baru (pratinjau target bulanan 28/30/31 hari langsung tampil), lalu klik **Simpan**. Perubahan tersimpan permanen.

---

## 4. Menggunakan Rekap Periode & Performa SPD

Klik tab **`Rekap Periode`** di bagian atas:
1. **Pilih Rentang Tanggal** (mingguan, bulanan, atau beberapa bulan sekaligus). Jika tanggal mulai lebih besar dari tanggal akhir, muncul peringatan dengan tombol 1-klik **Tukar Tanggal**.
2. **Panel 4-Kartu Performa SPD & Reach Target:**
   - **SPD Aktual vs Target:** Rata-rata penjualan bersih per hari aktif dibandingkan target harian (`+Rp` surplus atau `-Rp` defisit).
   - **Hari Tembus Target:** Berapa hari yang mencapai/melampaui target dari total hari aktif.
   - **Pace Periode:** Perbandingan total penjualan terhadap target akumulasi hari aktif.
   - **Target Bulanan Dinamis:** Dihitung otomatis `Target Harian × Total Hari Bulan Tersebut` (28/29/30/31 hari — contoh: Juli 31 hari = `Rp 146.475.000`), lengkap dengan hitungan rata-rata SPD yang dibutuhkan di sisa hari bulan berjalan.
3. **Grafik Tren Penjualan:** Pada tampilan **Harian**, terdapat garis target putus-putus untuk melihat hari mana yang menembus target. Arahkan kursor ke titik grafik untuk melihat detail selisih target.
4. **Sub-tab `Performa SPD Bulanan`:** Merangkum performa setiap bulan pada rentang yang dipilih dalam 1 tabel rapi.

---

## 5. Preview & Ekspor Laporan Excel Bulanan OMI

1. Di halaman **Rekap Periode**, klik **`Preview & Ekspor Excel`**.
2. Tinjau dulu isi laporan pada jendela preview:
   - **Tab Bulanan (`MEI-26`, `JUN-26`, `JUL-26`, dst.):** 1 sheet untuk setiap bulan kalender penuh, dikelompokkan per minggu **Senin–Minggu**.
   - **3 Tab Pendukung:** `Rincian Per Shift` (dengan `% Target Harian`), `Ringkasan & Performa SPD`, dan `Audit Kredit & Kartu EDC`.
3. Klik **`Simpan File Excel (.xlsx)`** untuk menyimpan ke komputer Anda.
4. **Tips saat membuka di Microsoft Excel:**
   - **Kolom `LPP`** sengaja dikosongkan dan sudah diformat angka (`#,##0`) agar kasir tinggal mengetik angka LPP dari back-office OMI.
   - **Kolom `KREDIT`** berisi transaksi *Credit Card (CC)* sesuai format OMI; rincian *Kredit Anggota*, *Kartu EDC*, dan *Voucher Toko* ada di sheet **`Audit Kredit & Kartu EDC`**.
   - Jika dalam sehari ada **3 shift atau lebih**, Shift 3+ otomatis digabung ke kolom `SHIFT 2` pada sheet bulanan (tetap tampil terpisah per shift di sheet `Rincian Per Shift`).
   - Semua baris `TOTAL MINGGU`, `AVERAGE MINGGU (SPD)`, `TOTAL BULAN`, dan `AVERAGE BULAN (SPD)` memakai **rumus Excel asli** berbasis hari aktif (aman untuk rekap mingguan maupun bulanan tanpa error `#DIV/0!`).

---

## 6. Rekap Barang Keluar TITAN (`PLU 74*`)

Klik tab **`Rekap Barang TITAN`** di bagian atas untuk memantau khusus produk berawalan `PLU 74*` (atau bertanda `TITAN`/`TTN`):
- Gunakan 7 preset periode cepat (`Hari Ini`, `7 Hari`, `1 Bulan`, `3 Bulan`, `6 Bulan`, `1 Tahun`, `Semua Riwayat`).
- Klik baris barang (SKU) mana pun untuk melihat daftar struk asli tempat barang tersebut terjual.
- Klik **`Preview & Ekspor Excel`** untuk mengunduh laporan khusus **TITAN 3-Sheet**.

---

## 7. Tips & Pemecahan Masalah Singkat

- **Ingin pindah ke versi aplikasi baru:** Pindahkan file `.exe` lama ke subfolder `backup/`, lalu taruh `.exe` versi baru di folder aplikasi. Pengaturan folder & target harian Anda tetap aman (tersimpan di `%APPDATA%\omi-pos-analyzer\`).
- **Tampilan melambat atau ingin menyegarkan cache:** Tutup aplikasi, hapus file `%APPDATA%\omi-pos-analyzer\pos_history_cache.json`, lalu buka kembali aplikasi. File log kasir `.TXT` tidak akan terpengaruh sama sekali.
- **Menemukan bug atau format struk baru dari OMI:** Laporkan lewat halaman [GitHub Issues](https://github.com/yasl76/aplikasi-struk-omi/issues/new/choose) (**jangan pernah melampirkan file `.TXT` asli toko** demi kerahasiaan data).
